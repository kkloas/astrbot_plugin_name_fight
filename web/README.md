# 名战江湖 Web

[正式入口](https://nfight.trpg.fun/) · [玩法图卷](https://nfight.trpg.fun/showcase/) · [QQ 旧档](https://nfight.trpg.fun/qq/) · [世界首领](https://nfight.trpg.fun/qq/?view=boss)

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

江湖号会话有效期七天。游客在会话失效前可以设置密码或绑定 QQ。已登录的江湖号需要明确确认才会绑定 QQ。关联只提供登录途径，不折算旧档资产。异步排位由 Web 服务结算，长码分享阵容，NF3 分享战报。六位码只在同一擂台服务内有效。

新版接口只接收同源 JSON POST，最大 16 KiB。使用 `session` 读取账号与存档，`guest`、`register`、`login`、`qq` 建立会话，`logout` 注销。`command` 需要 account、rev 和 command 数组，冲突返回 409 后重新加载。`arena` 需要 account 与 action，服务端核对侠客归属。公开账号 ID 不能用来登录。

`pair` 与 `exchange` 为哔哩哔哩和虎扑预留，默认关闭。只有服务端验证器确认平台凭据后才能关联，不能信任客户端 UID 或昵称。绑定码五分钟内单次使用，未启用真实平台账号互登或存档迁移。

## 试玩统计

推广链接可用 [B 站第一轮](https://nfight.trpg.fun/?src=bili1)。带战书时，给现有邀请链接附加 `&src=bili1`。支持 `bili`、`nga`、`tieba`、`github`、`exp`、`hupu`、`share` 加最多四位数字。没有有效来源的战书归入 share，其他归入 direct。

在 Node 服务的前端工作目录执行 `NFIGHT_WORLD_DIR=~/nfight-world/shared node server/funnel.mjs 72`，目录按部署设置替换。只在服务器本地查询汇总，无公开查询接口。统计窗口按首次成功请求会话的时间筛选，默认过去 72 小时。

| 列 | 如何理解 |
| --- | --- |
| visits / guests / entered | 到访浏览器数、成功创建游客的浏览器数、会话确认已进入游戏的浏览器数（含已登录）。若游客创建后浏览器未能保留 Cookie，仍停留在入口，则只计入前两项。 |
| opened / first / second | 成功开包、主动完成至少一场或两场不同擂台对战的浏览器数 |
| ranked / friends / drafts | 首场对战分别为排位、约战（含长码、复仇与再战）、同包论剑 |
| copied | 在战书面板成功复制战书、擂台码或邀请链接的浏览器数，无法据此确认已发送 |

新增的 `human_rank` 与 `bot_rank` 分别记录首战排位对手为真人和人机的人数。升级前已有的排位不回填对手类型，故两者之和可低于 ranked。

战书分 `short`（同服六位码）和 `long`（跨端长码）。`_found` 是界面成功识别，`_accept` 是玩家点击接战，`_done` 由服务器成功结算记录。前两项为尽力上报，断网或拦截会漏计。每种格式每个阶段只计一次，不存战书、玩家名或对手 ID。匿名阶段标记不参与发奖。首次启动新版时对统计库补加空列，历史未知数据不冒充真人。

按首个来源归因 72 小时。浏览器在本地保存一枚随机标识，过期后下次访问更换。换设备、清理浏览器或禁用存储会影响去重。统计库 `visits.sqlite` 只保存标识摘要、来源、首次访问时间、首战类型及编号摘要和阶段标记，不保存个人资料、战书内容、IP 或口令。访问时定期清理 30 天前的记录。首战以服务端结算为准，不要求看完动画。重试、练习、历练、回放及被动守擂均不计入。同一来源下用 guests / visits、first / entered、second / first 观察转化，同时看样本数。老玩家可能直接进入游戏。

发布前用下文的临时存档和浏览器脚本检查登录、战书、结算、来源和回放。回退时切回前一版 Node 工作目录、Web 网关、入口文件和图卷，保留已有静态资源及存档。独立统计库可留在原处，旧版不会读取。切换前对账号库、擂台库和 QQ 库使用 SQLite 在线备份，含 WAL 的库不能只复制主文件。

## Linux 正式部署

先备份代码、配置、头像及 SQLite 数据库。使用 SQLite 在线备份接口并检查完整性。生产环境构建上述两个前端，保留仓库目录结构、`configs/` 和 Node 运行依赖。部署完整的 `dist/`、`dist-web/`、`docs/showcase/`。QQ 旧档和机器人共用原始数据库及锁目录。

1. Node 和 FastAPI 使用同一 HTTPS 来源 `NFIGHT_PUBLIC_ORIGIN`，例如 `https://nfight.trpg.fun`。只通过可信反向代理访问 FastAPI，由代理设置 HTTPS 协议和真实访客地址，并覆盖外部传入的 `CF-Connecting-IP`。
2. 在独立服务中配置 `NFIGHT_WORLD_DIR` 为持久化目录，`NFIGHT_WORLD_SOCKET` 为私有 Unix 套接字绝对路径。在 `web/frontend` 运行 `npm run serve:world`，只启一个进程，设置开机启动与故障重启。目录只对服务账号开放。
3. FastAPI 的 `NFIGHT_DB_PATH` 指向原 QQ 数据库。把同一套接字映射到该数据库所在目录的 `realm.sock`，保证两服务有访问权限。使用原有的 `NFIGHT_WEB_PORT`，运行 `python web/backend/run_web.py`。HTTPS 环境存在新版构建时启用双入口。外部无需开放 Node 端口。
4. 验证 `GET /api/health` 和同源 `POST /api/v1/session`（请求体 `{}`）。未登录时前者返回 ok，后者返回空账号。检查首页、QQ 旧档、展示页、首领和管理员访问控制。不要记录 Cookie、验证码或请求体。
5. 新库 `accounts.sqlite` 和 `arena.sqlite` 必须一起保留。备份时暂停新版写入再对两库做一致性备份。回退时恢复原后端和入口文件，重启 Web，保留新旧数据库及哈希资源。只有明确需要回退数据时才恢复旧库。

### 隔离验证

在 `web/frontend` 运行 `node --test server/*.test.mjs toy/*.test.mjs` 和 `node server/qq-check.mjs`。安装 Chrome，并让 `PLAYWRIGHT_MODULE` 指向 Playwright 后，可运行 `node server/browser.mjs`。截图写入 `qa/`。在 Linux 完成双构建并安装 httpx 后，从仓库根目录运行 `python web/backend/check_world.py` 验证私有套接字、绑定和会话轮换。测试使用临时库。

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
