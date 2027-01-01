<div align="center">

<img src="./logo.png" alt="名战江湖 · 三牌化剑" width="120" />

# 名战江湖 · Name Fight

**给侠客取个名字，看他能不能一人连破三阵。**

[**立即试玩**](https://nfight.trpg.fun/)　·　[实机图卷](https://nfight.trpg.fun/showcase/)　·　[安装 QQ 群插件](#安装与插件配置)　·　[Web 源码](https://github.com/kkloas/astrbot_plugin_name_fight/tree/main)　·　[分支与贡献](#分支与贡献)

[![AstrBot](https://img.shields.io/badge/AstrBot-%3E%3D4.23.2%2C%3C5-7c3aed?style=flat-square)](https://github.com/AstrBotDevs/AstrBot)
[![Plugin](https://img.shields.io/badge/Plugin-v1.4.2-0f766e?style=flat-square)](./CHANGELOG.md)
[![Platform](https://img.shields.io/badge/OneBot%20v11-aiocqhttp-2563eb?style=flat-square)](https://github.com/kkloas/astrbot_plugin_name_fight)
[![License](https://img.shields.io/badge/License-MIT-4b5563?style=flat-square)](./LICENSE)

[<img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/sword-and-spear.gif" alt="逍遥无相剑对岳家枪法，点击进入网页版" width="640" />](https://nfight.trpg.fun/)

*整合版实战回放 · 青衫客的逍遥游，能躲过踏雪无痕的回马枪吗？*

</div>

| 想怎么玩 | 第一局怎么开始 |
| --- | --- |
| [浏览器试玩](https://nfight.trpg.fun/) | 点「游客试玩」，开包三选一，取名后去擂台找对手。手机和电脑都能玩。 |
| [QQ 群切磋](#新手一分钟上手) | 在装有插件的群里发 `/创建角色 青衫客`，再用 `/排位挑战 对方角色名` 下战书。战报会发回群里。 |
| [接着玩群侠客](https://nfight.trpg.fun/qq/) | 官方联动服玩家可验证本人 QQ 后核对存档。自行搭建的群服独立保存进度。 |

## 三侠论剑 · Web 3V3

把最强的侠客放在先锋，还是留到最后压阵？在 **擂台 → 三侠论剑** 选三人，排好出场顺序，再挑战实力相近的队伍，或发六位队码约好友。

<p align="center">
  <img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/triad-party.png" width="30%" alt="先锋、中坚、压阵与好友队码" />
  <img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/triad-fight.png" width="30%" alt="胜者携剩余气血接战" />
  <img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/triad-result.png" width="30%" alt="战报中的击败数和逐场回看" />
</p>

胜者带着剩余气血接战，平局双方退场。最多五场分出结果。三侠分与单人分分开计算，战报能逐场回放。

## 分支与贡献

当前是 **AstrBot 商店默认分支**，包含 18 套武学和群聊 GIF 战报。上方网页和动图展示的是整合版，Web 服务及另外 9 套武学请看 main。

| 分支 | 用途 |
| --- | --- |
| [`main`](https://github.com/kkloas/astrbot_plugin_name_fight/tree/main) | Web、联动版机器人和 Toy 共享代码。查看 [部署指南](https://github.com/kkloas/astrbot_plugin_name_fight/blob/main/web/README.md) 和 [平台分包](https://github.com/kkloas/astrbot_plugin_name_fight/blob/main/docs/PLATFORMS.md)。 |
| [`release-plugin-1-4-2`](https://github.com/kkloas/astrbot_plugin_name_fight/tree/release-plugin-1-4-2) | 独立群聊插件。AstrBot 插件管理中直接填[仓库地址](https://github.com/kkloas/astrbot_plugin_name_fight)即可安装。 |
| [`dev-web`](https://github.com/kkloas/astrbot_plugin_name_fight/tree/dev-web) | 早期 Web 上游，保留供开发比对。新功能从 `main` 开分支。 |

早期 Bot 基线、群聊观战、Web 演武和水墨特效文档已用 [`archive/` 标签](https://github.com/kkloas/astrbot_plugin_name_fight/tags) 保留，可按提交回查。

欢迎[反馈问题](https://github.com/kkloas/astrbot_plugin_name_fight/issues)，请附上平台、复现步骤和预期结果，并遮住账号和迁移码。提交 PR 时请选对应分支，附上测试方法。跨版本修复请分开提交。感谢 [@yue4569](https://github.com/yue4569) 对存档、战斗结算与跨端确认的修复，也感谢[所有贡献者](https://github.com/kkloas/astrbot_plugin_name_fight/graphs/contributors)。

[水墨战报](#水墨战斗动画演示) · [网页版截图](#网页版实机界面) · [群聊指令](#完整指令速查表) · [武学图鉴](#武学图鉴一览) · [MIT 许可](./LICENSE)

## 名战江湖网页版

游客会话有效期为七天。退出或清理浏览器前，请在「账号」设置江湖名和密码，或验证本人 QQ。单人排位、三侠论剑与 QQ 群内战队分别计分。[查看联动服存档说明](https://github.com/kkloas/astrbot_plugin_name_fight/blob/main/web/README.md)。

## 水墨战斗动画演示

以下画面来自 [main 整合版](https://github.com/kkloas/astrbot_plugin_name_fight/tree/main)，收录 **27 套武学、198 招**。当前插件商店版 v1.4.2 收录 **18 套武学、126 招**，可在[武学图鉴](#武学图鉴一览)查看具体范围。

### 三式绝技连看

烟雨十三楼的「满城烟雨」、醉仙八式的「大梦浮生」、断岳流星锤的「陨星裂地」依次登场。留意伞面翻转、醉拳近身和重锤落地时的动作。

<p align="center"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/umbrella-fist-hammer.gif" width="640" alt="满城烟雨、大梦浮生、陨星裂地三段战报动图" /></p>

### 实机特效与 Web 演武扩展预览

下面八张图截自演武台的「Web 增强特效」画面。点击图片可放大查看兵器轨迹和命中瞬间。

<table>
  <tr>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/xiaoyao.jpg" alt="逍遥无相剑 · 逍遥游" width="100%" /><br /><b>逍遥无相剑 · 逍遥游</b></td>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/yanyu.jpg" alt="烟雨十三楼 · 满城烟雨" width="100%" /><br /><b>烟雨十三楼 · 满城烟雨</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/duanyue.jpg" alt="断岳流星锤 · 陨星裂地" width="100%" /><br /><b>断岳流星锤 · 陨星裂地</b></td>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/zuixian.jpg" alt="醉仙八式 · 大梦浮生" width="100%" /><br /><b>醉仙八式 · 大梦浮生</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/xianglong.jpg" alt="降龙十八掌 · 亢龙有悔" width="100%" /><br /><b>降龙十八掌 · 亢龙有悔</b></td>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/baimang.jpg" alt="白蟒软鞭 · 白蟒索命" width="100%" /><br /><b>白蟒软鞭 · 白蟒索命</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/ittoryu.jpg" alt="北辰一刀流 · 一之太刀" width="100%" /><br /><b>北辰一刀流 · 一之太刀</b></td>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/yuejia.jpg" alt="岳家枪法 · 回马枪" width="100%" /><br /><b>岳家枪法 · 回马枪</b></td>
  </tr>
</table>

### 网页版实机界面

[进入名战江湖](https://nfight.trpg.fun/) · [查看玩法图卷](https://nfight.trpg.fun/showcase/)

从三位侠客中选一位，取名后进入侠客录。再到「擂台 → 排位」摆擂，选一位对手发起挑战。离线期间的守擂战报可以在「恩怨录」回看。

<table>
  <tr>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/web-draw.jpg" alt="开卡包 · 三选一看六维与功法" width="100%" /><br /><b>开卡包 · 三选一看六维与功法</b></td>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/web-hero.jpg" alt="侠客录 · 查看招式与出战阵容" width="100%" /><br /><b>侠客录 · 查看招式与出战阵容</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/web-arena.jpg" alt="摆擂 · 选择守将和排位对手" width="100%" /><br /><b>摆擂 · 选择守将和排位对手</b></td>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/web-duel.jpg" alt="排位论剑 · 玉箫剑法对断指离弦琴" width="100%" /><br /><b>排位论剑 · 玉箫剑法对断指离弦琴</b></td>
  </tr>
</table>

<details>
<summary><b>QQ 群旧档 · 江湖总览与战斗回放</b></summary>

从 [QQ 旧档](https://nfight.trpg.fun/qq/) 进入原来的群侠客、背包和世界首领页面。在官方联动服选择与 Bot 同步后，网页与群里可共用进度。

<table>
  <tr>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/qq-roster.jpg" alt="江湖总览 · 出战侠客与群档资产" width="100%" /><br /><b>江湖总览 · 出战侠客与群档资产</b></td>
    <td align="center" width="50%"><img src="https://raw.githubusercontent.com/kkloas/astrbot_plugin_name_fight/main/docs/showcase/ink-duels/qq-replay.jpg" alt="擂台回放 · 暂停、变速与逐回合战报" width="100%" /><br /><b>擂台回放 · 暂停、变速与逐回合战报</b></td>
  </tr>
</table>

</details>

---

## 核心特色

- **姓名铸侠，最多保留 5 名角色**：根据角色名确定性生成 `1.0 ~ 5.0 星` 基础资质（`0.3%` 概率直接诞生先天 `6.0 星` 绝品）与六维属性，支持生成水墨角色卡与上传自定义头像。
- **18 套武学 × 12 门内功 × 9 套轻功**：自由组合兵器套路、护体反震/吸血/回血内功与抢速闪避轻功（`main` 分支已进一步扩展至 27 武学 / 18 内功 / 15 轻功与 Web 端）。
- **1v1、3v3 与全群世界 BOSS**：支持单挑排位、3v3 车轮战、无确认强制切磋，以及群内共享二阶段血量的**两阶段世界 BOSS**（含无消耗演练 `/bosssim` 与快速实战 `/bossquick`）。
- **完整养成与自动结算**：每日签到、积分互赠、商店与背包、星经验补星、5.0→6.0 星突破、三档武学洗练、特殊召唤令，并支持每天零点自动结算昨日日榜与管理员手动周榜结算。
- **开箱即用 GIF 渲染 + 自动文字回退**：随包提供 `web_animation/` 动画资源，**无需 Node.js 或前端构建**；若环境缺少浏览器、依赖未装或渲染超时，会自动安全回退为清晰文字战报。

---

## 新手一分钟上手

记住这条养成主线即可快速起步：

```text
创建角色 ──▶ 每日签到 & 排位对战赚积分 ──▶ 商店买丹药 ──▶ 喂经验补到 5.0 星 ──▶ 破境丹突破 6.0 星 ──▶ 洗练武学优化流派 ──▶ 3v3 战队 & 世界 BOSS
```

| 步骤 | 常用指令（英文 / 中文别名） | 说明 |
| :---: | :--- | :--- |
| **1** | `/create 角色名` · `/创建角色 角色名` | 创建角色（限 1–32 个可打印字符，最多持有 5 名） |
| **2** | `/roster` · `/use 角色名` | 查看角色栏，切换当前 1v1 出战角色 |
| **3** | `/signin` · `/签到` | 每日签到领取 **50 积分** |
| **4** | `/c 对方角色名`（对方 `/a` 接受） | 发起 1v1 排位对战（产出积分并记录 ELO） |
| **5** | `/shop` · `/buy 道具名 数量` · `/bag` | 逛商店、购买道具并查看背包 |
| **6** | `/feed 角色名 道具名 [数量]` | 喂食星尘丹提升星级，一路补到 `5.0 星` |
| **7** | `/break 角色名` · `/突破 角色名` | 消耗 1 枚 `破境丹`，将 `5.0 星` 角色突破至 `6.0 星` |
| **8** | `/team3` · `/t3 @玩家`（对方 `/a3`） | 凑齐 3 名角色后发起 3v3 战队排位 |

> 群内随时可发送 `/fhelp`（`/帮助`）查看指令导航，`/fguide`（`/教程`）查看培养教程，`/bosshelp` 查看世界 BOSS 说明。下文示例默认使用 `/` 作为命令前缀；如 AstrBot 配置了其他唤醒方式，请按实际配置发送。群聊中的 `@玩家` 应使用平台真实的 @ 消息。

---

## 完整玩法与养成教程

<details>
<summary>展开完整玩法与养成教程</summary>

### 1. 角色创建、满员替换与头像

- **持卡上限**：每位玩家最多持有 **5 名角色**；角色名限 `1 ~ 32` 个可打印字符。
- **满员替换**：角色栏已满时再 `/create 新角色名`，新角色会进入候选替换流程，使用 `/choose 序号`（`/选择角色 序号`）确认要顶替的旧栏位。
- **角色卡与头像**：
  - `/profile [角色名]`（`/角色详情`）：查看角色卡图（`5.0 星` 及以上或已突破角色生成水墨星卡）；也可使用 `/textprofile [角色名]` 查看纯文字档案。
  - `/avatar 角色名`（`/设置头像`）：随命令附图或按提示随后上传，为自己的角色设置头像。头像仅接受真实图片消息（不接受文本伪造的图片标记），来源须为公网 HTTP/HTTPS 地址或 AstrBot 临时目录，并受大小和图片校验限制。

### 2. 对战模式：1v1、3v3 与强制挑战的区别

| 模式 | 发起 / 回应指令 | 积分产出 | ELO 排位影响 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| **1v1 排位挑战** | `/c 对方角色名`（`/排位挑战`）<br>对方 `/a`（`/接受`）或 `/r`（`/拒绝`） | **胜 +20 / 负 +8** | 正常计算 ELO | 日常核心积分来源，单挑冲榜 |
| **3v3 战队排位** | `/t3 @玩家`（`/排位挑战3`）<br>对方 `/a3`（`/接受3`）或 `/r3`（`/拒绝3`） | **胜 +40 / 负 +16** | 独立计算 3v3 ELO | 需至少 3 名角色；用 `/team3` 看队、`/teamorder 2 1 3` 调顺位 |
| **强制挑战（切磋）** | `/fc 对方角色名`（`/挑战`）<br>`/fc3 @玩家`（`/挑战3`） | **不产积分** | 不作排位积分奖励 | 无需对方确认，用于娱乐或验证阵容 |

- **并发规则**：同一群同时只进行一场战斗，不同群可各自独立同时进行；`/rank`、`/rank3` 分别查看本群 1v1 / 3v3 排位榜。

### 3. 商店道具与养成规则

使用 `/shop` 查看价格与说明，`/buy 道具名 数量` 购买，`/bag` 查看背包（具体价格与库存以群内 `/shop` `/bag` 实时显示为准）：

| 道具名称 | 参考售价 | 类别 | 效果与对应指令 |
| :--- | :---: | :--- | :--- |
| **小星尘丹** | 45 积分 | 升星经验 | +50 星尘经验，`/feed 角色名 小星尘丹 [数量]` |
| **中星尘丹** | 90 积分 | 升星经验 | +120 星尘经验，`/feed 角色名 中星尘丹 [数量]` |
| **行气丹** | 80 积分 | 历练体力 | 恢复 30 点历练体力（上限 100） |
| **洗髓符** | 220 积分 | 初级洗练 | 全武学池随机换武功：`/randommartial 角色名`（`/随机换武学` / `/洗髓符`） |
| **换宗令** | 420 积分 | 中级洗练 | 指定随机更换：`内功`/`轻功`/`武功`：<br>`/secttoken 内功\|轻功\|武功 角色名`（`/换宗令`），或 `/换内功` · `/换轻功` · `/换武功` |
| **天机残卷** | 500 积分 | 顶级自选 | 生成 3 个候选后用 `/pick 1\|2\|3`（`/选择武学`）确认：<br>• 武功：`/reroll3 角色名`（`/天机残卷` / `/自选换武学`）<br>• 内功：`/rerollneigong3 角色名`（`/高级洗内功`）<br>• 轻功：`/rerollqinggong3 角色名`（`/高级洗轻功`）<br>• 指定类型：`/choicecroll 武功\|内功\|轻功 角色名`（`/天机残卷自选`） |
| **特殊召唤令** | 800 积分 | 高星召唤 | 自定义角色名，**90% 五星 / 10% 先天六星**基础资质：`/specialsummon 角色名`（`/特殊召唤令`） |
| **破境丹** | 900 积分 | 满星突破 | 仅限 `5.0 星` 角色使用，突破至 `6.0 星`：`/break 角色名`（`/突破`） |

<details>
<summary><b>📌 展开查看：补星经验、6.0 星突破加成与洗练保值规则</b></summary>

1. **补星成长（`1.0 → 5.0 星`）**：
   - 各档升星所需星尘经验：`1.0→1.5 (100)` · `1.5→2.0 (140)` · `2.0→2.5 (190)` · `2.5→3.0 (250)` · `3.0→3.5 (330)` · `3.5→4.0 (400)` · `4.0→4.5 (450)` · `4.5→5.0 (540)`。
   - 基础资质池随星级提升（`1.0 星` 340 → `5.0 星` 460），**低星角色后天补满到 `5.0 星` 与先天 `5.0 星` 完全等价**；先天高星主要节省前期培养成本。
2. **满星突破（`5.0 → 6.0 星`）**：
   - 使用 `破境丹` 突破后进入 `6.0 星` 体系：**气血 ×1.10、攻击 ×1.08、防御 ×1.08、速度 ×1.05、暴击 +3%、闪避 +3%**。
   - 普通创建有 `0.3%` 概率直接诞生「天然六星」（基础资质池 `510`）。
3. **洗练不丢进度**：
   - 任何档位的洗武学都**只替换对应的武功 / 内功 / 轻功**，**不会清除**角色的补星经验、星级与 `6.0 星` 突破进度。

</details>

### 4. 世界 BOSS 共斗与演练

适合已组建 **3v3 队伍** 的群友共同讨伐（默认每人每天可正式挑战 **3 次**）：

1. **开启与查看**：管理员执行 `/bossopen` 开启活动；玩家用 `/boss` 查看当前状态、共享二阶段血量与今日剩余次数。
2. **两阶段机制**：每次 `/bossfight`（或 `/bossquick` 快速挑战）需先击破「一阶段·破阵前锋」，进入「二阶段·真身」后的伤害才会写入**全群共享血量**与 `/bossrank` 贡献榜。
3. **无消耗演练**：出战前可用 `/bosssim [phase1|phase2]` 或 `/bosssimquick [phase1|phase2]` 测试阵容，**不扣挑战次数、不改共享血量**。
4. **奖励结算**：
   - 击杀后按贡献榜发放积分（第 1/2/3 名 `300 / 200 / 120` 积分，其余参与者 `50` 积分），可用 `/bosssettle` 查看或结算。
   - 若未击杀即通过 `/bossclose` 关闭活动，不发放击杀参与奖，管理员仍可结算未击杀版贡献排名奖励。

### 5. 积分赠送、管理员权限与榜单结算

- **积分互赠**：`/gift @玩家 数量`（`/赠送 @玩家 数量`）。
- **管理员权限**：
  - 当配置项 `boss_admin_user_ids` 非空时，**仅名单内用户**可执行管理指令；
  - 为空时，允许 AstrBot 管理员或平台消息中可信的 QQ 群主 / 群管理员操作；无法确认身份时拒绝。
- **日榜与周榜结算**（`Asia/Shanghai` 时区）：
  - **日榜**：插件运行期间每天零点**自动结算**已记录群的昨日日榜（第 1/2/3 名 `90/75/60` 积分，第 4–10 名 `30` 积分），也可用 `/daysettle [1v1|3v3|all]` 手动补算昨日。
  - **周榜**：由管理员通过 `/weeksettle [1v1|3v3|all]` 手动结算已结束的上一周（第 1 名 `500` 积分 + `天机残卷`，第 2–3 名 `300` 积分 + `换宗令`，第 4–10 名 `150` 积分；不填默认 `all`）。
  - 排行榜为累计 ELO 榜，同群、同榜、同周期仅发放一次；停机错过的历史周期不提供任意日期补结算。

---

</details>

## 完整指令速查表

<details>
<summary><b>📋 点击展开 / 收起完整群聊指令列表（已核对 v1.4.2 代码）</b></summary>

| 分类 | 指令（英文 / 中文别名） | 说明 |
| :--- | :--- | :--- |
| **帮助与教程** | `/fhelp` (`/帮助`) · `/fguide` (`/教程`) · `/bosshelp` | 查看指令导航、培养教程、世界 BOSS 规则 |
| **角色与队伍** | `/create 角色名` (`/创建角色`) · `/choose 序号` (`/选择角色`)<br>`/roster` (`/角色列表`) · `/use 角色名` (`/切换角色`)<br>`/profile [角色名]` (`/角色详情`) · `/textprofile [角色名]` (`/文字档案`)<br>`/avatar 角色名` (`/设置头像`) · `/specialsummon 角色名` (`/特殊召唤令`)<br>`/team3` (`/三人队伍`) · `/teamorder 2 1 3` (`/队伍顺序`) | 角色创建与满员顶替、出战切换、卡图/档案、头像上传、高星召唤、3v3 队伍与顺位 |
| **对战与排行** | `/c 对方角色名` (`/排位挑战`) · `/a` (`/接受`) · `/r` (`/拒绝`)<br>`/t3 @玩家` (`/排位挑战3`) · `/a3` (`/接受3`) · `/r3` (`/拒绝3`)<br>`/fc 对方角色名` (`/挑战`) · `/fc3 @玩家` (`/挑战3`)<br>`/rank` (`/排位榜`) · `/rank3` (`/三排榜`) | 1v1 / 3v3 排位（产积分）、强制切磋（不产积分）、查看群排行榜 |
| **积分与培养** | `/signin` (`/签到`) · `/wallet` (`/积分`) · `/gift @玩家 数量` (`/赠送`)<br>`/shop` (`/商店`) · `/bag` (`/背包`) · `/buy 道具名 数量` (`/购买`)<br>`/feed 角色名 道具名 [数量]` (`/喂养`) · `/break 角色名` (`/突破`) | 签到、余额与赠礼、购物与背包、喂星尘丹补星、5 星突破 6 星 |
| **武学洗练** | `/randommartial 角色名` (`/随机换武学` / `/洗髓符`)<br>`/swapneigong` (`/换内功`) · `/swapqinggong` (`/换轻功`) · `/swapmartial` (`/换武功`)<br>`/secttoken 内功\|轻功\|武功 角色名` (`/换宗令`)<br>`/reroll 角色名 初级\|中级` (`/洗武学` / `/高级洗武学`)<br>`/reroll3 角色名` (`/天机残卷` / `/自选换武学`)<br>`/rerollneigong3 角色名` (`/高级洗内功`) · `/rerollqinggong3 角色名` (`/高级洗轻功`)<br>`/choicecroll 武功\|内功\|轻功 角色名` (`/天机残卷自选`)<br>`/pick 1\|2\|3` (`/选择武学`) | 初级随机洗武功、中级定向换类别、顶级三选一自选洗练 |
| **世界 BOSS** | `/boss` · `/bossfight` · `/bossquick`<br>`/bosssim [phase1\|phase2]` · `/bosssimquick [phase1\|phase2]`<br>`/bossrank` | 查看 BOSS 状态、3v3 实打/速览、无消耗阶段演练、贡献榜 |
| **管理员结算** | `/bossopen` · `/bossclose` · `/bosssettle`<br>`/daysettle [1v1\|3v3\|all]` (`/日榜结算`)<br>`/weeksettle [1v1\|3v3\|all]` (`/周榜结算`) | BOSS 开关与结算、手动结算昨日日榜与上一周周榜 |

</details>

---

## 武学图鉴一览

<details>
<summary><b>🥋 点击展开：v1.4.2 收录 18 套武学 · 12 门内功 · 9 套轻功（附 main 分支扩展说明）</b></summary>

- **外功武学（18 套）**：
  - 掌法 / 拳脚：`碎浪掌` · `七伤拳` · `追影腿`
  - 剑法：`逍遥无相剑` · `玄铁重剑` · `落梅剑法` · `华山剑法` · `北辰一刀流` · `丹羽剑法`
  - 刀法：`乘云刀法` · `惊潮刀法`
  - 长兵 / 软兵：`百鸟朝凤枪` · `岳家枪法` · `白蟒软鞭`
  - 奇门 / 暗器 / 音律：`圣火令` · `掌命判官笔` · `暴雨梨花针` · `断指离弦琴`
- **内功心法（12 门）**：
  `乾坤大挪移` · `紫霞神功` · `嫁衣神功` · `金钟罩` · `神照经` · `先天气功` · `碧云心法` · `浑元气功` · `金风录` · `血月心经` · `铁壁功` · `长青诀`
- **轻功身法（9 套）**：
  `移星乱步` · `乘风御气诀` · `暗影浮香` · `惊鸿照影` · `青莲身法` · `奔雷步` · `沉岳步` · `掠影身法` · `流云步`
- *注：[`main`](https://github.com/kkloas/astrbot_plugin_name_fight/tree/main) 另有玄墨剑典、赤霄断魂刀、降龙十八掌、九阴白骨爪、玉箫剑法、五轮大转、醉仙八式、烟雨十三楼、断岳流星锤，共 27 套武学、18 门内功、15 套轻功。*

</details>

---

## 安装与插件配置

### 运行环境要求

| 项目 | 要求 |
| :--- | :--- |
| **AstrBot** | `>=4.23.2,<5`（验证基线为 `4.23.2`） |
| **Python** | 验证环境为 `3.12` |
| **消息平台** | OneBot v11（AstrBot 适配器标识为 `aiocqhttp`） |
| **Python 依赖** | 见 [requirements.txt](./requirements.txt)（`Pillow>=10`、`websockets>=14`） |
| **GIF 回放** | 运行 AstrBot 的宿主机安装有可执行 Chrome 或 Chromium（无需 Node.js） |

### 安装方式

在 **AstrBot 插件管理** 中直接使用 GitHub 仓库地址安装：

```text
https://github.com/kkloas/astrbot_plugin_name_fight
```

仓库默认分支已指向插件发布版；如需显式指定分支，可使用：

```text
https://github.com/kkloas/astrbot_plugin_name_fight/tree/release-plugin-1-4-2
```

- **浏览器路径与回退机制**：可通过环境变量 `NAME_FIGHT_CHROME` 指定 Chrome / Chromium 可执行文件路径。若渲染依赖导入失败、环境无浏览器、渲染繁忙或超时，插件会自动回退为文字战报；在插件面板关闭 `enable_gif` 后则完全不导入渲染模块，适合无头云容器纯文字对战。

### 插件配置项

安装后可在 AstrBot 插件配置面板中按需调整：

| 配置项 | 默认值 | 说明 |
| :--- | :---: | :--- |
| `boss_admin_user_ids` | `[]` | 管理员用户 ID 列表；非空时优先于平台群管理员身份校验 |
| `broadcast_delay` | `1.6` | 对战消息发送间隔（秒），范围 `0 ~ 10` |
| `enable_gif` | `true` | 是否启用战斗 GIF 动图回放 |
| `render_concurrency` | `1` | GIF 渲染最大并发数，范围 `1 ~ 4` |
| `render_timeout` | `120` | GIF 渲染等待超时时间（秒），范围 `5 ~ 300`（超时后回退文字） |
| `avatar_max_mb` | `5` | 玩家上传头像单张大小上限（MiB），范围 `1 ~ 20` |

---

## 存档、更新与分支说明

### 存档位置与自动迁移

玩家存档位于 AstrBot 数据目录下的 `plugin_data/astrbot_plugin_name_fight/`：

```text
plugin_data/astrbot_plugin_name_fight/
  fighters.db
  avatars/
```

- 升级前请先停止旧插件实例并备份数据库与头像目录。
- 从旧版升级时，若新目录尚无 `fighters.db`，插件会自动按优先顺序从 `data/name_fight_data/` 或插件本地旧目录通过 SQLite backup 安全迁移（含 WAL 已提交数据）并复制关联头像；迁移期间保留原文件，若新目录已有数据库则不会覆盖。迁移完成后请勿同时运行写入旧目录的实例。

版本标签 `v1.2.1`、`v1.4.0`、`v1.4.1`、`v1.4.2` 标记各自固定提交；完整历史变更见 [CHANGELOG.md](./CHANGELOG.md)。

### 开发测试与许可

- **测试验证**：在可导入 `astrbot.api` 的 Python 环境中克隆仓库并安装依赖后，可运行 `python -m unittest discover`；真实浏览器 GIF 回放验证可运行 `python verify_bot_gif.py`（输出至 `output/`）。
- **发布打包**：使用 `git archive --format=zip --prefix=astrbot_plugin_name_fight/ HEAD` 构建分发包，[`.gitattributes`](./.gitattributes) 已自动排除测试与演示媒体资料（发布包控制在 `< 16 MB`）。
- **开源许可**：代码采用 [MIT License](./LICENSE)；Noto Sans SC 字体使用 SIL Open Font License 1.1，logo 与卡图模板等第三方资源独立许可详见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
