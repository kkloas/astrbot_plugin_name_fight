# Web 和 AstrBot 服务器更新指南

本指南适用于本仓库的 Web 端和 AstrBot 插件端。服务器整合版本以 `main` 为发布基线，`dev-web` 作为上游开发来源；更新必须先遵循 [UPDATE_POLICY.md](UPDATE_POLICY.md) 并在隔离分支整合验证，不能直接用 `dev-web` 覆盖服务器功能。 服务器路径, 服务名称, 反向代理和 Python 环境以实际部署为准.

## Web 正式版 · 2026-12-31

新版首页使用江湖号，QQ 旧档位于 `/qq/`。发布需要同时构建两套前端，并启动独立的 Node 账号和擂台服务。请先读 [Web 部署、验证与回退](./web/README.md)。服务器保持原有 HTTP 入口及 QQ 数据库挂载。回退代码时保留两套存档。此次 Web 标签独立于插件商店版本。

## 既有演武与动画更新

- 新增丐帮宗师三件套：《降龙十八掌》（`palm_xianglong`）、《擒龙混元功》（`xianglong_hunyuan_gong`）、《游龙踏步》（`youlong_tabu`），以及早先新增的玄墨剑典、赤霄断魂刀及配套内功和轻功、Web 演武和逐招拆解页面.
- 重做《白蟒软鞭》（`whip_baimang`）为「青色鞭影 + 白色毒液」水墨特效，并默认隐藏 4 套新改武学绝招的方形文字印章（`SHOW_ULTIMATE_SEALS = false`，代码完整保留）.
- 对齐 Bot GIF 与 Web 端招式贴图特效：Bot 端（`web_animation/capture.js`）现启用与 Web 同步的完整招式贴图、条带波浪游动与多姿态残影，同时保持静态 `ink-bg.png` 宣纸背景以控制 GIF 体积.
- 动画源素材在 `web_animation/battle/assets/`. `web/frontend/dist/` 是服务器上生成的前端构建产物, Git 不跟踪该目录.

## 1. 确认安装位置并备份

1. 确认实际仓库目录, AstrBot 插件安装目录, Web 后端和前端发布位置, 以及各自使用的 Python 环境和服务名称. 如果 Web 和插件使用不同的仓库副本, 需要分别更新和验证.
2. 更新前备份数据库, 头像, 服务器配置及其他自有数据, 备份放在 Git 仓库目录之外. 使用 SQLite 一致性备份, 或先停止所有写入数据库的进程再复制.
3. 默认数据库位于仓库内的 `name_fight_data/fighters.db`. 如果仓库直接位于 AstrBot 的 `plugins` 目录下, 默认数据目录则位于 `plugins` 同级. 实际备份前请确认服务器上的数据库位置及自定义配置.
4. 在每个仓库副本中记录当前状态:

```sh
git status --short --branch
git rev-parse HEAD
git remote -v
```

如果存在本地修改, 可能冲突的未跟踪文件, 意外的远端地址或不清楚的部署布局, 应先保存并核实, 再切换分支或拉取. 不要将 `git reset --hard` 或 `git clean` 当成常规更新步骤.

## 2. 对比 GitHub 并更新仓库

在实际仓库目录执行:

```sh
git fetch origin
git log --oneline --left-right HEAD...origin/main
git diff --stat HEAD origin/main
git status --short --branch
```

先检查差异. 如果服务器已有本地 `main` 分支, 并确认工作区可以安全切换, 执行:

```sh
git switch main
git pull --ff-only origin main
git rev-parse HEAD
```

如果没有本地 `main` 分支, 且获取后存在 `origin/main`, 可先执行 `git switch --track origin/main`, 再执行上面的 `git pull --ff-only` 和版本检查. 如果切换或快进拉取失败, 停下来检查本地修改和分支历史, 不要强行覆盖. Web 和插件使用不同仓库副本时, 每份都需单独对比.

### 附：使用 GitHub 标签更新包（`.tar.gz` / `.zip`）离线或直拉安装

当本地发版打好标签（如 `v1.4.3`）后，GitHub 会自动生成对应版本的源码更新包。服务器除了 `git pull --ff-only origin main` 外，也可以直接按版本号拉取更新包解压安装：

```sh
# 1. 下载指定版本更新包（将 VERSION 替换为最新标签，如 v1.4.3）
VERSION=v1.4.3
curl -L -o "nfight-${VERSION}.tar.gz" "https://github.com/kkloas/astrbot_plugin_name_fight/archive/refs/tags/${VERSION}.tar.gz"

# 2. 解压到临时目录并同步到实际运行目录（排除自有数据目录 name_fight_data 与环境配置）
mkdir -p "/tmp/nfight-${VERSION}"
tar -xzf "nfight-${VERSION}.tar.gz" -C "/tmp/nfight-${VERSION}" --strip-components=1
rsync -av --exclude='name_fight_data/' --exclude='.env' --exclude='web/frontend/dist/' "/tmp/nfight-${VERSION}/" /path/to/astrbot_plugin_name_fight/
```

## 3. 更新 Web 端

- 使用现有后端 Python 环境, 按需安装 `web/backend/requirements.txt` 中的依赖. 仓库提供的后端启动器会优先检查 `web/.python-packages`, 请先确认运行中的服务实际使用哪套环境.
- 在 Web 仓库中使用 Node.js 24.13.1 或兼容的新版本和 npm 构建前端。发布前执行依赖审计:

```sh
cd web/frontend
npm ci
npm audit
npm run build
npm run build:world
```

- 按服务器现有方式发布 `web/frontend/dist/`, 并按实际部署方式重启 Web 后端及前端服务. 不要猜测服务名称. 生产环境要继续将 `/api` 请求代理到后端.
- 打开 Web 应用及 `/motion-preview.html`, 检查新武学和白蟒软鞭的 Web 增强特效. 发布后如页面仍显示旧内容, 按现有部署方式刷新浏览器或处理缓存.

## 4. 更新 AstrBot 插件端

- 确认第 2 步已更新实际的插件仓库, 并确认 AstrBot 使用的 Python 环境已安装仓库根目录 `requirements.txt` 的依赖. 保留现有环境和服务器配置.
- Bot GIF 渲染器从插件仓库加载 `web_animation`, 需要兼容的 Chrome 或 Chromium. 如有需要, 可用 `NAME_FIGHT_CHROME` 指定浏览器可执行文件.
- 按服务器现有方式重启实际的 AstrBot 服务, 然后进行一次不破坏数据的测试对战, 检查 GIF 与服务日志. Web 专属增强特效不保证在 Bot GIF 中呈现相同画面.

## 5. 验证和回退

- 在各仓库执行 `git rev-parse HEAD`, 检查 Web 前后端, 分别测试一次 Web 对战和 Bot 对战, 并查看服务日志.
- 如更新或验证失败, 暂停后续操作, 保留数据库备份和此前记录的版本号. 按服务器既有回退流程恢复旧版本. 只有确实需要时才恢复数据库, 并先停止所有数据库写入进程. 强制切换或重置可能丢失本地工作, 选择回退命令前必须先检查服务器状态.
