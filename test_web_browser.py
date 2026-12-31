"""Exercise desktop/mobile login and PvE against a disposable Web server."""

import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from hashlib import sha256
from pathlib import Path
from urllib.request import ProxyHandler, build_opener

from database import FighterRepository
from PIL import Image
from playwright.sync_api import sync_playwright
from web_auth import WebAuthRepository, WebIdentity

ROOT = Path(__file__).resolve().parent


def web_test_command():
    """Run both suites against the requested staging build, if supplied."""
    command = [sys.executable, "run_web.py"]
    if os.environ.get("NFIGHT_TEST_DIST_DIR"):
        command = [
            command[0],
            "-c",
            """import os
import uvicorn
from app import app
from starlette.staticfiles import StaticFiles
app.router.routes = [route for route in app.router.routes if route.name != 'frontend']
app.mount('/', StaticFiles(directory=os.environ['NFIGHT_TEST_DIST_DIR'], html=True), name='frontend')
uvicorn.run(app, host='127.0.0.1', port=int(os.environ['NFIGHT_WEB_PORT']), log_level='warning', access_log=False)
""",
        ]
    return command


class WebBrowserTests(unittest.TestCase):
    def check_duel_sounds(self, page):
        # Run the compiled Web player against a known replay. Checking resource
        # requests alone misses a filtered cue or a simultaneous legacy synth.
        a = {"name": "甲", "stats": {"hp": 1000, "spd": 80},
             "martialArt": {"id": "flute_yuxiao", "name": "玉箫剑法", "type": "short_weapon"}}
        b = {"name": "乙", "stats": {"hp": 1000, "spd": 90},
             "martialArt": {"id": "claw_jiuyin", "name": "九阴白骨爪", "type": "unarmed"}}
        events = [{"type": "battle_start", "time": 0}]
        for i, (who, art, move) in enumerate([("a", a["martialArt"], "落英缤纷"),
                                             ("b", b["martialArt"], "残月勾魂")]):
            base = i * 2100
            pair = {"actor": who, "target": "b" if not i else "a", "action": i + 1}
            events.extend([
                dict(pair, type="turn_start", time=base + 300),
                dict(pair, type="attack", time=base + 850, move=move,
                     martialArtId=art["id"], weaponType=art["type"]),
                dict(pair, type="dodge", time=base + 1250) if i else
                dict(pair, type="damage", time=base + 1250, amount=80, cause="strike", hpAfter=920),
                dict(pair, type="turn_end", time=base + 1900),
            ])
        events.append({"type": "battle_end", "time": 4700})
        replay = {"attacker": a, "defender": b, "events": events, "winner": None}
        page.route("**/api/battles/duel", lambda route: route.fulfill(json=replay), times=1)
        page.evaluate("""() => {
            window.starts = [];
            for (const type of [AudioBufferSourceNode, OscillatorNode]) {
                const start = type.prototype.start;
                type.prototype.start = function (...args) {
                    starts.push(args[1] ?? 'legacy');
                    return start.apply(this, args);
                };
            }
        }""")
        page.get_by_role("button", name="切磋", exact=True).click()
        page.locator(".duel-scrubber").wait_for()
        page.get_by_label("播放倍速").select_option("2")
        page.wait_for_function("Number(document.querySelector('.duel-scrubber').value) > 3900")
        sounds = {}
        for bank in ("cues", "schools"):
            sounds.update(json.loads((ROOT / f"web/frontend/src/audio/{bank}.json").read_text("utf-8")))
        expected = ["gong", "flute", "pierce", "sleeve", "claw", "dodge", "land"]
        self.assertEqual(page.evaluate("window.starts"), [sounds[name][0] for name in expected])
        page.get_by_role("button", name="音效开").click()
        page.get_by_role("button", name="重播", exact=True).click()
        page.wait_for_function("Number(document.querySelector('.duel-scrubber').value) > 1600")
        self.assertEqual(page.evaluate("window.starts.length"), len(expected))
        page.get_by_role("button", name="音效关").click()
        page.get_by_role("button", name="返回擂台").click()

    def check_ink_views(self, page, prefix, screenshot_dir):
        def capture(name):
            if screenshot_dir:
                page.screenshot(
                    path=str(Path(screenshot_dir) / (prefix.lower() + "-" + name + ".png")),
                    animations="disabled", scale="css",
                )

        def navigate(name):
            page.locator(".topbar nav").get_by_role("button", name=name, exact=True).click()

        page.locator(".ink-home").wait_for()
        page.evaluate("document.fonts.ready")
        if prefix == "Mobile":
            nav = page.locator(".topbar nav").bounding_box()
            self.assertAlmostEqual(nav["y"] + nav["height"], page.viewport_size["height"], delta=1)
        capture("home")
        navigate("人物")
        hero = page.locator(".selected-hero img")
        hero.wait_for(timeout=5000)
        capture("hero")
        if prefix == "Desktop":
            page.get_by_role("button", name="自定义头像").click()
            dialog = page.get_by_role("dialog", name="自定义头像")
            dialog.get_by_label("选择头像").set_input_files(ROOT / "web/frontend/toy/portraits/ink-01.webp")
            dialog.locator("canvas").wait_for()
            dialog.get_by_label("缩放").press("End")
            dialog.get_by_label("水平").press("Home")
            dialog.get_by_label("缩放").press("Home")
            capture("avatar")
            dialog.get_by_role("button", name="保存头像").click()
            dialog.wait_for(state="hidden", timeout=5000)
            page.wait_for_function("""() => {
                const img = document.querySelector('.selected-hero img');
                return img && img.src.includes('/avatar?v=') && img.naturalWidth === 512;
            }""", timeout=5000)
            page.get_by_role("button", name="自定义头像").click()
            dialog.get_by_role("button", name="恢复默认").click()
            dialog.get_by_role("button", name="确认恢复").click()
            dialog.wait_for(state="hidden", timeout=5000)
            self.assertNotIn("/avatar", hero.get_attribute("src"))
        navigate("背包")
        capture("inventory")
        page.locator(".shop-tabs").get_by_role("button", name="商店").click()
        capture("shop")
        navigate("排行")
        capture("ring")
        with page.expect_response("**/api/battles/duel") as response:
            page.get_by_role("button", name="切磋", exact=True).click()
        self.assertEqual(response.value.status, 200)
        page.locator(".ink-duel canvas").first.wait_for(timeout=6000)
        page.wait_for_timeout(1250)
        capture("battle")
        page.get_by_role("button", name="返回擂台").click()
        self.check_duel_sounds(page)

    def test_desktop_mobile_login_pve_and_session_recovery(self):
        with tempfile.TemporaryDirectory(prefix="nfight-browser-") as directory:
            db_path = Path(directory) / "fighters.db"
            repo = FighterRepository(db_path)
            auth = WebAuthRepository(db_path)
            for user_id, prefix in [("10000011", "Desktop"), ("10000012", "Mobile")]:
                for index in range(1, 4):
                    repo.create_fighter_for_user(user_id, f"{prefix} hero {index}")
            avatar_dir = db_path.parent / "avatars"
            avatar_dir.mkdir()
            avatar_name = sha256(b"mobile hero 3").hexdigest()[:24] + ".img"
            avatar_path = avatar_dir / avatar_name
            Image.new("RGB", (16, 16), "red").save(avatar_path, format="PNG")
            repo.set_fighter_avatar_path(
                "10000012",
                "Mobile hero 3",
                "/AstrBot/data/name_fight_data/avatars/" + avatar_name,
            )
            with repo._connect() as connection:
                connection.execute(
                    "UPDATE fighters SET hp = 900, atk = 180, def = 150, spd = 120, crt = 50, eva = 45"
                )
            sock = socket.socket()
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
            sock.close()
            origin = f"http://127.0.0.1:{port}"
            env = {
                **os.environ,
                "NFIGHT_DB_PATH": str(db_path),
                "NFIGHT_PUBLIC_ORIGIN": origin,
                "NFIGHT_WEB_PORT": str(port),
            }
            with (Path(directory) / "server.log").open("w") as log:
                server = subprocess.Popen(
                    web_test_command(),
                    cwd=ROOT / "web/backend",
                    env=env,
                    stdout=log,
                    stderr=log,
                )
                try:
                    opener = build_opener(ProxyHandler({}))
                    deadline = time.monotonic() + 15
                    while time.monotonic() < deadline:
                        try:
                            with opener.open(origin + "/api/health", timeout=1):
                                break
                        except OSError:
                            time.sleep(0.1)
                    else:
                        self.fail("Disposable browser server did not start")
                    candidates = sorted(
                        (Path.home() / ".cache/ms-playwright").glob(
                            "chromium-*/chrome-linux*/chrome"
                        )
                    )
                    executable = os.environ.get("NFIGHT_TEST_BROWSER_EXECUTABLE") or (
                        str(candidates[-1]) if candidates else None
                    )
                    with sync_playwright() as playwright:
                        browser = playwright.chromium.launch(
                            executable_path=executable,
                            headless=True,
                            args=["--no-sandbox"],
                        )
                        try:
                            for user_id, prefix, viewport in [
                                (
                                    "10000011",
                                    "Desktop",
                                    {"width": 1440, "height": 1000},
                                ),
                                ("10000012", "Mobile", {"width": 390, "height": 844}),
                            ]:
                                context = browser.new_context(
                                    viewport=viewport,
                                    is_mobile=prefix == "Mobile",
                                    has_touch=prefix == "Mobile",
                                )
                                page = context.new_page()
                                errors = []
                                challenge_creations = []
                                page.on(
                                    "request",
                                    lambda request: (
                                        challenge_creations.append(request.url)
                                        if request.url.endswith("/api/auth/challenge")
                                        else None
                                    ),
                                )
                                page.on(
                                    "pageerror", lambda error: errors.append(str(error))
                                )
                                with page.expect_response(
                                    "**/api/auth/challenge"
                                ) as response:
                                    page.goto(origin)
                                challenge = response.value.json()
                                page.get_by_role(
                                    "heading", name="用你的 QQ 角色进入江湖"
                                ).wait_for()
                                screenshot_dir = os.environ.get(
                                    "NFIGHT_TEST_SCREENSHOT_DIR"
                                )
                                if screenshot_dir:
                                    Path(screenshot_dir).mkdir(
                                        parents=True, exist_ok=True
                                    )
                                    page.screenshot(
                                        path=str(
                                            Path(screenshot_dir)
                                            / (prefix.lower() + "-login.png")
                                        ),
                                        full_page=True,
                                    )
                                self.assertFalse(
                                    page.evaluate(
                                        "document.documentElement.scrollWidth > window.innerWidth"
                                    )
                                )
                                if prefix == "Mobile":
                                    # A pending code survives a page reload before group verification.
                                    with page.expect_response(
                                        "**/api/auth/challenge/exchange"
                                    ):
                                        page.reload()
                                    page.get_by_label("QQ 群验证指令").wait_for()
                                    self.assertEqual(
                                        page.get_by_label("QQ 群验证指令").inner_text(),
                                        challenge["command"],
                                    )
                                    self.assertEqual(len(challenge_creations), 1)
                                    # Simulate QQ destroying the old Web view while the player verifies.
                                    page.goto("about:blank")
                                auth.confirm(
                                    challenge["code"],
                                    WebIdentity(
                                        user_id,
                                        "20000011",
                                        prefix
                                        if prefix == "Desktop"
                                        else "Mobile玩家" * 8,
                                    ),
                                )
                                if prefix == "Mobile":
                                    page.goto(origin)
                                page.get_by_role(
                                    "button", name="退出登录", exact=True
                                ).wait_for(timeout=10000)
                                if prefix == "Mobile":
                                    self.assertEqual(len(challenge_creations), 1)
                                    page.wait_for_function(
                                        "Array.from(document.images).some(image => image.src.includes('/avatar') && image.complete && image.naturalWidth === 16)"
                                    )
                                    previous_time = avatar_path.stat().st_mtime_ns
                                    Image.new("RGB", (20, 20), "blue").save(
                                        avatar_path, format="PNG"
                                    )
                                    os.utime(
                                        avatar_path,
                                        ns=(
                                            previous_time + 1_000_000,
                                            previous_time + 1_000_000,
                                        ),
                                    )
                                    page.get_by_role(
                                        "button", name="刷新存档", exact=True
                                    ).click()
                                    page.wait_for_function(
                                        "Array.from(document.images).some(image => image.src.includes('/avatar') && image.complete && image.naturalWidth === 20)"
                                    )
                                self.assertIn(
                                    prefix + " hero 3",
                                    page.locator("body").inner_text(),
                                )
                                self.assertNotIn(
                                    ("Mobile" if prefix == "Desktop" else "Desktop")
                                    + " hero 1",
                                    page.locator("body").inner_text(),
                                )
                                self.check_ink_views(page, prefix, screenshot_dir)
                                page.get_by_role(
                                    "button", name="江湖历练", exact=True
                                ).click()
                                page.locator(".pve-roster button").first.wait_for()
                                if screenshot_dir:
                                    page.screenshot(
                                        path=str(Path(screenshot_dir) / (prefix.lower() + "-chapter.png")),
                                        animations="disabled", scale="css",
                                    )
                                self.assertFalse(
                                    page.evaluate(
                                        "document.documentElement.scrollWidth > window.innerWidth"
                                    )
                                )
                                self.assertTrue(
                                    page.locator(".account-label").evaluate(
                                        "node => node.scrollWidth <= node.clientWidth + 1"
                                    )
                                )
                                if screenshot_dir:
                                    page.screenshot(
                                        path=str(
                                            Path(screenshot_dir)
                                            / (prefix.lower() + "-pve.png")
                                        ),
                                        full_page=True,
                                    )
                                for index in range(3):
                                    page.locator(".pve-roster button").nth(
                                        index
                                    ).click()
                                with page.expect_response(
                                    "**/api/pve/stages/1-1/challenge"
                                ) as result:
                                    page.locator(".pve-challenge").click()
                                self.assertTrue(result.value.json()["victory"])
                                self.assertEqual(
                                    repo.get_pve_profile(user_id)["energy"], 90
                                )
                                page.reload()
                                page.get_by_role(
                                    "button", name="退出登录", exact=True
                                ).wait_for()
                                repo.grant_points(user_id, 7)
                                page.get_by_role(
                                    "button", name="刷新存档", exact=True
                                ).click()
                                page.wait_for_function(
                                    "expected => document.body.innerText.includes('积分 ' + expected)",
                                    arg=repo.get_user_points(user_id),
                                )
                                # Resume an interactive chapter after a full page reload.
                                if prefix == "Desktop":
                                    with repo._connect() as connection:
                                        connection.execute(
                                            "INSERT INTO pve_stage_progress VALUES (?, '2-6', 1, 1, 1, 1)",
                                            (user_id,),
                                        )
                                    pending = page.evaluate("""async () => {
                                        const response = await fetch('/api/pve/stages/3-1/challenge', {
                                            method: 'POST', headers: {'Content-Type': 'application/json'},
                                            body: JSON.stringify({tacticId: '3-1-rush'})
                                        });
                                        return response.json();
                                    }""")
                                    self.assertEqual(pending["status"], "pending")
                                    page.reload()
                                    with page.expect_response(
                                        "**/api/pve/attempt"
                                    ) as resumed:
                                        page.get_by_role(
                                            "button", name="江湖历练", exact=True
                                        ).click()
                                    self.assertEqual(
                                        resumed.value.json()["attemptId"],
                                        pending["attemptId"],
                                    )
                                page.get_by_role(
                                    "button", name="退出登录", exact=True
                                ).click()
                                page.get_by_role(
                                    "heading", name="用你的 QQ 角色进入江湖"
                                ).wait_for()
                                self.assertEqual(errors, [])
                                context.close()
                        finally:
                            browser.close()
                finally:
                    server.terminate()
                    server.wait(timeout=10)
