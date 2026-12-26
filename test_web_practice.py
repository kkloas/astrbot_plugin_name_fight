"""Verify administrator practice authorization and isolated battle behavior."""

import os
import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "web" / "backend"))
sys.path.insert(0, str(ROOT / "web" / ".python-packages"))

from fastapi import HTTPException
from database import FighterRepository
from web_auth import WebIdentity

with tempfile.TemporaryDirectory() as import_directory:
    import_path = Path(import_directory) / "import.db"
    sqlite3.connect(import_path).close()
    with patch.dict(os.environ, {"NFIGHT_DB_PATH": str(import_path)}):
        import app as web_app


class PracticeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "practice.db"
        sqlite3.connect(self.path).close()
        self.repo_patch = patch.object(web_app, "repo", FighterRepository(self.path))
        self.repo_patch.start()
        self.env_patch = patch.dict(os.environ, {"NFIGHT_WEB_ADMIN_IDS": "10000001, 10000002"})
        self.env_patch.start()
        self.identity = WebIdentity("10000001", "20000001", "Admin")

    def tearDown(self):
        self.env_patch.stop()
        self.repo_patch.stop()
        self.temp.cleanup()

    def test_admin_whitelist_fails_closed(self):
        self.assertEqual(web_app.require_web_admin(self.identity), self.identity)
        with self.assertRaises(HTTPException) as result:
            web_app.require_web_admin(WebIdentity("10000003", "20000001", "Player"))
        self.assertEqual(result.exception.status_code, 403)
        with patch.dict(os.environ, {"NFIGHT_WEB_ADMIN_IDS": ""}):
            self.assertFalse(web_app.is_web_admin(self.identity))

    def test_practice_routes_require_admin(self):
        paths = {"/api/battles/showcase", "/api/admin/practice/config",
                 "/api/admin/practice/random", "/api/admin/practice/battle"}
        routes = [route for route in web_app.app.routes if getattr(route, "path", None) in paths]
        self.assertEqual({route.path for route in routes}, paths)
        for route in routes:
            self.assertIn(web_app.require_web_admin, [dependency.call for dependency in route.dependant.dependencies])

    def test_jiuyin_and_peach_blossom_loadouts(self):
        catalog = web_app.practice_config(self.identity)
        categories = ("martialArts", "neigong", "qinggong")
        sets = [
            ("claw_jiuyin", "jiuyin_zhenjing", "luoxuan_jiuying"),
            ("flute_yuxiao", "bihai_xinjing", "qimen_bagua_bu"),
        ]
        fighters = []
        for art, inner, step in sets:
            for key, skill in zip(categories, (art, inner, step)):
                self.assertIn(skill, {entry["id"] for entry in catalog[key]})
            fighters.append(web_app.PracticeFighter(
                name=art, martialArtId=art, neigongId=inner, qinggongId=step,
                stats={"hp": 800, "atk": 100, "def": 60, "spd": 60, "crt": 0, "eva": 0},
            ))
        result = web_app.practice_battle(web_app.PracticeBattle(
            attacker=fighters[0], defender=fighters[1]), self.identity)
        for side, expected in zip(("attacker", "defender"), sets):
            fighter = result[side]
            self.assertEqual(tuple(fighter[k]["id"] for k in ("martialArt", "neigong", "qinggong")), expected)
            self.assertEqual(len(fighter["martialArt"]["moves"]), 8)
        self.assertTrue(any(e.get("effect") == "battle_start_first_strike" and
                            e["sourceSkill"]["id"] == "luoxuan_jiuying" for e in result["events"]))

    def test_mizong_and_original_schools(self):
        def make(art):
            return web_app.PracticeFighter(
                name=art, martialArtId=art, neigongId="longxiang_banruo", qinggongId="jialuoluo_shenfa",
                stats={"hp": 850, "atk": 100, "def": 60, "spd": 55, "crt": 5, "eva": 10},
            )

        for art in ("fist_zuixian", "umbrella_yanyu", "hammer_duanyue"):
            result = web_app.practice_battle(web_app.PracticeBattle(
                attacker=make(art), defender=make("wheel_wulun")), self.identity)
            for side, expected in (("attacker", art), ("defender", "wheel_wulun")):
                self.assertEqual(result[side]["martialArt"]["id"], expected)
                self.assertEqual(len(result[side]["martialArt"]["moves"]), 8)
                self.assertEqual(result[side]["qinggong"]["id"], "jialuoluo_shenfa")
            self.assertTrue(any(e.get("status") == "stacking_offense" for e in result["events"]))

    def test_random_and_battle_preserve_database_and_requested_stats(self):
        with closing(sqlite3.connect(self.path)) as connection:
            before = list(connection.iterdump())
        fighters = [web_app.practice_random(self.identity) for _ in range(2)]
        def make(fighter, name):
            stats = dict(fighter["stats"], atk=123, spd=52.5)
            return web_app.PracticeFighter(name=name, stats=stats,
                martialArtId=fighter["martialArt"]["id"], neigongId=fighter["neigong"]["id"],
                qinggongId=fighter["qinggong"]["id"])
        result = web_app.practice_battle(web_app.PracticeBattle(
            attacker=make(fighters[0], "Test A"), defender=make(fighters[1], "Test B")), self.identity)
        self.assertEqual(result["attacker"]["stats"]["atk"], 123)
        self.assertEqual(result["attacker"]["stats"]["spd"], 52.5)
        self.assertTrue(result["events"])
        with closing(sqlite3.connect(self.path)) as connection:
            self.assertEqual(before, list(connection.iterdump()))


if __name__ == "__main__":
    unittest.main()
