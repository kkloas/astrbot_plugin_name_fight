"""Verify browser binding, QQ event trust, and shared-account HTTP isolation."""

import ast
import asyncio
import importlib
import os
import tempfile
import time
import unittest
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch
from urllib.parse import quote

from database import FighterRepository
from fastapi.testclient import TestClient
from PIL import Image
from pve import PveService
from web_auth import AuthRateLimited, WebAuthRepository, WebIdentity, qq_group_identity


def qq_event(user_id="10000001", group_id="20000001", platform="aiocqhttp"):
    event = Mock()
    event.get_platform_name.return_value = platform
    event.get_sender_id.return_value = user_id
    event.get_group_id.return_value = group_id
    event.get_sender_name.return_value = "QQ player"
    event.plain_result.side_effect = str
    event.send = AsyncMock()
    return event


class WebAuthTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "fighters.db"
        self.repo = FighterRepository(self.path)
        self.auth = WebAuthRepository(self.path)
        self.identity = WebIdentity("10000001", "20000001", "Player A")

    def tearDown(self):
        self.temp.cleanup()

    def test_browser_binding_single_use_and_logout(self):
        device, code, _ = self.auth.create_challenge()
        self.assertIsNone(self.auth.exchange(device))
        self.auth.confirm(code.lower(), self.identity)
        with self.assertRaises(ValueError):
            self.auth.confirm(code, self.identity)
        with self.assertRaises(ValueError):
            self.auth.exchange(code)
        with self.assertRaises(ValueError):
            self.auth.exchange("other-browser")
        token = self.auth.exchange(device)
        self.assertEqual(self.auth.get_identity(token), self.identity)
        with self.assertRaises(ValueError):
            self.auth.exchange(device)
        self.auth.logout(token)
        self.assertIsNone(self.auth.get_identity(token))

    def test_expiry_and_regeneration(self):
        device, code, expires = self.auth.create_challenge()
        with patch("web_auth.time.time", return_value=expires + 1):
            with self.assertRaises(ValueError):
                self.auth.confirm(code, self.identity)
            with self.assertRaises(ValueError):
                self.auth.exchange(device)
        device, _, _ = self.auth.create_challenge()
        self.auth.create_challenge(device)
        with self.assertRaises(ValueError):
            self.auth.exchange(device)
        device, code, _ = self.auth.create_challenge()
        self.auth.confirm(code, self.identity)
        token = self.auth.exchange(device)
        with patch("web_auth.time.time", return_value=time.time() + 8 * 86400):
            self.assertIsNone(self.auth.get_identity(token))

    def test_rate_limit_and_credentials_are_hashed(self):
        device, code, _ = self.auth.create_challenge()
        self.auth.confirm(code, self.identity)
        token = self.auth.exchange(device)
        with self.repo._connect() as connection:
            rows = connection.execute(
                "SELECT token_hash FROM web_login_sessions"
            ).fetchall()
        self.assertNotIn(token, [row[0] for row in rows])
        for _ in range(5):
            self.auth.rate_limit("test", "subject", 5)
        with self.assertRaises(AuthRateLimited):
            self.auth.rate_limit("test", "subject", 5)

    def test_trusted_qq_event_and_actual_bot_command(self):
        self.assertEqual(qq_group_identity(qq_event()).user_id, "10000001")
        for event in [
            qq_event(group_id=""),
            qq_event(platform="discord"),
            qq_event(user_id=""),
            qq_event(user_id="１２３４５"),
        ]:
            with self.assertRaises(ValueError):
                qq_group_identity(event)
        tree = ast.parse(
            Path(__file__).with_name("main.py").read_text(encoding="utf-8-sig")
        )
        method = next(
            node
            for node in ast.walk(tree)
            if isinstance(node, ast.AsyncFunctionDef) and node.name == "nfweb"
        )
        method.decorator_list = []
        namespace = {
            "asyncio": asyncio,
            "qq_group_identity": qq_group_identity,
            "logger": Mock(),
            "AstrMessageEvent": object,
        }
        exec(
            compile(ast.Module(body=[method], type_ignores=[]), "main.py", "exec"),
            namespace,
        )
        bot = Mock(web_auth=self.auth)
        for event in [qq_event(group_id=""), qq_event(platform="discord")]:
            device, code, _ = self.auth.create_challenge()
            asyncio.run(namespace["nfweb"](bot, event, code))
            self.assertIsNone(self.auth.exchange(device))
        device, code, _ = self.auth.create_challenge()
        asyncio.run(namespace["nfweb"](bot, qq_event(), code))
        self.assertEqual(
            self.auth.get_identity(self.auth.exchange(device)).user_id, "10000001"
        )


class WebAccountHttpTests(unittest.TestCase):
    def test_world_gateway_retries_only_with_server_requested_account_lock(self):
        locked = Mock(status=423)
        locked.getheader.return_value = "20000001"
        ok = Mock(status=200)
        ok.read.return_value = b'{"rev":1}'
        ok.getheader.return_value = None
        with patch.object(self.api, "WorldConnection") as connect, patch.object(self.api, "account_lock") as lock:
            conn = connect.return_value
            conn.getresponse.side_effect = [locked, ok]
            response = self.api.world_request("command", {}, b"{}")
            lock.assert_called_once_with(self.repo.db_path, "20000001")
            conn.request.assert_called_with("POST", "/api/v1/command", b"{}", {"X-World-Lock": "20000001"})
            self.assertEqual(response.status_code, 200)
            self.assertNotIn("X-World-Lock", response.headers)

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.repo = FighterRepository(Path(self.temp.name) / "fighters.db")
        with patch("database.FighterRepository", return_value=self.repo):
            self.api = importlib.import_module("web.backend.app")
        self.patches = [
            patch.object(self.api, "repo", self.repo),
            patch.object(self.api, "auth", WebAuthRepository(self.repo.db_path)),
            patch.object(self.api, "pve", PveService(self.repo, self.api.engine)),
        ]
        for item in self.patches:
            item.start()
        self.clients = []

    def tearDown(self):
        for client in self.clients:
            client.close()
        for item in reversed(self.patches):
            item.stop()
        self.temp.cleanup()

    def client(self):
        client = TestClient(
            self.api.app,
            base_url=self.api.PUBLIC_ORIGIN,
            headers={"Origin": self.api.PUBLIC_ORIGIN},
        )
        self.clients.append(client)
        return client

    def login(self, client, user_id="10000001", group_id="20000001"):
        challenge = client.post("/api/auth/challenge")
        self.assertEqual(challenge.status_code, 200)
        self.api.auth.confirm(
            challenge.json()["code"],
            WebIdentity(user_id, group_id, "Player " + user_id),
        )
        result = client.post("/api/auth/challenge/exchange")
        self.assertEqual(result.json()["status"], "authenticated")
        self.assertIn("HttpOnly", result.headers["set-cookie"])
        self.assertIn("SameSite=strict", result.headers["set-cookie"])
        self.assertIn("Secure", result.headers["set-cookie"])

    def test_old_tab_cannot_abandon_or_apply_a_new_scroll(self):
        old, new = self.client(), self.client()
        uid = "10000001"
        self.login(old, uid)
        self.login(new, uid)
        for name in ("Alpha", "Bravo"):
            self.repo.create_fighter_for_user(uid, name)
        with self.repo._connect() as db:
            self.repo._change_item_quantity(db, uid, "martial_token_choice", 2)

        def create(client, name):
            result = client.post(
                f"/api/fighters/{name}/choices", json={"itemId": "martial_token_choice", "category": "martial_art"}
            )
            self.assertEqual(result.status_code, 200)
            return result.json()["state"]["pendingChoice"]

        first = create(old, "Alpha")
        choice = {"choiceId": first["options"][0]["id"], "offerId": first["offer_id"]}
        self.assertEqual(new.post("/api/fighters/Alpha/choices/apply", json=choice).status_code, 200)
        second = create(new, "Bravo")
        apply = "/api/fighters/Bravo/choices/apply"
        abandon = "/api/fighters/choices/abandon"
        option = {"choiceId": second["options"][0]["id"]}
        for response in (
            old.post(abandon),
            old.post(abandon, json={"offerId": first["offer_id"]}),
            old.post(apply, json=option),
            old.post(apply, json={**option, "offerId": first["offer_id"]}),
        ):
            self.assertEqual(response.status_code, 409)
        state = old.get("/api/session/bootstrap").json()
        self.assertEqual(state["pendingChoice"], second)
        self.assertEqual(state["items"], [])
        dismissed = old.post(abandon, json={"offerId": second["offer_id"]})
        self.assertEqual(dismissed.status_code, 200)
        self.assertIsNone(dismissed.json()["state"]["pendingChoice"])
        self.assertEqual(new.post(abandon, json={"offerId": second["offer_id"]}).status_code, 409)

    def test_replacement_requests_must_match_the_displayed_candidate_and_target(self):
        user = "10000001"
        client = self.client()
        self.login(client, user)
        for i in range(5):
            self.repo.create_fighter_for_user(user, f"Old{i}")
        with self.repo._connect() as db:
            self.repo._change_item_quantity(db, user, "special_summon_token", 2)
        first = client.post("/api/summon/preview", json={"name": "First"}).json()["state"]
        version = first["pendingSummon"]["previewId"]
        target = first["fighters"][0]["id"]
        old = {"previewId": version, "replaceSlot": 1, "replaceFighterId": target}
        for missing in ("previewId", "replaceFighterId"):
            incomplete = {k: v for k, v in old.items() if k != missing}
            self.assertEqual(client.post("/api/summon/confirm", json=incomplete).status_code, 409)
        self.assertEqual(client.post("/api/fighters", json={"name": "New", "replaceSlot": 1}).status_code, 409)
        # Another tab confirmed the first preview for slot 2 and generated a second candidate.
        other = dict(old, replaceSlot=2, replaceFighterId=first["fighters"][1]["id"])
        self.assertEqual(client.post("/api/summon/confirm", json=other).status_code, 200)
        second = client.post("/api/summon/preview", json={"name": "Second"}).json()["state"]
        self.assertEqual(client.post("/api/summon/confirm", json=old).status_code, 409)
        self.assertEqual(self.repo.get_fighter_by_name("Old0")["id"], target)
        # A different client replaces slot 1 before the web confirmation.
        replacement = {"name": "New", "replaceSlot": 1, "replaceFighterId": target}
        self.assertEqual(client.post("/api/fighters", json=replacement).status_code, 200)
        self.assertEqual(client.post("/api/fighters", json=dict(replacement, name="Late")).status_code, 409)
        confirm = dict(old, previewId=second["pendingSummon"]["previewId"])
        self.assertEqual(client.post("/api/summon/confirm", json=confirm).status_code, 409)
        fresh = client.get("/api/session/bootstrap").json()
        self.assertEqual(fresh["pendingSummon"], second["pendingSummon"])
        self.assertEqual(fresh["fighters"][0]["name"], "New")
        confirm["replaceFighterId"] = fresh["fighters"][0]["id"]
        self.assertEqual(client.post("/api/summon/confirm", json=confirm).status_code, 200)
        self.assertEqual(self.repo.get_user_fighter_by_name(user, "Second")["slot_index"], 1)

    def test_anonymous_and_cross_origin_access(self):
        client = self.client()
        for path in [
            "session/bootstrap",
            "fighters",
            "items",
            "wallet",
            "shop",
            "pve",
            "pve/attempt",
            "world-boss",
            "leaderboards/duel",
        ]:
            self.assertEqual(client.get("/api/" + path).status_code, 401)
        self.assertEqual(client.get("/api/health").json(), {"status": "ok"})
        for origin in ["https://evil.example", "null", ""]:
            self.assertEqual(
                client.post(
                    "/api/auth/challenge", headers={"Origin": origin}
                ).status_code,
                403,
            )
        game_routes = [
            route
            for route in self.api.app.routes
            if getattr(route, "path", "").startswith("/api/")
            and not route.path.startswith("/api/auth/")
            and route.path not in {"/api/health", "/api/{path:path}"}
            and getattr(route, "app", None) is not getattr(self.api, "world_api", False)
        ]
        def requires_session(dependency):
            return dependency.call == self.api.require_session or any(
                requires_session(child) for child in dependency.dependencies
            )

        self.assertTrue(
            all(
                requires_session(route.dependant)
                for route in game_routes
            )
        )

    def test_world_gateway_isolates_sessions_and_origins(self):
        if not hasattr(self.api, "world_api"):
            self.skipTest("build:world and HTTPS required")
        client = self.client()
        with patch.object(self.api, "world_request", return_value=self.api.Response("{}", status_code=200)) as send:
            url = "/api/v1/qq"
            self.assertEqual(client.post(url, json={}, headers={"Origin": "https://invalid.example"}).status_code, 403)
            self.assertEqual(client.post(url, json={"key": "x" * 16384}).status_code, 413)
            self.assertEqual(client.post("/api/v1/unknown", json={}).status_code, 404)
            send.assert_not_called()
            self.assertEqual(client.post(url, json={}, headers={"X-World-Identity": "unverified"}).status_code, 200)
            self.assertNotIn("X-World-Identity", send.call_args.args[1])
            self.login(client)
            self.assertEqual(client.post(url, json={}).status_code, 200)
            headers = send.call_args.args[1]
            self.assertIn("10000001", headers["X-World-Identity"])
            self.assertNotIn("Cookie", headers)

    def test_http_entry_redirects_before_authentication(self):
        client = self.client()
        http_origin = self.api.PUBLIC_ORIGIN.replace("https://", "http://", 1)
        response = client.get(http_origin + "/?from=qq", follow_redirects=False)
        self.assertEqual(response.status_code, 307)

        self.assertEqual(
            response.headers["location"], self.api.PUBLIC_ORIGIN + "/?from=qq"
        )
        response = client.post(
            http_origin + "/api/auth/challenge",
            headers={"Origin": http_origin},
            follow_redirects=False,
        )
        self.assertEqual(response.status_code, 307)
        self.assertNotIn("set-cookie", response.headers)
        self.assertEqual(
            client.post(
                response.headers["location"], headers={"Origin": http_origin}
            ).status_code,
            403,
        )
        self.assertEqual(
            client.get("http://127.0.0.1:8001/api/health").status_code, 200
        )

    def test_showcase_requires_admin_and_uses_new_loadouts(self):
        client = self.client()
        self.assertEqual(client.post("/api/battles/showcase", json={}).status_code, 401)
        self.login(client)
        with patch.dict(os.environ, {"NFIGHT_WEB_ADMIN_IDS": ""}):
            self.assertEqual(client.post("/api/battles/showcase", json={}).status_code, 403)
        with patch.dict(os.environ, {"NFIGHT_WEB_ADMIN_IDS": "10000001"}):
            response = client.post("/api/battles/showcase", json={})
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result["attacker"]["martialArt"]["id"], "sword_xuanmo")
        self.assertEqual(result["defender"]["martialArt"]["id"], "blade_chixiao")
        self.assertTrue(result["events"])

    def test_same_qq_can_login_and_logout_in_independent_browsers(self):
        desktop, mobile = self.client(), self.client()
        self.repo.create_fighter_for_user("10000001", "Shared hero")
        self.login(desktop)
        self.login(mobile)
        desktop_token = desktop.cookies.get(self.api.SESSION_COOKIE)
        mobile_token = mobile.cookies.get(self.api.SESSION_COOKIE)
        self.assertNotEqual(desktop_token, mobile_token)
        for client in [desktop, mobile]:
            response = client.get("/api/session/bootstrap")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["session"]["userId"], "10000001")
            self.assertEqual(response.json()["fighters"][0]["name"], "Shared hero")
        self.assertEqual(desktop.post("/api/signin").status_code, 200)
        self.assertEqual(mobile.post("/api/signin").status_code, 400)
        self.assertEqual(mobile.get("/api/wallet").json()["wallet"]["points"], 50)
        self.login(desktop)
        self.assertIsNone(self.api.auth.get_identity(desktop_token))
        self.assertIsNotNone(self.api.auth.get_identity(mobile_token))
        self.assertEqual(desktop.post("/api/auth/logout").status_code, 200)
        self.assertEqual(desktop.get("/api/session/bootstrap").status_code, 401)
        self.assertEqual(mobile.get("/api/session/bootstrap").status_code, 200)

    def test_slash_in_fighter_name_keeps_owner_and_action_routes(self):
        owner, other = self.client(), self.client()
        uid, name = "10000001", "云/海"
        self.login(owner, uid)
        self.login(other, "10000002")
        created = owner.post("/api/fighters", json={"name": name})
        self.assertEqual(created.status_code, 200)
        base = "/api/fighters/" + quote(name, safe="")
        self.assertEqual(created.json()["state"]["fighters"][0]["cardUrl"], base + "/card")
        with self.repo._connect() as db:
            for item in ("martial_token_choice", "martial_token_basic", "star_exp_pill_s", "breakthrough_pill"):
                self.repo._change_item_quantity(db, uid, item, 1)
        self.assertEqual(other.get(base + "/card").status_code, 404)
        with patch("render_profile.render_star_card", return_value=None) as render:
            self.assertEqual(owner.get(base + "/card").status_code, 404)
            self.assertEqual(render.call_args.args[0]["name"], name)
        image = BytesIO()
        Image.new("RGB", (32, 32), "red").save(image, "PNG")
        upload = owner.put(base + "/avatar", content=image.getvalue(), headers={"Content-Type": "image/png"})
        self.assertEqual(upload.status_code, 200)
        url = upload.json()["fighter"]["avatarPath"]
        self.assertTrue(url.startswith(base + "/avatar?v="))
        self.assertEqual(other.get(url).status_code, 404)
        self.assertEqual(owner.get(url).status_code, 200)
        self.assertEqual(owner.delete(base + "/avatar").status_code, 200)
        self.assertEqual(owner.post(base + "/feed", json={"itemId": "star_exp_pill_s"}).status_code, 200)
        self.assertEqual(owner.post(base + "/reroll", json={}).status_code, 200)
        request = {"itemId": "martial_token_choice"}
        self.assertEqual(other.post(base + "/choices", json=request).status_code, 400)
        offer = owner.post(base + "/choices", json=request).json()["state"]["pendingChoice"]
        choice = {"choiceId": offer["options"][0]["id"], "offerId": offer["offer_id"]}
        self.assertEqual(owner.post(base + "/choices/apply", json=choice).status_code, 200)
        with self.repo._connect() as db:
            db.execute("UPDATE fighters SET star_rating=5 WHERE name=?", (name,))
        self.assertEqual(owner.post(base + "/breakthrough").status_code, 200)
        self.assertEqual(self.repo.get_user_fighter_by_name(uid, name)["breakthrough_stage"], 1)

    def test_implicit_duel_uses_a_temporary_shadow_even_if_its_name_is_taken(self):
        owner = self.client()
        self.login(owner)
        self.repo.create_fighter_for_user("10000001", "青竹")
        name = "试炼影身-青竹"
        self.repo.create_fighter_for_user("10000002", name)
        real = self.repo.get_fighter_by_name(name)
        shadow = owner.post("/api/battles/duel", json={"attackerName": "青竹"})
        self.assertEqual(shadow.status_code, 200)
        defender = shadow.json()["defender"]
        self.assertEqual(defender["name"], name)
        self.assertIsNone(defender["id"])
        self.assertIsNone(defender.get("cardUrl"))
        self.assertEqual(self.repo.get_fighter_by_name(name), real)
        explicit = owner.post("/api/battles/duel", json={"attackerName": "青竹", "defenderName": name})
        self.assertEqual(explicit.json()["defender"]["id"], real["id"])
        with self.assertRaises(ValueError):
            self.repo.generate_preview_fighter(name)

    def test_custom_avatar_upload_and_reset_are_owner_only(self):
        owner, other = self.client(), self.client()
        self.repo.create_fighter_for_user("10000001", "Alice")
        self.login(owner)
        self.login(other, "10000002")
        url = "/api/fighters/Alice/avatar"
        image = BytesIO()
        Image.new("RGB", (640, 480), "blue").save(image, format="JPEG")
        raw = image.getvalue()
        headers = {"Content-Type": "image/jpeg"}
        self.assertEqual(self.client().put(url, content=raw, headers=headers).status_code, 401)
        self.assertEqual(other.put(url, content=raw, headers=headers).status_code, 404)
        self.assertEqual(owner.put(url, content=raw).status_code, 415)
        self.assertEqual(owner.put(url, content=b"x" * (5 * 1024 * 1024 + 1), headers=headers).status_code, 413)
        saved = owner.put(url, content=raw, headers=headers)
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertIn("?v=", saved.json()["fighter"]["avatarPath"])
        stored = self.repo.get_user_fighter_by_name("10000001", "Alice")
        target = Path(stored["avatar_path"])
        self.assertEqual(target.name, "web-" + sha256(b"Alice").hexdigest()[:24] + ".img")
        self.repo.create_fighter_for_user("10000002", "alice")
        second_url = "/api/fighters/alice/avatar"
        self.assertEqual(other.put(second_url, content=raw, headers=headers).status_code, 200)
        second = Path(self.repo.get_user_fighter_by_name("10000002", "alice")["avatar_path"])
        self.assertNotEqual(target, second)
        self.assertEqual(other.delete(second_url).status_code, 200)
        self.assertFalse(second.exists())
        with Image.open(target) as avatar:
            self.assertEqual(avatar.size, (512, 512))
            self.assertEqual(avatar.format, "PNG")
        self.assertEqual(owner.put(url, content=b"<svg/>", headers=headers).status_code, 400)
        self.assertEqual(other.get(url).status_code, 404)
        self.assertEqual(other.delete(url).status_code, 404)
        self.assertEqual(owner.get(url).content, target.read_bytes())
        self.assertIsNone(owner.delete(url).json()["fighter"]["avatarPath"])
        self.assertFalse(target.exists())
        self.assertIsNone(self.repo.get_user_fighter_by_name("10000001", "Alice")["avatar_path"])
        self.assertEqual(owner.get(url).status_code, 404)

    def test_owned_bot_avatar_relocation_and_refresh(self):
        owner, other = self.client(), self.client()
        self.repo.create_fighter_for_user("10000001", "Alice")
        self.repo.create_fighter_for_user("10000002", "Bob")
        self.login(owner)
        self.login(other, "10000002")
        filename = sha256(b"alice").hexdigest()[:24] + ".img"
        path = self.repo.db_path.parent / "avatars" / filename
        path.parent.mkdir()
        Image.new("RGB", (16, 16), "red").save(path, format="PNG")
        legacy = "/AstrBot/data/name_fight_data/avatars/" + filename
        self.repo.set_fighter_avatar_path("10000001", "Alice", legacy)
        first_url = owner.get("/api/session/bootstrap").json()["fighters"][0][
            "avatarPath"
        ]
        response = owner.get(first_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"], "image/png")
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertEqual(response.content, path.read_bytes())
        self.assertEqual(other.get(first_url).status_code, 404)
        self.assertEqual(
            self.repo.get_user_fighter_by_name("10000001", "Alice")["avatar_path"],
            legacy,
        )
        with self.repo._connect() as connection:
            connection.execute(
                "UPDATE fighters SET star_rating = 5.0 WHERE name = 'Alice'"
            )
        card_root = self.repo.db_path.parent / "card-test"
        (card_root / "data").mkdir(parents=True)
        Image.new("RGB", (1024, 1024), "white").save(
            card_root / "data/5star_template.jpg"
        )
        with patch.object(self.api, "ROOT_DIR", card_root):
            card = owner.get("/api/fighters/Alice/card")
        self.assertEqual(card.status_code, 200)
        with Image.open(BytesIO(card.content)) as image:
            red, green, blue = image.getpixel((229, 199))
            self.assertGreater(red, 200)
            self.assertLess(green, 50)
            self.assertLess(blue, 50)
        previous_time = path.stat().st_mtime_ns
        Image.new("RGB", (20, 20), "blue").save(path, format="PNG")
        os.utime(path, ns=(previous_time + 1_000_000, previous_time + 1_000_000))
        second_url = owner.get("/api/session/bootstrap").json()["fighters"][0][
            "avatarPath"
        ]
        self.assertNotEqual(first_url, second_url)
        self.assertEqual(owner.get(second_url).content, path.read_bytes())
        outside = self.repo.db_path.parent / "private.txt"
        outside.write_text("private file", encoding="utf-8")
        path.unlink()
        path.symlink_to(outside)
        self.assertEqual(owner.get(second_url).status_code, 404)
        self.assertIsNone(
            owner.get("/api/session/bootstrap").json()["fighters"][0]["avatarPath"]
        )

    def test_http_challenge_cannot_be_redeemed_elsewhere(self):
        a, b = self.client(), self.client()
        challenge = a.post("/api/auth/challenge").json()
        self.api.auth.confirm(
            challenge["code"], WebIdentity("10000001", "20000001", "A")
        )
        self.assertEqual(
            b.post(
                "/api/auth/challenge/exchange", json={"code": challenge["code"]}
            ).status_code,
            410,
        )
        self.assertEqual(a.post("/api/auth/challenge/exchange").status_code, 200)
        self.assertEqual(a.post("/api/auth/challenge/exchange").status_code, 410)

    def test_two_accounts_share_bot_data_without_cross_access(self):
        a, b = self.client(), self.client()
        self.repo.create_fighter_for_user("10000001", "Alice")
        self.repo.create_fighter_for_user("10000002", "Bob")
        self.login(a)
        self.login(b, "10000002", "20000002")
        first = a.get("/api/session/bootstrap?userId=10000002").json()
        second = b.get("/api/session/bootstrap").json()
        self.assertEqual([fighter["name"] for fighter in first["fighters"]], ["Alice"])
        self.assertEqual([fighter["name"] for fighter in second["fighters"]], ["Bob"])
        self.assertEqual(first["session"]["groupId"], "20000001")
        self.assertEqual(second["session"]["groupId"], "20000002")
        self.assertEqual(a.get("/api/fighters/Bob/card").status_code, 404)
        self.assertEqual(a.get("/api/fighters/Bob/avatar").status_code, 404)
        self.repo.grant_points("10000001", 200)
        self.assertEqual(a.get("/api/wallet").json()["wallet"]["points"], 200)
        self.assertEqual(
            a.post(
                "/api/shop/buy", json={"itemId": "star_exp_pill_s", "quantity": 1}
            ).status_code,
            200,
        )
        before = self.repo.get_user_items("10000001")
        self.assertEqual(
            a.post(
                "/api/fighters/Bob/feed", json={"itemId": "star_exp_pill_s"}
            ).status_code,
            400,
        )
        self.assertEqual(self.repo.get_user_items("10000001"), before)
        self.assertEqual(
            a.post("/api/fighters/active", json={"name": "Bob"}).status_code, 400
        )
        self.assertEqual(b.get("/api/items").json()["items"], [])
        self.assertEqual(
            a.post(
                "/api/pve/attempts/other-account/switch",
                json={"decisionCount": 0, "fighterIndex": 0},
            ).status_code,
            400,
        )
        self.assertEqual(a.post("/api/auth/logout").status_code, 200)
        self.assertEqual(a.get("/api/session/bootstrap").status_code, 401)
