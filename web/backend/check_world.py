"""Linux smoke test. Uses throwaway data, never the configured server or live QQ."""
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from fastapi.testclient import TestClient

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root))


def verify():
    with tempfile.TemporaryDirectory() as directory:
        origin = "https://realm.example"
        path = Path(directory)
        os.environ.update(NFIGHT_PUBLIC_ORIGIN=origin, NFIGHT_DB_PATH=str(path / "fighters.db"),
                          NFIGHT_WORLD_DIR=directory, NFIGHT_WORLD_SOCKET=str(path / "realm.sock"))
        from web.backend import app
        from bot_saves import BotSaves
        from web_auth import WebIdentity

        process = subprocess.Popen(["node", "server/production.mjs"], cwd=root / "web/frontend")
        try:
            for _ in range(100):
                if (path / "realm.sock").exists():
                    break
                time.sleep(0.1)
            with TestClient(app.app, base_url=origin, headers={"Origin": origin}) as client:
                def post(route, **body):
                    response = client.post("/api/v1/" + route, json=body)
                    assert response.status_code == 200, response.text[:120]
                    return response.json()

                assert "world-assets" in client.get("/").text
                asset = next((root / "web/frontend/dist-web/world-assets").glob("index-*.js"))
                assert "immutable" in client.get("/world-assets/" + asset.name).headers["cache-control"]
                assert "immutable" not in client.get("/").headers.get("cache-control", "")
                assert client.post("/api/v1/share", json={}).status_code == 401
                assert "/assets/main-" in client.get("/qq/").text
                assert client.get("/?view=boss").url.path == "/qq/"
                assert post("session") == {"account": None}
                assert client.post("/api/v1/qq", json={}, headers={"X-World-Identity": "fake"}).status_code == 401
                assert client.post("/api/v1/command", json={}).status_code == 401
                guest = client.post("/api/v1/guest", json={})
                assert guest.status_code == 200
                cookie = guest.headers["set-cookie"]
                assert all(flag in cookie for flag in ["__Host-nf_world=", "Secure", "HttpOnly", "SameSite=Strict"])
                account = guest.json()["id"]
                assert post("share") == {"ok": True}
                assert post("session")["account"]["id"] == account
                code = client.post("/api/auth/challenge").json()["code"]
                app.auth.confirm(code, WebIdentity("10000001", "20000001", "测试侠客"))
                assert client.post("/api/auth/challenge/exchange").json()["status"] == "authenticated"
                assert post("qq", confirm=account)["id"] == account
                assert post("session")["account"]["linked"] == ["qq"]
                assert post("command", account=account, rev=0, command=["sign"])["save"]["coins"] == 50
                bot = BotSaves(app.repo.db_path)
                assert client.post("/api/v1/bot-saves", json={"subject": "10000001", "action": "status"}).status_code == 404
                assert bot._request("10000001", "status")["coins"] == 50
                assert bot._request("10000001", "backup")["ok"]
                current = post("session")
                assert current["account"]["botActive"]
                assert post("save-list", account=account, rev=current["rev"])["history"][0]["coins"] == 50
                post("logout", account=account)
                assert post("session")["account"] is None
                assert post("qq")["id"] == account
                assert post("session")["save"]["coins"] == 50
                print("HTTPS gateway, private socket, QQ identity, rotation and save passed")
        finally:
            process.terminate()
            process.wait(timeout=10)


if __name__ == "__main__":
    verify()
