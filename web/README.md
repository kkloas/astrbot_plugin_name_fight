# 名战江湖 Web

[正式入口](https://nfight.trpg.fun/) · [玩法图卷](https://nfight.trpg.fun/showcase/) · [QQ 旧档](https://nfight.trpg.fun/qq/) · [世界首领](https://nfight.trpg.fun/qq/?view=boss)

## Web 2.2 三侠论剑

挑战前请核对守擂阵容。守擂方在你确认前换阵时，页面会要求重新确认，不扣次数。升级前打开的页面请先刷新，以便提交确认时看到的对手阵容。

进入「擂台 → 三侠论剑」，从当前账号选三位侠客，按先锋、中坚、压阵的顺序出战。支持已接入 Web 的 QQ 侠客。胜者携剩余气血接战，平局双方退场，双方全部退场则整场平局。最多五场，回放不重复结算。

首次出战自动保存守擂快照，也可先摆擂并分享六位队码。换人或养成后，点「更新守擂」或再次出战即可更新快照。主动出战每天 10 次，对同一队最多 3 次，按北京时间零点刷新。三侠分初始 1200，与单人排位、历练阵容、群内三排榜分别记录。

在 `web/frontend` 运行 `npm run build:world`，再运行 `node server/triad-preview.mjs 8478`，用两个浏览器会话打开 http://127.0.0.1:8478/ 。点「登录」，分别使用云客甲、云客乙，演示密码均为 `triad-demo`。每次启动使用新临时目录，演示账号不写入正式存档。

发布时需配套更新 Node 服务、静态站和 Python 网关的 `/api/v1/triad` 路由。服务首次启动会在账号数据库创建 `triad_players` 和 `triad_matches`，升级前按下方说明备份。预览脚本不打入运行包。

## Web 2.1 江湖存档 · Web 与联动版 AstrBot

本分支的网页和带有 `/nfweb` 的 QQ 群机器人可共用进度。首次验证前，网页会展示目标档和当前进度。原来已有群侠客时优先打开群档，已有 Web 进度保留在「存档 → 其他存档」。双方均为空时从同一份存档开始。换设备再次验证本人 QQ 会找回上次选择的 Web 存档。临时游客档单独托管，可切回或转移侠客，游客积分与物品不叠加。

「与 Bot 同步」表示网页与群机器人使用同一份存档。网页操作会写回群里的出战侠客、积分、背包、签到、体力和已适配的历练进度。机器人操作后可在网页按「同步最新进度」。若两端仍选择不同档，核对后可切换、分别保留或合并。合并前备份双方，保留当前阵容，超过五位的侠客进入收藏。相同来源只能合并一次。群里已存在同名的不同侠客时，写入会中止，原档保留。

私聊机器人发送 `/存档` 查看指令。两端可交换本人十分钟内有效的一次性迁移码，核对后须在三分钟内确认。网页还支持签名的 `.nfight` 文件，限本人、同一存档中心，文件未加密，请妥善保管。历史恢复只调整仍持有的阵容和可用称号，不能退回消费或重复领奖。世界首领记录保留在群里。原群侠客可在 Web 排位、守擂并使用本服六位码约战。服务端核对本人出战阵容，冻结当时的六项属性、星级与武学，按同一排位规则计分。升级或换将后仍按原局回放。群角色对外显示固定匿名江湖名和游戏头像。使用个人昵称生成的侠客在 Web 对手列表中也显示「无名剑客·四位代号」。跨平台数字长码和 NF3 格式保持不变，不能传递群角色快照。

网页和群机器人按北京时间零点刷新签到。网页使用天机残卷后，请先选定武学再到群里替换该侠客。若先替换，候选武学按放弃处理，残卷不退，替补不会继承候选。

QQ 存档网页的特殊召唤预览会预留 1 枚召唤令，确认入队时扣除。若只剩这枚令，先在网页完成召唤再到群里使用。旧预览若已没有召唤令，可关闭预览并补齐后刷新，也可在预览页选择「放弃旧预览」并确认，解除该预览对联动存档的限制。放弃后无法找回该候选。

切换存档后，原侠客在网页守擂的战绩会在切回该档或同步到收藏仓库时补记。群内单人榜只给当前在群档的侠客排名和结算。切出群档的侠客保留原有分数，切回后重新参与排名。

## Web 2.1 江湖存档 · 四端模拟

在 `web/frontend` 安装已有依赖后运行 `npm run build:world` 和 `npm run preview:portable`，打开 <http://127.0.0.1:8462/>。本机服务模拟同一个玩家在四个平台的入口。初始 Web 1 位、QQ 群 5 位、虎扑 3 位、B 站 Toy 2 位。平台客户端、线上存档和真实验证服务均未接入此预览。

1. 任选一端打开「江湖存档 → 导出存档」。可生成 10 分钟有效的一次性迁移码，也可下载签名的 `.nfight` 文件。重新生成会使旧码失效。请勿向他人发送迁移码或备份。
2. 在导出页面切换模拟端，输入迁移码或选择文件。核对来源、角色数和余额后，选择使用、分别保留或合并。预览不改动进度，确认凭据三分钟内有效。另一个浏览器修改过进度时需要重新核对。
3. 「使用导入存档」把当前端切换到已有的最新档。「分别保留」只将来源加入其他存档列表。两种操作都可通过「其他存档」切换回来。
4. 「合并已有进度」保留当前阵容，按侠客 ID 去重，最多 5 位出战，其他进入收藏仓库。模拟服核实两份进度均属本人，并在同一事务中备份双方、累计可核实的积分和道具、注销来源档、更新使用来源的入口。卡包取较大数，等级及经验取较高进度，主档体力不变，称号、关卡星级、宝箱和奖励记录按规则合并。排位身份及领奖流水独立留在平台。开包或待选武学尚未结束时请先完成选择。
5. 「历史备份」显示当前档最近 40 条记录。历史恢复仅重排仍拥有的侠客、阵容和称号，不撤销合并，不恢复已消耗的积分道具。本人较早的文件不能把旧余额带入另一份档。合并过的来源档不能重复使用。

模拟数据和签名密钥保存在仓库忽略的 `local-data/unified-preview-v1/`，重启后继续使用。文件含实际存档快照和签名，不含登录凭据，未加密。只有同一存档中心、同一模拟玩家且来源可核验时才能使用，不能单独替代数据库灾备。所有本地窗口模拟同一人，切勿对外开放端口。首领履历由原群档保留，群侠客仅在 Web 支持排位和六位码约战。

运行 `npm run test:saves` 验证迁移、签名、版本冲突和事务回滚。设置 `PLAYWRIGHT_MODULE` 后运行 `node server/save-browser.mjs`，使用隔离临时库验收文件下载与导入、迁移码、收藏和历史恢复。截图在 `qa/portable/`。

## 旧版群档接入与游客找回测试

在 `web/frontend` 运行 `npm run build:world`，再运行 `npm run preview:saves`。打开 <http://127.0.0.1:8461/>。每次启动都会创建独立临时库，所有窗口共用一个模拟 QQ。请勿输入真实账号密码或对外转发端口。

1. 选择「游客试玩」获得一位模拟侠客。进入「账号 → 用 QQ 找回存档」，比较两份存档，点击「进入江湖存档」。取消确认保留原会话。
2. 打开「账号 → 存档」，可切回游客进度，或将游客侠客移入收藏。出战阵容最多五位，收藏可与阵容调换。游客积分和道具仍归游客档。已注册的其他江湖号不会被托管。
3. 在「查看模拟群聊」换将或购包，回到网页刷新核对。再用隐私窗口选择「QQ 群登录」，验证同一主档。两边同时操作时，过期的写入会被拒绝。

旧档由机器人自己的建库与建角逻辑生成。首次确认迁入前，服务把 Web 原档、QQ 来源快照、迁入记录与主档变更放在同一事务中。保留 QQ 积分和可识别物品，原 Web 余额与物品封存，不相加。宝箱取并集，关卡取最高星，无法映射的物品留在来源快照中。迁入时有未完成的 QQ 历练、召唤或待选武学会中止。重复验证不会再次导入。

模拟群聊和网页读写同一份 Web 主档。真实机器人、虎扑与 B 站存档尚未切换。现有战书格式不能复现群侠客六维，群侠客可培养、历练和参加 Web 排位。上线前还需接入真实机器人写入路径、验证自定义头像与武学转换、限制重复游客转入获利、完成离线备份和回滚演练。禁止将演示身份或模拟群聊接入正式环境。

用 `npm run test:saves` 检查迁移和冲突处理。切换 QQ 前使用 `qq-preview`，确认凭据三分钟内单次有效。托管档操作 `collect`、`restore` 同时校验主档与游客档版本，`swap` 校验主档版本和侠客归属。

## Web 2.0

选侠后在排位页直接选人。未守擂者确认后公开守将七天，可随时撤擂。论剑榜只列已定段且仍守擂的玩家，战力榜只看当前真人守将。综合榜和模拟切磋保留在更多榜单中。每日首次主动排位胜利另得 20 积分。上周至少主动排位一次的玩家，本周首次访问擂台时按上周末段位获 20 至 80 积分，按北京时间周一换周。

江湖成就提供十项称号和四项每日任务。旧档沿用已有侠客、奖励和战绩，按存档可证明的进度初始化，开包累计自本次更新起记录。服务端自动创建 web_weeks 表与统计列，旧版程序可继续读取原有字段。[分包说明](../docs/PLATFORMS.md)

## 本地试玩

使用 Node.js 24.13.1 或兼容的新版本、Python 3.10 以上版本。仓库根目录执行下列命令。

```sh
python -m pip install -r web/backend/requirements.txt
cd web/frontend
npm ci
npm audit
npm run build
npm run build:world
npm run start:world
```

打开 <http://127.0.0.1:8410/>，普通窗口和隐私窗口各注册一个江湖号。开包取名后进入「擂台 → 排位」，双方摆擂，选择对方并确认排位。守方重新进入恩怨录可回放。用六位码约战不会改动排位分。

本地 Node 入口只监听回环地址。旧版 FastAPI 监听 8411，本机演示库保存在仓库下的 `local-data/`，不向群机器人请求验证。不要将这个目录上传到服务器。

## 账号和存档

| 入口 | 数据与验证 |
| --- | --- |
| `/` 和 `/api/v1/` | 江湖号、游客、擂台。服务端持有侠客、修订号、奖励与排位结算 |
| `/qq/` 和旧版 `/api/` | QQ 经群机器人验证，沿用原群侠客、道具、积分、历练和首领记录 |
| `/r/{key}` | 保留旧的只读观战地址 |
| `/showcase/` | 展示截图、玩法和入口，源码位于 `docs/showcase/` |

江湖号会话有效期七天。游客在会话失效前可以设置密码或验证 QQ。登录、切换与合并分开确认。异步排位由 Web 服务结算，长码分享阵容，NF3 分享战报。六位码只在同一擂台服务内有效。

新版接口只接收同源 JSON POST，最大 16 KiB，仅 `save-inspect` 放宽至 2 MiB 以容纳转义后的 1 MiB 文件。使用 `session` 读取账号与存档，`guest`、`register`、`login`、`qq` 建立会话，`logout` 注销。`command` 需要 account、rev 和 command 数组，冲突返回 409 后重新加载。`arena` 需要 account 与 action，服务端核对侠客归属。公开账号 ID 不能用来登录。

`pair` 与 `exchange` 为哔哩哔哩和虎扑预留，默认关闭。只有服务端验证器确认平台凭据后才能关联，不能信任客户端 UID 或昵称。绑定码五分钟内单次使用，未启用真实平台账号互登或存档迁移。

## 试玩统计

推广链接可用 [B 站第一轮](https://nfight.trpg.fun/?src=bili1)。带战书时，给现有邀请链接附加 `&src=bili1`。支持 `bili`、`nga`、`tieba`、`github`、`exp`、`hupu`、`share` 加最多四位数字。没有有效来源的战书归入 share，其他归入 direct。

在 Node 服务的前端工作目录执行 `NFIGHT_WORLD_DIR=~/nfight-world/shared node server/funnel.mjs 72`，目录按部署设置替换。只在服务器本地查询汇总，无公开查询接口。统计窗口按首次成功请求会话的时间筛选，默认过去 72 小时。

| 列 | 如何理解 |
| --- | --- |
| visits / guests / entered | 到访浏览器数、成功创建游客的浏览器数、会话确认已进入游戏的浏览器数（含已登录）。若游客创建后浏览器未能保留 Cookie，仍停留在入口，则只计入前两项。 |
| opened / first / second | 成功开包、主动完成至少一场或两场不同擂台对战的浏览器数 |
| ranked / friends / drafts / triads | 首场对战分别为排位、约战（含长码、复仇与再战）、同包论剑、主动发起的三侠论剑 |
| copied | 在擂台战书页或分享弹窗成功复制战书、擂台码或邀请链接的浏览器数。复制失败、仅展示手动复制文本不计入，无法据此确认已发送 |

三侠论剑以整场结算为一次，按独立的比赛编号去重。小局、守擂、查看历史和回放都不增加首战或次战人数。旧记录不回填三侠场次。

新增的 `human_rank` 与 `bot_rank` 分别记录首战排位对手为真人和人机的人数。升级前已有的排位不回填对手类型，故两者之和可低于 ranked。

战书分 `short`（同服六位码）和 `long`（跨端长码）。`_found` 是界面成功识别，`_accept` 是玩家点击接战，`_done` 由服务器成功结算记录。前两项为尽力上报，断网或拦截会漏计。每种格式每个阶段只计一次，不存战书、玩家名或对手 ID。匿名阶段标记不参与发奖。首次启动新版时对统计库补加空列，历史未知数据不冒充真人。

按首个来源归因 72 小时。浏览器在本地保存一枚随机标识，过期后下次访问更换。换设备、清理浏览器或禁用存储会影响去重。统计库 `visits.sqlite` 只保存标识摘要、来源、首次访问时间、首战类型及编号摘要和阶段标记，不保存个人资料、战书内容、IP 或口令。访问时定期清理 30 天前的记录。首战以服务端结算为准，不要求看完动画。重试、练习、历练、回放及被动守擂均不计入。同一来源下用 guests / visits、first / entered、second / first 观察转化，同时看样本数。老玩家可能直接进入游戏。

发布前用下文的临时存档和浏览器脚本检查登录、战书、结算、来源和回放。回退时切回前一版 Node 工作目录、Web 网关、入口文件和图卷，保留已有静态资源及存档。独立统计库可留在原处，旧版不会读取。切换前对账号库、擂台库和 QQ 库使用 SQLite 在线备份，含 WAL 的库不能只复制主文件。

## Linux 正式部署

先备份代码、配置、头像及 SQLite 数据库。使用 SQLite 在线备份接口并检查完整性。生产环境构建上述两个前端，保留仓库目录结构、`configs/` 和 Node 运行依赖。部署完整的 `dist/`、`dist-web/`、`docs/showcase/`。QQ 旧档和机器人共用原始数据库及锁目录。

1. Node 和 FastAPI 使用同一 HTTPS 来源 `NFIGHT_PUBLIC_ORIGIN`，例如 `https://nfight.trpg.fun`。只通过可信反向代理访问 FastAPI，由代理设置 HTTPS 协议和真实访客地址，并覆盖外部传入的 `CF-Connecting-IP`。
2. 在独立服务中配置 `NFIGHT_WORLD_DIR` 为持久化目录，`NFIGHT_WORLD_SOCKET` 为私有 Unix 套接字绝对路径。在 `web/frontend` 运行 `npm run serve:world`，只启一个进程，设置开机启动与故障重启。目录只对服务账号开放。
3. Node 和 FastAPI 的 `NFIGHT_DB_PATH` 应指向机器人现用的同一个 `fighters.db` 绝对路径，Python 两端共用相同绝对路径和 `.account-locks` 目录。Node 通过 SQLite ATTACH 在同一事务更新两库，要求群库使用回滚日志模式，遇到 WAL 会拒绝启动。请勿在线强制切换。三者使用同一个私有 `NFIGHT_WORLD_SOCKET` 和 `NFIGHT_PUBLIC_ORIGIN`。运行 `python web/backend/run_web.py`，保持原有 `NFIGHT_WEB_PORT`。不要代理或暴露私有套接字，尤其是 `bot-saves`。网关负责重新生成身份和锁请求头。
4. 验证 `GET /api/health` 和同源 `POST /api/v1/session`（请求体 `{}`）。未登录时前者返回 ok，后者返回空账号。检查首页、QQ 旧档、展示页、首领和管理员访问控制。不要记录 Cookie、验证码或请求体。
5. 同时暂停 Web 和 Bot 写入，一致备份 `accounts.sqlite`（含签名密钥与侠客映射）、`arena.sqlite`、`fighters.db` 和头像。回退前先保存最新快照，不能单独用旧库覆盖其中一端。切换到未支持联动的旧程序前需核对已合并的进度，避免旧余额被再次使用。

### 隔离验证

联动版运行 `npm run test:saves`、`node server/qq-check.mjs --linked` 和 `node server/linked-browser.mjs`。浏览器脚本需先构建 Web，依赖与下文相同。根目录运行 `python -m unittest test_bot_saves test_web_auth`。测试均使用临时身份，不向 QQ 发消息。

在 `web/frontend` 运行 `node --test server/*.test.mjs toy/*.test.mjs` 和 `node server/qq-check.mjs`。安装 Chrome，并让 `PLAYWRIGHT_MODULE` 指向 Playwright 后，可运行 `node server/browser.mjs`。截图写入 `qa/`。在 Linux 完成双构建并安装 httpx 后，从仓库根目录运行 `python web/backend/check_world.py` 验证私有套接字、绑定和会话轮换。测试使用临时库。

在同一环境运行 `node server/arena-browser.mjs`，可复测战书查询、复制统计和三侠挑战。可用 `PLAYWRIGHT_EXECUTABLE_PATH` 指定本地 Chromium。

## QQ account access

Open https://nfight.trpg.fun/qq/ and send the displayed `/nfweb CODE` command to a QQ
group containing the Name Fight Bot. Return to the original browser to finish
login. Codes expire after five minutes and cannot sign in another browser.
HTTP visits to the public hostname redirect to HTTPS before login. Phones and
computers can sign in the same QQ account simultaneously: verify each browser's
own code. Logging out of one browser leaves the others signed in.
Reloading the login page first recovers verification from the browser cookie.
Pending codes stay available until expiry instead of being replaced on reload.

The legacy QQ game uses the same QQ account, fighters, items, points, and PvE progress.
Character replacement and item use in the legacy view also affect the QQ save. PvE does
not change PvP ratings. Login proves group membership at verification time and
lasts seven days; logging out immediately revokes that browser session.
Existing Bot avatars are read from the shared avatars directory, including
Bot-generated files whose database paths refer to an older installation.
Refresh the save to load updated avatars. Web character cards use the same
resolved avatar. Avatar access checks character ownership.

The Web practice tools are restricted to QQ IDs listed in the server environment
variable `NFIGHT_WEB_ADMIN_IDS`, separated by commas. An empty value grants no
administrators. Configure this only in the server environment, not in Git. The
practice endpoints enforce the whitelist and do not update player saves. Route
`/motion-preview.html` through the Web backend if a separate frontend server
normally serves static files, so its access check is applied as well.

## Validation and rollback

Run the authentication and storage tests with `web/.venv/bin/python -m unittest
test_web_auth test_shared_accounts test_web_pve test_web_items`. Run
`test_web_browser` after building the frontend with Chromium installed; its
server and player database are disposable. Run `test_web_mobile_layout` for
320-700px phone widths, landscape, long character names, character statistics,
item dialogs with a reduced viewport height, PvE replay and summary, and the
unchanged desktop character layout. Both browser tests use disposable saves.

Phone layouts use portrait-above-statistics character cards, wrapped controls,
and the current page before the information sidebars. Navigation stays visible
in two rows. The narrow layout also covers landscape phones up to 900px wide.
Mobile PvE pages disable shell backdrop blur and animated paper overlays. The
replay HUD has an opaque background, and the HUD and canvas arena contain their
own paints. HP and initiative fills scale without changing their layout width;
recorded values and playback timing remain unchanged. The layout test also
checks rendered fill lengths against replay values and samples the HUD
background across frames at a device scale factor of three.
Set `NFIGHT_TEST_DIST_DIR` to a staged frontend build to validate it before
publishing assets. Device-specific QQ browser flashes still need a real-device
check after deployment.
