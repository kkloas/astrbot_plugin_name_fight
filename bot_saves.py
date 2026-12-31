"""QQ private-chat interface to the same save center as the Web client."""

from __future__ import annotations

import http.client
import json
import os
import re
import secrets
import socket
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

if __package__:
    from .shared_storage import account_lock
else:
    from shared_storage import account_lock

WEB = "https://nfight.trpg.fun"
MODES = {"使用": "use", "保留": "keep", "合并": "merge", "恢复": "restore"}
HELP = (
    "【江湖存档】请在 QQ 私聊操作\n"
    "/存档 查看　/存档 导出\n"
    "/存档 导入 迁移码\n"
    "/存档 列表　/存档 切换 存档编号\n"
    "/存档 备份　/存档 历史　/存档 恢复 备份号\n"
    "/存档 取消　/存档 文件"
)
PRIVATE_ONLY = (
    "请用本人 QQ 私聊机器人发送 /存档。请勿把迁移码发到群里。\n"
    "也可登录 {origin}，在「江湖存档」操作。"
)
OFFLINE = "存档服务暂时无法确认结果，请稍后查询 /存档 查看，核对进度后再操作。"


def private_subject(event) -> str | None:
    """Use adapter identity only, never message contents, mentions or display names."""
    if event.get_platform_name() != "aiocqhttp" or event.get_group_id():
        return None
    sender = str(event.get_sender_id())
    if not re.fullmatch(r"[0-9]{5,15}", sender):
        return None
    private = getattr(event, "is_private_chat", None)
    if callable(private):
        return sender if private() is True else None
    kind = getattr(event, "get_message_type", lambda: None)()
    return sender if getattr(kind, "name", kind) == "FRIEND_MESSAGE" else None


class _LocalConnection(http.client.HTTPConnection):
    def __init__(self, path, host):
        super().__init__(host, timeout=6)
        self.path = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(self.path)


class SaveError(ValueError):
    pass


def _plain(value, limit=52):
    return " ".join(str(value).split())[:limit].replace("[", "［").replace("]", "］")


def _summary(row):
    return (
        f"{_plain(row['name'])} · {_plain(row['id'])} · Lv.{row['level']}\n"
        f"{row['heroes']} 位侠客（{row['lineup']} 位出战） · {row['coins']:,} 积分 · {row['items']} 件物品"
    )


class BotSaves:
    """One short-lived confirmation per sender. Only the server can authorize writes."""

    def __init__(self, db_path, *, transport=None, clock=time.monotonic):
        self.db_path = Path(db_path)
        self.path = os.environ.get("NFIGHT_WORLD_SOCKET") or str(Path(db_path).parent / "realm.sock")
        self.origin = os.environ.get("NFIGHT_PUBLIC_ORIGIN", WEB).rstrip("/")
        self.transport = transport or self._request
        self.clock = clock
        self.pending = {}
        self.guard = threading.Lock()

    def _request(self, subject, action, **fields):
        with account_lock(self.db_path, subject):
            return self._send_locked(subject, action, **fields)

    def _send_locked(self, subject, action, **fields):
        origin = urlsplit(self.origin)
        if not hasattr(socket, "AF_UNIX") or not PurePosixPath(self.path).is_absolute() or not origin.hostname:
            raise SaveError("当前机器人未接入江湖存档服务，请通过网页查看。")
        conn = _LocalConnection(self.path, origin.netloc)
        try:
            body = json.dumps(dict(subject=subject, action=action, **fields)).encode()
            conn.request("POST", "/api/v1/bot-saves", body, {
                "Content-Type": "application/json", "Origin": self.origin,
                "Host": origin.netloc,
            })
            response = conn.getresponse()
            data = json.loads(response.read(131072))
            if response.status != 200:
                raise SaveError(_plain(data.get("error") or OFFLINE, 140))
            return data
        finally:
            conn.close()

    def handle(self, subject, text, *, pending_choice=False):
        if not subject or not re.fullmatch(r"[0-9]{5,15}", subject):
            return PRIVATE_ONLY.format(origin=self.origin)
        args = text.strip().split()[1:]
        try:
            return self._process(subject, args, pending_choice)
        except SaveError as exc:
            return str(exc)
        except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError):
            # Never echo request credentials, file paths or a partial server reply.
            return OFFLINE

    def _process(self, subject, args, pending_choice):
        def send(action, **fields):
            return self.transport(subject, action, **fields)

        if not args or args == ["帮助"]:
            return HELP + "\n首次使用请登录 " + self.origin + " 并用本人的 QQ 完成网页验证。"
        if args == ["文件"]:
            return f"请用同一 QQ 登录 {self.origin}，在「江湖存档」导出或导入 .nfight 文件。请勿把文件发到群里。"
        if args == ["查看"]:
            row = send("status")
            return "【江湖存档】\n" + _summary(row) + f"\n出战 · {_plain(row['active'] or '待选')}　版本 {row['rev']}"
        if args == ["导出"]:
            row = send("export")
            return f"【江湖存档】本人一次性迁移码\n{row['code']}\n10 分钟内在「导入存档」使用，重新生成后旧码失效。请勿转发。"
        if args == ["备份"]:
            send("backup")
            return "已备份当前存档。发送 /存档 历史 查看。"
        if args == ["列表"]:
            others = send("list")["others"]
            if not others:
                return "暂无其他存档。可通过 /存档 导入 迁移码 收录。"
            return "\n".join(["【其他存档】", *map(_summary, others), "发送 /存档 切换 存档编号 核对。"])
        if args == ["历史"]:
            history = send("list")["history"]
            if not history:
                return "暂无历史备份。发送 /存档 备份 创建。"
            lines = ["【最近 8 份备份 · 北京时间】"]
            for row in history[:8]:
                when = datetime.fromtimestamp(row["at"] / 1000, timezone(timedelta(hours=8)))
                lines.append(f"{row['key']} · {when:%m-%d %H:%M} · {_plain(row['reason'])} · {row['heroes']} 位侠客")
            return "\n".join([*lines, "发送 /存档 恢复 备份号 核对。"])
        if args == ["取消"]:
            with self.guard:
                self.pending.pop(subject, None)
            return "已取消待确认操作。"
        if len(args) == 2 and args[0] in ("导入", "恢复", "切换"):
            op, value = args
            if op == "导入" and re.fullmatch(r"(?:[A-Fa-f0-9]{4}-?){3}[A-Fa-f0-9]{4}", value):
                fields = {"code": value}
            elif op == "恢复" and re.fullmatch(r"[1-9][0-9]{0,14}", value):
                fields = {"key": int(value)}
            elif op == "切换" and re.fullmatch(r"NF[A-Fa-f0-9]{12}", value.upper()):
                fields = {"id": value.upper()}
            else:
                return "请检查迁移码、存档编号或备份号。私聊只接收文字指令，文件请在网页导入。"
            preview = send("inspect", **fields)
            modes = preview["modes"]
            choices = [label for label, mode in MODES.items() if mode in modes]
            if not choices:
                return _plain(preview.get("warning") or "暂无可用的导入方式。", 140)
            lines = ["【核对存档】", "来源 · " + _summary(preview["source"])]
            if preview.get("merged"):
                lines += ["合并后 · " + _summary(preview["merged"]),
                          "合并后两端共用进度，来源档不再单独使用。超出阵容的侠客收入收藏。"]
            if "use" in modes:
                lines.append("使用会切换到来源档，原档仍可找回。")
            if "keep" in modes:
                lines.append("保留只收录来源档，当前进度不变。")
            if preview.get("warning"):
                lines.append(_plain(preview["warning"], 160))
            key = secrets.token_hex(3).upper()
            with self.guard:
                now = self.clock()
                self.pending = {uid: p for uid, p in self.pending.items() if p[0] > now}
                self.pending[subject] = (now + 180, key, preview["proof"], modes)
            lines.append("3 分钟内选一条发送，或 /存档 取消")
            lines.extend(f"/存档 确认 {label} {key}" for label in choices)
            return "\n".join(lines)
        if len(args) == 3 and args[0] == "确认":
            mode = MODES.get(args[1])
            if pending_choice and mode != "keep":
                return "请先完成正在进行的替换、易容或武学选择，或等候其过期后再确认。"
            with self.guard:
                item = self.pending.get(subject)
                if not item or item[0] <= self.clock() or item[1] != args[2].upper() or mode not in item[3]:
                    return "确认指令无效或已过期，请重新核对存档。"
                self.pending.pop(subject)
            send("apply", proof=item[2], mode=mode)
            return {
                "use": "已切换存档。", "keep": "已分别保留存档。", "merge": "已合并进度。",
                "restore": "已恢复阵容与称号，积分、物品和培养进度保持不变。",
            }[mode] + "发送 /存档 查看 核对最新进度。"
        return HELP
