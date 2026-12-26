# 名战江湖 · Name Fight Toy

手机竖屏的独立静态网页入口。使用独立的水墨头像，与 Web 和 Bot 共用[战斗动画](../../../SHARED_ANIMATION.md)与[水墨特效 V3 规范](../../../web_animation/battle/INK_VFX_REFERENCE.md)。本地游玩无需 Python 后端，不读取原版账号。

## 声音与演武

北辰一刀流、逍遥无相剑、岳家枪法共 24 招使用 [三端共用的动作和音效时间表](../../../web_animation/battle/threeSchools/timeline.js)。以战报中的实际受击时刻对齐落刃、收势和打击声。闪避保留破风声并跳过命中音。其余早期外功沿用原有动作和命中时序。剑气、刀光、掌风、针锋与琴波等使用共享的 [干笔绘制](../../../web_animation/battle/dryBrush.js)，按回放时刻采样。新旧动作仍可混合播放，暂停和回看不会重新随机生成笔触。

11 门内功和 12 门轻功也沿用这套干笔画法，减淡护体光环、甲片和足迹的硬边。人物动作、触发条件、叠层与生效时间保持原样。

第一次点击或按键后开始播放。页首「声音」可分别设置音乐和音效，支持全部静音。偏好只存本机 `namefight.audio.v1`，不随侠客存档上传。进入「玩法 → 观看演武」可试听亢龙有悔、白蟒索命和神照护心。掌鞭演武约 6.65 秒的「震惊百里」可试听暴击。出招按接触时刻提前播放，命中按兵器区分，重击沿用动画的伤害占比与暴击判定。暴击在原招式上额外叠加碎裂声，护心保命时不播终结音。暂停或切到后台时声音暂停，跳转不补播先前的招式。

五轮大转、暴雨梨花针和断岳流星锤按战报的回合起点与接触时刻播放。五轮有掷出、命中、接轮声，流星锤分链响、破风、落锤。梨花针用两段破风和一段钢针碰撞，逐针排播，闪避只留破风。动作与音效共用 `web_animation/battle/arsenalScores.js`，素材在 `src/audio/arsenal.mp3`、`flight0.wav`、`flight1.wav` 和 `steel.wav`。AstrBot 的 GIF 只包含画面。

音乐和音效由 Sound 原创生成并剪辑。大厅使用《初入江湖》，普通对战使用《天下论剑》，排位和精英关使用《巅峰对决》，首领关使用《万夫莫敌》。胜负分别播放《一战成名》和《江湖再见》，平局不播胜负曲。战报回看不重复播放结算曲。

可复用模块位于 [src/audio](../src/audio)。`player.ts` 管理浏览器解锁、分轨音量、播放和缓存，`battleCues.ts` 将战斗事件转为音效时间点，`useDuelSound.ts` 连接共享回放时钟。其他网页入口接入时需在顶层调用 `audio.listen()` 并在卸载时调用返回的清理函数。战斗页用 `useDuelSound(match,useBattlePlayback(match),track)` 返回的控制器处理跳转与重播，离开时切换场景，避免同时启用旧合成器。52 个音效按秒在 `cues.json` 中标注起点和时长，和 `effects.mp3` 一起更新。Vite 会将音频打入相对路径的静态资源，无需外部音频服务。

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
- 开局 10 包。普通消耗 1 包翻 3 张，五连消耗 1 包加 10 积分翻 5 张，十连消耗 3 包翻 10 张，均只保留一位。按商店每包 20 积分折算，两次五连与一次十连等值。五连缺积分且当日未签到时可直接领签到补给，领取不会开包。五连保底三星半，十连保底四星。如果整组未达标，最后一张调至保底星级，不重抽其他卡。同包内的武学和头像都不重复。49 张白底水墨头像位于 [portraits](./portraits)，各星级共用。旧存档按侠客原有种子显示新头像，取名、升星和重放战报保持同一张脸。翻开前共用金月白鹤卡背，可以逐张或全部翻开，点选比较六维。半星显示为左侧填色、右侧留有轮廓的星形。开包时保存候选，每消耗一个普通包一次性增加 5 阅历，定向和天命每次各获 5 阅历。刷新保留同一组候选与选择，不重复扣包或发奖。
- 先选属性再取名。「保留这位，去取名」会让 15 个不重复的书法字飞出，落在三个墨框下方。点击散字依次入框，点框退回并自动左移。纯字选两至三个，「本名」可单独用或与字混搭。昵称旁自动加短横线，纯字直连。返回选卡可换人，同包保留同一批字。重名或无效组合可以重新选字。确认后只保留一位，取名不会改变星级、立绘、功法、六维或战斗结果。按姓名生成的侠客使用完整功法池，星级和基础六维沿用旧版随机序列。旧战书按码中记录的功法还原。
- 字库共 529 字。每次发新字时，从三组共 178 个常见名字中各取一个，将用到的字合并去重、随机补足 15 个，再打散。玩家可以任意组合，也能找出藏在其中的名字。所有字同样显示，无稀有标记。已有八字的普通包和特殊召唤保留原字，首次读取时补齐七字。
- 确认取名时写入侠客录并选中新角色，再显示结果页。可直接去打擂台、去历练、查看侠客录和分享战书。前往战斗页面不扣体力。五人满员时暂存候选，需确认替换，不能覆盖绑定待选残卷的位置。特殊召唤可在翻牌页、满员取名结果和替换弹窗选择暂存或放弃。暂存保留同一张卡、字牌和已取的名字，不扣令。入库或二次确认放弃消耗一枚令。放弃只清除本次特殊候选，已有队伍和普通卡包进度不变。旧存档的角色、候选、已取名待入库侠客和召唤预览均保留。
- 每级所需阅历按原门槛减半后四舍五入，前四级分别需 50、63、75、88 阅历，最高 200。旧存档加载时保留已有等级，剩余阅历四舍五入为整数，达到新门槛会自动升级并发放奖励。侠客升星消耗不变。正常升级送 8 包，升到 5 的倍数级送 15 包。积分商店每 20 积分可买一包，直接计入侠客包数量。每日签到领 50 积分和 2 包。
- 每 5 级另赠一枚定向召唤令，商店也可花 120 积分兑换。六维任选一项，翻三张，每张只抽一次星级和功法，独立生成三份同星同功法的属性，保留偏好项最高的整份属性。首通第一章首领 1-6、升到 10 级各送一枚特殊召唤令，召唤必得五星。商店 800 积分可直接兑换。已首通的旧档补发一枚，旧版已翻出的召唤预览保持原样。
- 开包页底部可查单张概率。原版普通池先判天生六星 0.3%，其余按 340 到 460 点均匀抽取，五星约 6.59%。Toy 沿用原版属性池和半星档位。普通、五连、十连、定向从第一包起都能抽到五星或天生六星。1 星到 5 星依次为 10%、18%、21%、20%、16%、9.5%、4%、0.99%、0.5%，另有天生六星 0.01%。没有五星半。十连至少一张五星及以上约 4.98%，至少一张天生六星约 0.10%。保底只补足缺少最低星级的末张，不改变高星概率。
- 使用星尘丹升到五星不要求等级。12 级可用破境丹升到六星。15 级首次赠送天命包，之后每 10 级赠一包。天命包每张五星 99.7%、六星 0.3%，三选一至少见到一位六星约 0.897%。旧存档保留已领天命包，按原先的未领进度将下一次赠送提前 5 级，已到新等级则补发。日历只用于每日签到、首练和切磋奖励重置，不限制星级、开包、培养或章节进度。
- 用 `node toy/balance.mjs` 复现固定种子的首日模拟。每个卡池抽 10 万组，另模拟 1,000 个新号。签到后开三次普通三连组队，每组保留最高星。挑战四次，期间 2 级时有资源就开一次五连。3 级起用升级奖励至多开三次十连，推第一章直到首通或体力不足。领取可领的星数宝箱、使用首通召唤令，再按需用积分补丹培养一名四星半。开局三包后 402 个账号有四星或以上，856 个账号首通，最终 570 个有一名五星，254 个有两名，49 个有更多五星，5 个抽到天生六星。以上为指定行动路线的模拟，不代表实际游玩时长或真实留存。
- 开包交互参考 [card-pack-animations](https://github.com/briamkin/card-pack-animations) 的撕封和 [react-cards-opening](https://github.com/BetterTyped/react-cards-opening) 的逐张翻牌，采用本地 CSS 动画和 Web Audio 采样播放，粒子使用 [canvas-confetti](https://github.com/catdad/canvas-confetti)，ISC 许可随构建产物分发。降低动态效果设置会缩短或跳过演出。
- 侠客录的六维图按各属性最高分档阈值的 1.12 倍归一化。数值条及节点保留原版六色阈值，浅纸上的文字做对比度调整。战力为展示用综合分，等于气血 + 攻击 × 4 + 防御 × 3 + 速度 × 3 + 暴击 × 6 + 闪避 × 6，四舍五入取整，不参与战斗。
- 易容镜每面 50 积分。在「商店 → 我的背包」或「侠客录 → 培养 · 背包」点击「更换立绘」，选侠客并预览三个互不重复、不同于当前立绘的随机候选。确认消耗一面，取消或关闭不扣。易容只在自己的存档保存预置立绘编号，不改种子、属性、武学、星级或战书码。好友从战书码看到原始立绘。
- 商店与背包提供八种原版道具、定向召唤令和易容镜，共用[道具图集](./items.webp)。小星尘丹增加 50 经验，中星尘丹增加 120，经验跨半星结转，五星后用破境丹突破。天生六星用 510 属性池，破境六星在五星基础上应用突破加成。天机残卷可在武学、内功或轻功里生成三个候选。未完成选取前，绑定的角色位不能替换。
- 原版配置更新时，在 web/frontend 运行 `python toy/sync_rules.py` 从 database.py、engine.py 和 stat_quality.py 导出 rules.json 和 casefold.json，再重新测试和构建。功法和关卡直接导入仓库 configs 下的 JSON。

## 功法与战斗

- 醉仙八式受击或闪避时积醉意，烟雨十三楼开伞减伤后回锋，断岳流星锤第三次命中增伤破甲。密宗五轮大转叠印引爆，龙象般若功每层提高 4.2% 攻击，迦楼罗身法闪避时补 26 点行动值。四门外功各八招，新增 Sound 音效收录在 `src/audio/arts.mp3`。
- 在 `web/frontend` 下运行 `node toy/balance-schools.mjs 5000` 可复测单件与密宗整套胜率。每组 5000 对同底值五星侠客，双方互换位置，单件对旧池随机同类，密宗整套对九阴或桃花岛。平局计半胜。
- 九阴白骨爪、玉箫剑法各有八招，配套九阴真经、碧海心经、螺旋九影和奇门八卦步均可混搭。新配装复用旧版扩展挑战码中未使用的组合，旧码保持原义。两门外功的 Sound 音效依次收录在 `src/audio/schools.mp3`。
- 翻牌比较、取名结果、侠客录和培养页都能点开武学、内功与轻功。擂台内可点武学名查看双方功法。功法提供简明说明、实际加成和属性对照。武学逐式列出倍率、触发概率、状态和持续时间，内功列出护体部位、罩门和被动，轻功列出先手、闪避蓄势等触发条件。天机残卷的「看变化」只预览，确认替换时才修改属性。
- 数值来自原武学目录和 Toy 的 `fighter`。未装备一栏只取消该门功法的六维修正，保留其他功法、星级、突破、取整和上限。同类百分比增加按倍率计算，轻功的闪避加成按百分点相加。新开包、本名生成和洗练覆盖 27 门外功、198 招、18 门内功和 15 门轻功。无功法编号的旧卡仍按原卡池还原。新增功法使用原战书五位数字中从 42000 起的预留范围，旧码保持不变。
- 历练、离线挑战和本机擂台共用 `toy/combat.ts`。双方血条下展示当前速度与行动条，和 Web 共用 `initiativeAt`，随回放时钟、轻功和减速效果更新。没有行动值事件的旧战报标明未记录。行动值满 100 出手，命中按招式、部位、护体、状态、暴击结算。神照经每场对决可免死一次并保留 1 点气血。接力下一场重新计次。白蟒软鞭的青白毒雾对应原版动画，招式实际触发流血、缴械或迟缓。
- 战斗受击按头、胸、臂、腰腹、腿五个部位表现，重击有补步。轻功闪避分为侧身让招、低身滑步和腾空收膝。动作按战报时间播放，命中和伤害判定不变。开启减少动态效果时沿用原有简化动作。
- 最后一场比试收势时，山水战斗区中央按玩家视角显示两字水墨判词。速战为秒杀或速败，从容取胜为完胜或惨败，常规为获胜或落败，险胜对应惜败，按剩余气血判定时为略胜或憾负。平局显示平局，历练末场双方同时退场时按剩余队员显示通关或惜败。动画跟随回放倍速，跳过可直接看战报，开启减少动态效果时显示静态判词。
- 「玩法 → 观看演武」可切换「掌鞭对招」和「剑笔对招」。前者可跳到亢龙有悔、白蟒索命与神照护心。后者可定格起势，观察华山剑法与判官笔的持握和垂手姿态，也可跳到一笔勾销、有凤来仪。「八式」列出同一场演武中判官笔八招的命中回合，按原战报定位，不重掷命中或伤害。演武不消费资源，不结算奖励或排名。
- 规则 3 每场新对战独立取随机种子，双方同优先级且行动值相同时随机决定先手，同属性也会正常交锋。服务端在请求去重后才抽取种子，和双方卡码、战斗版本、原始攻守顺序及胜负一同保存。回放沿用这组输入，守方在右侧，结算按查看者的胜负显示。缺种子或结果不符的战报拒绝播放。历史规则 1 和 2 仍按旧算法重建，演武固定用规则 2。修改战斗逻辑时需保留旧规则和旧目录索引，并递增战斗版本。
- Toy、Web 和 AstrBot 共用[水墨人物绘制函数](../../../web_animation/battle/curvedFigure.js)，本体、残影和分身使用同一套笔触，用浓淡墨区分前后肢，朱红、石青领巾区分双方。圆头的墨纹随头部转动，脚下淡墨随抬脚消退。`inkPose.ts` 按回放时间调整重心、肩肘、膝踝和护手时的头部朝向。降龙掌法进退分前后脚换步，判官笔八招由 `judgeBrush.js` 控制手腕和笔锋，按实战命中时刻对齐。落空只留笔迹，一笔勾销命中才落朱印。神照经免死时，`heartGuard.js` 根据护心事件编排受击、跪地、金莲和起身。若由回合初流血触发，动作压缩至出招前。开启减少动态效果时保留护心提示与莲纹，关闭失色和跪地。镜头按关节位置限制推近，开启减少动态效果后关闭推近。三端共享[判官笔与神照经的动作和专属贴图](../../../web_animation/battle/INK_VFX_V3_ASSETS.md)。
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
- 六位擂台码绑定七天的公开侠客快照，换守将或撤擂后原码失效。已连接的玩家没有侠客也能先在擂台收战书，取名入库后自动回到确认页。入口支持 `?challenge=六位码` 或长码。离线时在招募前就会提示改用长码。长码仅在本地切磋，保留最近 10 场。用自己持有的快照练习不记战绩、不给奖励、不占次数。含本名的卡码不传昵称和头像。
- 恩怨录每页 40 场联机战报，未读超过第一页时可翻页或主动全部标为已读。今日守擂汇总包括全部胜负、最长连胜、宿敌和实际奖励，不含同包论剑。累计交手 1、3、5、10、20 场有不同称号。返回游戏、进入擂台和手动刷新时同步。擂台可见时每 20 秒同步一次。守擂消息只在游戏内提示。七天内可用当前出战侠客向对方当时的侠客再战或复仇。双方每天合计最多 10 场约战，只有首场发对战奖励。
- 同包论剑每天共享五位四星候选，每位玩家秘密锁定一人。输入已选将的好友擂台码对决，每对玩家每天限一场，不计分、无奖励，不消耗卡包，也不写入侠客战绩或宿敌关系。
- 排位按玩家计分，初始 Elo 1200，主动出战前三场定段 K 为 64，随后为 40。双方各按自己的场次取 K，预期胜率按分差除以 400 计算，平局得分 0.5。每次推荐三名对手，优先选附近未交手的真人，再用同分段人机补齐。刷新轮换真人和人机，也可在天榜点名排位。确认前可查六维、功法和预计加减分。「出战换将」控制进攻，「选守将」单独选择防守侠客。首次摆擂或确认更换守将才保存守擂快照，切换进攻人选不会变更守将或擂台码。主动排位每天 10 次，双方每天只计一场排位。守擂不占主动次数，每日前 5 场防守排位正常加分，扣分减半，此后仍有战报与原有奖励，守方 Elo 保持不变。旧库迁移仅重算当前赛季主动场次与胜场，保留旧 Elo。守将战斗使用摆擂时的快照，战绩按独立侠客编号回填。
- 每 28 天赛季更新，Elo 向 1200 回调一半，清空赛季胜场和场次，保留最高分、战报和侠客。定段后的天榜按当前 Elo，战力榜按守擂快照，巅峰榜按历史最高 Elo。守擂、豪杰、人气分别按周内最长守擂连胜、击败人数和来战人数，连胜仅统计每对玩家每天首次交手，后两项按玩家去重。天榜按 Elo 降序显示 1000 名人机和所有已定段的在擂真人，每页 20 位，可跳至指定名次或本人位置。同分真人优先。其余榜单仅显示在擂真人前 30 名及自己的名次。1600 分以上的前十名有特别称号和头像框。日、周一和赛季按北京时间零点更新。
- 每次排位或双方当日首次约战，攻方胜、平、负分别获得 20/10/8 积分和 15/10/8 阅历。守方胜利获得 5 积分与 5 阅历，每天最多 20 次。主动排位首场、首胜和首次约战各赠一包，三场排位赠 30 积分，守擂首胜赠 20 积分。定段后按首次达到的分数另发奖励，规则见 `ladder.ts`。奖励按玩家、周期和目标去重，同一事务写入战报和累计奖励，存档只补发差额。
- 联机构建使用 `VITE_ARENA_URL=https://已批准的主机/arena`，仅向该地址发送短时会话。优先使用宿主的 `window.nameFightSession()`，否则使用 Toy SDK 的 `getIdentityToken()`。令牌只在内存中短时复用。没有配置、授权失败或连不上时，长码和本地排位仍可玩。联机与本地分数保持独立。
- 服务端可挂载 `verifiedHandler(arena,{origins,authenticate})`，仅接收指定 HTTPS 来源的 /arena 请求。受信宿主必须校验令牌签名、有效期与归属，返回 `{subject, roster}`。roster 优先提供可信的 `{card,heroId}` 数组，也兼容原有侠客码数组。禁止使用客户端提交的阵容作为权威记录。正式服务还需获批域名、权威存档、限流、审计和真实账号联调。默认的本机入口没有提供外网监听。
- 人机以普通抽卡概率抽取，用规则 3 每人对战 120 位不同对手，共 60000 场。取后 60 轮的平均 Elo，以 1200 为中心分别线性映射至 1000–1500，保留两位小数。用 `node toy/simulate-ladder.mjs` 重新生成 `rank-bots.json`。固定随机种子确保可复现，脚本另做 1000 场首尾组交叉检验。客户端和擂台共用同一份结果，启动时不跑模拟。
- 人机有明确标识，不使用真人战书码，分数固定。挑战人机消耗一次排位，按现行 Elo、定段、首胜与达标奖励结算。每人每天只能挑战同一人机一次。人机不参与约战、复仇、同包、宿敌和其他榜单。恩怨录可按原种子回放。
- 无正式擂台的静态包提供独立本地排位，以存档中的守将和进攻人选挑战同一批人机。保留最近 40 场排位战报。本地进度和排名不上传联机天榜，也不计入平台战力榜。接入正式联机后由服务端独立结算。
- B 站 SDK 可用时，联机和静态模式均使用第 1 榜位做战力周榜，玩家主动提交。读取带有 NF1 快照且战力相符的记录时可离线切磋。无快照则仅展示分数。本人名次和无法确定个人名次时只允许无奖励练习。官方分数只保留更高成绩，不能代表即时 Elo。异步擂台未部署，正式接入仍需获批后端域名、平台身份令牌校验、服务端核验侠客来源及养成、限流与真实账号联调。当前本机服务只验证快照格式，不证明其来源。

## 平台能力与存档

- B 站页面加载[官方 Toy SDK](https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js)，本地预览不主动请求平台。首次点「本名」才请求 getUserProfile。拒绝、超时或无 SDK 时使用路人甲。头像只接收 B 站 HTTPS 图片地址，加载失败显示首字。无头像上传或自定义取名输入框。平台文本安全检测与昵称、头像权限分开处理，详见[官方开发者 FAQ 第四节](https://www.bilibili.com/opus/1241171666570051585)。
- 散字区只显示「本名」两个字。选中后，预览中的昵称截取前六个可见字符并在超长时加省略号。新角色的 title 保存完整 final_name、hasUserId 与当时所用的昵称。头像只展示在选中后的本名槽位，侠客使用水墨头像。更早的纯字包存档若没有候选侠客，退还一包。
- 仅本机 localhost 或回环地址的无 SDK 试玩页在「玩法」中提供清档和恢复。重开前保存并核对最近一份备份，云存档不参与。
- 在支持云存档的环境，启动读取 getCloudStorage，使用 namefight_v3 保存进度，namefight_slot 存放随机的存档标识。写入合并后串行提交，失败自动退避重试，307044 首次等待 10 秒。页面隐藏时尝试立即保存。只有云端返回相同标识和匹配的版本才会恢复待同步快照。云端读取失败时只可使用独立游客档，不会覆盖云端。浏览器离线保存使用 localStorage 的 name-fight:toy:v2，兼容 v1 角色及加点。平台与本机进度独立，不自动合并。
- Playwright 用模拟 SDK 覆盖授权、拒绝、长昵称、头像和跨刷新恢复。仍需在 B 站预览环境验证真实授权、可用接口、账号切换和审核要求。纯字过滤仅为本地兜底。参考[B 站 Toy 开发者 FAQ](https://www.bilibili.com/opus/1241171666570051585)。战书由玩家自行发送，不自动发评论。

## 山水图生成记录

内置 imagegen 生成的原图保存在 `toy/river.png`，仅用作卡面和属性表底图，通过 CSS 单独去色。全局沿用原版 ink-bg.png，人物、星级、属性和按钮保留原有色彩。最终提示词如下。

> An original, finely crafted museum-quality Chinese landscape ink painting, an atmospheric full bleed horizontal 16:9 background illustration for a wuxia game, no text, no logos, no borders, no UI. Ancient Southern Song shanshui brushwork on luminous warm aged ivory xuan paper with visible fibers, silk grain, dry brush, subtle clouds of faint ink bloom. Restrained sophisticated palette: pale porcelain rice paper, desaturated indigo-slate and mineral jade mountains, charcoal ink, tiny fine brushed metallic champagne-gold ridgelines, small muted vermilion sun at the left 19% near the horizon, distant tiny birds above. Composition: bottom third especially bottom left and far right are richly illustrated with magnificent ink mountain cliffs, crooked pines, a small elegant pagoda and winding waterfalls dropping into a tranquil misty river; little dark solitary boat near the lower right. Lower edge has tactile deep blue-black ink pooling and warm gilded speckles. Luminous gentle mist across the middle. Upper 60% and center are very light, open quiet haze, extremely subtle mountains fading high into creamy paper, negative space for overlaying dark calligraphy later. Precise miniature details, handsome artisanal collectible, authentic brush painting. Absolutely NO lettering or marks, no red seal, no frame.

## 卡背生成记录

内置 imagegen 生成的原图保存在 `toy/crane.png`。开包前的两侧衬卡、撕封时飞出的牌和翻开前的三张牌使用同一张图。最终提示词如下。

> Original premium Chinese wuxia collectible playing-card BACK artwork, portrait 5:8 aspect ratio, one flat rectangular full-bleed image, art extends to every pixel, no outside background, no mockup, no photo of a physical card, no text anywhere. Exquisite hand-carved Chinese ink woodblock and tactile gold leaf on midnight blue-green almost black mulberry paper. A single iconic elegant ivory red-crowned crane in a sweeping circular swoop, its head and graceful S-shaped neck on the right, long beak angled down, one huge ivory wing curling upward like an ink brushstroke on the left, exquisite black-tipped flight feathers like a flowing fan, bold silhouette. Behind the bird a large circular burnished antique gold full moon, inlaid flecks and worn foil, thin concentric engraved gold orbit around it. Crane and disk fill the middle 68 percent of the card. Subtle smoky charcoal and dark jade ridges rising up from the foot, tiny windswept pine and a few fine gold Chinese auspicious cloud trails on top and bottom that echo the curves. Intricately tooled but restrained thin double rectangular gold-leaf keyline frame slightly inset on all four sides with symmetrical angular Chinese fretwork corners, and small central diamond finials on top and bottom. Dramatic dark negative space, balanced handcrafted composition, reads immediately at 110px width, refined and minimal. No letters, no numbers, no names, no seals, no glyphs, no logos, no UI, no humans, no people, no characters, no card stack, no tilted perspective, no rounded corners or exterior margin.
