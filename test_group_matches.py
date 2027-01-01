"""Exercise the actual group commands against a temporary database without AstrBot."""

from __future__ import annotations

import ast
import asyncio
import logging
import re
import tempfile
import time
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from boss_resources import boss_settlement_message
from database import FighterRepository, TEAM3_TEAM_SIZE
from text_resources import battle_overview_line, join_lines
from world_boss import default_boss


def load_commands():
    tree = ast.parse(Path(__file__).with_name("main.py").read_text(encoding="utf-8-sig"))
    cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "Main")
    cls.bases, cls.keywords, cls.decorator_list = [], [], []
    methods = {
        "challenge_command", "accept_command", "team3_accept_command",
        "_invited_fighters", "_cleanup_expired_challenges", "_consume_pending_challenge",
        "_consume_pending_team3_challenge", "_challenge_key", "_get_ready_team3_fighters",
        "_start_team3_battle", "_start_battle", "_ranked_reward_message",
        "_send_text_safe", "boss_settle_command", "daily_settle_command",
        "_format_daily_settlement_lines", "team3_challenge_command", "_invited_teams",
        "_team3_ids", "_format_team3_names", "gift_command",
        "_bot_accept_team3", "namefight_bot_challenge3",
    }
    helpers = [n for n in tree.body if getattr(n, "name", "") in {"_safe_call", "extract_mentioned_user_id"}]
    cls.body = [n for n in cls.body if getattr(n, "name", "") in methods]
    for method in cls.body:
        method.decorator_list = [d for d in method.decorator_list if isinstance(d, ast.Name) and d.id == "staticmethod"]
    ns = dict(globals(), CHALLENGE_TIMEOUT=120, PENDING_CREATE_TIMEOUT=60, MARTIAL_CHOICE_TIMEOUT=120,
              BattleDeliveryState=SimpleNamespace(FAILED="failed", UNKNOWN="unknown"),
              extract_user_label=lambda event: event.user, logger=logging.getLogger(__name__))
    exec(compile(ast.Module(body=[*helpers, cls], type_ignores=[]), "main.py", "exec"), ns)
    return ns["Main"]


Commands = load_commands()


def event(user, text=""):
    return SimpleNamespace(user=user, message_str=text, send=AsyncMock(), plain_result=str, stop_event=Mock())


class GroupMatchTests(unittest.IsolatedAsyncioTestCase):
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
        bot._require_boss_admin = AsyncMock(return_value=True)
        bot._bot_game_identity = Mock(return_value=("bot", "g"))
        bot._battling_groups = set()
        bot.pending_creations, bot.pending_challenges, bot.pending_team3_challenges = {}, {}, {}
        bot.pending_martial_choices = {}
        bot.broadcast_delay = 0
        bot.engine = Mock()
        bot.engine.battle_with_events.return_value = {"logs": [], "winner": "A"}
        bot._battle_team3_with_result = Mock(return_value=(["report"], "attacker", []))
        bot._team3_full_report = Mock(return_value=[])
        bot._announce_replay = AsyncMock()
        bot._send_battle_animation_safe = AsyncMock(return_value="confirmed")
        bot._send_battle_sequence_safe = AsyncMock(return_value="confirmed")
        bot._send_fighter_summary_safe = AsyncMock()
        bot._remember_bot_battle = Mock()

    def mentioned(self, command, target="B", amount=""):
        class At:
            def __init__(self, qq):
                self.qq = qq

        class Plain:
            def __init__(self, text):
                self.text = text

        modules = {"astrbot.api.message_components": SimpleNamespace(At=At, Plain=Plain)}
        fake = patch.dict("sys.modules", modules)
        fake.start()
        self.addCleanup(fake.stop)
        parts = [At("bot"), Plain(" " + command + " ")]
        if target is not None:
            parts.append(At(target))
        parts.append(Plain(amount))
        msg = event("A", f"{command} {amount}")
        msg.get_messages = lambda: parts
        return msg

    async def test_wake_mention_is_not_a_payment_recipient(self):
        initial = self.repo.claim_daily_signin("A")["points"]
        for target in (None, "all", "A", "B"):
            await self.bot.gift_command(self.mentioned("/赠送", target, "10"))
        self.assertEqual(self.repo.get_user_points("bot"), 0)
        self.assertEqual(self.repo.get_user_points("all"), 0)
        self.assertEqual(self.repo.get_user_points("B"), 10)
        self.assertEqual(self.repo.get_user_points("A"), initial - 10)
        await self.bot.gift_command(self.mentioned("/gift", "bot", "5"))
        self.assertEqual(self.repo.get_user_points("bot"), 5)

    async def test_team3_invite_expires_on_either_sides_lineup_change(self):
        self.repo.create_fighter_for_user("A", "A4")
        for user, order in (("A", [4, 3, 2]), ("B", [2, 1, 3])):
            await self.bot.team3_challenge_command(self.mentioned("/排位挑战3"))
            self.assertIn("g:B", self.bot.pending_team3_challenges)
            self.repo.set_user_team3_order(user, order)
            reply = event("B")
            await self.bot.team3_accept_command(reply)
            self.assertIn("作废", reply.send.await_args.args[0])
            self.assertFalse(self.bot.pending_team3_challenges)
        self.bot._battle_team3_with_result.assert_not_called()
        self.assertFalse(self.repo.get_group_team3_leaderboard("g"))
        self.assertEqual([self.repo.get_user_points(u) for u in ("A", "B")], [0, 0])

    async def test_bot_issued_and_accepted_invites_also_check_lineups(self):
        for name in ("bot1", "bot2", "bot3"):
            self.repo.create_fighter_for_user("bot", name)
        await self.bot.namefight_bot_challenge3(event("A"), "B")
        self.repo.set_user_team3_order("bot", [3, 1, 2])
        reply = event("B")
        await self.bot.team3_accept_command(reply)
        self.assertIn("作废", reply.send.await_args.args[0])
        self.bot._battling_groups.add("g")
        await self.bot.team3_challenge_command(self.mentioned("/t3", "bot"))
        self.bot._battling_groups.clear()
        self.repo.set_user_team3_order("A", [3, 2, 1])
        self.assertIn("作废", await self.bot._bot_accept_team3(event("A"), "bot", "g"))
        self.assertFalse(self.bot.pending_team3_challenges)
        self.bot._battle_team3_with_result.assert_not_called()

    async def test_reused_name_invalidates_invitation_before_combat(self):
        await self.bot.challenge_command(event("A", "/c B"))
        self.repo.replace_fighter_for_user("A", 3, "Z")
        self.repo.create_fighter_for_user("C", "A")
        reply = event("B")
        await self.bot.accept_command(reply)
        self.assertIn("作废", reply.send.await_args.args[0])
        self.bot.engine.battle_with_events.assert_not_called()
        self.assertEqual(self.repo.get_group_leaderboard("g"), [])
        self.assertEqual(self.repo.get_user_points("A"), 0)

    async def test_busy_group_keeps_invites_and_delivery_retry_never_repeats_rewards(self):
        bot = self.bot
        await bot.challenge_command(event("A", "/c B"))
        await bot.team3_challenge_command(self.mentioned("/t3"))
        for accept, pending, points in (
            (bot.accept_command, bot.pending_challenges, (20, 8)),
            (bot.team3_accept_command, bot.pending_team3_challenges, (60, 24)),
        ):
            bot._battling_groups.add("g")
            await accept(event("B"))
            self.assertIn("g:B", pending)
            bot._battling_groups.clear()
            reply = event("B")
            reply.send.side_effect = [OSError("QQ offline"), None, None]
            with self.assertLogs(__name__, level="WARNING"):
                await accept(reply)
            self.assertNotIn("g:B", pending)
            attempts = [call.args[0] for call in reply.send.await_args_list]
            self.assertIn("积分变化", attempts[0])
            self.assertEqual(attempts[0], attempts[1])
            self.assertIn("积分奖励", attempts[2])
            self.assertEqual(tuple(self.repo.get_user_points(uid) for uid in ("A", "B")), points)
        for board in (self.repo.get_group_leaderboard, self.repo.get_group_team3_leaderboard):
            self.assertEqual([row["battles"] for row in board("g")], [1, 1])

    async def test_duplicate_manual_day_uses_daily_label(self):
        self.bot._settlement_now = datetime.now
        self.repo.record_group_battle("g", "A", "B", "A")
        await self.bot.daily_settle_command(event("A", "/daysettle 1v1 2026-10-1"))
        duplicate = event("A", "/daysettle 1v1 2026-10-01")
        await self.bot.daily_settle_command(duplicate)
        self.assertIn("【日榜结算】", duplicate.send.await_args.args[0])
        self.assertEqual(self.repo.get_user_points("A"), 90)

    async def test_recover_closed_boss_by_id_with_newer_boss_active(self):
        payload = default_boss(self.repo)
        first = self.repo.open_group_boss("g", *payload, "admin")["boss_id"]
        self.repo.record_group_boss_damage(first, "g", "A", "A", 1200)
        self.repo.close_group_boss("g", first)
        # Legacy databases can contain a newer active event and a missed settlement.
        with self.repo._connect() as db:
            db.execute("""INSERT INTO group_boss_activities
                (group_id, boss_name, phase1_payload, phase2_payload, phase2_max_hp, phase2_current_hp)
                SELECT group_id, boss_name, phase1_payload, phase2_payload, phase2_max_hp, phase2_current_hp
                FROM group_boss_activities WHERE boss_id = ?""", (first,))
        for _ in range(2):
            await self.bot.boss_settle_command(event("admin", f"/bosssettle {first}"))
        self.assertEqual(self.repo.get_user_points("A"), 900)
        self.assertIsNotNone(self.repo.get_active_group_boss("g"))
