"""Regression cases for same-name opponents."""
import random
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

from database import FighterRepository
from engine import CombatEngine
from pve import PveService


class SameNameBattleTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_same_name_judged_win_and_draw(self):
        repo = FighterRepository(self.root / "judge.db")
        fighter = repo.create_fighter_for_user("p", "same")
        engine = CombatEngine(max_ticks=0, rng=random.Random(4))
        weak = dict(fighter, current_hp=1)
        for a, b, expected in ((weak, fighter, "b"), (fighter, weak, "a"), (fighter, fighter, None)):
            with self.subTest(side=expected):
                result = engine.battle_with_events(a, b)
                self.assertEqual(result["state"]["winner_side"], expected)
                self.assertEqual(result["winner"], "same" if expected else None)

    def test_same_name_npc_keeps_health_after_player_loses(self):
        repo = FighterRepository(self.root / "pve.db")
        service = PveService(repo, CombatEngine(rng=random.Random(1)))
        stage = service.stage_map["2-5"]
        for name in ("one", "two", "three"):
            repo.create_fighter_for_user("p", name)
        team = repo.get_user_fighters("p")
        enemies = [service._stage_enemy(stage, e) for e in stage["enemies"]]
        team[0]["stats"].update(hp=1, spd=1, eva=0, atk=1)
        for same in (False, True):
            with self.subTest(same_name=same):
                players = deepcopy(team)
                if same:
                    players[0]["name"] = enemies[0]["name"]
                service.engine.rng = random.Random(1)
                duel = service._team_battle(players, deepcopy(enemies), stage)["duels"][0]
                self.assertEqual(duel["state"]["winner_side"], "b")
                self.assertGreater(duel["state"]["fighter_b_hp"], 0)
                self.assertEqual(duel["enemyTeam"][0]["currentHp"], duel["state"]["fighter_b_hp"])
