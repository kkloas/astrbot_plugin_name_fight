"""Exercise the plugin entry point without a live AstrBot, QQ, or user database."""

import ast
import asyncio
import json
from pathlib import Path
import re
import unittest
from unittest.mock import AsyncMock, Mock, patch

from bot_saves import BotSaves, OFFLINE, SaveError, private_subject


SUBJECT = "10000001"
CODE = "67A4-9B4C-21FE-9876"
ROW = dict(id="NF0123456789AB", name="江南", rev=3, level=9,
           heroes=5, lineup=5, coins=900, items=4, active="小舟")


def qq_event(text, *, sender=SUBJECT, group="", platform="aiocqhttp", private=True):
    event = Mock(message_str=text)
    event.get_platform_name.return_value = platform
    event.get_group_id.return_value = group
    event.get_sender_id.return_value = sender
    event.is_private_chat.return_value = private
    event.plain_result.side_effect = lambda message: message
    event.send = AsyncMock()
    return event


def handler():
    module = ast.parse(Path(__file__).with_name("main.py").read_text("utf-8-sig"))
    func = next(n for n in ast.walk(module) if isinstance(n, ast.AsyncFunctionDef) and n.name == "nfsave")
    func.decorator_list.clear()
    scope = dict(asyncio=asyncio, private_subject=private_subject, AstrMessageEvent=object)
    exec(compile(ast.Module(body=[func], type_ignores=[]), "main.py", "exec"), scope)
    return scope["nfsave"]


class BotSaveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.command = staticmethod(handler())

    def setUp(self):
        self.transport = Mock(side_effect=self.answer)
        self.now = 10
        self.saves = BotSaves("unused.db", transport=self.transport, clock=lambda: self.now)

    @staticmethod
    def answer(subject, action, **fields):
        if action == "status":
            return ROW
        if action == "export":
            return {"code": CODE}
        if action == "list":
            return {"others": [ROW], "history": [{**ROW, "reason": "手动备份", "key": 3, "at": 100000}]}
        if action == "inspect":
            return {"proof": "sensitive-server-credential", "modes": ["restore"] if "key" in fields else ["merge", "use", "keep"],
                    "source": ROW, "merged": dict(ROW, coins=1300, heroes=6), "warning": ""}
        return {"ok": True}

    def invoke(self, text, **event_flags):
        bot = Mock(bot_saves=self.saves)
        bot._consume_pending_creation.return_value = None
        bot._consume_pending_martial_choice.return_value = None
        bot._consume_pending_avatar_upload.return_value = None
        event = qq_event(text, **event_flags)
        asyncio.run(self.command(bot, event))
        event.stop_event.assert_called_once()
        event.send.assert_awaited_once()
        return event.send.await_args.args[0]

    def test_no_group_or_untrusted_access(self):
        for flags in [dict(group="10000002"), dict(platform="discord"), dict(sender="５４３２１"),
                      dict(private=False), dict(sender="")]:
            result = self.invoke("/存档 导出", **flags)
            self.assertIn("私聊", result)
            self.assertNotIn(CODE, result)
        self.assertNotIn(CODE, self.invoke("/存档 导入 " + CODE, group="10000002", private=False))
        self.transport.assert_not_called()

    def test_actual_handler_only_uses_qq_event_identity(self):
        self.assertIn("900 积分", self.invoke("/存档 查看"))
        self.transport.assert_called_once_with(SUBJECT, "status")
        self.assertIn(CODE, self.invoke("/nfsave 导出"))
        self.assertIn(".nfight", self.invoke("/存档 文件"))
        self.assertIn("私聊", self.invoke("/存档"))
        self.assertIn("备份", self.invoke("/存档 备份"))
        self.assertIn("江南", self.invoke("/存档 列表"))
        self.assertIn("手动备份", self.invoke("/存档 历史"))

    def test_approval_is_private_sender_bound_single_use_and_expires(self):
        preview = self.invoke("/存档 导入 " + CODE)
        self.transport.assert_called_once_with(SUBJECT, "inspect", code=CODE)
        self.assertIn("1,300 积分", preview)
        self.assertNotIn("sensitive-server-credential", preview)
        command = re.search(r"/存档 确认 合并 \w+", preview)[0]
        self.assertIn("无效", self.invoke(command, sender="10000008"))
        self.assertIn("请先完成", self.saves.handle(SUBJECT, command, pending_choice=True))
        self.assertIn("已合并", self.invoke(command))
        self.transport.assert_called_with(SUBJECT, "apply", proof="sensitive-server-credential", mode="merge")
        self.assertIn("无效", self.invoke(command))
        preview = self.invoke("/存档 恢复 3")
        self.assertNotIn("确认 合并", preview)
        command = re.search(r"/存档 确认 恢复 \w+", preview)[0]
        self.assertIn("无效", self.invoke(command.replace("恢复", "合并")))
        self.now += 180
        self.assertIn("过期", self.invoke(command))
        preview = self.invoke("/存档 切换 " + ROW["id"])
        self.transport.assert_called_with(SUBJECT, "inspect", id=ROW["id"])
        self.assertIn("已取消", self.invoke("/存档 取消"))
        self.assertIn("无效", self.invoke(re.search(r"/存档 确认 使用 \w+", preview)[0]))

    def test_invalid_input_and_service_failures_do_not_echo_private_data(self):
        for arg in ("https://example.invalid/demo.nfight", "1234", "../demo.nfight"):
            self.assertIn("请检查", self.invoke("/存档 导入 " + arg))
        self.transport.assert_not_called()
        self.transport.side_effect = OSError("/private/path")
        self.assertEqual(OFFLINE, self.invoke("/存档 导出"))
        self.transport.side_effect = SaveError("请先验证 QQ")
        self.assertEqual("请先验证 QQ", self.invoke("/存档 查看"))

    @patch.dict("os.environ", {"NFIGHT_WORLD_SOCKET": "/shared/realm.sock",
                               "NFIGHT_PUBLIC_ORIGIN": "https://nfight.example"})
    @patch("bot_saves.socket.AF_UNIX", new=1, create=True)
    @patch("bot_saves._LocalConnection")
    @patch("bot_saves.account_lock")
    def test_private_socket_payload_and_error_translation(self, lock, client):
        saves = BotSaves("unused.db")
        conn = client.return_value
        res = conn.getresponse.return_value
        res.status = 200
        res.read.return_value = json.dumps(ROW).encode()
        self.assertIn("小舟", saves.handle(SUBJECT, "/存档 查看"))
        lock.assert_called_once_with(saves.db_path, SUBJECT)
        client.assert_called_once_with("/shared/realm.sock", "nfight.example")
        method, path, body, headers = conn.request.call_args.args
        self.assertEqual((method, path), ("POST", "/api/v1/bot-saves"))
        self.assertEqual(json.loads(body), {"subject": SUBJECT, "action": "status"})
        self.assertEqual(headers["Origin"], "https://nfight.example")
        self.assertEqual(headers["Host"], "nfight.example")
        conn.close.assert_called_once()
        res.status = 409
        res.read.return_value = json.dumps({"error": "请重新导出"}).encode()
        self.assertEqual("请重新导出", saves.handle(SUBJECT, "/存档 导出"))


if __name__ == "__main__":
    unittest.main()
