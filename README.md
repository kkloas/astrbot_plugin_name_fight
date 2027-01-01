<div align="center">

<img src="./logo.png" alt="名战江湖 · 三牌化剑" width="120" />

# 名战江湖 · Name Fight

**给侠客取个名字，看他能不能一人连破三阵。**

[**立即试玩**](https://nfight.trpg.fun/)　·　[实机图卷](https://nfight.trpg.fun/showcase/)　·　[安装 QQ 群插件](https://github.com/kkloas/astrbot_plugin_name_fight/tree/release-plugin-1-4-2#安装与插件配置)　·　[Web 源码](https://github.com/kkloas/astrbot_plugin_name_fight/tree/main)　·　[分支与贡献](#分支与贡献)

[![AstrBot Plugin](https://img.shields.io/badge/AstrBot-Plugin-7c3aed?style=flat-square)](https://github.com/AstrBotDevs/AstrBot)
[![Python](https://img.shields.io/badge/Python-3.10%2B-3776ab?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![Web Stack](https://img.shields.io/badge/Web-Node.js%20%2B%20FastAPI%20%2B%20React-0f766e?style=flat-square)](./web)
[![License](https://img.shields.io/badge/License-MIT-4b5563?style=flat-square)](./LICENSE)

[<img src="./docs/showcase/ink-duels/sword-and-spear.gif" alt="逍遥无相剑对岳家枪法，点击进入网页版" width="640" />](https://nfight.trpg.fun/)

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
  <img src="./docs/showcase/triad-party.png" width="30%" alt="先锋、中坚、压阵与好友队码" />
  <img src="./docs/showcase/triad-fight.png" width="30%" alt="胜者携剩余气血接战" />
  <img src="./docs/showcase/triad-result.png" width="30%" alt="战报中的击败数和逐场回看" />
</p>

胜者带着剩余气血接战，平局双方退场。最多五场分出结果。三侠分与单人分分开计算，战报能逐场回放。

## 分支与贡献

当前是 **main 整合版**。要在 AstrBot 安装独立插件，请使用下方商店分支。

| 分支 | 用途 |
| --- | --- |
| [`main`](https://github.com/kkloas/astrbot_plugin_name_fight/tree/main) | Web、联动版机器人和 Toy 共享代码。查看 [部署指南](https://github.com/kkloas/astrbot_plugin_name_fight/blob/main/web/README.md) 和 [平台分包](https://github.com/kkloas/astrbot_plugin_name_fight/blob/main/docs/PLATFORMS.md)。 |
| [`release-plugin-1-4-2`](https://github.com/kkloas/astrbot_plugin_name_fight/tree/release-plugin-1-4-2) | 独立群聊插件。AstrBot 插件管理中直接填[仓库地址](https://github.com/kkloas/astrbot_plugin_name_fight)即可安装。 |
| [`dev-web`](https://github.com/kkloas/astrbot_plugin_name_fight/tree/dev-web) | 早期 Web 上游，保留供开发比对。新功能从 `main` 开分支。 |

早期 Bot 基线、群聊观战、Web 演武和水墨特效文档已用 [`archive/` 标签](https://github.com/kkloas/astrbot_plugin_name_fight/tags) 保留，可按提交回查。

欢迎[反馈问题](https://github.com/kkloas/astrbot_plugin_name_fight/issues)，请附上平台、复现步骤和预期结果，并遮住账号和迁移码。提交 PR 时请选对应分支，附上测试方法。跨版本修复请分开提交。感谢 [@yue4569](https://github.com/yue4569) 对存档、战斗结算与跨端确认的修复，也感谢[所有贡献者](https://github.com/kkloas/astrbot_plugin_name_fight/graphs/contributors)。

[水墨战报](#水墨战斗动画演示) · [网页版截图](#网页版实机界面) · [群聊指令](#完整指令速查表) · [武学图鉴](#武学图鉴一览) · [MIT 许可](./LICENSE)

## 名战江湖网页版

[Web 整合版源码](https://github.com/kkloas/astrbot_plugin_name_fight/tree/main) · [各平台构建与分包说明](https://github.com/kkloas/astrbot_plugin_name_fight/blob/main/docs/PLATFORMS.md) · [AstrBot 商店版](https://github.com/kkloas/astrbot_plugin_name_fight/tree/release-plugin-1-4-2)

**[打开浏览器就能玩](https://nfight.trpg.fun/)**。手机与电脑都能进入。点「游客试玩」即可免注册开包。取名后点「去打擂台」进入排位，带着战书来的玩家可直接应战。记得在七天会话到期、退出或清理浏览器数据前，到「账号」设置江湖名与密码，或绑定已验证的 QQ。

1. **选侠取名**　开卡包，三选一，取名后去侠客录查看六维、武学、内功和轻功。
2. **天下论剑**　取名后点「去打擂台」，选对手，首次确认后自动守擂七天，可随时撤擂。优先推荐真人，人数不足时明确标注人机。主动打满三场定段，论剑榜比排位分，战力榜比守将六维，两个榜都只列真人。每日主动排位首胜额外得 20 积分，上周参赛者本周按段位获 20 至 80 积分。
3. **江湖成就**　从顶部「成就」进入图鉴。开出五星、同包双五星、突破六星或战胜真人，都有机会解锁称号。领取成就后可佩戴称号，每日任务和全勤奖励合计可拿 70 积分。
4. **好友约战**　同服 Web 玩家用六位码切磋。Web、虎扑和哔哩哔哩 Toy 可互发战书长码与 NF3 战报。长码使用分享时的侠客阵容，战报只供回看。Web、虎扑与 Toy 的排位分别计算。

| 想做什么 | 去哪里 |
| --- | --- |
| 继续江湖号的开包、历练和排位 | [新版首页](https://nfight.trpg.fun/) · [实机图卷](https://nfight.trpg.fun/showcase/) |
| 找回原来的群侠客、背包和钱包 | [QQ 旧档](https://nfight.trpg.fun/qq/) · [世界首领](https://nfight.trpg.fun/qq/?view=boss) |
| 搭建服务或接入账号 | [Web 运行和数据说明](./web/README.md) · [部署与回退](./SERVER_UPDATE.md) |

在联动版验证本人 QQ 后，可在「账号 → 存档」核对群档和网页进度。选择群档即可带原有侠客参加单人排位和三侠论剑。换设备再次验证同一 QQ 可找回上次选择的存档。[查看存档切换与合并说明](./web/README.md)。行气丹现为 **60 积分**，恢复 30 点历练体力，上限 100。



## 三家演武与有声回放

北辰一刀流、逍遥无相剑、岳家枪法每门八招。Toy、Web 和 AstrBot 使用同一套动作、兵器、笔触与音效时间表。Web 开启声音后可听到兵器效果，管理员还可以在动作拆解台勾选「兵器音效」。Toy 在首次交互后按本机音量设置播放。

AstrBot 保留自带的动画总开关。包含这三门武学的单场战斗优先生成有声 MP4，普通战斗沿用 GIF。需要支持 Video 组件的 AstrBot 适配器及支持 H.264 和 AAC 的 FFmpeg。优先使用系统的 FFmpeg，找不到时使用依赖包 imageio-ffmpeg。缺少视频组件、编码器或视频编码失败时，继续生成无声 GIF。只想使用 GIF 时可在插件配置中将 `enable_battle_video` 设为 false。请保留仓库中的 web/frontend/src/audio/cues.json 和 effects.mp3，它们也是机器人回放使用的资源。

## 整合版开发入口

[判官笔与神照经的素材、制作记录和演武入口](./web_animation/battle/INK_VFX_V3_ASSETS.md)

| 版本 | 使用场景 | 入口 |
| --- | --- | --- |
| Bilibili Toy | 手机竖屏开包、铸名、历练、战书与本机擂台 | [运行、打包与平台接入状态](./web/frontend/toy/README.md) · [源码](./web/frontend/toy/) |
| Web | 江湖号、异步 PVP、历练、QQ 旧档与观战 | [江湖号](./web/frontend/realm/) · [排位与账号](./web/frontend/server/) · [QQ 旧档](./web/frontend/src/) · [网关](./web/backend/) · [部署](#安装与部署) |
| Bot | AstrBot 群聊指令、战斗结算与 GIF 回放 | [插件入口](./main.py) · [指令表](#完整指令速查表) · [渲染器](./web_battle_renderer.py) |

三端共用[战斗动画](./SHARED_ANIMATION.md)和[水墨特效 V3 规范](./web_animation/battle/INK_VFX_REFERENCE.md)。江湖号与 Toy 复用 TypeScript 战斗规则，Web 排位由 Node.js 服务端结算。QQ 旧档和 Bot 共用 Python 后端规则与群存档。

## 水墨战斗动画演示

以下动图由[战报渲染器](./web_battle_renderer.py)生成，招式截图取自 Web 演武台。

### 三式绝技连看

烟雨十三楼的「满城烟雨」、醉仙八式的「大梦浮生」、断岳流星锤的「陨星裂地」依次登场。留意伞面翻转、醉拳近身和重锤落地时的动作。

<p align="center"><img src="./docs/showcase/ink-duels/umbrella-fist-hammer.gif" width="640" alt="满城烟雨、大梦浮生、陨星裂地三段战报动图" /></p>

### 实机特效与 Web 演武扩展预览

下面八张图截自演武台的「Web 增强特效」画面。点击图片可放大查看兵器轨迹和命中瞬间。

<table>
  <tr>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/xiaoyao.jpg" alt="逍遥无相剑 · 逍遥游" width="100%" /><br /><b>逍遥无相剑 · 逍遥游</b></td>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/yanyu.jpg" alt="烟雨十三楼 · 满城烟雨" width="100%" /><br /><b>烟雨十三楼 · 满城烟雨</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/duanyue.jpg" alt="断岳流星锤 · 陨星裂地" width="100%" /><br /><b>断岳流星锤 · 陨星裂地</b></td>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/zuixian.jpg" alt="醉仙八式 · 大梦浮生" width="100%" /><br /><b>醉仙八式 · 大梦浮生</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/xianglong.jpg" alt="降龙十八掌 · 亢龙有悔" width="100%" /><br /><b>降龙十八掌 · 亢龙有悔</b></td>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/baimang.jpg" alt="白蟒软鞭 · 白蟒索命" width="100%" /><br /><b>白蟒软鞭 · 白蟒索命</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/ittoryu.jpg" alt="北辰一刀流 · 一之太刀" width="100%" /><br /><b>北辰一刀流 · 一之太刀</b></td>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/yuejia.jpg" alt="岳家枪法 · 回马枪" width="100%" /><br /><b>岳家枪法 · 回马枪</b></td>
  </tr>
</table>

### 网页版实机界面

[进入名战江湖](https://nfight.trpg.fun/) · [查看玩法图卷](https://nfight.trpg.fun/showcase/)

从三位侠客中选一位，取名后进入侠客录。再到「擂台 → 排位」摆擂，选一位对手发起挑战。离线期间的守擂战报可以在「恩怨录」回看。

<table>
  <tr>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/web-draw.jpg" alt="开卡包 · 三选一看六维与功法" width="100%" /><br /><b>开卡包 · 三选一看六维与功法</b></td>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/web-hero.jpg" alt="侠客录 · 查看招式与出战阵容" width="100%" /><br /><b>侠客录 · 查看招式与出战阵容</b></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/web-arena.jpg" alt="摆擂 · 选择守将和排位对手" width="100%" /><br /><b>摆擂 · 选择守将和排位对手</b></td>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/web-duel.jpg" alt="战书约战 · 白蟒软鞭对掌命判官笔" width="100%" /><br /><b>战书约战 · 白蟒软鞭对掌命判官笔</b></td>
  </tr>
</table>

<details>
<summary><b>QQ 群旧档 · 江湖总览与战斗回放</b></summary>

从 [QQ 旧档](https://nfight.trpg.fun/qq/) 进入原来的群侠客、背包和世界首领页面。联动版可在网页选择与群机器人共用存档，世界首领记录保留在群里。

<table>
  <tr>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/qq-roster.jpg" alt="江湖总览 · 出战侠客与群档资产" width="100%" /><br /><b>江湖总览 · 出战侠客与群档资产</b></td>
    <td align="center" width="50%"><img src="./docs/showcase/ink-duels/qq-replay.jpg" alt="擂台回放 · 暂停、变速与逐回合战报" width="100%" /><br /><b>擂台回放 · 暂停、变速与逐回合战报</b></td>
  </tr>
</table>

</details>

---

## 核心特色

- **姓名即侠客，养成不废卡**：根据角色名确定性生成 `1.0 ~ 5.0 星` 资质（`0.3%` 概率天生 `6.0 星`绝品）与气血、攻击、防御、速度、暴击、闪避六维属性。每位玩家最多持有 **5 名角色**，后天补星至 `5.0 星` 后与先天 `5.0 星` 资质完全等价，并可继续突破至 `6.0 星`。
- **27 套武学 × 18 门内功 × 15 套轻功**。密宗包括《五轮大转》《龙象般若功》《迦楼罗身法》。九阴系列包括《九阴白骨爪》《九阴真经》《螺旋九影》，桃花岛系列包括《玉箫剑法》《碧海心经》《奇门八卦步》。生成侠客时分别抽取外功、内功和轻功，之后可按类别洗练。
- **三端同源水墨动画 + 48 小时 Web 观战**：AstrBot 端通过 Chrome 离屏逐帧渲染高质量调色板优化 GIF，不依赖 Node 构建环境；同时支持生成只读观战回放页（`/r/{key}`，保留 48 小时）。
- **完整江湖生态与多人玩法**：涵盖 1v1 排位、3v3 战队切磋、每日签到、日榜/周榜结算、积分互赠、商店道具、三档武学洗练、特殊召唤、群共享**世界 BOSS 共斗**，以及 Web 端 **5 章 30 关 PVE 历练**。
- **AI 机器人独立下场参战**：内置 AstrBot LLM 工具集，机器人可拥有独立角色栏，在群聊中主动创建角色、买丹药、接受或发起 1v1 / 3v3 挑战（详见 [机器人玩家指南](./BOT_PLAYER_GUIDE.md)）。

---

## 新手一分钟上手

如果你第一次接触本插件，记住这条**成长主线**即可畅玩：

```text
创建角色 ──▶ 每日签到 & 排位对战赚积分 ──▶ 商店买丹药 ──▶ 喂经验补到 5.0 星 ──▶ 破境丹突破 6.0 星 ──▶ 洗练武学优化流派 ──▶ 征战 3v3 / 世界 BOSS / Web 历练
```

| 步骤 | 推荐指令（中文） | 英文简写 | 说明 |
| :---: | :--- | :--- | :--- |
| **1** | `/创建角色 角色名` | `/create 角色名` | 铸造你的第一位侠客（最多持有 5 名） |
| **2** | `/角色列表` · `/切换角色 角色名` | `/roster` · `/use 角色名` | 查看名下侠客并切换当前出战角色 |
| **3** | `/签到` | `/signin` | 每日签到领取 **50 积分** |
| **4** | `/排位挑战 对手角色名` | `/c 对手角色名` | 发起 1v1 排位（对方 `/接受` 或 `/a` 后开打，产出积分） |
| **5** | `/商店` · `/购买 道具名 数量` | `/shop` · `/buy 道具名 数量` | 浏览商品并用积分购买培养丹药或洗练道具 |
| **6** | `/喂养 角色名 道具名 [数量]` | `/feed 角色名 道具名 [数量]` | 喂食星尘丹提升星级，一路补到 `5.0 星` |
| **7** | `/突破 角色名` | `/break 角色名` | 消耗 1 枚 `破境丹`，让 `5.0 星` 角色突破至 `6.0 星` |
| **8** | `/教程` · `/帮助` | `/fguide` · `/fhelp` | 随时在群内查看新手教程与完整指令导航 |

---

## 完整玩法与养成教程

<details>
<summary>展开完整玩法与养成教程</summary>

### 1. 角色管理、头像与替换

- **持卡上限**：每位玩家最多持有 **5 名角色**。
- **满员替换**：名下已有 5 名角色时继续 `/创建角色 新名字`，系统会展示新角色预览并进入候选替换流程，使用 `/选择角色 序号`（`/choose 序号`）确认要顶替的旧栏位。
- **档案与头像**：
  - `/角色详情 [角色名]`（`/profile`）：5.0 星及以上或已突破角色尝试生成水墨角色卡图，其余展示文字档案（也可直接用 `/文字档案`）。
  - `/设置头像 角色名`（`/avatar`）：发送或引用图片，为角色绑定专属自定义头像。

### 2. 对战模式：1v1、3v3 与强制挑战的区别

| 模式 | 发起 / 回应指令 | 积分产出 | ELO 排位影响 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| **1v1 排位挑战** | `/排位挑战 角色名`（`/c`）<br>对方 `/接受`（`/a`）或 `/拒绝`（`/r`） | **胜 +20 / 负 +8**<br>按对手强度追加挑战奖励 | 正常计算 ELO | 日常主要积分来源与单挑冲榜 |
| **3v3 战队排位** | `/排位挑战3 @目标`（`/t3`）<br>对方 `/接受3`（`/a3`）或 `/拒绝3`（`/r3`） | **胜 +40 / 负 +16**<br>按对手强度追加挑战奖励 | 独立计算 3v3 ELO | 检验 3 人阵容深度与 `/队伍顺序` 编排 |
| **强制挑战（切磋）** | `/挑战 角色名`（`/fc`）<br>`/挑战3 @目标`（`/fc3`） | **不产积分** | 仅记录 **2/5 幅度** 轻量 ELO | 无需对方确认，随时娱乐测试阵容 |

> **3v3 组队提示**：名下需拥有至少 3 名角色。用 `/三人队伍`（`/team3`）查看当前出战顺位，用 `/队伍顺序 2 1 3`（`/teamorder 2 1 3`）调整上阵顺序。

### 3. 商店道具与养成规则全解

使用 `/商店` 查看价目，`/购买 道具名 数量` 购入，`/背包`（`/bag`）查看库存：

| 道具名称 | 价格 | 类别 | 效果与使用指令 |
| :--- | :---: | :--- | :--- |
| **小星尘丹** | 45 积分 | 升星经验 | +50 星尘经验，`/喂养 角色名 小星尘丹 [数量]` |
| **中星尘丹** | 90 积分 | 升星经验 | +120 星尘经验，`/喂养 角色名 中星尘丹 [数量]` |
| **行气丹** | 60 积分 | 历练体力 | 恢复 30 点 Web PVE 历练体力（上限 100） |
| **洗髓符** | 220 积分 | 初级洗练 | 全武学池随机更换武功，`/随机换武学 角色名`（或 `/洗髓符 角色名`） |
| **换宗令** | 420 积分 | 中级洗练 | 指定更换类别（随机结果）：`/换宗令 内功\|轻功\|武功 角色名` 或 `/换内功` · `/换轻功` · `/换武功` |
| **天机残卷** | 500 积分 | 顶级自选 | 生成 3 个候选后用 `/选择武学 1\|2\|3`（`/pick`）确认：<br>• 武功：`/天机残卷 角色名` 或 `/自选换武学 角色名`（`/reroll3`）<br>• 内功：`/高级洗内功 角色名`（`/rerollneigong3`）<br>• 轻功：`/高级洗轻功 角色名`（`/rerollqinggong3`） |
| **特殊召唤令** | 800 积分 | 高星召唤 | 自定义角色名，**90% 五星 / 10% 先天六星**基础资质：`/特殊召唤令 角色名` |
| **破境丹** | 900 积分 | 满星突破 | 仅限 `5.0 星` 角色使用，突破至 `6.0 星`：`/突破 角色名` |

<details>
<summary><b>📌 展开查看：补星经验表、6.0 星突破加成与洗练机制细节</b></summary>

1. **补星阶段（`1.0 → 5.0 星`）**：
   - 各星级升至下一半星所需经验：`1.0→1.5 (100)` · `1.5→2.0 (140)` · `2.0→2.5 (190)` · `2.5→3.0 (250)` · `3.0→3.5 (330)` · `3.5→4.0 (400)` · `4.0→4.5 (450)` · `4.5→5.0 (540)`。
   - 资质总属性池随星级线性提升（`1.0 星` 340 → `5.0 星` 460），**后天补到 5.0 星与先天 5.0 星完全等价**（先天高星仅节省前期培养成本）。
2. **突破阶段（`5.0 → 6.0 星`）**：
   - 消耗 `破境丹` 后进入 `6.0 星` 突破体系，获得全属性强化：**气血 ×1.10、攻击 ×1.08、防御 ×1.08、速度 ×1.05、暴击 +3%、闪避 +3%**。
   - 通过 `特殊召唤令` 或万分之三概率直接诞生的「天生绝品 6.0 星」拥有更高的基础资质池（510）。
3. **洗练保值规则**：
   - 无论使用 `洗髓符`、`换宗令` 还是 `天机残卷`，均**只替换指定的武功 / 内功 / 轻功**，**不会清空**角色的补星经验、当前星级与 6.0 星突破进度。

</details>

### 4. 积分经济、赠送与日榜/周榜结算

- **日常来源**：`/签到`（每日 50 积分）、正常接受的 `1v1` / `3v3` 排位战、积分互赠 `/赠送 @对方 数量`（`/gift`）。
- **排行榜查询**：`/排位榜`（`/rank` 查看 1v1 榜）、`/三排榜`（`/rank3` 查看 3v3 榜）。
- **日榜结算**（`/日榜结算` / `/daysettle`）：第 1/2/3 名分别奖励 `90 / 75 / 60` 积分，第 4–10 名 `30` 积分。
- **周榜结算**（`/周榜结算 [1v1|3v3|all]` / `/weeksettle`）：
  - **第 1 名**：`500` 积分 + `天机残卷 × 1`
  - **第 2–3 名**：`300` 积分 + `换宗令 × 1`
  - **第 4–10 名**：`150` 积分
  - *注：同群、同周、同榜单仅可结算一次。*

### 5. 世界 BOSS 共斗玩法（群龙之首）

适合已凑齐 **3v3 阵容** 的全群侠客联合讨伐：

1. **开启与查看**：管理员使用 `/bossopen` 开启本群活动；玩家用 `/boss` 查看当前状态、共享二阶段血量与今日剩余挑战次数（默认每人每天 **3 次**），`/bosshelp` 查看规则。
2. **两阶段机制**：每次 `/bossfight` 出战需先击破「一阶段·破阵前锋」，成功逼出「二阶段·真身」后，造成的伤害才会计入**全群共享血量**与贡献榜。
3. **演练与速览**：开打前可用 `/bosssim`（不扣次数、不改共享血量）试打阵容；赶时间也可用 `/bossquick` 或 `/bosssimquick` 获取快速摘要战报。
4. **击杀结算**：用 `/bossrank` 查看贡献榜；击杀后按排名结算积分（第 1/2/3 名 `300 / 200 / 120` 积分，其余参与者 `50` 积分），可用 `/bosssettle` 查看/触发结算或 `/bossclose` 结束活动。

### 6. 新手避坑与推荐养成思路

- **集中养主核**：初期先把 1 名顺眼的主力喂到 `5.0 星` 并突破 `6.0 星`，不要把早期积分分散在 5 个低星角色上。
- **先补星再洗练**：低星时武学收益有限，建议主力成型后再用 `换宗令` / `天机残卷` 凑强力武学+内功+轻功联动。
- **凑齐三人队**：尽早拥有 3 名角色，既能打收益翻倍的 `3v3` 排位，也能参与每日 3 次的 **世界 BOSS** 讨伐。

---

</details>

## Web 端、PVE 历练与观战

以下功能属于 [QQ 旧档](https://nfight.trpg.fun/qq/)，与对应群机器人共用一份 SQLite 账户、角色与道具数据。

- **QQ 群一键登录**：打开 QQ 旧档后，将网页提示的 `/nfweb 验证码` 发送到已安装插件的 QQ 群即可完成身份验证登录。
- **五大功能模块**：
  1. **总览与人物管理**：查看六维详情、创建/切换/替换角色、使用道具补星突破与三档洗练、领取每日签到。
  2. **1v1 演武试炼**：与试炼影身交锋，实时播放水墨动画，支持 **1x/2x 倍速、暂停、进度条拖拽** 与逐回合文字战报。
  3. **PVE 江湖历练（5 章 30 关）**：包含「青石镇风波」「黑水寨围剿」「天机楼决战」「暗账寻盟」「隐潮盟破局」五大章节，引入**战前战术选择、回合换人策略、多波次敌人、星级目标与章节宝箱**（消耗随时间自动恢复的历练体力，或使用 `行气丹` 补充）。
  4. **排行榜与世界 BOSS**：在线查看 1v1 榜单，挑战群内开启的世界 BOSS 并回放共斗录像。
  5. **48 小时只读观战页 & 管理员演武台**：支持通过 `/r/{key}` 分享群聊或 Web 对战的只读动画回放；设置环境变量 `NFIGHT_WEB_ADMIN_IDS` 后，管理员还可进入 `/motion-preview.html` 自由配招与逐招预览全部特效。

---

## 完整指令速查表

> 支持 `/` 触发，以下同时列出常用中文指令与英文别名（以 `main.py` 实际注册为准）。

<details>
<summary><b>📋 点击展开 / 收起完整群聊指令列表</b></summary>

| 分类 | 指令（中文 / 英文） | 说明 |
| :--- | :--- | :--- |
| **入门与帮助** | `/教程` (`/fguide`) · `/帮助` (`/fhelp`) · `/bosshelp` | 查看新手教程、指令导航、世界 BOSS 规则 |
| **角色管理** | `/创建角色 名` (`/create`) · `/选择角色 序号` (`/choose`)<br>`/角色列表` (`/roster`) · `/切换角色 名` (`/use`)<br>`/角色详情 [名]` (`/profile`) · `/文字档案 [名]` (`/textprofile`)<br>`/设置头像 名` (`/avatar`) | 创建、满员顶替、切换出战、查看资料图/文字档、上传头像 |
| **1v1 对战** | `/排位挑战 角色名` (`/c` / `/challenge`)<br>`/接受` (`/a` / `/accept`) · `/拒绝` (`/r` / `/reject`)<br>`/挑战 角色名` (`/fc`) · `/排位榜` (`/rank`) | 1v1 排位对战（产积分）、强制切磋（不产积分）、查看 1v1 榜 |
| **3v3 战队** | `/三人队伍` (`/team3`) · `/队伍顺序 2 1 3` (`/teamorder`)<br>`/排位挑战3 @目标` (`/t3`) · `/接受3` (`/a3`) · `/拒绝3` (`/r3`)<br>`/挑战3 @目标` (`/fc3`) · `/三排榜` (`/rank3`) | 查看/调整三人顺位、发起 3v3 排位或切磋、查看 3v3 榜 |
| **积分与商店** | `/签到` (`/signin`) · `/积分` (`/wallet`) · `/赠送 @对方 数量` (`/gift`)<br>`/商店` (`/shop`) · `/购买 道具名 数量` (`/buy`) · `/背包` (`/bag`) | 每日签到、余额查询、玩家间赠送积分、购物与背包 |
| **养成与突破** | `/喂养 角色名 道具名 [数量]` (`/feed`)<br>`/突破 角色名` (`/break`) · `/特殊召唤令 角色名` (`/specialsummon`) | 喂星尘丹补星、5 星突破 6 星、特殊召唤高星角色 |
| **武学洗练** | `/随机换武学 角色名` (`/randommartial` / `/洗髓符`)<br>`/换宗令 内功\|轻功\|武功 角色名` (`/secttoken`)<br>`/换内功` (`/swapneigong`) · `/换轻功` (`/swapqinggong`) · `/换武功` (`/swapmartial`)<br>`/天机残卷 角色名` (`/reroll3` / `/自选换武学`)<br>`/高级洗内功 角色名` (`/rerollneigong3`) · `/高级洗轻功 角色名` (`/rerollqinggong3`)<br>`/选择武学 1\|2\|3` (`/pick`) | 初级随机洗武功、中级定向换类别、顶级三选一自选洗练 |
| **世界 BOSS** | `/boss` · `/bossfight` · `/bossquick`<br>`/bosssim [phase1\|phase2]` · `/bosssimquick`<br>`/bossrank` · `/bossopen` · `/bossclose` · `/bosssettle` | 查看状态、实打/速览、无消耗演练、贡献榜与管理员开关结算 |
| **结算与 Web** | `/日榜结算` (`/daysettle`) · `/周榜结算 [1v1\|3v3\|all]` (`/weeksettle`)<br>`/nfweb [验证码]` | 管理员/群内日榜周榜结算；绑定登录 Web 端 |

</details>

---

## 武学图鉴一览

<details>
<summary><b>🥋 点击展开：当前收录 27 套武学 · 18 门内功 · 15 套轻功</b></summary>

- **外功武学（27 套，共 198 招）**：
  - 掌法 / 拳脚 / 爪法：`醉仙八式` · `九阴白骨爪` · `降龙十八掌` · `碎浪掌` · `七伤拳` · `追影腿`
  - 剑法：`玄墨剑典` · `逍遥无相剑` · `玄铁重剑` · `落梅剑法` · `华山剑法` · `北辰一刀流` · `丹羽剑法`
  - 刀法：`赤霄断魂刀` · `乘云刀法` · `惊潮刀法`
  - 长兵 / 软兵：`断岳流星锤` · `百鸟朝凤枪` · `岳家枪法` · `白蟒软鞭`
  - 短兵 / 奇门 / 暗器 / 音律：`烟雨十三楼` · `五轮大转` · `玉箫剑法` · `圣火令` · `掌命判官笔` · `暴雨梨花针` · `断指离弦琴`

- **内功心法（18 门）**：
  `龙象般若功` · `九阴真经` · `碧海心经` · `擒龙混元功` · `太极玄墨功` · `赤霄煞心诀` · `乾坤大挪移` · `紫霞神功` · `嫁衣神功` · `金钟罩` · `神照经` · `先天气功` · `碧云心法` · `浑元气功` · `金风录` · `血月心经` · `铁壁功` · `长青诀`

- **轻功身法（15 套）**：
  `迦楼罗身法` · `螺旋九影` · `奇门八卦步` · `游龙踏步` · `纵云梯` · `踏雪无痕` · `移星乱步` · `乘风御气诀` · `暗影浮香` · `惊鸿照影` · `青莲身法` · `奔雷步` · `沉岳步` · `掠影身法` · `流云步`

</details>

---

## 安装与部署

### 1. 作为 AstrBot 插件安装

将仓库克隆到 AstrBot 的 `data/plugins/` 目录（或通过 AstrBot 插件管理直接导入仓库地址）：

```sh
git clone https://github.com/kkloas/astrbot_plugin_name_fight.git
cd astrbot_plugin_name_fight
pip install -r requirements.txt
```

- **GIF 动画渲染依赖**：`requirements.txt` 包含 `Pillow>=10` 与 `websockets>=14`；宿主机需安装可用的 **Chrome / Chromium**（如路径非默认位置，可通过环境变量 `NAME_FIGHT_CHROME` 指定可执行文件路径）。
- **无需 Node 环境**：仓库内已签入可直接执行的 `web_animation/` 资源，纯粹部署 QQ Bot 插件端时无需安装 Node.js 或构建前端。

### 2. 启动 Web 端（可选）

请先用 `git clone --branch main https://github.com/kkloas/astrbot_plugin_name_fight.git` 获取整合版。使用 Node.js 24.13.1 或兼容的新版本。安装 [后端依赖](./web/backend/requirements.txt) 后，在 `web/frontend` 依次执行 `npm ci`、`npm run build`、`npm run build:world` 和 `npm run start:world`，打开 <http://127.0.0.1:8410/>。本地库与正式库隔离。

生产环境请按 [Web 部署说明](./web/README.md) 配置 HTTPS、私有套接字、持久化存档和 QQ 服务。旧的 `web/dev.bat` 只用于 QQ 前端开发。

### 3. 进阶开发与运维文档

| 文档 | 内容说明 |
| :--- | :--- |
| [SHARED_ANIMATION.md](./SHARED_ANIMATION.md) | Web 与 Bot 同源动画架构、测试命令与 Linux 部署细节 |
| [SERVER_UPDATE.md](./SERVER_UPDATE.md) | 生产服务器备份、对比拉取、标签更新包与安全回滚指南 |
| [BOT_PLAYER_GUIDE.md](./BOT_PLAYER_GUIDE.md) | AstrBot 内置 LLM 机器人玩家工具与自动化对局说明 |
| [BALANCE_MODEL.md](./BALANCE_MODEL.md) | 战斗数值模型、六维权重与武学强度评估体系 |
| [COMBAT_FLOW.md](./COMBAT_FLOW.md) | 回合引擎事件流、状态触发与动作时间轴规范 |
| [INK_VFX_REFERENCE.md](./web_animation/battle/INK_VFX_REFERENCE.md) | Toy、Web、Bot 水墨特效 V3 规范、ImageGen 素材管线与验收清单 |
| [CHANGELOG.md](./CHANGELOG.md) | 历史版本变更记录 |
