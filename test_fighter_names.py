"""QQ role names remain exact when item, level, or category arguments are present."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock

from database import FighterRepository
from test_group_commands import Commands, event


class FighterNameTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.bot = Commands()
        self.repo = self.bot.repo = FighterRepository(Path(tmp.name) / "fighters.db")
        self.bot._require_user_id = AsyncMock(return_value="A")
        self.bot.pending_martial_choices = {}
        self.repo.create_fighter_for_user("A", "Ling Hu", forced_base_star=2.0)
        self.repo.create_fighter_for_user("A", "Ling", forced_base_star=2.0)
        self.items = ("star_exp_pill_s", "star_exp_pill_m", "martial_token_type",
                      "martial_token_basic", "martial_token_choice")
        with self.repo._connect() as db:
            db.executemany("INSERT INTO user_items(user_id,item_id,quantity) VALUES ('A',?,4)",
                           [(item,) for item in self.items])

    async def send(self, command, text):
        request = event("A", text)
        await command(request)
        request.stop_event.assert_called_once()
        return request.send.await_args.args[0]

    def inventory(self):
        return {item["item_id"]: item["quantity"] for item in self.repo.get_user_items("A")}

    async def test_feed_with_and_without_quantity_targets_full_name(self):
        before = self.repo.get_user_fighter_by_name("A", "Ling")
        for text in ("/喂养 Ling Hu 小星尘丹", "/feed Ling Hu 中星尘丹 2"):
            self.assertIn("Ling Hu", await self.send(self.bot.feed_command, text))
        self.assertEqual(self.inventory()["star_exp_pill_s"], 3)
        self.assertEqual(self.inventory()["star_exp_pill_m"], 2)
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "Ling"), before)

    async def test_invalid_feed_does_not_charge(self):
        before = self.inventory()
        for text in ("/feed Ling Hu 小星尘丹 -1", "/喂养 Ling Hu 中星尘丹 0", "/feed Ling 2"):
            await self.send(self.bot.feed_command, text)
        reply = await self.send(self.bot.feed_command, "/喂养 Ling Hu 星尘丹")
        self.assertIn("小星尘丹", reply)
        self.assertIn("中星尘丹", reply)
        self.assertEqual(self.inventory(), before)

    async def test_rerolls_use_full_name_before_level_and_after_category(self):
        before = self.repo.get_user_fighter_by_name("A", "Ling")
        for method, text in (
            (self.bot.sect_token_command, "/换宗令 武功 Ling Hu"),
            (self.bot.reroll_command, "/洗武学 Ling Hu 初级"),
            (self.bot.reroll_command, "/reroll Ling Hu 中级"),
        ):
            self.assertIn("Ling Hu", await self.send(method, text))
        self.assertEqual(self.inventory()["martial_token_basic"], 3)
        self.assertEqual(self.inventory()["martial_token_type"], 2)
        self.assertEqual(self.repo.get_user_fighter_by_name("A", "Ling"), before)

    async def test_scroll_with_optional_or_required_category(self):
        for method, text, category in (
            (self.bot.reroll3_command, "/天机残卷 Ling Hu", "martial_art"),
            (self.bot.reroll3_command, "/天机残卷 轻功 Ling Hu", "qinggong"),
            (self.bot.choice_scroll_command, "/天机残卷自选 内功 Ling Hu", "neigong"),
        ):
            await self.send(method, text)
            choice = self.bot.pending_martial_choices["A"]
            self.assertEqual((choice["fighter_name"], choice["category"]), ("Ling Hu", category))
            await self.send(self.bot.pick_command, "/pick 1")
        self.assertEqual(self.inventory()["martial_token_choice"], 1)

    async def test_ambiguous_category_prefix_requires_explicit_choice(self):
        self.repo.create_fighter_for_user("A", "内功 Ling Hu")
        reply = await self.send(self.bot.reroll3_command, "/天机残卷 内功 Ling Hu")
        self.assertIn("/天机残卷自选", reply)
        self.assertFalse(self.bot.pending_martial_choices)
        self.assertEqual(self.inventory()["martial_token_choice"], 4)
        await self.send(self.bot.reroll3_command, "/自选换武学 内功 Ling Hu")
        self.assertEqual(self.bot.pending_martial_choices["A"]["fighter_name"], "内功 Ling Hu")
        await self.send(self.bot.pick_command, "/pick 1")
        await self.send(self.bot.choice_scroll_command, "/天机残卷自选 内功 Ling Hu")
        self.assertEqual(self.bot.pending_martial_choices["A"]["fighter_name"], "Ling Hu")

    async def test_malformed_suffixes_and_category_do_not_consume_inventory(self):
        before = self.inventory()
        for method, text in (
            (self.bot.reroll_command, "/reroll Ling Hu 高级"),
            (self.bot.reroll_command, "/洗武学 Ling"),
            (self.bot.sect_token_command, "/换宗令 未知 Ling Hu"),
            (self.bot.choice_scroll_command, "/天机残卷自选 未知 Ling Hu"),
            (self.bot.reroll3_command, "/天机残卷"),
        ):
            await self.send(method, text)
        self.assertFalse(self.bot.pending_martial_choices)
        self.assertEqual(self.inventory(), before)

    async def test_single_word_names_and_item_keys_still_work(self):
        self.assertIn("Ling", await self.send(self.bot.feed_command, "/feed Ling star_exp_pill_m"))
        self.assertIn("Ling", await self.send(self.bot.reroll_command, "/reroll Ling 中级"))
        self.assertIn("Ling", await self.send(self.bot.sect_token_command, "/secttoken 内功 Ling"))
        await self.send(self.bot.reroll3_command, "/天机残卷 Ling")
        self.assertEqual(self.bot.pending_martial_choices["A"]["fighter_name"], "Ling")
        self.assertEqual(self.inventory()["star_exp_pill_m"], 3)
        self.assertEqual(self.inventory()["martial_token_type"], 2)
        self.assertEqual(self.inventory()["martial_token_choice"], 3)

    async def test_internal_whitespace_and_numeric_suffix_are_preserved(self):
        name = "轻功  云 2"
        self.repo.create_fighter_for_user("A", name, forced_base_star=2.0)
        self.assertIn(name, await self.send(self.bot.feed_command, f"/feed {name} star_exp_pill_s 1"))
        self.assertIn(name, await self.send(self.bot.reroll_command, f"/reroll {name} 初级"))
        await self.send(self.bot.reroll3_command, f"/天机残卷 {name}")
        self.assertEqual(self.bot.pending_martial_choices["A"]["fighter_name"], name)
        await self.send(self.bot.pick_command, "/pick 1")
        await self.send(self.bot.reroll3_command, f"/reroll3 {name}")
        self.assertEqual(self.bot.pending_martial_choices["A"]["fighter_name"], name)
