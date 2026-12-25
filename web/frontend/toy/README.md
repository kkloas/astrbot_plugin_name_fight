# 名战江湖 · Name Fight Toy

手机竖屏的独立静态网页入口。沿用 Web 立绘，与 Web 和 Bot 共用[战斗动画](../../../SHARED_ANIMATION.md)与[水墨特效 V3 规范](../../../web_animation/battle/INK_VFX_REFERENCE.md)。本地游玩无需 Python 后端，不读取原版账号。

## 在本机运行

在 web/frontend 目录执行以下命令。首次安装用 npm ci，已有依赖时可以跳过。

```powershell
npm ci
npm run dev:toy
```

生产包和测试使用以下命令。用 Node.js 24 运行 TypeScript 规则测试。

```powershell
node --test toy/*.test.mjs
node toy/balance.mjs
python -B -X utf8 toy/sync_fonts.py --check
python -B -X utf8 toy/verify_combat.py
npm run build:toy
python -m http.server 4199 --bind 127.0.0.1 --directory dist-toy
```

浏览器访问 [本机试玩](http://127.0.0.1:4199/)。在另一个终端执行 `node toy/verify.cjs`，需要 Chrome 和 Playwright。可用 PLAYWRIGHT_MODULE 指向已有的 playwright 包，用 NAME_FIGHT_TOY_URL 指向实际地址。测试在独立浏览器环境中运行，截图写入仓库的 output/playwright/toy。

本机双人擂台需要另开一个终端，在 web/frontend 运行 `npm run arena:toy`。用 [玩家一](http://127.0.0.1:4199/) 和 [玩家二](http://localhost:4199/) 模拟两份独立存档。两端各招募一名侠客，进入「擂台 → 排位 → 摆下擂台」，可以相互约战或在排位列表中选择对手。用 `node toy/verify-arena.cjs` 在临时数据库中验证两个玩家的完整流程和模拟 SDK，不修改试玩榜单。

B 站静态包使用独立构建，移除本机擂台接口。执行以下命令。

```powershell
npm run build:toy:publish
python -m zipfile -c NameFight-Toy.zip dist-toy-publish/index.html dist-toy-publish/assets
```

只上传压缩包里的 index.html 和 assets 目录，入口已使用相对路径。上线前按[官方预检清单](https://github.com/bilibili/toy/blob/main/skills/toy/references/content-checklist.md)复核，并在 B 站预览中验证页面安全区、剪贴板和存档。卡包、卡背与山水底图由内置 imagegen 生成。卡包标题、战斗招式及招式列表使用内置行楷。title.ttf 取自仓库 web_animation/STXINGKA.TTF，kai.ttf 从同目录的 STKAITI.TTF 补齐「犽、埼、澪、菈、殼」。新增功法或文字后，用已装 fontTools 的 Python 执行 `python toy/sync_fonts.py`，可加 `--check` 只检查字库覆盖。公开发布前需确认原有字体、美术资源的分发授权。

## 开包和成长

- 六种封面共用一张 [金月卡包图集](./pack-moon.png)，按三列两行排列。上排为白鹤、五岳、长剑，下排为浑天仪、凤凰、游龙。用原有的 [金月白鹤卡背](./crane.png) 作风格参考，保留原翻牌卡背。六色标识包型，实际星级按下方的卡池概率计算。
- 1 级只开放普通三连，2 级开放五连，3 级开放十连，5 级开放定向召唤，10 级开放特殊召唤，15 级开放天命包。首通 1-6 可提前开放特殊召唤。开包页显示下一个解锁目标，点击可看完整进度。商店和背包同步开放新召唤令。旧版付过的候选、召唤预览可按原流程完成。
- 五星从金凤封面翻出，六星在五星亮起后破封现龙，再点亮第六星。逐张翻牌时各自演出，「全部翻开」只为本次新翻出的最高星播放一次。可跳过动画，系统开启减少动态效果时直接显示结果。
- 开局 10 包。普通消耗 1 包翻 3 张，五连消耗 1 包加 10 积分翻 5 张，十连消耗 3 包翻 10 张，均只保留一位。按商店每包 20 积分折算，两次五连与一次十连等值。五连缺积分且当日未签到时可直接领签到补给，领取不会开包。五连保底三星半，十连保底四星。如果整组未达标，最后一张调至保底星级，不重抽其他卡。武学在同包内不重复，普通立绘七种轮完才重用。翻开前共用金月白鹤卡背，可以逐张或全部翻开，点选比较六维。半星显示为左侧填色、右侧留有轮廓的星形。开包时保存候选，每消耗一个普通包一次性增加 5 阅历，定向和天命每次各获 5 阅历。刷新保留同一组候选与选择，不重复扣包或发奖。
- 先选属性再取名。「保留这位，去取名」会让 15 个不重复的书法字飞出，落在三个墨框下方。点击散字依次入框，点框退回并自动左移。纯字选两至三个，「本名」可单独用或与字混搭。昵称旁自动加短横线，纯字直连。返回选卡可换人，同包保留同一批字。重名或无效组合可以重新选字。确认后只保留一位，取名不会改变星级、立绘、功法、六维或战斗结果。
- 字库共 529 字。每次发新字时，从三组共 178 个常见名字中各取一个，将用到的字合并去重、随机补足 15 个，再打散。玩家可以任意组合，也能找出藏在其中的名字。所有字同样显示，无稀有标记。已有八字的普通包和特殊召唤保留原字，首次读取时补齐七字。
- 确认取名时写入侠客录并选中新角色，再显示结果页。可直接去打擂台、去历练、查看侠客录和分享战书。前往战斗页面不扣体力。五人满员时暂存候选，需确认替换，不能覆盖绑定待选残卷的位置。特殊召唤单抽，入库时扣令。旧存档的角色、候选、已取名待入库侠客和召唤预览均保留。
- 一级升二级需 100 阅历，之后每级多需 25，最高 400。正常升级送 8 包，升到 5 的倍数级送 15 包。积分商店每 20 积分可买一包，直接计入侠客包数量。每日签到领 50 积分和 2 包。
- 每 5 级另赠一枚定向召唤令，商店也可花 120 积分兑换。六维任选一项，翻三张，每张只抽一次星级和功法，独立生成三份同星同功法的属性，保留偏好项最高的整份属性。首通第一章首领 1-6、升到 10 级各送一枚特殊召唤令，召唤必得五星。商店 800 积分可直接兑换。已首通的旧档补发一枚，旧版已翻出的召唤预览保持原样。
- 开包页底部可查单张概率。原版普通池先判天生六星 0.3%，其余按 340 到 460 点均匀抽取，五星约 6.59%。Toy 沿用原版属性池和半星档位。普通、五连、十连、定向从第一包起都能抽到五星或天生六星。1 星到 5 星依次为 10%、18%、21%、20%、16%、9.5%、4%、0.99%、0.5%，另有天生六星 0.01%。没有五星半。十连至少一张五星及以上约 4.98%，至少一张天生六星约 0.10%。保底只补足缺少最低星级的末张，不改变高星概率。
- 使用星尘丹升到五星不要求等级。12 级可用破境丹升到六星。15 级首次赠送天命包，之后每 10 级赠一包。天命包每张五星 99.7%、六星 0.3%，三选一至少见到一位六星约 0.897%。旧存档保留已领天命包，按原先的未领进度将下一次赠送提前 5 级，已到新等级则补发。日历只用于每日签到、首练和切磋奖励重置，不限制星级、开包、培养或章节进度。
- 用 `node toy/balance.mjs` 复现固定种子的首日模拟。每个卡池抽 10 万组，另模拟 1,000 个新号。签到后开三次普通三连组队，每组保留最高星。挑战四次，期间 2 级时有资源就开一次五连。3 级起用升级奖励至多开三次十连，推第一章直到首通或体力不足。领取可领的星数宝箱、使用首通召唤令，再按需用积分补丹培养一名四星半。开局三包后 411 个账号有四星或以上，894 个账号首通，最终 546 个有一名五星，279 个有两名，79 个有更多五星，10 个抽到天生六星。以上为指定行动路线的模拟，不代表实际游玩时长或真实留存。
- 开包交互参考 [card-pack-animations](https://github.com/briamkin/card-pack-animations) 的撕封和 [react-cards-opening](https://github.com/BetterTyped/react-cards-opening) 的逐张翻牌，采用本地 CSS 动画和 Web Audio 音效，粒子使用 [canvas-confetti](https://github.com/catdad/canvas-confetti)，ISC 许可随构建产物分发。降低动态效果设置会缩短或跳过演出。
- 侠客录的六维图按各属性最高分档阈值的 1.12 倍归一化。数值条及节点保留原版六色阈值，浅纸上的文字做对比度调整。战力为展示用综合分，等于气血 + 攻击 × 4 + 防御 × 3 + 速度 × 3 + 暴击 × 6 + 闪避 × 6，四舍五入取整，不参与战斗。
- 商店与背包提供八种原版道具和定向召唤令。小星尘丹增加 50 经验，中星尘丹增加 120，经验跨半星结转，五星后用破境丹突破。天生六星用 510 属性池，破境六星在五星基础上应用突破加成。天机残卷可在武学、内功或轻功里生成三个候选。未完成选取前，绑定的角色位不能替换。
- 原版配置更新时，在 web/frontend 运行 `python toy/sync_rules.py` 从 database.py、engine.py 和 stat_quality.py 导出 rules.json 和 casefold.json，再重新测试和构建。功法和关卡直接导入仓库 configs 下的 JSON。

## 功法与战斗

- 翻牌比较、取名结果、侠客录和培养页都能点开武学、内功与轻功。擂台内可点武学名查看双方功法。功法提供简明说明、实际加成和属性对照。武学逐式列出倍率、触发概率、状态和持续时间，内功列出护体部位、罩门和被动，轻功列出先手、闪避蓄势等触发条件。天机残卷的「看变化」只预览，确认替换时才修改属性。
- 数值来自原武学目录和 Toy 的 `fighter`。未装备一栏只取消该门功法的六维修正，保留其他功法、星级、突破、取整和上限。同类百分比增加按倍率计算，轻功的闪避加成按百分点相加。新开包和洗练覆盖 21 门武学、150 招、15 门内功和 12 门轻功。无功法编号的旧卡仍按原卡池还原。新增功法使用原战书五位数字中从 42000 起的预留范围，旧码保持不变。
- 历练、离线挑战和本机擂台共用 `toy/combat.ts`。行动值满 100 出手，命中按招式、部位、护体、状态、暴击结算。神照经每场对决可免死一次并保留 1 点气血。接力下一场重新计次。白蟒软鞭的青白毒雾对应原版动画，招式实际触发流血、缴械或迟缓。
- 「玩法 → 观看演武」可切换「掌鞭对招」和「剑笔对招」。前者可跳到亢龙有悔、白蟒索命与神照护心。后者可定格起势，观察华山剑法与判官笔的持握和垂手姿态，也可跳到一笔勾销、有凤来仪。「八式」列出同一场演武中判官笔八招的命中回合，按原战报定位，不重掷命中或伤害。演武不消费资源，不结算奖励或排名。
- 本机擂台启动时给历史战报追加规则版本。版本 1 的旧战报沿用旧算法，新战斗以版本 2 结算。擂台双方使用战书生成可复现的骰点，行动值相同时按固定顺序裁定。跨引擎校验脚本对每招使用三组固定骰点，比对事件、血量与结果。
- Toy 的水墨火柴人由 `inkFighter.ts` 在 Canvas 上绘制，用浓淡墨区分前后肢，朱红、石青领巾区分双方。圆头的墨纹随头部转动，脚下淡墨随抬脚消退。`inkPose.ts` 按回放时间调整重心、肩肘、膝踝和护手时的头部朝向。降龙掌法进退分前后脚换步，判官笔八招由 `judgeBrush.js` 控制手腕和笔锋，按实战命中时刻对齐。落空只留笔迹，一笔勾销命中才落朱印。神照经免死时，`heartGuard.js` 根据护心事件编排受击、跪地、金莲和起身。若由回合初流血触发，动作压缩至出招前。开启减少动态效果时保留护心提示与莲纹，关闭失色和跪地。镜头按关节位置限制推近，开启减少动态效果后关闭推近。Web 与 Bot 保留各自的人物画法，共享[判官笔与神照经的动作和专属贴图](../../../web_animation/battle/INK_VFX_V3_ASSETS.md)。
- `stance.ts` 在原有开场和终局时段内编排抱拳、上步、呼吸和收势。单手剑和判官笔的空手自然垂在胯后，刀手沉胯护胸，梨花针抬腕贴近脸侧，空手前引。长枪、重剑和北辰一刀流保持双手握持，琴、笔、双令和软鞭分别运腕。共享舞台先将待机姿势与招式混合，再解算关节。快进与拖动以回放时钟为准。
- Toy 在 600 单位宽的手机画布上将起始站距从 318 增至 414。近战补足突进距离，针和琴留在原地，软鞭用短步配合延展的鞭身。镜头跟随进攻方，开启减少动态效果后关闭跟进和推近。站距只影响回放，命中、伤害和出手时刻沿用相同战报。
- 结算页在印章旁展示最后一场的胜者，通关星级依次亮起。人物动画只读取战报，不重新执行战斗或发放奖励。系统开启减少动态效果时，结算人物显示静态收势。
- 火柴人的骨架与动作参考 [Pivot Animator 的线段与关节](https://pivotanimator.net/Pivot_Animator_Help_4-1.pdf#page=8) 和 [ozz-animation 的双骨骼逆运动学](https://guillaumeblanc.github.io/ozz-animation/documentation/ik/)。沿用项目的武器握点和招式时间轴。
- 气血条的余色表示刚扣除的血量。每场战报都能回看关键回合，按最终伤害事件区分直接命中、流血、暗劲和反震。神照经护心和濒危回血成功时会继续查找最终一击。回看复用战斗事件，不触发结算。
- 绘制思路参考 [Godot Skeleton2D](https://github.com/godotengine/godot-demo-projects/tree/master/2d/skeleton) 和 [Unity Cinemachine 多目标构图](https://github.com/Unity-Technologies/com.unity.cinemachine/blob/main/com.unity.cinemachine/Documentation~/CinemachineGroupFraming.md)。美术参考[放置江湖战斗截图](https://www.9game.cn/fzjhv103/4819394.html)和[墨剑江湖的水墨场景](https://mjjh.9917.com/information/20240220/13584e9138ff2f553f8a2.html)。游戏中使用项目自身的山水图与代码绘制的人物。
- 所有新战斗及重看默认 1 倍速。战斗中可手动切换 1、2、4 倍速，同场历练接力沿用当前选择。

## 历练和切磋

- 五章 30 关，每章六关。通关前一关即开放下一关。首通 1-6 给一枚特殊召唤令，历练页可直接召唤。每个活跃日的首次历练额外获得 80 阅历，包含失败或扫荡。可用 1–3 位侠客出战。前 3 名侠客自动组队。「去历练」由所选侠客领队，保留其余队员的相对顺序，超出三人的侠客留在仓库。可在关卡页调整出战顺序。接力保留胜者血量，按通关存活人数评星。体力每 6 分钟恢复 1 点，上限 100。通关后可重复挑战，满队三星通关后可使用三人队伍扫荡。除上述首通加赠外，首通、重复掉落与每章 6、12、18 星宝箱沿用原配置。每个宝箱限领一次。首通得 60 阅历，再战获胜或扫荡得 20，失败得 6。
- 前两章应用关卡属性修正与接力效果，第三章起采用强攻、固守两种战术。临场换人、后期多阶段机关和特殊评星目标仍有差异。
- 离线长码切磋每天前 10 场有奖励，之后只记战绩。胜利获得 20 积分和 15 阅历，其他结果获得 8 积分和 8 阅历。开战时只结算一次，跳过或重看不会再次结算。仅记录本机一方战绩。
- 可分享数字战书供朋友离线挑战。示例旧战书 025054008 对应五星萧长风。兼容 9、12、13、14 和 26 位旧码。先选属性再取名的战书通常为 16 位，纯字名含编号超过 99 的字时为 19 位，含独立属性种子、字库索引或匿名标记、养成信息与校验位。分享文案用「本名」占位。数字码可手输或粘贴。校验位仅用于防输错，不能用作公开排名凭证。功法目录和字库的索引顺序需保持兼容。

## 天下论剑

- 试玩服务使用 Node.js 24 内置 SQLite，默认文件为 web/frontend/name-fight-arena.sqlite3，可通过 ARENA_DB 另行指定。仅监听 127.0.0.1:4201，允许两个回环主机的 4199 和 5173 端口。随机本机身份和存档一起备份及恢复。请勿直接将此服务暴露到公网。
- 六位擂台码绑定一份有效七天的公开侠客快照。换将更新或撤擂会使旧码失效，重放及复仇仍按当时的快照计算。本名侠客使用匿名长码。双方各自可从「恩怨录」查看最近 40 场。回到页面、进入擂台或主动刷新时检查未读，擂台可见时每 20 秒同步一次。没有 B 站私信或系统推送。
- 以玩家为单位计算 Elo，换将不重置。沿用 database.py 中的初始 1200 分，前 3 场 K=112，之后 K=80，双方独立取 K，平局按 0.5，保留两位小数。胜率期望按分差除以 400 计算。仅排位计入 Elo。按分差推荐最多三位可挑战的擂主，由玩家点选后再确认。结算时重新检查指定擂台码，对手撤擂、过期或不再符合条件会中止挑战。每天每人最多 10 场，含被动排位，同一对手每天一场。战书、英雄榜约战和复仇均不改分，原版强制挑战的四成系数不用于 Toy。
- 每次排位或双方当日首次约战，攻方胜、平、负分别获得 20/10/8 积分和 15/10/8 阅历，守方胜利获得 5 积分与 5 阅历，每天最多 20 次。同方向约战每日一次，反向复仇可取回原快照，七天内有效。约战与排位分别计次。数据库事务内重算胜负并按对局请求号去重，客户端按累计奖励和快照战绩的差值同步，重看不结算。
- 活跃擂台显示当前 Elo、周守擂连胜、周击败人数、周来战人数、历史峰值五个榜。人数按玩家去重。每日与每周一按北京时间零点切换。个人 Elo 跨周保留，英雄榜点名挑战走约战规则。
- B 站独立静态包使用第 1 榜位做战力周榜，玩家主动提交。读取带有 NF1 快照且战力相符的记录时可离线切磋。无快照则仅展示分数。官方分数只保留更高成绩，不能代表即时 Elo。异步擂台未部署，正式接入仍需获批后端域名、平台身份令牌校验、服务端核验侠客来源及养成、限流与真实账号联调。当前本机服务只验证快照格式，不证明其来源。

## 平台能力与存档

- B 站页面加载[官方 Toy SDK](https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js)，本地预览不主动请求平台。首次点「本名」才请求 getUserProfile。拒绝、超时或无 SDK 时使用路人甲。头像只接收 B 站 HTTPS 图片地址，加载失败显示首字。无头像上传或自定义取名输入框。
- 散字区只显示「本名」两个字。选中后，预览中的昵称截取前六个可见字符并在超长时加省略号。新角色的 title 保存完整 final_name、hasUserId 与当时所用的昵称。头像只展示在选中后的本名槽位，角色使用原版立绘。更早的纯字包存档若没有候选侠客，退还一包。
- 仅本机 localhost 或回环地址的无 SDK 试玩页在「玩法」中提供清档和恢复。重开前保存并核对最近一份备份，云存档不参与。
- 在支持云存档的环境，启动读取 getCloudStorage，使用 namefight_v3 单键。保存通过 setCloudStorage 串行提交，前一次写入期间只保留最新快照。读取失败不会覆盖云端。浏览器离线保存使用 localStorage 的 name-fight:toy:v2，兼容 v1 角色及加点。平台与本机进度独立，不自动合并。
- Playwright 用模拟 SDK 覆盖授权、拒绝、长昵称、头像和跨刷新恢复。仍需在 B 站预览环境验证真实授权、可用接口、账号切换和审核要求。纯字过滤仅为本地兜底。参考[B 站 Toy 开发者 FAQ](https://www.bilibili.com/opus/1241171666570051585)。战书由玩家自行发送，不自动发评论。

## 山水图生成记录

内置 imagegen 生成的原图保存在 `toy/river.png`，仅用作卡面和属性表底图，通过 CSS 单独去色。全局沿用原版 ink-bg.png，人物、星级、属性和按钮保留原有色彩。最终提示词如下。

> An original, finely crafted museum-quality Chinese landscape ink painting, an atmospheric full bleed horizontal 16:9 background illustration for a wuxia game, no text, no logos, no borders, no UI. Ancient Southern Song shanshui brushwork on luminous warm aged ivory xuan paper with visible fibers, silk grain, dry brush, subtle clouds of faint ink bloom. Restrained sophisticated palette: pale porcelain rice paper, desaturated indigo-slate and mineral jade mountains, charcoal ink, tiny fine brushed metallic champagne-gold ridgelines, small muted vermilion sun at the left 19% near the horizon, distant tiny birds above. Composition: bottom third especially bottom left and far right are richly illustrated with magnificent ink mountain cliffs, crooked pines, a small elegant pagoda and winding waterfalls dropping into a tranquil misty river; little dark solitary boat near the lower right. Lower edge has tactile deep blue-black ink pooling and warm gilded speckles. Luminous gentle mist across the middle. Upper 60% and center are very light, open quiet haze, extremely subtle mountains fading high into creamy paper, negative space for overlaying dark calligraphy later. Precise miniature details, handsome artisanal collectible, authentic brush painting. Absolutely NO lettering or marks, no red seal, no frame.

## 卡背生成记录

内置 imagegen 生成的原图保存在 `toy/crane.png`。开包前的两侧衬卡、撕封时飞出的牌和翻开前的三张牌使用同一张图。最终提示词如下。

> Original premium Chinese wuxia collectible playing-card BACK artwork, portrait 5:8 aspect ratio, one flat rectangular full-bleed image, art extends to every pixel, no outside background, no mockup, no photo of a physical card, no text anywhere. Exquisite hand-carved Chinese ink woodblock and tactile gold leaf on midnight blue-green almost black mulberry paper. A single iconic elegant ivory red-crowned crane in a sweeping circular swoop, its head and graceful S-shaped neck on the right, long beak angled down, one huge ivory wing curling upward like an ink brushstroke on the left, exquisite black-tipped flight feathers like a flowing fan, bold silhouette. Behind the bird a large circular burnished antique gold full moon, inlaid flecks and worn foil, thin concentric engraved gold orbit around it. Crane and disk fill the middle 68 percent of the card. Subtle smoky charcoal and dark jade ridges rising up from the foot, tiny windswept pine and a few fine gold Chinese auspicious cloud trails on top and bottom that echo the curves. Intricately tooled but restrained thin double rectangular gold-leaf keyline frame slightly inset on all four sides with symmetrical angular Chinese fretwork corners, and small central diamond finials on top and bottom. Dramatic dark negative space, balanced handcrafted composition, reads immediately at 110px width, refined and minimal. No letters, no numbers, no names, no seals, no glyphs, no logos, no UI, no humans, no people, no characters, no card stack, no tilted perspective, no rounded corners or exterior margin.
