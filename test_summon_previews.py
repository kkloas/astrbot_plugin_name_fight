"""QQ paid previews and Web previews share one bag of summon tokens."""

import json
import sqlite3
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from database import FighterRepository, MAX_FIGHTERS_PER_USER
from test_group_commands import Commands, event


class SummonPreviewTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.bot = Commands()
        self.bot.repo = self.repo = FighterRepository(Path(tmp.name) / "fighters.db")
        self.bot.pending_creations = {}
        self.bot._require_user_id = AsyncMock(side_effect=lambda message: message.user)
        self.bot._send_fighter_summary_safe = AsyncMock()
        for i in range(MAX_FIGHTERS_PER_USER):
            self.repo.create_fighter_for_user("A", f"F{i}")
        self.give_token()

    def give_token(self, user="A"):
        with self.repo._connect() as db:
            self.repo._change_item_quantity(db, user, "special_summon_token", 1)

    def tokens(self, user="A"):
        return sum(i["quantity"] for i in self.repo.get_user_items(user) if i["item_id"] == "special_summon_token")

    async def test_direct_summon_charges_and_binds_together(self):
        self.give_token("B")
        await self.bot.special_summon_command(event("B", "/specialsummon F1"))
        self.assertEqual(self.tokens("B"), 1)
        await self.bot.special_summon_command(event("B", "/specialsummon New"))
        self.assertNotIn("B", self.bot.pending_creations)
        self.assertEqual(self.repo.get_user_fighter_by_name("B", "New")["slot_index"], 1)
        self.assertEqual(self.tokens("B"), 0)

    async def test_stale_qq_confirmation_redisplays_current_roster_without_losing_candidate(self):
        self.give_token()
        web = self.repo.create_web_summon_preview("A", "Web")
        target = self.repo.get_fighter_by_name("F0")
        await self.bot.special_summon_command(event("A", "/specialsummon QQ"))
        original = self.bot.pending_creations["A"]["fighter"]
        self.repo.commit_web_summon_preview(
            "A", 1, preview_id=web["preview_id"], expected_fighter_id=target["id"],
        )
        stale = event("A", "/choose 1")
        await self.bot.choose_command(stale)
        self.assertIn("已变化", stale.send.await_args.args[0])
        self.assertIn("Web", stale.send.await_args.args[0])
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "Web")["slot_index"], 1)
        self.assertEqual(self.bot.pending_creations["A"]["fighter"], original)
        self.assertIsNone(self.repo.get_fighter_by_name("QQ"))
        await self.bot.choose_command(event("A", "/choose 2"))
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "QQ")["slot_index"], 2)
        self.assertEqual(self.tokens(), 0)

    async def test_ordinary_qq_replacement_rejects_reused_name_and_stale_slot(self):
        original = self.repo.get_fighter_by_name("F0")["id"]
        await self.bot.create_command(event("A", "/create Next"))
        self.repo.replace_fighter_for_user("A", 1, "Temp")
        _, newer = self.repo.replace_fighter_for_user("A", 1, "F0")
        self.assertNotEqual(original, newer["id"])
        await self.bot.choose_command(event("A", "/choose ²"))
        await self.bot.choose_command(event("A", "/choose 1"))
        self.assertEqual(self.repo.get_fighter_by_name("F0")["id"], newer["id"])
        self.assertIsNone(self.repo.get_fighter_by_name("Next"))
        await self.bot.choose_command(event("A", "/choose 1"))
        self.assertEqual(self.repo.get_fighter_by_name("Next")["name"], "Next")

    async def test_stale_web_target_cannot_remove_qq_replacement(self):
        self.give_token()
        web = self.repo.create_web_summon_preview("A", "Web")
        target = self.repo.get_fighter_by_name("F0")
        await self.bot.special_summon_command(event("A", "/specialsummon QQ"))
        await self.bot.choose_command(event("A", "/choose 1"))
        for stale_id in (None, target["id"]):
            with self.assertRaisesRegex(ValueError, "已变化"):
                self.repo.commit_web_summon_preview(
                    "A", 1, preview_id=web["preview_id"], expected_fighter_id=stale_id,
                )
        self.assertEqual(self.tokens(), 1)
        self.assertEqual(self.repo.get_web_summon_preview("A"), web)
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "QQ")["slot_index"], 1)

    async def test_stale_web_tab_cannot_commit_or_rename_a_new_candidate(self):
        self.give_token()
        first = self.repo.create_web_summon_preview("A", "First")
        target = self.repo.get_fighter_by_name("F0")
        self.repo.commit_web_summon_preview(
            "A", 2, preview_id=first["preview_id"], expected_fighter_id=self.repo.get_fighter_by_name("F1")["id"],
        )
        with self.assertRaisesRegex(ValueError, "预览已变化"):
            self.repo.create_web_summon_preview("A", "Other", preview_id=first["preview_id"])
        second = self.repo.create_web_summon_preview("A", "Second")
        with self.assertRaisesRegex(ValueError, "预览已变化"):
            self.repo.commit_web_summon_preview(
                "A", 1, preview_id=first["preview_id"], expected_fighter_id=target["id"],
            )
        self.repo.create_fighter_for_user("B", "Second")
        with self.assertRaisesRegex(ValueError, "预览已变化"):
            self.repo.create_web_summon_preview("A", "Other", preview_id=first["preview_id"])
        self.assertEqual(self.repo.get_web_summon_preview("A"), second)
        self.assertEqual(self.repo.get_fighter_by_name("F0")["id"], target["id"])
        self.assertEqual(self.tokens(), 1)

    async def test_legacy_web_preview_has_a_stable_version_across_restart(self):
        old = self.repo.create_web_summon_preview("A", "Legacy")
        old.pop("preview_id")
        with self.repo._connect() as db:
            db.execute("UPDATE web_summon_previews SET fighter_json = ?", (json.dumps(old),))
        preview = self.repo.get_web_summon_preview("A")
        reopened = FighterRepository(self.repo.db_path)
        self.assertEqual(preview, reopened.get_web_summon_preview("A"))
        _, bound = reopened.commit_web_summon_preview(
            "A", 1, preview_id=preview["preview_id"], expected_fighter_id=self.repo.get_fighter_by_name("F0")["id"],
        )
        self.assertEqual(bound["stats"], old["stats"])
        self.assertEqual(self.tokens(), 0)

    async def test_direct_summon_binding_failure_keeps_token_and_frees_name(self):
        self.give_token("B")
        with self.repo._connect() as db:
            db.execute("""CREATE TRIGGER fail_bind BEFORE INSERT ON user_fighters
                          BEGIN SELECT RAISE(ABORT, 'test binding failure'); END""")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "test binding failure"):
            await self.bot.special_summon_command(event("B", "/specialsummon New"))
        self.assertEqual(self.tokens("B"), 1)
        self.assertIsNone(self.repo.get_fighter_by_name("New"))
        self.assertNotIn("B", self.bot.pending_creations)

    async def test_rename_paid_preview_on_name_conflict_keeps_roll_and_refreshes_deadline(self):
        await self.bot.special_summon_command(event("A", "/specialsummon Luo"))
        pending = self.bot.pending_creations["A"]
        initial = pending["fighter"].copy()
        self.assertEqual(self.tokens(), 0)
        self.repo.create_fighter_for_user("B", "Luo")
        pending["expires_at"] = time.monotonic() + 5
        conflict = event("A", "/choose 1")
        await self.bot.choose_command(conflict)
        self.assertIn("/特殊召唤令", conflict.send.await_args.args[0])
        self.assertGreater(pending["expires_at"] - time.monotonic(), 45)
        with patch.object(self.repo, "special_summon_preview_fighter", side_effect=AssertionError("reroll")):
            await self.bot.special_summon_command(event("A", "/特殊召唤令 F1"))
            self.assertEqual(pending["fighter"], initial)
            await self.bot.special_summon_command(event("A", "/特殊召唤令 Qi"))
        self.assertEqual(pending["fighter"], dict(initial, name="Qi"))
        await self.bot.choose_command(event("A", "/choose 1"))
        self.assertNotIn("A", self.bot.pending_creations)
        bound = self.repo.get_user_fighter_by_name("A", "Qi")
        for field in ("raw_stats", "martial_art_id", "neigong_id", "qinggong_id", "base_star_rating"):
            self.assertEqual(bound[field], initial[field])
        self.assertEqual(self.repo.get_user_fighter_by_name("B", "Luo")["name"], "Luo")
        self.assertEqual(self.tokens(), 0)

    async def test_qq_respects_final_token_reserved_for_web(self):
        web = self.repo.create_web_summon_preview("A", "Web")
        blocked = event("A", "/specialsummon Other")
        await self.bot.special_summon_command(blocked)
        blocked.send.assert_awaited_once()
        self.assertIn("预留", blocked.send.await_args.args[0])
        self.assertNotIn("A", self.bot.pending_creations)
        self.assertEqual(self.tokens(), 1)
        self.assertEqual(self.repo.get_web_summon_preview("A"), web)
        _, bound = self.repo.commit_web_summon_preview(
            "A", 1, preview_id=web["preview_id"], expected_fighter_id=self.repo.get_fighter_by_name("F0")["id"],
        )
        self.assertEqual(bound["name"], "Web")
        self.assertEqual(self.tokens(), 0)

    async def test_surplus_token_is_still_available_to_qq(self):
        self.give_token()
        web = self.repo.create_web_summon_preview("A", "Web")
        target = self.repo.get_fighter_by_name("F1")
        await self.bot.special_summon_command(event("A", "/specialsummon Other"))
        self.assertEqual(self.tokens(), 1)
        await self.bot.choose_command(event("A", "/choose 1"))
        self.repo.commit_web_summon_preview("A", 2, preview_id=web["preview_id"], expected_fighter_id=target["id"])
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "Other")["slot_index"], 1)
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "Web")["slot_index"], 2)
        self.assertEqual(self.tokens(), 0)
