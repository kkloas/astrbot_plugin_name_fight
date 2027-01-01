"""Regression cases for inventory and summon previews."""
import sqlite3
import tempfile
import unittest
from pathlib import Path

from database import FighterRepository


class ProgressionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_failed_progression_write_preserves_inventory_and_loadout(self):
        cases = [
            ("star_exp_pill_s", 2.0, "feed_fighter_star_exp", ("star_exp_pill_s", 2)),
            ("breakthrough_pill", 5.0, "breakthrough_fighter", ()),
            ("martial_token_basic", 2.0, "reroll_martial_random", ("martial_token_basic",)),
            ("martial_token_type", 2.0, "reroll_loadout_random", ("neigong", "martial_token_type")),
        ]
        for item, stars, method, args in cases:
            with self.subTest(item=item):
                repo = FighterRepository(self.root / (item + ".db"))
                fighter = repo.create_fighter_for_user("p", "hero", forced_base_star=stars)
                with repo._connect() as db:
                    db.execute("INSERT INTO user_items(user_id,item_id,quantity) VALUES (?, ?, ?)", ("p", item, 2))
                    # Abort the actual SQL update after the inventory write.
                    db.execute("""CREATE TRIGGER fail_update BEFORE UPDATE ON fighters
                                  BEGIN SELECT RAISE(ABORT, 'progression failure'); END""")
                before = repo.get_user_items("p")
                with self.assertRaisesRegex(sqlite3.IntegrityError, "progression failure"):
                    getattr(repo, method)("p", "hero", *args)
                reopened = FighterRepository(repo.db_path)
                self.assertEqual(reopened.get_user_items("p"), before)
                self.assertEqual(reopened.get_user_fighter_by_name("p", "hero"), fighter)
                with reopened._connect() as db:
                    db.execute("DROP TRIGGER fail_update")
                getattr(reopened, method)("p", "hero", *args)
                left = sum(entry["quantity"] for entry in reopened.get_user_items("p"))
                self.assertEqual(left, 0 if item == "star_exp_pill_s" else 1)
                self.assertNotEqual(reopened.get_user_fighter_by_name("p", "hero"), fighter)

    def test_occupied_preview_can_be_renamed_without_reroll(self):
        repo = FighterRepository(self.root / "preview.db")
        with repo._connect() as db:
            db.execute("INSERT INTO user_items(user_id,item_id,quantity) VALUES (?, ?, ?)", ("p", "special_summon_token", 1))
        preview = repo.create_web_summon_preview("p", "first")
        with self.assertRaises(ValueError):
            repo.create_web_summon_preview("p", "second")
        repo.create_fighter_for_user("other", "first")
        with self.assertRaises(ValueError):
            repo.commit_web_summon_preview("p", preview_id=preview["preview_id"])
        reopened = FighterRepository(repo.db_path)
        with self.assertRaises(ValueError):
            reopened.create_web_summon_preview("p", "first")
        original = reopened.get_web_summon_preview("p")
        self.assertEqual(original["stats"], preview["stats"])
        renamed = reopened.create_web_summon_preview("p", "second", preview_id=original["preview_id"])
        self.assertNotEqual(renamed["preview_id"], original["preview_id"])
        self.assertEqual(renamed, {**original, "name": "second", "preview_id": renamed["preview_id"]})
        with self.assertRaisesRegex(ValueError, "预览已变化"):
            reopened.commit_web_summon_preview("p", preview_id=original["preview_id"])
        self.assertEqual(reopened.get_user_items("p")[0]["quantity"], 1)
        _, bound = reopened.commit_web_summon_preview("p", preview_id=renamed["preview_id"])
        self.assertEqual(bound["name"], "second")
        self.assertEqual(bound["stats"], preview["stats"])
        self.assertEqual(reopened.get_user_items("p"), [])
        self.assertIsNone(reopened.get_web_summon_preview("p"))
