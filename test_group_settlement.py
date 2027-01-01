"""Repository checks for ranked battles, manual settlement and Boss rollover."""

import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
from unittest.mock import patch

from database import FighterRepository


class GroupSettlementTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = FighterRepository(Path(tmp.name) / "fighters.db")
        self.a = self.repo.create_fighter_for_user("p1", "A")
        self.b = self.repo.create_fighter_for_user("p2", "B")
        self.ranked = (("p1", self.a["id"]), ("p2", self.b["id"]))

    def test_ranked_battle_rechecks_fighter_ids_in_transaction(self):
        self.repo.replace_fighter_for_user("p1", 1, "C")
        self.repo.replace_fighter_for_user("p1", 1, "A")
        with self.assertRaisesRegex(ValueError, "角色信息已改变"):
            self.repo.record_group_battle("g", "A", "B", "A", ranked_fighters=self.ranked)
        self.assertEqual(self.repo.get_group_leaderboard("g"), [])
        self.assertEqual(self.repo.get_user_points("p1"), 0)

    def test_wallet_failure_rolls_back_both_scores_and_the_first_wallet(self):
        ensure = self.repo._ensure_wallet_row

        def fail_second_wallet(connection, user):
            if user == "p2":
                raise sqlite3.OperationalError("simulated failed write")
            return ensure(connection, user)

        for team in (False, True):
            with self.subTest(team=team):
                with patch.object(self.repo, "_ensure_wallet_row", side_effect=fail_second_wallet):
                    with self.assertRaises(sqlite3.OperationalError):
                        if team:
                            self.repo.record_group_team3_battle(
                                "g", "p1", "A", "p2", "B", "p1", reward_enabled=True
                            )
                        else:
                            self.repo.record_group_battle("g", "A", "B", "A", ranked_fighters=self.ranked)
                self.assertEqual(self.repo.get_group_leaderboard("g"), [])
                self.assertEqual(self.repo.get_group_team3_leaderboard("g"), [])
                self.assertEqual(self.repo.get_fighter_by_name("A")["battles"], 0)
                self.assertEqual(self.repo.get_user_points("p1"), 0)

    def test_unrewarded_battle_and_underdog_bonus(self):
        self.repo.record_group_battle("g", "A", "B", "A")
        self.assertEqual(self.repo.get_user_points("p1"), 0)
        changes = self.repo.record_group_battle("g", "A", "B", "B", ranked_fighters=self.ranked)
        self.assertEqual(changes["defender"]["bonus"], 12)
        self.assertEqual(self.repo.get_user_points("p2"), 32)
        self.assertEqual(self.repo.get_user_points("p1"), 8)

    def test_boss_open_is_serialized_and_unsettled_boss_is_not_hidden(self):
        both_ready = Barrier(2, timeout=10)
        payload = ("Boss", self.a, self.b)

        def start(admin):
            both_ready.wait()
            try:
                return self.repo.open_group_boss("g", *payload, admin)
            except ValueError as exc:
                self.assertIn("进行中", str(exc))
                return None

        with ThreadPoolExecutor(max_workers=2) as pool:
            started = [row for row in pool.map(start, ("one", "two")) if row]
        self.assertEqual(len(started), 1)
        boss_id = started[0]["boss_id"]
        self.repo.close_group_boss("g", boss_id)
        with self.assertRaisesRegex(ValueError, f"/bosssettle {boss_id}"):
            self.repo.open_group_boss("g", *payload, "admin")
        self.repo.settle_group_boss("g", boss_id)
        other = self.repo.open_group_boss("g", *payload, "admin")
        self.assertNotEqual(other["boss_id"], boss_id)
