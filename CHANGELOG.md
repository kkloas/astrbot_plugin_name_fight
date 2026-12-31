# Changelog

## web-2026.12.31.1

- 合入 [lunaBack 的 PR #4](https://github.com/kkloas/astrbot_plugin_name_fight/pull/4)，优化开场加载、水墨回放、排位结算和服务端重试。保留 SQLite 完整同步。
- 首页优先游客试玩，登录与注册按需展开。开包选卡更稳定，新侠客可直达排位或应战，桌面战绩及奖励在结算时揭晓。
- 修复开场锣声漏播或重复、旧档移动端按钮重叠。正式站按资源内容更新缓存，新增[匿名试玩统计与回退说明](./web/README.md#试玩统计)。
- Web 运行依赖和账号结构不变，兼容原有存档。未发布新版群插件或平台包。

## web-2026.12.31

- 新增江湖号、游客试玩、QQ 身份关联和异步真人排位。QQ 旧档、世界首领和只读观战链接继续可用。
- 支持同服六位码、跨端战书长码与 NF3 战报回放。行气丹调为 60 积分。
- 新增 [玩法图卷](https://nfight.trpg.fun/showcase/) 与 [Web 运行说明](./web/README.md)。Web 服务使用 Node.js 24.13.1 和 FastAPI，插件商店版本保持不变。

## 1.2.1 - 2026-04-02

### Changed

- Tagged the current pre-item-system codebase as the 1.2.1 GitHub backup baseline

## 1.2.0 - 2026-04-01

### Added

- Added deterministic fighter generation based on name hashing
- Added peak ranking titles and top-3 special display
- Added post-battle peak score change broadcast
- Added clearer `/fhelp` command descriptions
- Added `metadata.yaml`, `.gitignore`, and repository format guidance
- Added `BALANCE_MODEL.md` to document the combat model, attribute weighting, and martial-art balance evaluation

### Changed

- Switched ranking logic to an aggressive competitive peak-score model
- Updated leaderboard presentation to focus on peak score and honor titles
- Simplified fighter profile descriptions while keeping wuxia flavor and gameplay meaning
- Reworked README for GitHub-ready project presentation
- Highlighted triggered combat states inline with short target-tagged state markers instead of long explanatory sentences

### Fixed

- Fixed `/fc` owner lookup to use the correct repository method
- Fixed `/use` active fighter switching return handling
- Fixed profile ownership checks by adding repository ownership lookup
- Cleaned public-facing text that had been affected by encoding issues
- Fixed battle log compression so outcome lines are less likely to be merged into the final action line
- Added a conservative retry-and-drop fallback for occasional battle log send timeouts
- Corrected state marker encoding to avoid mojibake in combat output
