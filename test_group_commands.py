"""Exercise the actual group commands against a temporary database without AstrBot."""

from __future__ import annotations

import ast
import asyncio
import logging
import re
import sqlite3
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

from database import FighterRepository, MAX_FIGHTERS_PER_USER, StalePreviewError, TEAM3_TEAM_SIZE
from text_resources import feed_result_message, loadout_reroll_message, martial_reroll_message
from text_resources import join_lines, martial_choice_message, pending_replace_message


def load_commands():
    tree = ast.parse(Path(__file__).with_name("main.py").read_text(encoding="utf-8-sig"))
    cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "Main")
    cls.bases, cls.keywords, cls.decorator_list = [], [], []
    methods = {
        "_consume_pending_creation", "_has_paid_candidate", "special_summon_command",
        "create_command", "choose_command", "feed_command",
        "sect_token_command", "reroll_command", "_consume_pending_martial_choice",
        "_start_martial_choice", "reroll3_command", "reroll_neigong3_command",
        "reroll_qinggong3_command", "choice_scroll_command", "pick_command",
        "_send_text_safe",
    }
    cls.body = [n for n in cls.body if getattr(n, "name", "") in methods]
    for method in cls.body:
        method.decorator_list = [d for d in method.decorator_list if isinstance(d, ast.Name) and d.id == "staticmethod"]
    ns = dict(globals(), CHALLENGE_TIMEOUT=120, PENDING_CREATE_TIMEOUT=60, MARTIAL_CHOICE_TIMEOUT=120,
              BattleDeliveryState=SimpleNamespace(FAILED="failed", UNKNOWN="unknown"),
              extract_user_label=lambda event: event.user, logger=logging.getLogger(__name__))
    exec(compile(ast.Module(body=[cls], type_ignores=[]), "main.py", "exec"), ns)
    return ns["Main"]


Commands = load_commands()


def event(user, text=""):
    return SimpleNamespace(user=user, message_str=text, send=AsyncMock(), plain_result=str, stop_event=Mock())


class GroupCommandTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        bot = self.bot = Commands()
        repo = self.repo = bot.repo = FighterRepository(Path(tmp.name) / "fighters.db")
        for user in ("A", "B"):
            for suffix in ("2", "3", ""):
                repo.create_fighter_for_user(user, user + suffix)
        bot._require_user_id = AsyncMock(side_effect=lambda message: message.user)
        bot._require_group_id = AsyncMock(return_value="g")
        bot.pending_creations = {}
        bot.pending_martial_choices = {}
        bot._send_fighter_summary_safe = AsyncMock()

    def give_scrolls(self, count):
        with self.repo._connect() as db:
            db.execute("INSERT INTO user_items(user_id,item_id,quantity) VALUES('A','martial_token_choice',?)", (count,))

    async def test_all_scroll_commands_keep_current_options_and_charge_only_once(self):
        self.give_scrolls(2)
        bot = self.bot
        await bot.reroll3_command(event("A", "/reroll3 A"))
        pending = bot.pending_martial_choices["A"]
        expiry = pending["expires_at"]
        for cmd, text in (
            (bot.reroll3_command, "/天机残卷 轻功 A2"),
            (bot.reroll_neigong3_command, "/rerollneigong3 A3"),
            (bot.reroll_qinggong3_command, "/高级洗轻功 A"),
            (bot.choice_scroll_command, "/天机残卷自选 武功 A"),
        ):
            reply = event("A", text)
            await cmd(reply)
            self.assertIs(bot.pending_martial_choices["A"], pending)
            self.assertEqual(pending["expires_at"], expiry)
            self.assertIn(pending["options"][0]["name"], reply.send.await_args.args[0])
        self.assertEqual(self.repo.get_user_items("A")[0]["quantity"], 1)
        await bot.pick_command(event("A", "/pick 1"))
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "A")["martial_art_id"], pending["options"][0]["id"])
        self.assertNotIn("A", bot.pending_martial_choices)
        await bot.reroll_neigong3_command(event("A", "/高级洗内功 A3"))
        self.assertEqual(bot.pending_martial_choices["A"]["category"], "neigong")
        self.assertEqual(self.repo.get_user_items("A"), [])

    async def test_reused_name_does_not_inherit_scroll_even_with_same_loadout(self):
        self.give_scrolls(2)
        await self.bot.choice_scroll_command(event("A", "/天机残卷自选 轻功 A"))
        old = self.repo.get_user_fighter_by_name("A", "A")
        self.repo.replace_fighter_for_user("A", 3, "Z")
        self.repo.replace_fighter_for_user("A", 3, "A")
        self.repo.apply_loadout_choice("A", "A", "qinggong", old["qinggong_id"])
        new = self.repo.get_user_fighter_by_name("A", "A")
        self.assertNotEqual(old["id"], new["id"])
        reply = event("A", "/pick 2")
        await self.bot.pick_command(reply)
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "A"), new)
        self.assertIn("失效", reply.send.await_args.args[0])
        self.assertNotIn("A", self.bot.pending_martial_choices)
        self.assertEqual(self.repo.get_user_items("A")[0]["quantity"], 1)

    async def test_replacing_fighter_also_clears_legacy_web_choice(self):
        self.give_scrolls(1)
        pending = self.repo.create_web_loadout_choice("A", "A", "neigong")
        self.repo.replace_fighter_for_user("A", 1, "Z")
        self.assertEqual(self.repo.get_web_loadout_choice("A"), pending)
        with self.repo._connect() as db:
            db.execute("""CREATE TRIGGER reject_insert BEFORE INSERT ON fighters
                          WHEN NEW.name='Fail' BEGIN SELECT RAISE(ABORT, 'insert failed'); END""")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "insert failed"):
            self.repo.replace_fighter_for_user("A", 3, "Fail")
        self.assertEqual(self.repo.get_web_loadout_choice("A"), pending)
        self.repo.replace_fighter_for_user("A", 3, "A2")
        self.assertIsNone(self.repo.get_web_loadout_choice("A"))

    async def test_stale_skill_cannot_overwrite_subsequent_change(self):
        self.give_scrolls(1)
        await self.bot.reroll_neigong3_command(event("A", "/高级洗内功 A"))
        other = self.bot.pending_martial_choices["A"]["options"][1]["id"]
        self.repo.apply_loadout_choice("A", "A", "neigong", other)
        reply = event("A", "/pick 1")
        await self.bot.pick_command(reply)
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "A")["neigong_id"], other)
        self.assertIn("失效", reply.send.await_args.args[0])
        self.assertNotIn("A", self.bot.pending_martial_choices)

    async def test_invalid_pool_and_expired_scroll_do_not_block_new_selection(self):
        self.give_scrolls(2)
        with self.assertRaises(ValueError):
            self.repo.create_loadout_choice_options("A", "A", "unknown")
        self.assertEqual(self.repo.get_user_items("A")[0]["quantity"], 2)
        await self.bot.reroll3_command(event("A", "/reroll3 A3"))
        self.bot.pending_martial_choices["A"]["expires_at"] = time.monotonic() - 1
        await self.bot.reroll_qinggong3_command(event("A", "/高级洗轻功 A2"))
        pending = self.bot.pending_martial_choices["A"]
        self.assertEqual(pending["fighter_name"], "A2")
        self.assertEqual(self.repo.get_user_items("A"), [])
        for invalid in ("0", "²", "9" * 5000):
            await self.bot.pick_command(event("A", "/pick " + invalid))
            self.assertIs(self.bot.pending_martial_choices["A"], pending)
        await self.bot.pick_command(event("A", "/pick 2"))
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "A2")["qinggong_id"], pending["options"][1]["id"])

    async def test_paid_summon_survives_duplicate_and_create_until_chosen_once(self):
        for name in ("A4", "A5"):
            self.repo.create_fighter_for_user("A", name)
        with self.repo._connect() as db:
            db.execute("INSERT INTO user_items(user_id,item_id,quantity) VALUES('A','special_summon_token',1)")
        await self.bot.special_summon_command(event("A", "/specialsummon Luo"))
        await self.bot.special_summon_command(event("A", "/specialsummon Qi"))
        await self.bot.create_command(event("A", "/create Qi"))
        self.assertEqual(self.bot.pending_creations["A"]["fighter"]["name"], "Luo")
        await self.bot.choose_command(event("A", "/choose 1"))
        await self.bot.choose_command(event("A", "/choose 2"))
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "Luo")["slot_index"], 1)
        self.assertNotIn("A", self.bot.pending_creations)
        self.assertEqual(self.repo.get_user_items("A"), [])
