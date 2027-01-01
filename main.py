# -*- coding: utf-8 -*-
from __future__ import annotations

import asyncio
import hashlib
import os
import re
import time
from copy import deepcopy
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from astrbot.api import logger
from astrbot.api.event import AstrMessageEvent, filter
from astrbot.api.star import Context, Star, register
from astrbot.core.utils.astrbot_path import get_astrbot_temp_path

try:
    from .database import FighterRepository, MAX_FIGHTERS_PER_USER, StalePreviewError, TEAM3_TEAM_SIZE
    from .boss_resources import (
        apply_boss_phase_skin,
        boss_duel_intro_message,
        boss_duel_result_message,
        boss_duel_round_message,
        boss_fight_result_message,
        boss_help_message,
        boss_phase_opening_message,
        boss_phase_transition_message,
        boss_rank_message,
        boss_settlement_message,
        boss_status_message,
    )
    from .engine import CombatEngine
    from .text_resources import (
        GUIDE_LINES,
        HELP_LINES,
        bag_message,
        battle_overview_line,
        breakthrough_message,
        compact_battle_logs,
        feed_result_message,
        fighter_summary_lines,
        join_lines,
        leaderboard_message,
        loadout_reroll_message,
        martial_choice_message,
        martial_reroll_message,
        pending_replace_message,
        roster_message,
        shop_message,
        team3_leaderboard_message,
        wallet_message,
    )
except ImportError:
    from database import FighterRepository, MAX_FIGHTERS_PER_USER, StalePreviewError, TEAM3_TEAM_SIZE
    from boss_resources import (
        apply_boss_phase_skin,
        boss_duel_intro_message,
        boss_duel_result_message,
        boss_duel_round_message,
        boss_fight_result_message,
        boss_help_message,
        boss_phase_opening_message,
        boss_phase_transition_message,
        boss_rank_message,
        boss_settlement_message,
        boss_status_message,
    )
    from engine import CombatEngine
    from text_resources import (
        GUIDE_LINES,
        HELP_LINES,
        bag_message,
        battle_overview_line,
        breakthrough_message,
        compact_battle_logs,
        feed_result_message,
        fighter_summary_lines,
        join_lines,
        leaderboard_message,
        loadout_reroll_message,
        martial_choice_message,
        martial_reroll_message,
        pending_replace_message,
        roster_message,
        shop_message,
        team3_leaderboard_message,
        wallet_message,
    )

try:
    from .avatar_storage import save_avatar
except ImportError:
    from avatar_storage import save_avatar

PENDING_CREATE_TIMEOUT = 60.0
CHALLENGE_TIMEOUT = 120.0
MARTIAL_CHOICE_TIMEOUT = 120.0
AVATAR_UPLOAD_TIMEOUT = 180.0
WORLD_BOSS_DAILY_LIMIT = 3
WORLD_BOSS_NAME = '群龙之首'
WORLD_BOSS_PHASE1 = {
    'boss_key': 'dragon_chief_phase1',
    'name': '群龙之首·破阵前锋',
    'label': '一阶段',
    'description': '前锋镇守山门，先破其阵，方能逼出真身。',
    'stats': {'hp': 1100, 'atk': 110, 'def': 70, 'spd': 96.0, 'crt': 8.0, 'eva': 5.0},
    'martial_art_id': 'sword_huashan',
    'neigong_id': 'shenzhao_jing',
    'qinggong_id': 'lightning_flash',
    'martial_art_skin': {
        'name': '锁关剑阵',
        'summary': '剑势连环封路，专为守门而设，压迫感强于杀伤。',
    },
    'neigong_skin': {
        'name': '镇岳罡息',
        'summary': '护体真气厚重绵长，前排硬抗时更显韧性。',
    },
    'qinggong_skin': {
        'name': '巡门疾步',
        'summary': '步法紧凑稳健，重在抢位拦截，不以花巧见长。',
    },
}
WORLD_BOSS_PHASE2 = {
    'boss_key': 'dragon_chief_phase2',
    'name': '群龙之首·真身',
    'label': '二阶段',
    'description': '真身现世后共享血量开启，全群合力围攻，按贡献结算。',
    'stats': {'hp': 50000, 'atk': 95, 'def': 105, 'spd': 92.0, 'crt': 6.0, 'eva': 4.0},
    'martial_art_id': 'sword_huashan',
    'neigong_id': 'shenzhao_jing',
    'qinggong_id': 'lightning_flash',
    'martial_art_skin': {
        'name': '龙首镇岳剑',
        'summary': '剑路大开大阖，以厚重威压统摄全场，久战压阵。',
    },
    'neigong_skin': {
        'name': '万壑归元功',
        'summary': '真元深锁于体，血厚防高，越围攻越难撼动。',
    },
    'qinggong_skin': {
        'name': '潜龙回岳步',
        'summary': '身法不求极速，只求沉稳换位，专注拖长战线。',
    },
}


def _safe_call(obj: Any, name: str) -> Any:
    method = getattr(obj, name, None)
    if callable(method):
        try:
            return method()
        except Exception:
            return None
    return None


def _dig_value(root: Any, keys: tuple[str, ...], depth: int = 0, seen: set[int] | None = None) -> Any:
    if root is None or depth > 3:
        return None
    if seen is None:
        seen = set()
    root_id = id(root)
    if root_id in seen:
        return None
    seen.add(root_id)
    if isinstance(root, dict):
        for key in keys:
            value = root.get(key)
            if value not in (None, ''):
                return value
        for value in root.values():
            found = _dig_value(value, keys, depth + 1, seen)
            if found not in (None, ''):
                return found
        return None
    for key in keys:
        value = getattr(root, key, None)
        if value not in (None, ''):
            return value
    for name in ('sender', 'message_obj', 'raw_message', 'platform_event', 'message_event', 'session', 'author'):
        value = getattr(root, name, None)
        found = _dig_value(value, keys, depth + 1, seen)
        if found not in (None, ''):
            return found
    return None


def _extract_numeric_tail(value: Any) -> str | None:
    if value in (None, ''):
        return None
    matches = re.findall(r'\d{5,}', str(value))
    return matches[-1] if matches else None


def extract_user_id(event: AstrMessageEvent) -> str:
    value = _safe_call(event, "get_sender_id")
    if value not in (None, ""):
        return str(value)
    raise RuntimeError("Cannot identify the message sender")


def extract_user_label(event: AstrMessageEvent) -> str:
    label_keys = ('sender_name', 'nickname', 'user_name', 'card', 'name', 'remark')
    for root in (
        event,
        getattr(event, 'sender', None),
        _safe_call(event, 'get_sender'),
        _safe_call(event, 'get_platform_event'),
        _safe_call(event, 'get_message_obj'),
        getattr(event, 'message_obj', None),
        getattr(event, 'raw_message', None),
    ):
        value = _dig_value(root, label_keys)
        if value not in (None, ''):
            return str(value)
    return extract_user_id(event)


def extract_group_id(event: AstrMessageEvent) -> str:
    value = _safe_call(event, "get_group_id")
    if value not in (None, "", "0", 0):
        return str(value)
    raise RuntimeError("Please use this command in a group")


def _walk_nested(root: Any, depth: int = 0, seen: set[int] | None = None):
    if root is None or depth > 6:
        return
    if seen is None:
        seen = set()
    root_id = id(root)
    if root_id in seen:
        return
    seen.add(root_id)
    yield root
    if isinstance(root, dict):
        for value in root.values():
            yield from _walk_nested(value, depth + 1, seen)
        return
    if isinstance(root, (list, tuple, set)):
        for value in root:
            yield from _walk_nested(value, depth + 1, seen)
        return
    for name in ('message', 'messages', 'message_obj', 'raw_message', 'data', 'segments', 'content'):
        value = getattr(root, name, None)
        if value is not None:
            yield from _walk_nested(value, depth + 1, seen)


def extract_mentioned_user_id(event: AstrMessageEvent) -> str | None:
    """Read only a target after the command. An earlier @ may wake the bot."""
    from astrbot.api.message_components import At, Plain

    command = re.compile(r'^\s*(?:[/!?？])?(?:赠送|gift|排位挑战3|挑战3|fc3|t3)(?=\s|[0-9+-]|$)', re.I)
    components = _safe_call(event, 'get_messages') or getattr(getattr(event, 'message_obj', None), 'message', None)
    if not components:
        raw = getattr(event, 'raw_message', None)
        components = raw.get('message') if isinstance(raw, dict) else None
    if not components or isinstance(components, str):
        text = str(components or getattr(event, 'message_str', '') or '')
        match = re.search(r'\[CQ:at,qq=(\d{5,})\]', text)
        return match.group(1) if match and command.match(text) else None
    command_seen = False
    for component in components:
        if isinstance(component, (Plain, At)):
            text = component.text if isinstance(component, Plain) else None
            value = component.qq if isinstance(component, At) else None
        elif isinstance(component, dict):
            data = component.get('data') or {}
            if not isinstance(data, dict):
                continue
            text = data.get('text') if component.get('type') == 'text' else None
            value = (data.get('qq') or data.get('user_id') or data.get('id') or data.get('target')) if component.get('type') == 'at' else None
        else:
            continue
        if text and command.match(text):
            command_seen = True
        elif command_seen and value is not None:
            return str(value) if value not in (None, '', 'all') else None
    return None


def _image_ref_from_mapping(data: dict[str, Any]) -> str | None:
    for key in ('file_path', 'path', 'local_path', 'url', 'file_url', 'src', 'file', 'image'):
        value = data.get(key)
        if value not in (None, ''):
            return str(value)
    return None


def extract_first_image_ref(event: AstrMessageEvent) -> str | None:
    messages = _safe_call(event, "get_messages") or []
    for node in messages:
        if isinstance(node, dict):
            if str(node.get("type", "")).lower() != "image":
                continue
            data = node.get("data")
            if isinstance(data, dict):
                ref = _image_ref_from_mapping(data)
                if ref:
                    return ref
        elif (
            str(
                getattr(getattr(node, "type", ""), "value", getattr(node, "type", ""))
            ).lower()
            == "image"
        ):
            for attr in ("url", "file", "path"):
                value = getattr(node, attr, None)
                if value:
                    return str(value)
    return None


@register('astrbot_plugin_name_fight', 'kkloas', 'Name Fight', '1.4.2')
class Main(Star):
    def __init__(self, context: Context, config: dict | None = None):
        super().__init__(context)
        self.config = config or {}
        self.repo = FighterRepository()
        self.engine = CombatEngine()
        self.broadcast_delay = max(
            0.0, min(10.0, float(self.config.get("broadcast_delay", 1.6)))
        )
        self._battling_groups: set[str] = set()
        self._battle_tasks: set[asyncio.Task] = set()
        self._render_slots = asyncio.Semaphore(
            max(1, min(4, int(self.config.get("render_concurrency", 1))))
        )
        self._render_tasks: set[asyncio.Task] = set()
        self.pending_challenges: dict[str, dict[str, Any]] = {}
        self.pending_creations: dict[str, dict[str, Any]] = {}
        self.pending_team3_challenges: dict[str, dict[str, Any]] = {}
        self.pending_martial_choices: dict[str, dict[str, Any]] = {}
        self.pending_avatar_uploads: dict[str, dict[str, Any]] = {}
        self._daily_settlement_task: asyncio.Task | None = None
        self._ensure_daily_settlement_task()
        logger.info("[name_fight] plugin loaded")

    async def terminate(self) -> None:
        tasks = set(self._battle_tasks)
        if self._daily_settlement_task is not None:
            tasks.add(self._daily_settlement_task)
        tasks.discard(asyncio.current_task())
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self._battling_groups.clear()
        self.pending_challenges.clear()
        self.pending_team3_challenges.clear()
        self.pending_creations.clear()
        self.pending_martial_choices.clear()
        self.pending_avatar_uploads.clear()

    def _ensure_daily_settlement_task(self) -> None:
        task = self._daily_settlement_task
        if task is not None and not task.done():
            return
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            return
        self._daily_settlement_task = loop.create_task(self._daily_settlement_loop())

    async def _daily_settlement_loop(self) -> None:
        while True:
            now = datetime.now(ZoneInfo("Asia/Shanghai"))
            next_midnight = datetime.combine(
                (now + timedelta(days=1)).date(), datetime.min.time(), tzinfo=now.tzinfo
            )
            wait_seconds = max(1.0, (next_midnight - now).total_seconds())
            try:
                await asyncio.sleep(wait_seconds)
                day_key = (
                    datetime.now(ZoneInfo("Asia/Shanghai")).date() - timedelta(days=1)
                ).isoformat()
                await self._run_daily_settlements(day_key)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning(f"[name_fight] daily settlement failed: {exc!r}")
                await asyncio.sleep(5.0)

    async def _run_daily_settlements(self, day_key: str) -> None:
        total_rewards = 0
        for board in ("1v1", "3v3"):
            for group_id in self.repo.get_tracked_group_ids(board):
                try:
                    result = await asyncio.to_thread(
                        self.repo.settle_daily_leaderboard, group_id, board, day_key
                    )
                except ValueError:
                    continue
                total_rewards += len(result.get("rewards", []))
        logger.info(
            f"[name_fight] daily settlements finished: day={day_key}, rewards={total_rewards}"
        )

    def _consume_pending_creation(self, user_id: str) -> dict[str, Any] | None:
        pending = self.pending_creations.get(user_id)
        if pending is None:
            return None
        if pending['expires_at'] < time.monotonic():
            self.pending_creations.pop(user_id, None)
            return None
        return pending

    async def _has_paid_candidate(self, event: AstrMessageEvent, user_id: str, rename_to: str | None = None) -> bool:
        pending = self._consume_pending_creation(user_id)
        if not pending or pending["fighter"].get("summon_item_id") != "special_summon_token":
            return False
        fighter = pending["fighter"]
        if not rename_to or self.repo.get_fighter_by_name(fighter["name"]) is None:
            await self._send_text_safe(event, "特殊召唤候选仍有效，请先使用 /选择角色 序号 确认，或等候过期。")
        elif self.repo.get_fighter_by_name(rename_to) is not None:
            await self._send_text_safe(event, f"角色名已存在: {rename_to}。请用 /特殊召唤令 新角色名 为原候选改名。")
        else:
            # Only the name changes. The player has already paid for this exact roll.
            fighter = pending["fighter"] = {**fighter, "name": rename_to}
            pending["expires_at"] = time.monotonic() + PENDING_CREATE_TIMEOUT
            roster = self.repo.get_user_fighters(user_id)
            pending["slots"] = {f["slot_index"]: f["id"] for f in roster}
            await self._send_fighter_summary_safe(
                event, fighter, True,
                prefix_lines=["【特殊召唤】候选已改名，资质与武学保留，未再次消耗召唤令。"],
                suffix_lines=[pending_replace_message(rename_to, roster, int(PENDING_CREATE_TIMEOUT))],
            )
        event.stop_event()
        return True

    def _consume_pending_martial_choice(self, user_id: str) -> dict[str, Any] | None:
        pending = self.pending_martial_choices.get(user_id)
        if pending is None:
            return None
        if pending['expires_at'] < time.monotonic():
            self.pending_martial_choices.pop(user_id, None)
            return None
        return pending

    async def _start_martial_choice(self, event: AstrMessageEvent, fighter_name: str, category: str | None) -> None:
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        # Check, charge and publish before yielding to another command for this account.
        pending = self._consume_pending_martial_choice(user_id)
        if pending is not None:
            message = "请先完成当前选择，本次未扣除天机残卷。\n" + martial_choice_message(pending)
        else:
            # Only /天机残卷 accepts an optional category before the full role name.
            if category is None:
                category = 'martial_art'
                prefix = fighter_name.split(maxsplit=1)
                categories = {'武功': 'martial_art', '内功': 'neigong', '轻功': 'qinggong'}
                if len(prefix) == 2 and prefix[0] in categories:
                    if not self.repo.user_owns_fighter(user_id, fighter_name):
                        category, fighter_name = categories[prefix[0]], prefix[1]
                    elif self.repo.user_owns_fighter(user_id, prefix[1]):
                        await self._send_text_safe(
                            event, f"角色名有歧义，未扣除天机残卷。请用 /自选换武学 {fighter_name} "
                            f"或 /天机残卷自选 {prefix[0]} {prefix[1]}。"
                        )
                        event.stop_event()
                        return
            try:
                payload = self.repo.create_loadout_choice_options(user_id, fighter_name, category)
            except ValueError as exc:
                message = str(exc)
            else:
                self.pending_martial_choices[user_id] = {
                    **payload, "expires_at": time.monotonic() + MARTIAL_CHOICE_TIMEOUT,
                }
                message = martial_choice_message(payload)
        await self._send_text_safe(event, message)
        event.stop_event()


    def _consume_pending_avatar_upload(self, user_id: str, *, consume: bool = True) -> dict[str, Any] | None:
        pending = self.pending_avatar_uploads.get(user_id)
        if pending is None:
            return None
        if pending['expires_at'] < time.monotonic():
            self.pending_avatar_uploads.pop(user_id, None)
            return None
        if consume:
            return self.pending_avatar_uploads.pop(user_id, None)
        return pending

    async def _require_user_id(self, event: AstrMessageEvent) -> str | None:
        try:
            return extract_user_id(event)
        except RuntimeError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return None

    async def _require_group_id(self, event: AstrMessageEvent) -> str | None:
        try:
            group_id = extract_group_id(event)
            self._remember_group_user_label(event, group_id)
            self._ensure_daily_settlement_task()
            return group_id
        except RuntimeError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return None

    def _boss_admin_ids(self) -> set[str]:
        configured = self.config.get('boss_admin_user_ids', [])
        if isinstance(configured, str):
            return {item.strip() for item in configured.split(',') if item.strip()}
        if isinstance(configured, (list, tuple, set)):
            return {str(item).strip() for item in configured if str(item).strip()}
        return set()

    def _is_boss_admin(self, event: AstrMessageEvent, user_id: str) -> bool:
        configured = self._boss_admin_ids()
        if configured:
            return user_id in configured
        if _safe_call(event, "is_admin") is True:
            return True
        if _safe_call(event, "get_platform_name") != "aiocqhttp":
            return False
        message = getattr(event, "message_obj", None)
        raw = getattr(message, "raw_message", None)
        if not isinstance(raw, dict):
            return False
        sender = raw.get("sender")
        return (
            isinstance(sender, dict)
            and str(sender.get("user_id", "")) == user_id
            and str(raw.get("group_id", "")) == str(_safe_call(event, "get_group_id"))
            and sender.get("role") in {"admin", "owner"}
        )

    async def _require_boss_admin(self, event: AstrMessageEvent, user_id: str) -> bool:
        if self._is_boss_admin(event, user_id):
            return True
        await event.send(event.plain_result('只有授权管理员可以操作管理命令。'))
        event.stop_event()
        return False

    def _build_world_boss_payload(self, template: dict[str, Any]) -> dict[str, Any]:
        martial_art_id = str(template['martial_art_id'])
        neigong_id = str(template['neigong_id'])
        qinggong_id = str(template['qinggong_id'])
        martial_art, neigong, qinggong = apply_boss_phase_skin(
            template,
            self.repo.martial_arts_map[martial_art_id],
            self.repo.neigong_map[neigong_id],
            self.repo.qinggong_map[qinggong_id],
        )
        return {
            'boss_key': str(template.get('boss_key') or ''),
            'name': str(template['name']),
            'label': str(template.get('label') or ''),
            'description': str(template.get('description') or ''),
            'stats': dict(template['stats']),
            'martial_art_id': martial_art_id,
            'neigong_id': neigong_id,
            'qinggong_id': qinggong_id,
            'martial_art': martial_art,
            'neigong': neigong,
            'qinggong': qinggong,
        }

    def _build_default_world_boss(self) -> tuple[str, dict[str, Any], dict[str, Any]]:
        phase1 = self._build_world_boss_payload(WORLD_BOSS_PHASE1)
        phase2 = self._build_world_boss_payload(WORLD_BOSS_PHASE2)
        return WORLD_BOSS_NAME, phase1, phase2

    def _refresh_world_boss_activity(self, group_id: str, activity: dict[str, Any]) -> dict[str, Any]:
        boss_name, phase1_payload, phase2_payload = self._build_default_world_boss()
        current_phase1 = activity.get('phase1_payload') or {}
        current_phase2 = activity.get('phase2_payload') or {}
        if (
            activity.get('boss_name') == boss_name
            and current_phase1 == phase1_payload
            and current_phase2 == phase2_payload
        ):
            return activity
        return self.repo.update_group_boss_payloads(
            group_id,
            int(activity['boss_id']),
            phase1_payload,
            phase2_payload,
        )

    def _get_active_world_boss_activity(self, group_id: str) -> dict[str, Any] | None:
        activity = self.repo.get_active_group_boss(group_id)
        if activity is None:
            return None
        return self._refresh_world_boss_activity(group_id, activity)

    def _build_world_boss_fighter(self, payload: dict[str, Any], hp: int | None = None) -> dict[str, Any]:
        fighter = {
            'name': str(payload['name']),
            'stats': dict(payload['stats']),
            'martial_art': deepcopy(payload['martial_art']),
            'neigong': deepcopy(payload['neigong']),
            'qinggong': deepcopy(payload['qinggong']),
        }
        if hp is not None:
            fighter['stats']['hp'] = max(1, int(hp))
        return fighter

    def _alive_team_state(self, team_state: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return [entry for entry in team_state if int(entry.get('hp', 0)) > 0]

    def _avatar_dir(self) -> Path:
        avatar_dir = Path(self.repo.db_path).parent / 'avatars'
        avatar_dir.mkdir(parents=True, exist_ok=True)
        return avatar_dir

    def _avatar_target_path(self, user_id: str, fighter_name: str) -> Path:
        digest = hashlib.sha256(
            f"{user_id}:{fighter_name}".encode("utf-8")
        ).hexdigest()[:24]
        return self._avatar_dir() / f"{digest}.img"

    async def _write_avatar_image(self, image_ref: str, target_path: Path) -> None:
        await save_avatar(
            image_ref,
            target_path,
            allowed_roots=[Path(get_astrbot_temp_path())],
            maximum_bytes=max(1, min(20, int(self.config.get("avatar_max_mb", 5))))
            * 1024
            * 1024,
        )

    async def _save_fighter_avatar(
        self, user_id: str, fighter_name: str, image_ref: str
    ) -> dict[str, Any]:
        fighter = self.repo.get_user_fighter_by_name(user_id, fighter_name)
        if fighter is None:
            raise ValueError(
                "\u4f60\u540d\u4e0b\u6ca1\u6709\u8fd9\u4e2a\u89d2\u8272\u3002"
            )
        target_path = self._avatar_target_path(user_id, fighter_name)
        old_path = (
            Path(str(fighter.get("avatar_path") or ""))
            if fighter.get("avatar_path")
            else None
        )
        await self._write_avatar_image(image_ref, target_path)
        updated = self.repo.set_fighter_avatar_path(
            user_id, fighter_name, str(target_path)
        )
        if (
            old_path
            and old_path != target_path
            and old_path.resolve().parent == self._avatar_dir().resolve()
        ):
            with self.repo._connect() as connection:
                referenced = connection.execute(
                    "SELECT 1 FROM fighters WHERE avatar_path = ? LIMIT 1",
                    (str(old_path),),
                ).fetchone()
            if referenced is None:
                try:
                    old_path.unlink(missing_ok=True)
                except OSError:
                    logger.warning("[name_fight] failed to remove old avatar")
        return updated

    def _remember_group_user_label(self, event: AstrMessageEvent, group_id: str) -> None:
        try:
            user_id = extract_user_id(event)
            label = extract_user_label(event)
        except RuntimeError:
            return
        self.repo.set_group_user_label(group_id, user_id, label)

    def _challenge_key(self, group_id: str, defender_user_id: str) -> str:
        return f'{group_id}:{defender_user_id}'

    def _current_week_key(self) -> str:
        today = datetime.now(ZoneInfo("Asia/Shanghai")).date() - timedelta(days=7)
        iso_year, iso_week, _iso_weekday = today.isocalendar()
        return f"{iso_year}-W{iso_week:02d}"

    @staticmethod
    def _ranked_reward_message(changes: dict[str, dict[str, Any]], labels: tuple[str, str]) -> str:
        def describe(label: str, change: dict[str, Any]) -> str:
            bonus, gain = change["bonus"], change["gain"]
            detail = f"基础{gain - bonus}" + (f" + 挑战奖励{bonus}" if bonus else "")
            return f"{label} +{gain} ({detail}，现有 {change['wallet_points']})"

        return "【积分奖励】" + " | ".join(
            describe(label, changes[side]) for label, side in zip(labels, ("attacker", "defender"))
        )

    def _format_weekly_settlement_lines(self, result: dict[str, Any]) -> list[str]:
        board = '1v1' if result['board_type'] == '1v1' else '3v3'
        lines = [f'\u3010\u5468\u699c\u7ed3\u7b97\u3011{result["week_key"]} {board} \u5956\u52b1\u5df2\u53d1\u653e\u3002']
        rewards = result.get('rewards', [])
        if not rewards:
            lines.append('\u672c\u6b21\u6392\u884c\u699c\u6ca1\u6709\u53ef\u53d1\u5956\u5bf9\u8c61\u3002')
            return lines
        for reward in rewards:
            line = f"\u7b2c{reward['rank']}\u540d {reward['display_name']} +{reward['points']}\u79ef\u5206"
            if reward.get('item_name') and int(reward.get('item_quantity', 0)) > 0:
                line += f" + {reward['item_name']} x{reward['item_quantity']}"
            lines.append(line)
        return lines

    def _format_daily_settlement_lines(self, result: dict[str, Any]) -> list[str]:
        board = '1v1' if result['board_type'] == '1v1' else '3v3'
        lines = [f'\u3010\u65e5\u699c\u7ed3\u7b97\u3011{result["day_key"]} {board} \u5956\u52b1\u5df2\u53d1\u653e\u3002']
        rewards = result.get('rewards', [])
        if not rewards:
            lines.append('\u672c\u6b21\u6392\u884c\u699c\u6ca1\u6709\u53ef\u53d1\u5956\u5bf9\u8c61\u3002')
            return lines
        for reward in rewards:
            lines.append(f"\u7b2c{reward['rank']}\u540d {reward['display_name']} +{reward['points']}\u79ef\u5206")
        return lines


    def _cleanup_expired_challenges(self) -> None:
        now = time.monotonic()
        expired_keys = [key for key, challenge in self.pending_challenges.items() if challenge.get('expires_at', 0.0) < now]
        for key in expired_keys:
            self.pending_challenges.pop(key, None)
        expired_team3_keys = [key for key, challenge in self.pending_team3_challenges.items() if challenge.get('expires_at', 0.0) < now]
        for key in expired_team3_keys:
            self.pending_team3_challenges.pop(key, None)

    def _invited_fighters(
        self, challenge: dict[str, Any], defender_id: str,
    ) -> tuple[dict[str, Any], dict[str, Any]] | None:
        attacker = self.repo.get_user_fighter_by_name(
            str(challenge["challenger_user_id"]), challenge["challenger_fighter_name"]
        )
        defender = self.repo.get_user_fighter_by_name(defender_id, challenge["defender_fighter_name"])
        if (not attacker or not defender
                or attacker["id"] != challenge.get("challenger_fighter_id")
                or defender["id"] != challenge.get("defender_fighter_id")):
            return None
        return attacker, defender

    def _consume_pending_challenge(self, group_id: str, defender_user_id: str) -> dict[str, Any] | None:
        self._cleanup_expired_challenges()
        return self.pending_challenges.pop(self._challenge_key(group_id, defender_user_id), None)

    def _consume_pending_team3_challenge(self, group_id: str, defender_user_id: str) -> dict[str, Any] | None:
        self._cleanup_expired_challenges()
        return self.pending_team3_challenges.pop(self._challenge_key(group_id, defender_user_id), None)

    @staticmethod
    def _team3_ids(team: list[dict[str, Any]]) -> tuple[int, ...]:
        return tuple(fighter['id'] for fighter in team)

    def _invited_teams(
        self, challenge: dict[str, Any], defender_id: str,
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        attacker = self._get_ready_team3_fighters(str(challenge['challenger_user_id']))
        defender = self._get_ready_team3_fighters(defender_id)
        if (self._team3_ids(attacker) != challenge['challenger_team_ids']
                or self._team3_ids(defender) != challenge['defender_team_ids']):
            raise ValueError('双方出战阵容或顺序已变化，原 3v3 挑战作废，请重新发起挑战。')
        return attacker, defender

    def _format_team3_names(self, fighters: list[dict[str, Any]]) -> str:
        return ' / '.join(fighter['name'] for fighter in fighters)

    def _build_team3_status_lines(self, user_id: str) -> list[str]:
        roster = self.repo.get_user_fighters(user_id)
        lines = ['【3v3 队伍】']
        fighters_by_slot = {int(fighter['slot_index']): fighter for fighter in roster}
        if len(roster) < TEAM3_TEAM_SIZE:
            lines.append(f'当前角色: {len(roster)}/{TEAM3_TEAM_SIZE}')
            for slot in range(1, MAX_FIGHTERS_PER_USER + 1):
                fighter = fighters_by_slot.get(slot)
                if fighter is None:
                    lines.append(f'{slot}号位: 空')
                else:
                    lines.append(f'{slot}号位: {fighter["name"]} | {fighter["martial_art"]["name"]}')
            lines.append(f'至少需要 {TEAM3_TEAM_SIZE} 名角色才能参加 3v3 对战。')
            lines.append('相关操作: /创建角色 角色名 /角色列表 /切换角色 角色名 /队伍顺序 2 1 3')
            return lines
        order = self.repo.get_user_team3_order(user_id)
        lines.append(f'出战顺序: {order[0]} -> {order[1]} -> {order[2]}')
        for slot in range(1, MAX_FIGHTERS_PER_USER + 1):
            fighter = fighters_by_slot.get(slot)
            if fighter is None:
                lines.append(f'{slot}号位: 空')
            else:
                lines.append(f'{slot}号位: {fighter["name"]} | {fighter["martial_art"]["name"]}')
        team = [fighters_by_slot[slot] for slot in order if slot in fighters_by_slot]
        lines.append(f'当前阵容: {self._format_team3_names(team)}')
        lines.append('相关操作: /队伍顺序 2 1 3 /切换角色 角色名 /角色详情 角色名 /排位挑战3 @目标')
        return lines

    def _get_ready_team3_fighters(self, user_id: str) -> list[dict[str, Any]]:
        team = self.repo.get_user_team3_fighters(user_id)
        if len(team) < TEAM3_TEAM_SIZE:
            raise ValueError('你当前未凑齐 3 名出战角色，无法参加 3v3。')
        return team

    def _clone_fighter_with_hp(self, fighter: dict[str, Any], hp: int) -> dict[str, Any]:
        clone = deepcopy(fighter)
        clone['stats'] = dict(clone['stats'])
        clone['stats']['hp'] = max(1, int(hp))
        return clone

    def _is_turn_log_line(self, line: str) -> bool:
        return line.startswith('【第') and '回合】' in line

    def _chunk_team3_battle_logs(self, duel_no: int, compacted_logs: list[str], chunk_size: int = 5) -> list[str]:
        if not compacted_logs:
            return []
        intro_lines: list[str] = []
        turn_lines: list[str] = []
        outcome_lines: list[str] = []
        for line in compacted_logs:
            if self._is_turn_log_line(line):
                turn_lines.append(line)
            elif turn_lines:
                outcome_lines.append(line)
            else:
                intro_lines.append(line)

        lines = list(intro_lines)
        if turn_lines:
            for start_index in range(0, len(turn_lines), chunk_size):
                end_index = start_index + chunk_size
                lines.extend(turn_lines[start_index:end_index])
        lines.extend(outcome_lines)
        return lines

    def _battle_team3_with_result(
        self,
        attacker_label: str,
        attacker_team: list[dict[str, Any]],
        defender_label: str,
        defender_team: list[dict[str, Any]],
    ) -> tuple[list[str], str | None, list[dict[str, Any]]]:
        lines = [
            f'【3v3 阵容】{attacker_label}: {self._format_team3_names(attacker_team)} | {defender_label}: {self._format_team3_names(defender_team)}'
        ]
        attacker_index = 0
        replay_segments: list[dict[str, Any]] = []
        defender_index = 0
        attacker_hp = int(attacker_team[0]['stats']['hp'])
        defender_hp = int(defender_team[0]['stats']['hp'])
        duel_no = 1

        while attacker_index < len(attacker_team) and defender_index < len(defender_team):
            attacker_fighter = self._clone_fighter_with_hp(attacker_team[attacker_index], attacker_hp)
            defender_fighter = self._clone_fighter_with_hp(defender_team[defender_index], defender_hp)
            battle_result = self.engine.battle_with_events(attacker_fighter, defender_fighter)
            logs = battle_result["logs"]
            winner_name = battle_result["winner"]
            state = battle_result["state"]
            attacker_name = attacker_team[attacker_index]["name"]
            defender_name = defender_team[defender_index]["name"]
            lines.append(f"【第{duel_no}场】{attacker_label}·{attacker_name} vs {defender_label}·{defender_name}")
            lines.append(battle_overview_line(attacker_fighter, defender_fighter))
            lines.extend(self._chunk_team3_battle_logs(duel_no, compact_battle_logs(logs)))
            replay_segments.append({
                "fighter_a": attacker_fighter,
                "fighter_b": defender_fighter,
                "result": battle_result,
            })
            if winner_name == attacker_name:
                attacker_hp = int(state['fighter_a_hp'])
                lines.append(
                    f'【第{duel_no}场结果】{attacker_name} 击败了 {defender_name}，'
                    f'剩余气血 {attacker_hp}/{state["fighter_a_max_hp"]}。'
                )
                defender_index += 1
                if defender_index < len(defender_team):
                    defender_hp = int(defender_team[defender_index]['stats']['hp'])
                    next_name = defender_team[defender_index]['name']
                    lines.append(f'下一位由 {attacker_name} 继续迎战 {next_name}。')
            elif winner_name == defender_name:
                defender_hp = int(state['fighter_b_hp'])
                lines.append(
                    f'【第{duel_no}场结果】{defender_name} 击败了 {attacker_name}，'
                    f'剩余气血 {defender_hp}/{state["fighter_b_max_hp"]}。'
                )
                attacker_index += 1
                if attacker_index < len(attacker_team):
                    attacker_hp = int(attacker_team[attacker_index]['stats']['hp'])
                    next_name = attacker_team[attacker_index]['name']
                    lines.append(f'下一位由 {defender_name} 继续迎战 {next_name}。')
            else:
                lines.append(f'【第{duel_no}场结果】{attacker_name} 与 {defender_name} 同归于尽，双方同时退场。')
                attacker_index += 1
                defender_index += 1
                if attacker_index < len(attacker_team):
                    attacker_hp = int(attacker_team[attacker_index]['stats']['hp'])
                if defender_index < len(defender_team):
                    defender_hp = int(defender_team[defender_index]['stats']['hp'])
            duel_no += 1

        if attacker_index >= len(attacker_team) and defender_index >= len(defender_team):
            lines.append('【3v3 结果】双方三人全部退场，本场以平局收尾。')
            return lines, None, replay_segments
        if defender_index >= len(defender_team):
            lines.append(f'【3v3 结果】{attacker_label} 率先击穿对方全队，获得胜利。')
            return lines, 'attacker', replay_segments
        lines.append(f'【3v3 结果】{defender_label} 率先击穿对方全队，获得胜利。')
        return lines, 'defender', replay_segments

    async def _start_team3_battle(
        self,
        event: AstrMessageEvent,
        group_id: str,
        attacker_user_id: str,
        attacker_label: str,
        attacker_team: list[dict[str, Any]],
        defender_user_id: str,
        defender_label: str,
        defender_team: list[dict[str, Any]],
        opener: str,
        reward_enabled: bool = False,
        elo_scale: float = 1.0,
    ) -> None:
        if group_id in self._battling_groups:
            await event.send(event.plain_result('\u5f53\u524d\u5df2\u6709\u6218\u6597\u6b63\u5728\u8fdb\u884c, \u8bf7\u7a0d\u540e\u518d\u8bd5\u3002'))
            event.stop_event()
            return
        self._battling_groups.add(group_id)
        battle_task = asyncio.current_task()
        self._battle_tasks.add(battle_task)
        try:
            await event.send(event.plain_result(opener))
            await asyncio.sleep(self.broadcast_delay)
            lines, winner_side, replay_segments = self._battle_team3_with_result(attacker_label, attacker_team, defender_label, defender_team)
            winner_user_id = None
            if winner_side == 'attacker':
                winner_user_id = attacker_user_id
            elif winner_side == 'defender':
                winner_user_id = defender_user_id
            rating_change = self.repo.record_group_team3_battle(
                group_id,
                attacker_user_id,
                attacker_label,
                defender_user_id,
                defender_label,
                winner_user_id,
                elo_scale=elo_scale,
                reward_enabled=reward_enabled,
            )
            animation_sent = await self._send_battle_sequence_safe(event, replay_segments, "3v3 江湖对决回放")
            if not animation_sent:
                await self._send_lines(event, lines)
            await asyncio.sleep(self.broadcast_delay)
            await self._send_text_safe(event, (
                f'\u30103v3 \u79ef\u5206\u53d8\u5316\u3011: '
                f'{rating_change["attacker"]["name"]} {rating_change["attacker"]["delta"]:+.2f} '
                f'({rating_change["attacker"]["before"]:.2f} -> {rating_change["attacker"]["after"]:.2f}) | '
                f'{rating_change["defender"]["name"]} {rating_change["defender"]["delta"]:+.2f} '
                f'({rating_change["defender"]["before"]:.2f} -> {rating_change["defender"]["after"]:.2f})'
            ))
            if reward_enabled:
                await asyncio.sleep(self.broadcast_delay)
                await self._send_text_safe(
                    event, self._ranked_reward_message(rating_change, (attacker_label, defender_label))
                )
        finally:
            self._battling_groups.discard(group_id)
            self._battle_tasks.discard(battle_task)
            event.stop_event()

    def _battle_team_vs_boss(
        self,
        team_label: str,
        team: list[dict[str, Any]],
        boss_fighter: dict[str, Any],
        phase_label: str,
    ) -> tuple[list[str], bool, list[dict[str, Any]], int]:
        team_state = [
            {
                'fighter': deepcopy(fighter),
                'hp': int(fighter['stats']['hp']),
            }
            for fighter in team
        ]
        boss_hp = int(boss_fighter['stats']['hp'])
        lines = [boss_phase_opening_message(team_label, boss_fighter)]
        duel_no = 1

        for entry in team_state:
            if boss_hp <= 0:
                break
            if int(entry['hp']) <= 0:
                continue
            attacker = self._clone_fighter_with_hp(entry['fighter'], int(entry['hp']))
            defender = self._build_world_boss_fighter(boss_fighter, boss_hp)
            before_fighter_hp = int(attacker['stats']['hp'])
            before_boss_hp = int(defender['stats']['hp'])
            logs, winner_name, state = self.engine.battle_with_state(attacker, defender)
            fighter_name = str(entry['fighter']['name'])
            boss_name = str(boss_fighter['name'])

            lines.append(boss_duel_intro_message(phase_label, duel_no, fighter_name, boss_name))
            lines.append(battle_overview_line(attacker, defender))
            lines.extend(self._chunk_team3_battle_logs(duel_no, compact_battle_logs(logs)))

            entry['hp'] = max(0, int(state['fighter_a_hp']))
            boss_hp = max(0, int(state['fighter_b_hp']))
            lines.append(
                boss_duel_round_message(
                    phase_label,
                    fighter_name,
                    boss_name,
                    before_fighter_hp,
                    entry['hp'],
                    before_boss_hp,
                    boss_hp,
                )
            )
            lines.append(
                boss_duel_result_message(
                    phase_label,
                    fighter_name,
                    boss_name,
                    winner_name,
                    entry['hp'],
                    int(state['fighter_a_max_hp']),
                    boss_hp,
                    int(state['fighter_b_max_hp']),
                )
            )
            duel_no += 1


        return lines, boss_hp <= 0, team_state, boss_hp
    def _battle_team_vs_boss_quick(
        self,
        team_label: str,
        team: list[dict[str, Any]],
        boss_fighter: dict[str, Any],
        phase_label: str,
    ) -> tuple[list[str], bool, list[dict[str, Any]], int]:
        team_state = [
            {
                'fighter': deepcopy(fighter),
                'hp': int(fighter['stats']['hp']),
            }
            for fighter in team
        ]
        boss_hp = int(boss_fighter['stats']['hp'])
        lines = [boss_phase_opening_message(team_label, boss_fighter)]
        duel_no = 1

        for entry in team_state:
            if boss_hp <= 0:
                break
            if int(entry['hp']) <= 0:
                continue
            attacker = self._clone_fighter_with_hp(entry['fighter'], int(entry['hp']))
            defender = self._build_world_boss_fighter(boss_fighter, boss_hp)
            before_fighter_hp = int(attacker['stats']['hp'])
            before_boss_hp = int(defender['stats']['hp'])
            logs, winner_name, state = self.engine.battle_with_state(attacker, defender)
            fighter_name = str(entry['fighter']['name'])
            boss_name = str(boss_fighter['name'])

            lines.append(boss_duel_intro_message(phase_label, duel_no, fighter_name, boss_name))
            entry['hp'] = max(0, int(state['fighter_a_hp']))
            boss_hp = max(0, int(state['fighter_b_hp']))
            lines.append(
                boss_duel_round_message(
                    phase_label,
                    fighter_name,
                    boss_name,
                    before_fighter_hp,
                    entry['hp'],
                    before_boss_hp,
                    boss_hp,
                )
            )
            lines.append(
                boss_duel_result_message(
                    phase_label,
                    fighter_name,
                    boss_name,
                    winner_name,
                    entry['hp'],
                    int(state['fighter_a_max_hp']),
                    boss_hp,
                    int(state['fighter_b_max_hp']),
                )
            )
            duel_no += 1

        return lines, boss_hp <= 0, team_state, boss_hp

    async def _start_world_boss_fight(
        self,
        event: AstrMessageEvent,
        group_id: str,
        user_id: str,
        user_label: str,
        team: list[dict[str, Any]],
        activity: dict[str, Any],
        attempt_info: dict[str, int],
    ) -> None:
        if group_id in self._battling_groups:
            await event.send(event.plain_result('当前已有战斗正在进行, 请稍后再试。'))
            event.stop_event()
            return
        self._battling_groups.add(group_id)
        battle_task = asyncio.current_task()
        self._battle_tasks.add(battle_task)
        try:
            phase1_boss = self._build_world_boss_fighter(activity['phase1_payload'])
            await self._send_text_safe(event, f"【世界BOSS挑战开始】{user_label} 向 {activity['boss_name']} 发起挑战。")
            await asyncio.sleep(self.broadcast_delay)
            phase1_lines, phase1_cleared, phase1_team_state, _phase1_boss_hp = self._battle_team_vs_boss(
                user_label,
                team,
                phase1_boss,
                str((activity['phase1_payload'] or {}).get('label') or '\u4e00\u9636\u6bb5'),
            )
            await self._send_lines(event, phase1_lines)

            result_payload: dict[str, Any] = {
                'boss_name': activity['boss_name'],
                'phase1_cleared': phase1_cleared,
                'entered_phase2': False,
                'phase2_damage': 0,
                'phase2_current_hp': int(activity['phase2_current_hp']),
                'phase2_max_hp': int(activity['phase2_max_hp']),
                'total_damage': 0,
                'remaining_attempts': int(attempt_info['remaining_attempts']),
                'daily_limit': WORLD_BOSS_DAILY_LIMIT,
                'is_killed': False,
            }
            if not phase1_cleared:
                await asyncio.sleep(self.broadcast_delay)
                await self._send_text_safe(event, boss_fight_result_message(result_payload))
                return

            alive_team = self._alive_team_state(phase1_team_state)
            if not alive_team:
                await asyncio.sleep(self.broadcast_delay)
                await self._send_text_safe(event, boss_fight_result_message(result_payload))
                return

            phase2_team = [
                self._clone_fighter_with_hp(entry['fighter'], int(entry['hp']))
                for entry in alive_team
            ]
            phase2_boss = self._build_world_boss_fighter(
                activity['phase2_payload'],
                int(activity['phase2_current_hp']),
            )
            await asyncio.sleep(self.broadcast_delay)
            await self._send_text_safe(
                event,
                boss_phase_transition_message(activity['phase1_payload'], activity['phase2_payload']),
            )
            await asyncio.sleep(self.broadcast_delay)
            phase2_lines, _phase2_cleared, _phase2_team_state, phase2_boss_hp = self._battle_team_vs_boss(
                user_label,
                phase2_team,
                phase2_boss,
                str((activity['phase2_payload'] or {}).get('label') or '\u4e8c\u9636\u6bb5'),
            )
            await self._send_lines(event, phase2_lines)

            phase2_damage = max(0, int(activity['phase2_current_hp']) - max(0, int(phase2_boss_hp)))
            result_payload['entered_phase2'] = True
            result_payload['phase2_damage'] = phase2_damage

            if phase2_damage > 0:
                damage_result = self.repo.apply_group_boss_phase2_damage(activity['boss_id'], group_id, phase2_damage)
                contribution = self.repo.record_group_boss_damage(
                    activity['boss_id'],
                    group_id,
                    user_id,
                    user_label,
                    phase2_damage,
                )
                result_payload['phase2_current_hp'] = int(damage_result['after_hp'])
                result_payload['phase2_max_hp'] = int(damage_result['phase2_max_hp'])
                result_payload['total_damage'] = int(contribution['total_damage'])
                result_payload['is_killed'] = bool(damage_result['is_killed'])
                if damage_result['is_killed']:
                    await asyncio.to_thread(self.repo.settle_group_boss, group_id, activity['boss_id'])

            await asyncio.sleep(self.broadcast_delay)
            await self._send_text_safe(event, boss_fight_result_message(result_payload))
        finally:
            self._battling_groups.discard(group_id)
            self._battle_tasks.discard(battle_task)
            event.stop_event()

    async def _start_world_boss_fight_quick(
        self,
        event: AstrMessageEvent,
        group_id: str,
        user_id: str,
        user_label: str,
        team: list[dict[str, Any]],
        activity: dict[str, Any],
        attempt_info: dict[str, int],
    ) -> None:
        if group_id in self._battling_groups:
            await event.send(event.plain_result('当前已有战斗正在进行, 请稍后再试。'))
            event.stop_event()
            return
        self._battling_groups.add(group_id)
        battle_task = asyncio.current_task()
        self._battle_tasks.add(battle_task)
        try:
            phase1_boss = self._build_world_boss_fighter(activity['phase1_payload'])
            await self._send_text_safe(event, f"【世界BOSS挑战开始】{user_label} 向 {activity['boss_name']} 发起挑战。")
            await asyncio.sleep(self.broadcast_delay)
            phase1_lines, phase1_cleared, phase1_team_state, _phase1_boss_hp = self._battle_team_vs_boss_quick(
                user_label,
                team,
                phase1_boss,
                str((activity['phase1_payload'] or {}).get('label') or '一阶段'),
            )
            await self._send_lines(event, phase1_lines)

            result_payload: dict[str, Any] = {
                'boss_name': activity['boss_name'],
                'phase1_cleared': phase1_cleared,
                'entered_phase2': False,
                'phase2_damage': 0,
                'phase2_current_hp': int(activity['phase2_current_hp']),
                'phase2_max_hp': int(activity['phase2_max_hp']),
                'total_damage': 0,
                'remaining_attempts': int(attempt_info['remaining_attempts']),
                'daily_limit': WORLD_BOSS_DAILY_LIMIT,
                'is_killed': False,
            }
            if not phase1_cleared:
                await asyncio.sleep(self.broadcast_delay)
                await self._send_text_safe(event, boss_fight_result_message(result_payload))
                return

            alive_team = self._alive_team_state(phase1_team_state)
            if not alive_team:
                await asyncio.sleep(self.broadcast_delay)
                await self._send_text_safe(event, boss_fight_result_message(result_payload))
                return

            phase2_team = [
                self._clone_fighter_with_hp(entry['fighter'], int(entry['hp']))
                for entry in alive_team
            ]
            phase2_boss = self._build_world_boss_fighter(
                activity['phase2_payload'],
                int(activity['phase2_current_hp']),
            )
            await asyncio.sleep(self.broadcast_delay)
            await self._send_text_safe(
                event,
                boss_phase_transition_message(activity['phase1_payload'], activity['phase2_payload']),
            )
            await asyncio.sleep(self.broadcast_delay)
            phase2_lines, _phase2_cleared, _phase2_team_state, phase2_boss_hp = self._battle_team_vs_boss_quick(
                user_label,
                phase2_team,
                phase2_boss,
                str((activity['phase2_payload'] or {}).get('label') or '二阶段'),
            )
            await self._send_lines(event, phase2_lines)

            phase2_damage = max(0, int(activity['phase2_current_hp']) - max(0, int(phase2_boss_hp)))
            result_payload['entered_phase2'] = True
            result_payload['phase2_damage'] = phase2_damage

            if phase2_damage > 0:
                damage_result = self.repo.apply_group_boss_phase2_damage(activity['boss_id'], group_id, phase2_damage)
                contribution = self.repo.record_group_boss_damage(
                    activity['boss_id'],
                    group_id,
                    user_id,
                    user_label,
                    phase2_damage,
                )
                result_payload['phase2_current_hp'] = int(damage_result['after_hp'])
                result_payload['phase2_max_hp'] = int(damage_result['phase2_max_hp'])
                result_payload['total_damage'] = int(contribution['total_damage'])
                result_payload['is_killed'] = bool(damage_result['is_killed'])
                if damage_result['is_killed']:
                    await asyncio.to_thread(self.repo.settle_group_boss, group_id, activity['boss_id'])

            await asyncio.sleep(self.broadcast_delay)
            await self._send_text_safe(event, boss_fight_result_message(result_payload))
        finally:
            self._battling_groups.discard(group_id)
            self._battle_tasks.discard(battle_task)
            event.stop_event()

    async def _try_consume_avatar_upload(self, event: AstrMessageEvent) -> bool:
        user_id = await self._require_user_id(event)
        if user_id is None:
            return True
        pending = self._consume_pending_avatar_upload(user_id, consume=False)
        if pending is None:
            return False
        image_ref = extract_first_image_ref(event)
        if not image_ref:
            return False
        pending = self._consume_pending_avatar_upload(user_id, consume=True)
        if pending is None:
            return False
        try:
            fighter = await self._save_fighter_avatar(user_id, pending['fighter_name'], image_ref)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return True
        except Exception as exc:
            logger.warning(f'[name_fight] save avatar failed: {exc!r}')
            await event.send(event.plain_result('头像保存失败，请换一张图片再试。'))
            event.stop_event()
            return True
        await self._send_fighter_summary_safe(
            event,
            fighter,
            False,
            prefix_lines=[f'【头像已更新】{fighter["name"]} 的头像已保存；再次设置会覆盖旧图片。'],
        )
        event.stop_event()
        return True

    async def _send_text_safe(self, event: AstrMessageEvent, text: str) -> bool:
        try:
            await event.send(event.plain_result(text))
            return True
        except Exception as exc:
            logger.warning(f'[name_fight] send text failed, retry once: {exc!r}')
            await asyncio.sleep(min(0.5, self.broadcast_delay))
            try:
                await event.send(event.plain_result(text))
                return True
            except Exception as retry_exc:
                logger.warning(f'[name_fight] send text dropped after retry: {retry_exc!r}')
                return False

    async def _send_lines(self, event: AstrMessageEvent, lines: list[str]) -> None:
        for index, line in enumerate(lines):
            sent = await self._send_text_safe(event, line)
            if not sent:
                continue
            if index + 1 < len(lines):
                await asyncio.sleep(self.broadcast_delay)

    async def _send_fighter_summary_safe(
        self,
        event: AstrMessageEvent,
        fighter: dict,
        created: bool = False,
        prefix_lines: list[str] | None = None,
        suffix_lines: list[str] | None = None,
    ) -> None:
        import os

        rating_raw = float(fighter.get("star_rating", 3.0))
        breakthrough = int(fighter.get("breakthrough_stage", 0) or 0)

        # 5 鏄熷強浠ヤ笂瑙掕壊锛氬彂鍥剧墖 + 鍓嶅悗闄勫甫鏂囧瓧
        if rating_raw >= 5.0 or breakthrough > 0:
            data_dir = str(Path(__file__).parent / "data")
            image_path = None
            try:
                from .render_profile import render_star_card

                image_path = await asyncio.to_thread(
                    render_star_card, fighter, data_dir, get_astrbot_temp_path()
                )
            except Exception as e:
                logger.error(f"[name_fight] render star card failed: {e}")

            if image_path and os.path.exists(image_path):
                try:
                    from astrbot.api.message_components import Image

                    # 鍏堝彂鍓嶇紑鏂囧瓧锛堝鏋滄湁锛?
                    if prefix_lines:
                        await self._send_text_safe(event, join_lines(prefix_lines))
                    # 鍙戝浘鐗?
                    res = event.make_result()
                    res.chain.append(Image.fromFileSystem(image_path))
                    await event.send(res)
                    # 鍐嶅彂鍚庣紑鏂囧瓧锛堝鏋滄湁锛屾瘮濡傞€夎鑹叉彁绀猴級
                    if suffix_lines:
                        await self._send_text_safe(event, join_lines(suffix_lines))
                    return
                except Exception as e:
                    logger.warning(
                        f"[name_fight] Failed to send image, fallback to text: {e}"
                    )
                finally:
                    Path(image_path).unlink(missing_ok=True)

        # 4星及以下，或图片发送失败时：回退纯文字
        lines = list(prefix_lines) if prefix_lines else []
        lines.extend(fighter_summary_lines(fighter, created))
        if suffix_lines:
            lines.extend(suffix_lines)
        await self._send_text_safe(event, join_lines(lines))

    async def _send_image_path_safe(self, event: AstrMessageEvent, image_path: str) -> bool:
        if not image_path or not os.path.exists(image_path):
            return False
        try:
            from astrbot.api.message_components import Image
            res = event.make_result()
            res.chain.append(Image.fromFileSystem(image_path))
            await event.send(res)
            return True
        except Exception as exc:
            logger.warning(f"[name_fight] failed to send image: {exc}")
            return False

    async def _send_battle_animation_safe(
        self,
        event: AstrMessageEvent,
        attacker: dict[str, Any],
        defender: dict[str, Any],
        replay_state: dict[str, Any],
        title: str = "江湖对决回放",
    ) -> bool:
        if not self.config.get("enable_gif", True):
            return False
        try:
            data_dir = get_astrbot_temp_path()
            if __package__:
                from .web_battle_renderer import render_battle_animation
            else:
                from web_battle_renderer import render_battle_animation
        except Exception as exc:
            logger.warning(
                f"[name_fight] animation unavailable, fallback to text: {exc!r}"
            )
            return False
        return await self._render_and_send_battle(
            event,
            render_battle_animation,
            attacker,
            defender,
            replay_state,
            data_dir,
            title,
        )

    async def _send_battle_sequence_safe(
        self,
        event: AstrMessageEvent,
        segments: list[dict[str, Any]],
        title: str = "江湖对决回放",
    ) -> bool:
        if not segments:
            return False
        for index, segment in enumerate(segments, 1):
            attacker = segment["fighter_a"]
            defender = segment["fighter_b"]
            result = segment["result"]
            label = (
                f"{title} - 第 {index}/{len(segments)} 场\n"
                f"{attacker['name']} vs {defender['name']}"
            )
            await event.send(event.plain_result(label))
            sent = await self._send_battle_animation_safe(
                event, attacker, defender, result, label
            )
            if not sent:
                # Only replay the failed bout as text; earlier GIFs were delivered.
                await self._send_lines(event, compact_battle_logs(result["logs"]))
        # Every bout is handled, including any per-bout text fallback.
        return True

    async def _render_and_send_battle(
        self, event: AstrMessageEvent, renderer: Any, *args: Any
    ) -> bool:
        if not self.config.get("enable_gif", True):
            return False
        try:
            await asyncio.wait_for(self._render_slots.acquire(), timeout=5)
        except TimeoutError:
            return False
        image_path = None
        started = time.perf_counter()
        render_task = asyncio.create_task(asyncio.to_thread(renderer, *args))

        self._render_tasks.add(render_task)

        def release_slot(task: asyncio.Task) -> None:
            self._render_slots.release()
            self._render_tasks.discard(task)

        render_task.add_done_callback(release_slot)

        def discard_result(task: asyncio.Task) -> None:
            if not task.cancelled():
                try:
                    path = task.result()
                    if path:
                        Path(path).unlink(missing_ok=True)
                except Exception as exc:
                    logger.warning(
                        f"[name_fight] cancelled render cleanup failed: {exc!r}"
                    )

        try:
            try:
                image_path = await asyncio.wait_for(
                    asyncio.shield(render_task),
                    timeout=max(
                        5, min(300, float(self.config.get("render_timeout", 120)))
                    ),
                )
            except (asyncio.CancelledError, TimeoutError):
                # Threads finish independently; remove a late output after cancellation.
                render_task.add_done_callback(discard_result)
                raise
            if not image_path:
                return False
            generated = time.perf_counter()
            size = Path(image_path).stat().st_size
            logger.info(
                f"[name_fight] GIF generated in {generated - started:.2f}s, bytes={size}"
            )
            try:
                sent = await asyncio.wait_for(
                    self._send_image_path_safe(event, image_path), timeout=45
                )
            finally:
                logger.info(
                    f"[name_fight] GIF send API elapsed={time.perf_counter() - generated:.2f}s"
                )
            return sent
        except Exception as exc:
            logger.warning(f"[name_fight] battle animation failed: {exc!r}")
            return False
        finally:
            if image_path:
                Path(image_path).unlink(missing_ok=True)

    async def _send_world_boss_cards_safe(self, event: AstrMessageEvent, activity: dict[str, Any]) -> None:
        data_dir = os.path.join(os.path.dirname(__file__), 'data')
        candidates = [
            'boss_phase1_template.jpg',
            'boss_phase2_template.jpg',
        ]
        for filename in candidates:
            image_path = os.path.join(data_dir, filename)
            if os.path.exists(image_path):
                await self._send_image_path_safe(event, image_path)



    async def _start_battle(
        self,
        event: AstrMessageEvent,
        group_id: str,
        attacker: dict[str, Any],
        defender: dict[str, Any],
        opener: str,
        reward_users: tuple[str, str] | None = None,
        reward_labels: tuple[str, str] | None = None,
        elo_scale: float = 1.0,
    ) -> None:
        if group_id in self._battling_groups:
            await event.send(event.plain_result('\u5f53\u524d\u5df2\u6709\u6218\u6597\u6b63\u5728\u8fdb\u884c, \u8bf7\u7a0d\u540e\u518d\u8bd5\u3002'))
            event.stop_event()
            return
        self._battling_groups.add(group_id)
        battle_task = asyncio.current_task()
        self._battle_tasks.add(battle_task)
        try:
            await event.send(event.plain_result(opener))
            await asyncio.sleep(self.broadcast_delay)
            await event.send(event.plain_result(battle_overview_line(attacker, defender)))
            await asyncio.sleep(self.broadcast_delay)
            battle_result = self.engine.battle_with_events(attacker, defender)
            logs = battle_result["logs"]
            winner_name = battle_result["winner"]
            ranked_fighters = None
            if reward_users is not None:
                ranked_fighters = ((reward_users[0], attacker["id"]), (reward_users[1], defender["id"]))
            try:
                rating_change = self.repo.record_group_battle(
                    group_id, attacker["name"], defender["name"], winner_name,
                    elo_scale=elo_scale, ranked_fighters=ranked_fighters,
                )
            except ValueError as exc:
                await self._send_text_safe(event, str(exc))
                return
            animation_sent = await self._send_battle_animation_safe(event, attacker, defender, battle_result)
            if not animation_sent:
                await self._send_lines(event, compact_battle_logs(logs))
            attacker_change = rating_change['attacker']
            defender_change = rating_change['defender']
            await asyncio.sleep(self.broadcast_delay)
            await self._send_text_safe(event, (
                f'\u3010\u79ef\u5206\u53d8\u5316\u3011: '
                f'{attacker_change["name"]} {attacker_change["delta"]:+.2f} '
                f'({attacker_change["before"]:.2f} -> {attacker_change["after"]:.2f}) | '
                f'{defender_change["name"]} {defender_change["delta"]:+.2f} '
                f'({defender_change["before"]:.2f} -> {defender_change["after"]:.2f})'
            ))
            if reward_users is not None:
                labels = reward_labels or (attacker["name"], defender["name"])
                await asyncio.sleep(self.broadcast_delay)
                await self._send_text_safe(event, self._ranked_reward_message(rating_change, labels))
        finally:
            self._battling_groups.discard(group_id)
            self._battle_tasks.discard(battle_task)
            event.stop_event()

    @filter.command('fhelp', alias={'帮助'})
    async def help_command(self, event: AstrMessageEvent):
        await event.send(event.plain_result(join_lines(HELP_LINES)))
        event.stop_event()


    @filter.command('fguide', alias={'教程'})
    async def guide_command(self, event: AstrMessageEvent):
        await event.send(event.plain_result(join_lines(GUIDE_LINES)))
        event.stop_event()

    @filter.command('bosshelp', alias={'boss帮助', '世界boss帮助', '世界BOSS帮助'})
    async def boss_help_command(self, event: AstrMessageEvent):
        await event.send(event.plain_result(boss_help_message()))
        event.stop_event()

    @filter.command('create', alias={'\u521b\u5efa\u89d2\u8272'})
    async def create_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('\u7528\u6cd5: /\u521b\u5efa\u89d2\u8272 \u89d2\u8272\u540d'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        fighter_name = parts[1].strip()
        if await self._has_paid_candidate(event, user_id):
            return
        roster = self.repo.get_user_fighters(user_id)
        if len(roster) >= MAX_FIGHTERS_PER_USER:
            try:
                fighter = self.repo.generate_preview_fighter(fighter_name)
            except ValueError as exc:
                await event.send(event.plain_result(str(exc)))
                event.stop_event()
                return
            self.pending_creations[user_id] = {
                'fighter': fighter,
                'slots': {f["slot_index"]: f["id"] for f in roster},
                'expires_at': time.monotonic() + PENDING_CREATE_TIMEOUT,
            }
            await self._send_fighter_summary_safe(
                event, fighter, True, 
                suffix_lines=[pending_replace_message(fighter_name, roster, int(PENDING_CREATE_TIMEOUT))]
            )
            event.stop_event()
            return
        try:
            fighter = self.repo.create_fighter_for_user(user_id, fighter_name)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_fighter_summary_safe(event, fighter, True)
        event.stop_event()

    @filter.command('choose', alias={'\u9009\u62e9\u89d2\u8272'})
    async def choose_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or len(parts[1]) != 1 or not parts[1].isdecimal():
            await event.send(event.plain_result('\u7528\u6cd5: /\u9009\u62e9\u89d2\u8272 \u5e8f\u53f7'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        pending = self._consume_pending_creation(user_id)
        if pending is None:
            await event.send(event.plain_result('\u4f60\u5f53\u524d\u6ca1\u6709\u5f85\u786e\u8ba4\u7684\u5019\u9009\u89d2\u8272\u3002'))
            event.stop_event()
            return
        slot_index = int(parts[1].strip())
        if slot_index < 1 or slot_index > MAX_FIGHTERS_PER_USER:
            await event.send(event.plain_result(f'\u5e8f\u53f7\u8303\u56f4\u53ea\u80fd\u5728 1 \u5230 {MAX_FIGHTERS_PER_USER} \u4e4b\u95f4\u3002'))
            event.stop_event()
            return
        try:
            old_name, fighter = self.repo.replace_fighter_for_user(
                user_id, slot_index, prepared_fighter=pending['fighter'],
                expected_fighter_id=pending['slots'].get(slot_index, -1),
            )
        except StalePreviewError:
            roster = self.repo.get_user_fighters(user_id)
            pending["slots"] = {f["slot_index"]: f["id"] for f in roster}
            pending["expires_at"] = time.monotonic() + PENDING_CREATE_TIMEOUT
            await event.send(event.plain_result(
                "该栏位的角色已变化，未替换任何角色。请核对最新列表后重新选择。\n"
                + pending_replace_message(pending["fighter"]["name"], roster, int(PENDING_CREATE_TIMEOUT))
            ))
            event.stop_event()
            return
        except ValueError as exc:
            message = str(exc)
            preview = pending["fighter"]
            if preview.get("summon_item_id") == "special_summon_token" and self.repo.get_fighter_by_name(preview["name"]):
                pending["expires_at"] = time.monotonic() + PENDING_CREATE_TIMEOUT
                message += f"。请在 {int(PENDING_CREATE_TIMEOUT)} 秒内用 /特殊召唤令 新角色名 改名，保留原候选且不再扣令。"
            await event.send(event.plain_result(message))
            event.stop_event()
            return
        self.pending_creations.pop(user_id, None)
        prefix = f'\u3010\u89d2\u8272\u66f4\u66ff\u3011\u5df2\u7528\u3010{fighter["name"]}\u3011\u9876\u66ff\u3010{old_name}\u3011\u5165\u5217\uff0c\u5e76\u81ea\u52a8\u8bbe\u4e3a\u5f53\u524d\u51fa\u6218\u89d2\u8272\u3002'
        await self._send_fighter_summary_safe(event, fighter, False, prefix_lines=[prefix])
        event.stop_event()

    @filter.command('roster', alias={'\u89d2\u8272\u5217\u8868'})
    async def roster_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        fighters = self.repo.get_user_fighters(user_id)
        await event.send(event.plain_result(roster_message(fighters, MAX_FIGHTERS_PER_USER)))
        event.stop_event()

    @filter.command('use', alias={'\u5207\u6362\u89d2\u8272'})
    async def use_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('\u7528\u6cd5: /\u5207\u6362\u89d2\u8272 \u89d2\u8272\u540d'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        fighter_name = parts[1].strip()
        try:
            fighter = self.repo.set_active_fighter(user_id, fighter_name)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await event.send(event.plain_result(f'\u5f53\u524d\u51fa\u6218\u89d2\u8272\u5df2\u5207\u6362\u4e3a\u3010{fighter["name"]}\u3011\u3002'))
        event.stop_event()

    @filter.command('profile', alias={'\u89d2\u8272\u8be6\u60c5'})
    async def profile_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        if len(parts) == 1:
            fighters = self.repo.get_user_fighters(user_id)
            await event.send(event.plain_result(roster_message(fighters, MAX_FIGHTERS_PER_USER)))
            event.stop_event()
            return
        fighter_name = parts[1].strip()
        fighter = self.repo.get_fighter_by_name(fighter_name)
        if fighter is None or not self.repo.user_owns_fighter(user_id, fighter_name):
            await event.send(event.plain_result('\u4f60\u540d\u4e0b\u6ca1\u6709\u8fd9\u4e2a\u89d2\u8272\u3002'))
            event.stop_event()
            return
        await self._send_fighter_summary_safe(event, fighter, False)
        event.stop_event()

    @filter.command('textprofile', alias={'文字档案'})
    async def textprofile_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        if len(parts) == 1:
            fighters = self.repo.get_user_fighters(user_id)
            await event.send(event.plain_result(roster_message(fighters, MAX_FIGHTERS_PER_USER)))
            event.stop_event()
            return
        fighter_name = parts[1].strip()
        fighter = self.repo.get_fighter_by_name(fighter_name)
        if fighter is None or not self.repo.user_owns_fighter(user_id, fighter_name):
            await event.send(event.plain_result('你名下没有这个角色。'))
            event.stop_event()
            return
        await self._send_text_safe(event, join_lines(fighter_summary_lines(fighter, False)))
        event.stop_event()

    @filter.command('avatar', alias={'设置头像'})
    async def avatar_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('用法: /设置头像 角色名'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        fighter_name = parts[1].strip()
        if not self.repo.user_owns_fighter(user_id, fighter_name):
            await event.send(event.plain_result('你名下没有这个角色。'))
            event.stop_event()
            return
        image_ref = extract_first_image_ref(event)
        if image_ref:
            try:
                fighter = await self._save_fighter_avatar(user_id, fighter_name, image_ref)
            except ValueError as exc:
                await event.send(event.plain_result(str(exc)))
                event.stop_event()
                return
            except Exception as exc:
                logger.warning(f'[name_fight] save avatar failed: {exc!r}')
                await event.send(event.plain_result('头像保存失败，请换一张图片再试。'))
                event.stop_event()
                return
            await self._send_fighter_summary_safe(
                event,
                fighter,
                False,
                prefix_lines=[f'【头像已更新】{fighter["name"]} 的头像已保存；再次设置会覆盖旧图片。'],
            )
            event.stop_event()
            return
        self.pending_avatar_uploads[user_id] = {
            'fighter_name': fighter_name,
            'expires_at': time.monotonic() + AVATAR_UPLOAD_TIMEOUT,
        }
        await event.send(event.plain_result(f'【等待上传】请在 {int(AVATAR_UPLOAD_TIMEOUT)} 秒内单独发送一张图片，用作【{fighter_name}】的头像。'))
        event.stop_event()

    @filter.command('signin', alias={'签到'})
    @filter.command('signin', alias={'签到'})
    @filter.command('signin', alias={'\u7b7e\u5230'})
    async def signin_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        today = datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat()
        try:
            wallet = self.repo.claim_daily_signin(user_id, today)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await event.send(event.plain_result(f"\u3010\u7b7e\u5230\u6210\u529f\u3011\u83b7\u5f97 {wallet['gained']} \u79ef\u5206, \u5f53\u524d\u5171\u6709 {wallet['points']} \u79ef\u5206\u3002"))
        event.stop_event()

    @filter.command('wallet', alias={'\u79ef\u5206'})
    async def wallet_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        await event.send(event.plain_result(wallet_message(self.repo.get_user_wallet(user_id))))
        event.stop_event()

    @filter.regex(r'^(?:[/!?？])?(?:赠送|gift)(?=\s|[0-9+-]|$)', priority=20)
    async def gift_mention_fallback(self, event: AstrMessageEvent):
        """Handle commands whose bot mention was removed from message_str."""
        await self.gift_command(event)

    @filter.command('gift', alias={'\u8d60\u9001'})
    async def gift_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        target_user_id = extract_mentioned_user_id(event)
        if target_user_id is None:
            await event.send(event.plain_result('\u7528\u6cd5: /\u8d60\u9001 @\u5bf9\u65b9 100'))
            event.stop_event()
            return
        if target_user_id == user_id:
            await event.send(event.plain_result('\u4e0d\u80fd\u7ed9\u81ea\u5df1\u8d60\u9001\u79ef\u5206\u3002'))
            event.stop_event()
            return
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split()
        collapsed = re.fullmatch(r'(?:[/!?？])?(?:赠送|gift)\s*([+-]?\d+)\s*', text, flags=re.IGNORECASE)
        if collapsed:
            amount_text = collapsed.group(1)
        elif len(parts) >= 2:
            amount_text = parts[-1]
        else:
            await event.send(event.plain_result('用法: /赠送 @对方 100'))
            event.stop_event()
            return
        try:
            amount = int(amount_text)
        except ValueError:
            await event.send(event.plain_result('\u8d60\u9001\u79ef\u5206\u5fc5\u987b\u662f\u6b63\u6574\u6570\u3002'))
            event.stop_event()
            return
        if amount <= 0:
            await event.send(event.plain_result('\u8d60\u9001\u79ef\u5206\u5fc5\u987b\u662f\u6b63\u6574\u6570\u3002'))
            event.stop_event()
            return
        receiver_label = self.repo.get_group_user_label(group_id, target_user_id) or f'QQ:{target_user_id}'
        sender_label = extract_user_label(event)
        try:
            result = self.repo.transfer_points(user_id, target_user_id, amount)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        self.repo.set_group_user_label(group_id, user_id, sender_label)
        await event.send(event.plain_result(
            f'\u3010\u8d60\u9001\u6210\u529f\u3011{sender_label} \u5411 {receiver_label} \u8d60\u9001\u4e86 {result["amount"]} \u79ef\u5206\u3002'
            f' \u4f60\u5f53\u524d\u5269\u4f59 {result["sender_points"]} \u79ef\u5206\uff0c\u5bf9\u65b9\u5f53\u524d\u5171\u6709 {result["receiver_points"]} \u79ef\u5206\u3002'
        ))
        event.stop_event()

    @filter.command('bag', alias={'\u80cc\u5305'})
    async def bag_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        await event.send(event.plain_result(bag_message(self.repo.get_user_items(user_id))))
        event.stop_event()

    @filter.command('shop', alias={'\u5546\u5e97'})
    async def shop_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        wallet = self.repo.get_user_wallet(user_id)
        await event.send(event.plain_result(shop_message(self.repo.get_shop_items(), int(wallet.get('points', 0)))))
        event.stop_event()

    @filter.command('buy', alias={'\u8d2d\u4e70'})
    async def buy_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split()
        if len(parts) < 2:
            await event.send(event.plain_result('\u7528\u6cd5: /\u8d2d\u4e70 \u9053\u5177\u540d \u6570\u91cf'))
            event.stop_event()
            return
        quantity = 1
        if len(parts) >= 3:
            try:
                quantity = int(parts[-1])
                item_name = ' '.join(parts[1:-1]).strip()
            except ValueError:
                item_name = ' '.join(parts[1:]).strip()
        else:
            item_name = parts[1].strip()
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.buy_item(user_id, item_name, quantity)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await event.send(event.plain_result(
            f"\u3010\u8d2d\u4e70\u6210\u529f\u3011{result['item_name']} x{result['quantity']}, \u82b1\u8d39 {result['cost']} \u79ef\u5206, \u5f53\u524d\u5269\u4f59 {result['points']}\u3002"
        ))
        event.stop_event()

    @filter.command('feed', alias={'\u5582\u517b'})
    async def feed_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        # Item keys are single tokens. Parse from the right to preserve spaces in names.
        target = parts[1].rsplit(maxsplit=1) if len(parts) == 2 else []
        quantity = 1
        if len(target) == 2:
            try:
                quantity = int(target[1])
            except ValueError:
                pass
            else:
                target = target[0].rsplit(maxsplit=1)
        if len(target) != 2:
            await event.send(event.plain_result('\u7528\u6cd5: /\u5582\u517b \u89d2\u8272\u540d \u9053\u5177\u540d [\u6570\u91cf]'))
            event.stop_event()
            return
        fighter_name, item_name = target
        if item_name == '星尘丹':
            await event.send(event.plain_result('请选择具体道具：小星尘丹或中星尘丹。'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.feed_fighter_star_exp(user_id, fighter_name, item_name, quantity)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, feed_result_message(result))
        event.stop_event()

    @filter.command('break', alias={'\u7a81\u7834'})
    async def break_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('\u7528\u6cd5: /\u7a81\u7834 \u89d2\u8272\u540d'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.breakthrough_fighter(user_id, parts[1].strip())
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, breakthrough_message(result))
        event.stop_event()

    @filter.command('randommartial', alias={'随机换武学', '洗髓符'})
    async def random_martial_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('用法: /随机换武学 角色名'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.reroll_loadout_random(user_id, parts[1].strip(), 'martial_art', 'martial_token_basic')
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, loadout_reroll_message(result))
        event.stop_event()

    @filter.command('swapneigong', alias={'换内功'})
    async def swap_neigong_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('用法: /换内功 角色名'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.reroll_loadout_random(user_id, parts[1].strip(), 'neigong', 'martial_token_type')
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, loadout_reroll_message(result))
        event.stop_event()

    @filter.command('swapqinggong', alias={'换轻功'})
    async def swap_qinggong_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('用法: /换轻功 角色名'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.reroll_loadout_random(user_id, parts[1].strip(), 'qinggong', 'martial_token_type')
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, loadout_reroll_message(result))
        event.stop_event()

    @filter.command('swapmartial', alias={'换武功'})
    async def swap_martial_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('用法: /换武功 角色名'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.reroll_loadout_random(user_id, parts[1].strip(), 'martial_art', 'martial_token_type')
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, loadout_reroll_message(result))
        event.stop_event()

    @filter.command('secttoken', alias={'换宗令'})
    async def sect_token_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=2)
        if len(parts) != 3:
            await event.send(event.plain_result('用法: /换宗令 内功|轻功|武功 角色名'))
            event.stop_event()
            return
        category_map = {'内功': 'neigong', '轻功': 'qinggong', '武功': 'martial_art'}
        category = category_map.get(parts[1].strip())
        if category is None:
            await event.send(event.plain_result('指定类型只能是 内功、轻功 或 武功。'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.reroll_loadout_random(user_id, parts[2].strip(), category, 'martial_token_type')
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, loadout_reroll_message(result))
        event.stop_event()

    @filter.command('reroll', alias={'洗武学'})
    async def reroll_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        target = parts[1].rsplit(maxsplit=1) if len(parts) == 2 else []
        if len(target) != 2:
            await event.send(event.plain_result('\u7528\u6cd5: /\u6d17\u6b66\u5b66 \u89d2\u8272\u540d \u521d\u7ea7|\u4e2d\u7ea7'))
            event.stop_event()
            return
        fighter_name, mode = target
        item_name = '\u6d17\u9ad3\u7b26' if mode == '\u521d\u7ea7' else '\u6362\u5b97\u4ee4' if mode == '\u4e2d\u7ea7' else ''
        if not item_name:
            await event.send(event.plain_result('\u6d17\u7ec3\u7b49\u7ea7\u53ea\u80fd\u662f \u521d\u7ea7 \u6216 \u4e2d\u7ea7'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        try:
            result = self.repo.reroll_martial_random(user_id, fighter_name, item_name)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._send_text_safe(event, martial_reroll_message(result))
        event.stop_event()

    @filter.command('reroll3', alias={'\u9ad8\u7ea7\u6d17\u6b66\u5b66', '\u81ea\u9009\u6362\u6b66\u5b66', '\u5929\u673a\u6b8b\u5377'})
    async def reroll3_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2:
            await event.send(event.plain_result('\u7528\u6cd5: /\u9ad8\u7ea7\u6d17\u6b66\u5b66 \u89d2\u8272\u540d  \u6216 /\u5929\u673a\u6b8b\u5377 \u6b66\u529f|\u5185\u529f|\u8f7b\u529f \u89d2\u8272\u540d'))
            event.stop_event()
            return
        command_name = parts[0].lstrip('/!?？')
        category = None if command_name == '天机残卷' else 'martial_art'
        await self._start_martial_choice(event, parts[1], category)

    @filter.command('rerollneigong3', alias={'\u9ad8\u7ea7\u6d17\u5185\u529f', '\u81ea\u9009\u6362\u5185\u529f'})
    async def reroll_neigong3_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('\u7528\u6cd5: /\u9ad8\u7ea7\u6d17\u5185\u529f \u89d2\u8272\u540d'))
            event.stop_event()
            return
        await self._start_martial_choice(event, parts[1].strip(), 'neigong')

    @filter.command('rerollqinggong3', alias={'\u9ad8\u7ea7\u6d17\u8f7b\u529f', '\u81ea\u9009\u6362\u8f7b\u529f'})
    async def reroll_qinggong3_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('\u7528\u6cd5: /\u9ad8\u7ea7\u6d17\u8f7b\u529f \u89d2\u8272\u540d'))
            event.stop_event()
            return
        await self._start_martial_choice(event, parts[1].strip(), 'qinggong')

    @filter.command('choicecroll', alias={'\u5929\u673a\u6b8b\u5377\u81ea\u9009'})
    async def choice_scroll_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=2)
        if len(parts) != 3:
            await event.send(event.plain_result('\u7528\u6cd5: /\u5929\u673a\u6b8b\u5377\u81ea\u9009 \u6b66\u529f|\u5185\u529f|\u8f7b\u529f \u89d2\u8272\u540d'))
            event.stop_event()
            return
        category_map = {'\u6b66\u529f': 'martial_art', '\u5185\u529f': 'neigong', '\u8f7b\u529f': 'qinggong'}
        category = category_map.get(parts[1].strip())
        if category is None:
            await event.send(event.plain_result('\u6307\u5b9a\u7c7b\u578b\u53ea\u80fd\u662f \u6b66\u529f\u3001\u5185\u529f \u6216 \u8f7b\u529f\u3002'))
            event.stop_event()
            return
        await self._start_martial_choice(event, parts[2].strip(), category)

    @filter.command('pick', alias={'\u9009\u62e9\u6b66\u5b66'})
    async def pick_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or len(parts[1]) != 1 or not parts[1].isdecimal():
            await event.send(event.plain_result('\u7528\u6cd5: /\u9009\u62e9\u6b66\u5b66 1|2|3'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        pending = self._consume_pending_martial_choice(user_id)
        if pending is None:
            await event.send(event.plain_result('\u4f60\u5f53\u524d\u6ca1\u6709\u5f85\u9009\u7684\u5929\u673a\u6b8b\u5377\u5019\u9009\uff0c\u8bf7\u5148\u4f7f\u7528 /\u5929\u673a\u6b8b\u5377 \u6216 /\u9ad8\u7ea7\u6d17\u5185\u529f/\u9ad8\u7ea7\u6d17\u8f7b\u529f\u3002'))
            event.stop_event()
            return
        choice = int(parts[1].strip())
        if choice < 1 or choice > len(pending['options']):
            await event.send(event.plain_result('\u5019\u9009\u5e8f\u53f7\u8d85\u51fa\u8303\u56f4'))
            event.stop_event()
            return
        selected_entry = pending['options'][choice - 1]
        try:
            result = self.repo.apply_loadout_choice(
                user_id, pending['fighter_name'], pending['category'], selected_entry['id'],
                expected_fighter_id=pending['fighter_id'], expected_entry_id=pending['old_entry']['id'],
            )
        except ValueError as exc:
            self.pending_martial_choices.pop(user_id, None)
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        self.pending_martial_choices.pop(user_id, None)
        await self._send_text_safe(event, f"\u3010\u9009\u62e9\u5b8c\u6210\u3011{pending['fighter_name']} \u5df2\u5c06{result['target_label']}\u66f4\u6362\u4e3a\u3010{selected_entry['name']}\u3011\u3002")
        event.stop_event()

    @filter.command('c', alias={'challenge', '\u6392\u4f4d\u6311\u6218'})
    async def challenge_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('\u7528\u6cd5: /\u6392\u4f4d\u6311\u6218 \u76ee\u6807\u89d2\u8272\u540d'))
            event.stop_event()
            return
        challenger_user_id = await self._require_user_id(event)
        if challenger_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        challenger_label = extract_user_label(event)
        challenger = self.repo.get_active_fighter(challenger_user_id)
        if challenger is None:
            await event.send(event.plain_result('\u4f60\u8fd8\u6ca1\u6709\u53ef\u51fa\u6218\u89d2\u8272\uff0c\u8bf7\u5148\u521b\u5efa\u5e76\u9009\u62e9\u89d2\u8272\u3002'))
            event.stop_event()
            return
        target_name = parts[1].strip()
        defender = self.repo.get_fighter_by_name(target_name)
        if defender is None:
            await event.send(event.plain_result('\u76ee\u6807\u89d2\u8272\u4e0d\u5b58\u5728\uff0c\u65e0\u6cd5\u53d1\u8d77\u6311\u6218\u3002'))
            event.stop_event()
            return
        defender_user_id = self.repo.get_owner_user_id_by_fighter_name(target_name)
        if defender_user_id is None:
            await event.send(event.plain_result('\u76ee\u6807\u89d2\u8272\u672a\u7ed1\u5b9a\u62e5\u6709\u8005\uff0c\u6682\u65f6\u65e0\u6cd5\u6311\u6218\u3002'))
            event.stop_event()
            return
        if defender_user_id == challenger_user_id:
            await event.send(event.plain_result('\u4e0d\u80fd\u6311\u6218\u81ea\u5df1\u7684\u89d2\u8272\u3002'))
            event.stop_event()
            return
        self._cleanup_expired_challenges()
        challenge_key = self._challenge_key(group_id, defender_user_id)
        self.pending_challenges[challenge_key] = {
            'group_id': group_id,
            'challenger_user_id': challenger_user_id,
            'challenger_label': challenger_label,
            'challenger_fighter_name': challenger['name'],
            'challenger_fighter_id': challenger['id'],
            'defender_fighter_id': defender['id'],
            'defender_fighter_name': defender['name'],
            'expires_at': time.monotonic() + CHALLENGE_TIMEOUT,
        }
        await event.send(event.plain_result(
            f'\u6311\u6218\u5df2\u53d1\u51fa\u3002\u3010{challenger["name"]}\u3011\u5411\u3010{defender["name"]}\u3011\u4e0b\u4e86\u6218\u4e66\u3002\u8bf7\u5bf9\u65b9\u4f7f\u7528 /\u63a5\u53d7 \u63a5\u6218\uff0c\u6216\u7528 /\u62d2\u7edd \u62d2\u7edd\u3002'
        ))
        event.stop_event()

    @filter.command('fc', alias={'\u6311\u6218'})
    async def force_challenge_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('\u7528\u6cd5: /\u6311\u6218 \u76ee\u6807\u89d2\u8272\u540d'))
            event.stop_event()
            return
        challenger_user_id = await self._require_user_id(event)
        if challenger_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        challenger_label = extract_user_label(event)
        challenger = self.repo.get_active_fighter(challenger_user_id)
        if challenger is None:
            await event.send(event.plain_result('\u4f60\u8fd8\u6ca1\u6709\u53ef\u51fa\u6218\u89d2\u8272\uff0c\u8bf7\u5148\u521b\u5efa\u5e76\u9009\u62e9\u89d2\u8272\u3002'))
            event.stop_event()
            return
        target_name = parts[1].strip()
        defender = self.repo.get_fighter_by_name(target_name)
        if defender is None:
            await event.send(event.plain_result('\u76ee\u6807\u89d2\u8272\u4e0d\u5b58\u5728\uff0c\u65e0\u6cd5\u53d1\u8d77\u6311\u6218\u3002'))
            event.stop_event()
            return
        defender_user_id = self.repo.get_owner_user_id_by_fighter_name(target_name)
        if defender_user_id is None:
            await event.send(event.plain_result('\u76ee\u6807\u89d2\u8272\u672a\u7ed1\u5b9a\u62e5\u6709\u8005\uff0c\u6682\u65f6\u65e0\u6cd5\u6311\u6218\u3002'))
            event.stop_event()
            return
        if defender_user_id == challenger_user_id:
            await event.send(event.plain_result('\u4e0d\u80fd\u6311\u6218\u81ea\u5df1\u7684\u89d2\u8272\u3002'))
            event.stop_event()
            return
        opener = f'\u3010\u5bf9\u51b3\u5f00\u59cb\u3011{challenger_label} \u5f3a\u884c\u5411\u3010{defender["name"]}\u3011\u53d1\u8d77\u4e86\u6311\u6218\u3002'
        await self._start_battle(event, group_id, challenger, defender, opener, elo_scale=2.0 / 5.0)

    @filter.command('fc3', alias={'\u6311\u62183'})
    async def force_team3_challenge_command(self, event: AstrMessageEvent):
        challenger_user_id = await self._require_user_id(event)
        if challenger_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        challenger_label = extract_user_label(event)
        target_user_id = extract_mentioned_user_id(event)
        if target_user_id is None:
            await event.send(event.plain_result('\u7528\u6cd5: /\u6311\u62183 @\u76ee\u6807\u73a9\u5bb6'))
            event.stop_event()
            return
        if target_user_id == challenger_user_id:
            await event.send(event.plain_result('\u4e0d\u80fd\u5411\u81ea\u5df1\u53d1\u8d77 3v3 \u5f3a\u5236\u5bf9\u51b3\u3002'))
            event.stop_event()
            return
        try:
            challenger_team = self._get_ready_team3_fighters(challenger_user_id)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        try:
            defender_team = self._get_ready_team3_fighters(target_user_id)
        except ValueError:
            await event.send(event.plain_result('\u76ee\u6807\u73a9\u5bb6\u5f53\u524d\u672a\u51d1\u9f50 3 \u4e2a\u89d2\u8272\uff0c\u6682\u65f6\u65e0\u6cd5\u53c2\u52a0 3v3\u3002'))
            event.stop_event()
            return
        opener = f'\u30103v3 \u5bf9\u51b3\u5f00\u59cb\u3011{challenger_label} \u5f3a\u884c\u5411\u5bf9\u65b9\u53d1\u8d77\u4e86 3v3 \u8fde\u6218\u3002'
        await self._start_team3_battle(
            event,
            group_id,
            challenger_user_id,
            challenger_label,
            challenger_team,
            target_user_id,
            self.repo.get_group_user_label(group_id, target_user_id) or f'QQ:{target_user_id}',
            defender_team,
            opener,
            elo_scale=2.0 / 5.0,
        )

    @filter.command('a', alias={'accept', '\u63a5\u53d7'})
    async def accept_command(self, event: AstrMessageEvent):
        defender_user_id = await self._require_user_id(event)
        if defender_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        if group_id in self._battling_groups:
            await self._send_text_safe(event, "当前已有战斗正在进行，请稍后再试。")
            event.stop_event()
            return
        challenge = self._consume_pending_challenge(group_id, defender_user_id)
        if challenge is None:
            await event.send(event.plain_result('\u5f53\u524d\u6ca1\u6709\u7b49\u5f85\u4f60\u56de\u5e94\u7684\u6311\u6218\u3002'))
            event.stop_event()
            return
        fighters = self._invited_fighters(challenge, defender_user_id)
        if fighters is None:
            await self._send_text_safe(event, "挑战双方的角色信息已改变，本次挑战作废。")
            event.stop_event()
            return
        attacker, defender = fighters
        opener = f'\u3010\u5bf9\u51b3\u5f00\u59cb\u3011{challenge["challenger_label"]} \u5411\u3010{defender["name"]}\u3011\u53d1\u8d77\u7684\u6311\u6218\u5df2\u88ab\u63a5\u53d7\u3002'
        await self._start_battle(
            event,
            group_id,
            attacker,
            defender,
            opener,
            reward_users=(str(challenge['challenger_user_id']), defender_user_id),
            reward_labels=(str(challenge['challenger_label']), extract_user_label(event)),
        )

    @filter.command('r', alias={'reject', '\u62d2\u7edd'})
    async def reject_command(self, event: AstrMessageEvent):
        defender_user_id = await self._require_user_id(event)
        if defender_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        challenge = self._consume_pending_challenge(group_id, defender_user_id)
        if challenge is None:
            await event.send(event.plain_result('\u5f53\u524d\u6ca1\u6709\u7b49\u5f85\u4f60\u62d2\u7edd\u7684\u6311\u6218\u3002'))
            event.stop_event()
            return
        await event.send(event.plain_result(
            f'\u3010\u6311\u6218\u4f5c\u5e9f\u3011\u4f60\u62d2\u7edd\u4e86\u3010{challenge["challenger_fighter_name"]}\u3011\u53d1\u8d77\u7684\u6311\u6218\u3002'
        ))
        event.stop_event()

    @filter.command('team3', alias={'\u4e09\u4eba\u961f\u4f0d'})
    async def team3_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        await self._send_text_safe(event, join_lines(self._build_team3_status_lines(user_id)))
        event.stop_event()

    @filter.command('teamorder', alias={'队伍顺序'})
    async def teamorder_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split()
        if len(parts) != 4:
            await event.send(event.plain_result('用法: /队伍顺序 1 2 3'))
            event.stop_event()
            return
        try:
            order = [int(parts[1]), int(parts[2]), int(parts[3])]
        except ValueError:
            await event.send(event.plain_result('用法: /队伍顺序 1 2 3'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        roster = self.repo.get_user_fighters(user_id)
        if len(roster) < TEAM3_TEAM_SIZE:
            await event.send(event.plain_result(f'至少需要 {TEAM3_TEAM_SIZE} 名角色才能参加 3v3 对战。'))
            event.stop_event()
            return
        try:
            normalized = self.repo.set_user_team3_order(user_id, order)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await event.send(event.plain_result(f'3v3 出战顺序已调整为: {normalized[0]} -> {normalized[1]} -> {normalized[2]}'))
        event.stop_event()

    @filter.command('t3', alias={'排位挑战3'})
    async def team3_challenge_command(self, event: AstrMessageEvent):
        challenger_user_id = await self._require_user_id(event)
        if challenger_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        challenger_label = extract_user_label(event)
        target_user_id = extract_mentioned_user_id(event)
        if target_user_id is None:
            await event.send(event.plain_result('用法: /排位挑战3 @目标玩家'))
            event.stop_event()
            return
        if target_user_id == challenger_user_id:
            await event.send(event.plain_result('不能向自己发起 3v3 挑战。'))
            event.stop_event()
            return
        try:
            challenger_team = self._get_ready_team3_fighters(challenger_user_id)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        try:
            defender_team = self._get_ready_team3_fighters(target_user_id)
        except ValueError:
            await event.send(event.plain_result('目标玩家当前未凑齐 3 名角色，暂时无法参加 3v3。'))
            event.stop_event()
            return
        challenge_key = self._challenge_key(group_id, target_user_id)
        self.pending_team3_challenges[challenge_key] = {
            'challenger_team_ids': self._team3_ids(challenger_team),
            'defender_team_ids': self._team3_ids(defender_team),
            'group_id': group_id,
            'challenger_user_id': challenger_user_id,
            'challenger_label': challenger_label,
            'expires_at': time.monotonic() + CHALLENGE_TIMEOUT,
        }
        await event.send(event.plain_result(
            f'【3v3 挑战】{challenger_label} 向你发起了 3v3 排位挑战，请使用 /接受3 接战，或 /拒绝3 拒绝。\n'
            f'挑战方阵容: {self._format_team3_names(challenger_team)}\n'
            f'守擂方阵容: {self._format_team3_names(defender_team)}'
        ))
        event.stop_event()

    @filter.command('a3', alias={'接受3'})
    async def team3_accept_command(self, event: AstrMessageEvent):
        defender_user_id = await self._require_user_id(event)
        if defender_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        if group_id in self._battling_groups:
            await self._send_text_safe(event, "当前已有战斗正在进行，请稍后再试。")
            event.stop_event()
            return
        challenge = self._consume_pending_team3_challenge(group_id, defender_user_id)
        if challenge is None:
            await event.send(event.plain_result('当前没有等待你回应的 3v3 挑战。'))
            event.stop_event()
            return
        attacker_label = str(challenge['challenger_label'])
        defender_label = extract_user_label(event)
        try:
            attacker_team, defender_team = self._invited_teams(challenge, defender_user_id)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        opener = f'【3v3 对决开始】{attacker_label} 发起的 3v3 挑战已被接受。'
        await self._start_team3_battle(
            event,
            group_id,
            str(challenge['challenger_user_id']),
            attacker_label,
            attacker_team,
            defender_user_id,
            defender_label,
            defender_team,
            opener,
            reward_enabled=True,
        )

    @filter.command('r3', alias={'拒绝3'})
    async def team3_reject_command(self, event: AstrMessageEvent):
        defender_user_id = await self._require_user_id(event)
        if defender_user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        challenge = self._consume_pending_team3_challenge(group_id, defender_user_id)
        if challenge is None:
            await event.send(event.plain_result('当前没有等待你拒绝的 3v3 挑战。'))
            event.stop_event()
            return
        await event.send(event.plain_result(f'【3v3 挑战作废】你拒绝了 {challenge["challenger_label"]} 发起的 3v3 挑战。'))
        event.stop_event()

    @filter.command('bossopen', alias={'开boss', '开启boss', '开启世界boss', '开启世界BOSS'})
    async def boss_open_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        if not await self._require_boss_admin(event, user_id):
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        boss_name, phase1_payload, phase2_payload = self._build_default_world_boss()
        try:
            activity = self.repo.open_group_boss(group_id, boss_name, phase1_payload, phase2_payload, user_id)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        status_text = boss_status_message(activity, [], WORLD_BOSS_DAILY_LIMIT, WORLD_BOSS_DAILY_LIMIT)
        await event.send(event.plain_result(f"\u3010\u4e16\u754cBOSS\u5f00\u542f\u3011{boss_name} \u5df2\u964d\u4e34\u3002\n{status_text}"))
        event.stop_event()

    @filter.command('boss', alias={'boss状态', '世界boss', '世界BOSS', '查看boss'})
    async def boss_status_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        activity = self._get_active_world_boss_activity(group_id)
        if activity is None:
            await event.send(event.plain_result('【世界BOSS】当前群还没有正在进行的世界BOSS活动。'))
            event.stop_event()
            return
        used_attempts = self.repo.get_group_boss_attempt_usage(activity['boss_id'], group_id, user_id, datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat())
        remaining_attempts = max(0, WORLD_BOSS_DAILY_LIMIT - int(used_attempts))
        entries = self.repo.get_group_boss_rank(group_id, activity['boss_id'], limit=5)
        await self._send_world_boss_cards_safe(event, activity)
        await event.send(event.plain_result(boss_status_message(activity, entries, remaining_attempts, WORLD_BOSS_DAILY_LIMIT)))
        event.stop_event()

    @filter.command('bossfight', alias={'打boss', '挑战boss', '挑战世界boss', '挑战世界BOSS'})
    async def boss_fight_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        activity = self._get_active_world_boss_activity(group_id)
        if activity is None:
            await event.send(event.plain_result('当前群没有正在进行的世界BOSS活动。'))
            event.stop_event()
            return
        try:
            team = self._get_ready_team3_fighters(user_id)
            attempt_info = self.repo.consume_group_boss_attempt(
                activity['boss_id'],
                group_id,
                user_id,
                datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat(),
                WORLD_BOSS_DAILY_LIMIT,
            )
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._start_world_boss_fight(
            event,
            group_id,
            user_id,
            extract_user_label(event),
            team,
            activity,
            attempt_info,
        )

    @filter.command('bossquick', alias={'快速打boss', '快速挑战boss', '快速挑战世界boss', '快速挑战世界BOSS'})
    async def boss_quick_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        activity = self._get_active_world_boss_activity(group_id)
        if activity is None:
            await event.send(event.plain_result('当前群没有正在进行的世界BOSS活动。'))
            event.stop_event()
            return
        try:
            team = self._get_ready_team3_fighters(user_id)
            attempt_info = self.repo.consume_group_boss_attempt(
                activity['boss_id'],
                group_id,
                user_id,
                datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat(),
                WORLD_BOSS_DAILY_LIMIT,
            )
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        await self._start_world_boss_fight_quick(
            event,
            group_id,
            user_id,
            extract_user_label(event),
            team,
            activity,
            attempt_info,
        )

    @filter.command('bosssim', alias={'模拟boss', 'boss模拟', '演练boss', '演练世界boss', '演练世界BOSS'})
    async def boss_sim_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        activity = self._get_active_world_boss_activity(group_id)
        if activity is None:
            await event.send(event.plain_result('当前群没有正在进行的世界BOSS活动。'))
            event.stop_event()
            return
        try:
            team = self._get_ready_team3_fighters(user_id)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        stage_arg = parts[1].strip().lower() if len(parts) > 1 else ''
        if stage_arg in ('phase1', '1', '一阶段', '阶段1'):
            mode = 'phase1'
        elif stage_arg in ('phase2', '2', '二阶段', '阶段2'):
            mode = 'phase2'
        elif stage_arg:
            await event.send(event.plain_result('用法: /bosssim 或 /bosssim phase1 或 /bosssim phase2'))
            event.stop_event()
            return
        else:
            mode = 'full'

        team_label = extract_user_label(event)
        lines: list[str] = [f'【BOSS演练】{team_label} 的本次演练不会消耗次数，也不会写入共享血量。']

        if mode == 'phase1':
            phase1_boss = self._build_world_boss_fighter(activity['phase1_payload'])
            phase1_lines, phase1_cleared, phase1_team_state, phase1_boss_hp = self._battle_team_vs_boss(
                team_label,
                team,
                phase1_boss,
                str((activity['phase1_payload'] or {}).get('label') or '一阶段'),
            )
            lines.extend(phase1_lines)
            alive_team = self._alive_team_state(phase1_team_state)
            lines.append(
                f"【演练结论】一阶段{'已通过' if phase1_cleared else '未通过'}，"
                f"存活人数 {len(alive_team)}，BOSS 剩余 {phase1_boss_hp}/{int(phase1_boss['stats']['hp'])}。"
            )
            await self._send_lines(event, lines)
            event.stop_event()
            return

        if mode == 'phase2':
            phase2_boss = self._build_world_boss_fighter(activity['phase2_payload'])
            phase2_lines, _phase2_cleared, phase2_team_state, phase2_boss_hp = self._battle_team_vs_boss(
                team_label,
                team,
                phase2_boss,
                str((activity['phase2_payload'] or {}).get('label') or '二阶段'),
            )
            lines.extend(phase2_lines)
            phase2_damage = int(phase2_boss['stats']['hp']) - int(phase2_boss_hp)
            alive_team = self._alive_team_state(phase2_team_state)
            theoretical_kill = phase2_damage >= int(activity['phase2_current_hp'])
            lines.append(
                f'【演练结论】对满血二阶段造成 {phase2_damage} 点伤害，存活人数 {len(alive_team)}。'
            )
            lines.append(
                f"【实战参考】按当前真实共享血量 {activity['phase2_current_hp']}/{activity['phase2_max_hp']}，"
                f"本次{'理论可斩杀' if theoretical_kill else '理论无法斩杀'}。"
            )
            await self._send_lines(event, lines)
            event.stop_event()
            return

        phase1_boss = self._build_world_boss_fighter(activity['phase1_payload'])
        phase1_lines, phase1_cleared, phase1_team_state, _phase1_boss_hp = self._battle_team_vs_boss(
            team_label,
            team,
            phase1_boss,
            str((activity['phase1_payload'] or {}).get('label') or '一阶段'),
        )
        lines.extend(phase1_lines)
        if not phase1_cleared:
            lines.append('【演练结论】完整双阶段演练止步于一阶段。')
            await self._send_lines(event, lines)
            event.stop_event()
            return

        alive_team = self._alive_team_state(phase1_team_state)
        if not alive_team:
            lines.append('【演练结论】一阶段虽然击穿，但队伍全灭，无法进入二阶段。')
            await self._send_lines(event, lines)
            event.stop_event()
            return

        phase2_team = [
            self._clone_fighter_with_hp(entry['fighter'], int(entry['hp']))
            for entry in alive_team
        ]
        phase2_boss = self._build_world_boss_fighter(activity['phase2_payload'])
        lines.append(boss_phase_transition_message(activity['phase1_payload'], activity['phase2_payload']))
        phase2_lines, _phase2_cleared, phase2_team_state, phase2_boss_hp = self._battle_team_vs_boss(
            team_label,
            phase2_team,
            phase2_boss,
            str((activity['phase2_payload'] or {}).get('label') or '二阶段'),
        )
        lines.extend(phase2_lines)
        phase2_damage = int(phase2_boss['stats']['hp']) - int(phase2_boss_hp)
        final_alive = self._alive_team_state(phase2_team_state)
        theoretical_kill = phase2_damage >= int(activity['phase2_current_hp'])
        lines.append(
            f'【演练结论】已通过一阶段；对满血二阶段造成 {phase2_damage} 点伤害，最终存活人数 {len(final_alive)}。'
        )
        lines.append(
            f"【实战参考】按当前真实共享血量 {activity['phase2_current_hp']}/{activity['phase2_max_hp']}，"
            f"本次{'理论可斩杀' if theoretical_kill else '理论无法斩杀'}。"
        )
        await self._send_lines(event, lines)
        event.stop_event()
        return

    @filter.command('bosssimquick', alias={'快速模拟boss', '快速boss模拟', '快速演练boss', '快速演练世界boss', '快速演练世界BOSS'})
    async def boss_sim_quick_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        activity = self._get_active_world_boss_activity(group_id)
        if activity is None:
            await event.send(event.plain_result('当前群没有正在进行的世界BOSS活动。'))
            event.stop_event()
            return
        try:
            team = self._get_ready_team3_fighters(user_id)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        stage_arg = parts[1].strip().lower() if len(parts) > 1 else ''
        if stage_arg in ('phase1', '1', '一阶段', '阶段1'):
            mode = 'phase1'
        elif stage_arg in ('phase2', '2', '二阶段', '阶段2'):
            mode = 'phase2'
        elif stage_arg:
            await event.send(event.plain_result('用法: /bosssimquick 或 /bosssimquick phase1 或 /bosssimquick phase2'))
            event.stop_event()
            return
        else:
            mode = 'full'

        team_label = extract_user_label(event)
        lines: list[str] = [f'【BOSS快速演练】{team_label} 的本次演练不会消耗次数，也不会写入共享血量。']

        if mode == 'phase1':
            phase1_boss = self._build_world_boss_fighter(activity['phase1_payload'])
            phase1_lines, phase1_cleared, phase1_team_state, phase1_boss_hp = self._battle_team_vs_boss_quick(
                team_label,
                team,
                phase1_boss,
                str((activity['phase1_payload'] or {}).get('label') or '一阶段'),
            )
            lines.extend(phase1_lines)
            alive_team = self._alive_team_state(phase1_team_state)
            lines.append(
                f"【演练结论】一阶段{'已通过' if phase1_cleared else '未通过'}，"
                f"存活人数 {len(alive_team)}，BOSS 剩余 {phase1_boss_hp}/{int(phase1_boss['stats']['hp'])}。"
            )
            await self._send_lines(event, lines)
            event.stop_event()
            return

        if mode == 'phase2':
            phase2_boss = self._build_world_boss_fighter(activity['phase2_payload'])
            phase2_lines, _phase2_cleared, phase2_team_state, phase2_boss_hp = self._battle_team_vs_boss_quick(
                team_label,
                team,
                phase2_boss,
                str((activity['phase2_payload'] or {}).get('label') or '二阶段'),
            )
            lines.extend(phase2_lines)
            phase2_damage = int(phase2_boss['stats']['hp']) - int(phase2_boss_hp)
            alive_team = self._alive_team_state(phase2_team_state)
            theoretical_kill = phase2_damage >= int(activity['phase2_current_hp'])
            lines.append(f'【演练结论】对满血二阶段造成 {phase2_damage} 点伤害，存活人数 {len(alive_team)}。')
            lines.append(
                f"【实战参考】按当前真实共享血量 {activity['phase2_current_hp']}/{activity['phase2_max_hp']}，"
                f"本次{'理论可斩杀' if theoretical_kill else '理论无法斩杀'}。"
            )
            await self._send_lines(event, lines)
            event.stop_event()
            return

        phase1_boss = self._build_world_boss_fighter(activity['phase1_payload'])
        phase1_lines, phase1_cleared, phase1_team_state, _phase1_boss_hp = self._battle_team_vs_boss_quick(
            team_label,
            team,
            phase1_boss,
            str((activity['phase1_payload'] or {}).get('label') or '一阶段'),
        )
        lines.extend(phase1_lines)
        if not phase1_cleared:
            lines.append('【演练结论】完整双阶段演练止步于一阶段。')
            await self._send_lines(event, lines)
            event.stop_event()
            return

        alive_team = self._alive_team_state(phase1_team_state)
        if not alive_team:
            lines.append('【演练结论】一阶段虽然击穿，但队伍全灭，无法进入二阶段。')
            await self._send_lines(event, lines)
            event.stop_event()
            return

        phase2_team = [
            self._clone_fighter_with_hp(entry['fighter'], int(entry['hp']))
            for entry in alive_team
        ]
        phase2_boss = self._build_world_boss_fighter(activity['phase2_payload'])
        lines.append(boss_phase_transition_message(activity['phase1_payload'], activity['phase2_payload']))
        phase2_lines, _phase2_cleared, phase2_team_state, phase2_boss_hp = self._battle_team_vs_boss_quick(
            team_label,
            phase2_team,
            phase2_boss,
            str((activity['phase2_payload'] or {}).get('label') or '二阶段'),
        )
        lines.extend(phase2_lines)
        phase2_damage = int(phase2_boss['stats']['hp']) - int(phase2_boss_hp)
        final_alive = self._alive_team_state(phase2_team_state)
        theoretical_kill = phase2_damage >= int(activity['phase2_current_hp'])
        lines.append(f'【演练结论】已通过一阶段；对满血二阶段造成 {phase2_damage} 点伤害，最终存活人数 {len(final_alive)}。')
        lines.append(
            f"【实战参考】按当前真实共享血量 {activity['phase2_current_hp']}/{activity['phase2_max_hp']}，"
            f"本次{'理论可斩杀' if theoretical_kill else '理论无法斩杀'}。"
        )
        await self._send_lines(event, lines)
        event.stop_event()
        return

    @filter.command('specialsummon', alias={'特殊召唤令'})
    async def special_summon_command(self, event: AstrMessageEvent):
        text = str(getattr(event, 'message_str', '') or '').strip()
        parts = text.split(maxsplit=1)
        if len(parts) != 2 or not parts[1].strip():
            await event.send(event.plain_result('用法: /特殊召唤令 角色名'))
            event.stop_event()
            return
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        fighter_name = parts[1].strip()
        if await self._has_paid_candidate(event, user_id, rename_to=fighter_name):
            return
        try:
            fighter = self.repo.special_summon_preview_fighter(user_id, fighter_name, bind_if_room=True)
        except ValueError as exc:
            await event.send(event.plain_result(str(exc)))
            event.stop_event()
            return
        base_star = float(fighter.get('summon_base_star', fighter.get('base_star_rating', 0.0)))
        prefix = (
            f"【特殊召唤】已消耗 1 个【{fighter['summon_item_name']}】。"
            f"本次基础资质为 {base_star:.1f} 星。"
        )
        if not fighter.get("slot_index"):
            roster = self.repo.get_user_fighters(user_id)
            self.pending_creations[user_id] = {
                'fighter': fighter,
                'slots': {f["slot_index"]: f["id"] for f in roster},
                'expires_at': time.monotonic() + PENDING_CREATE_TIMEOUT,
            }
            await self._send_fighter_summary_safe(
                event,
                fighter,
                True,
                prefix_lines=[prefix],
                suffix_lines=[pending_replace_message(fighter_name, roster, int(PENDING_CREATE_TIMEOUT))],
            )
            event.stop_event()
            return
        await self._send_fighter_summary_safe(event, fighter, True, prefix_lines=[prefix])
        event.stop_event()

    @filter.command('bossrank', alias={'boss贡献榜', '世界boss贡献榜', '世界BOSS贡献榜'})
    async def boss_rank_command(self, event: AstrMessageEvent):
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        activity = self._get_active_world_boss_activity(group_id)
        if activity is None:
            activity = self.repo.get_latest_group_boss(group_id)
        if activity is None:
            await event.send(event.plain_result('【世界BOSS贡献榜】当前群还没有世界BOSS活动记录。'))
            event.stop_event()
            return
        entries = self.repo.get_group_boss_rank(group_id, activity['boss_id'], limit=10)
        await event.send(event.plain_result(boss_rank_message(entries)))
        event.stop_event()

    @filter.command('bossclose', alias={'关闭boss', '结束boss', '关闭世界boss', '关闭世界BOSS'})
    async def boss_close_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        if not await self._require_boss_admin(event, user_id):
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        activity = self._get_active_world_boss_activity(group_id)
        if activity is None:
            await event.send(event.plain_result('当前群没有可关闭的世界BOSS活动。'))
            event.stop_event()
            return
        self.repo.close_group_boss(group_id, activity['boss_id'])
        await event.send(
            event.plain_result(
                '【世界BOSS已关闭】本期世界BOSS未被击杀。'
                f"现在可使用 /bosssettle {activity['boss_id']} 发放未击杀版贡献奖励。"
            )
        )
        event.stop_event()

    @filter.command('bosssettle', alias={'boss结算', '结算boss', '世界boss结算', '世界BOSS结算'})
    async def boss_settle_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None:
            return
        if not await self._require_boss_admin(event, user_id):
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        parts = str(getattr(event, "message_str", "") or "").split()
        if len(parts) > 1:
            if len(parts) != 2 or not re.fullmatch(r"[1-9][0-9]{0,18}", parts[1]) or int(parts[1]) > 2**63 - 1:
                await self._send_text_safe(event, "用法: /bosssettle [活动编号]")
                event.stop_event()
                return
            activity = self.repo.get_group_boss_by_id(group_id, int(parts[1]))
        else:
            activity = self.repo.get_latest_group_boss(group_id)
        if activity is None:
            await event.send(event.plain_result('当前群还没有世界BOSS结算记录。'))
            event.stop_event()
            return
        settlement = self.repo.get_group_boss_settlement(group_id, activity['boss_id'])
        if settlement is None:
            if activity['status'] in ('killed', 'closed'):
                settlement = await asyncio.to_thread(self.repo.settle_group_boss, group_id, activity['boss_id'])
            elif activity['status'] == 'active':
                await event.send(event.plain_result('当前世界BOSS尚未击杀，请先继续挑战或使用 /bossclose 结束活动。'))
                event.stop_event()
                return
            else:
                await event.send(event.plain_result(boss_settlement_message(None, closed_without_kill=True)))
                event.stop_event()
                return
        await event.send(event.plain_result(boss_settlement_message(settlement)))
        event.stop_event()

    @filter.command('rank3', alias={'\u4e09\u6392\u699c'})
    async def team3_rank_command(self, event: AstrMessageEvent):
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        entries = self.repo.get_group_team3_leaderboard(group_id, limit=10)
        await event.send(event.plain_result(team3_leaderboard_message(entries)))
        event.stop_event()

    @filter.command('rank', alias={'\u6392\u4f4d\u699c'})
    async def rank_command(self, event: AstrMessageEvent):
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        entries = self.repo.get_group_leaderboard(group_id, limit=10)
        await event.send(event.plain_result(leaderboard_message(entries)))
        event.stop_event()

    
    @filter.command('daysettle', alias={'\u65e5\u699c\u7ed3\u7b97'})
    async def daily_settle_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None or not await self._require_boss_admin(event, user_id):
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        text = str(getattr(event, "message_str", "") or "").strip()
        parts = text.split()
        mode = "all"
        day_key = (
            datetime.now(ZoneInfo("Asia/Shanghai")).date() - timedelta(days=1)
        ).isoformat()
        if len(parts) >= 2:
            candidate = parts[1].strip().lower()
            if candidate in ("all", "1v1", "3v3"):
                mode = candidate
            else:
                day_key = parts[1].strip()
        if len(parts) >= 3:
            day_key = parts[2].strip()
        try:
            day_key = datetime.strptime(day_key, "%Y-%m-%d").date().isoformat()
        except ValueError:
            await event.send(
                event.plain_result(
                    "\u7528\u6cd5: /\u65e5\u699c\u7ed3\u7b97 [1v1|3v3|all] [YYYY-MM-DD]"
                )
            )
            event.stop_event()
            return
        boards = ["1v1", "3v3"] if mode == "all" else [mode]
        lines: list[str] = []
        for board in boards:
            try:
                result = await asyncio.to_thread(
                    self.repo.settle_daily_leaderboard, group_id, board, day_key
                )
            except ValueError as exc:
                lines.append(f"【日榜结算】{board}: {exc}")
                continue
            lines.extend(self._format_daily_settlement_lines(result))
        if not lines:
            lines.append(
                "\u672c\u6b21\u6392\u884c\u699c\u6ca1\u6709\u53ef\u53d1\u5956\u5bf9\u8c61\u3002"
            )
        await self._send_text_safe(event, join_lines(lines))
        event.stop_event()

    @filter.command('weeksettle', alias={'weeklysettle', '\u5468\u699c\u7ed3\u7b97'})
    async def weekly_settle_command(self, event: AstrMessageEvent):
        user_id = await self._require_user_id(event)
        if user_id is None or not await self._require_boss_admin(event, user_id):
            return
        group_id = await self._require_group_id(event)
        if group_id is None:
            return
        text = str(getattr(event, "message_str", "") or "").strip()
        parts = text.split(maxsplit=1)
        mode = (
            parts[1].strip().lower() if len(parts) == 2 and parts[1].strip() else "all"
        )
        if mode not in ("all", "1v1", "3v3"):
            await event.send(event.plain_result("用法: /周榜结算 [1v1|3v3|all]"))
            event.stop_event()
            return
        boards = ["1v1", "3v3"] if mode == "all" else [mode]
        week_key = self._current_week_key()
        lines: list[str] = []
        for board in boards:
            try:
                result = await asyncio.to_thread(
                    self.repo.settle_weekly_leaderboard, group_id, board, week_key
                )
            except ValueError as exc:
                lines.append(f"\u3010\u5468\u699c\u7ed3\u7b97\u3011{board}: {exc}")
                continue
            lines.extend(self._format_weekly_settlement_lines(result))
        if not lines:
            lines.append(
                "\u672c\u6b21\u6392\u884c\u699c\u6ca1\u6709\u53ef\u53d1\u5956\u5bf9\u8c61\u3002"
            )
        await self._send_text_safe(event, join_lines(lines))
        event.stop_event()

    @filter.regex(r'.*', priority=-100)
    async def avatar_upload_fallback(self, event: AstrMessageEvent):
        if await self._try_consume_avatar_upload(event):
            return

    @filter.regex(r'(?:[/!?\uFF1F])(?:fhelp|\u5e2e\u52a9|fguide|\u6559\u7a0b|bosshelp|boss\u5e2e\u52a9|\u4e16\u754cboss\u5e2e\u52a9|\u4e16\u754cBOSS\u5e2e\u52a9|create|\u521b\u5efa\u89d2\u8272|choose|\u9009\u62e9\u89d2\u8272|roster|\u89d2\u8272\u5217\u8868|use|\u5207\u6362\u89d2\u8272|profile|\u89d2\u8272\u8be6\u60c5|textprofile|\u6587\u5b57\u6863\u6848|avatar|\u8bbe\u7f6e\u5934\u50cf|signin|\u7b7e\u5230|wallet|\u79ef\u5206|gift|\u8d60\u9001|bag|\u80cc\u5305|shop|\u5546\u5e97|buy|\u8d2d\u4e70|feed|\u5582\u517b|break|\u7a81\u7834|randommartial|\u968f\u673a\u6362\u6b66\u5b66|\u6d17\u9ad3\u7b26|swapneigong|\u6362\u5185\u529f|swapqinggong|\u6362\u8f7b\u529f|swapmartial|\u6362\u6b66\u529f|secttoken|\u6362\u5b97\u4ee4|reroll|\u6d17\u6b66\u5b66|reroll3|\u9ad8\u7ea7\u6d17\u6b66\u5b66|\u81ea\u9009\u6362\u6b66\u5b66|rerollneigong3|\u9ad8\u7ea7\u6d17\u5185\u529f|\u81ea\u9009\u6362\u5185\u529f|rerollqinggong3|\u9ad8\u7ea7\u6d17\u8f7b\u529f|\u81ea\u9009\u6362\u8f7b\u529f|choicecroll|\u5929\u673a\u6b8b\u5377\u81ea\u9009|\u5929\u673a\u6b8b\u5377|pick|\u9009\u62e9\u6b66\u5b66|c|challenge|\u6392\u4f4d\u6311\u6218|fc|\u6311\u6218|fc3|\u6311\u62183|a|accept|\u63a5\u53d7|r|reject|\u62d2\u7edd|rank|\u6392\u4f4d\u699c|team3|\u4e09\u4eba\u961f\u4f0d|teamorder|\u961f\u4f0d\u987a\u5e8f|t3|\u6392\u4f4d\u6311\u62183|a3|\u63a5\u53d73|r3|\u62d2\u7edd3|rank3|\u4e09\u6392\u699c|bossopen|\u5f00boss|\u5f00\u542fboss|\u5f00\u542f\u4e16\u754cboss|\u5f00\u542f\u4e16\u754cBOSS|boss|boss\u72b6\u6001|\u4e16\u754cboss|\u4e16\u754cBOSS|\u67e5\u770bboss|bossfight|\u6253boss|\u6311\u6218boss|\u6311\u6218\u4e16\u754cboss|\u6311\u6218\u4e16\u754cBOSS|bossquick|\u5feb\u901f\u6253boss|\u5feb\u901f\u6311\u6218boss|\u5feb\u901f\u6311\u6218\u4e16\u754cboss|\u5feb\u901f\u6311\u6218\u4e16\u754cBOSS|bosssim|\u6a21\u62dfboss|boss\u6a21\u62df|\u6f14\u7ec3boss|\u6f14\u7ec3\u4e16\u754cboss|\u6f14\u7ec3\u4e16\u754cBOSS|bosssimquick|\u5feb\u901f\u6a21\u62dfboss|\u5feb\u901fboss\u6a21\u62df|\u5feb\u901f\u6f14\u7ec3boss|\u5feb\u901f\u6f14\u7ec3\u4e16\u754cboss|\u5feb\u901f\u6f14\u7ec3\u4e16\u754cBOSS|bossrank|boss\u8d21\u732e\u699c|\u4e16\u754cboss\u8d21\u732e\u699c|\u4e16\u754cBOSS\u8d21\u732e\u699c|bossclose|\u5173\u95edboss|\u7ed3\u675fboss|\u5173\u95ed\u4e16\u754cboss|\u5173\u95ed\u4e16\u754cBOSS|bosssettle|boss\u7ed3\u7b97|\u7ed3\u7b97boss|\u4e16\u754cboss\u7ed3\u7b97|\u4e16\u754cBOSS\u7ed3\u7b97|specialsummon|\u7279\u6b8a\u53ec\u5524\u4ee4|daysettle|\u65e5\u699c\u7ed3\u7b97|weeksettle|weeklysettle|\u5468\u699c\u7ed3\u7b97)(?:\s|$)', priority=-10)
    async def regex_fallback(self, event: AstrMessageEvent):
        event.stop_event()


