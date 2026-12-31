# 名战江湖 · 各平台构建与分包

| 平台 | 版本线 | 使用范围 |
| --- | --- | --- |
| Web | `main` · 2.2 | 浏览器端、Node 账号、单人和三侠异步排位、图卷。增量部署到已有 QQ 网关。 |
| Web 与 AstrBot 联动版 | 2.1 存档联动 · 2.2 三侠论剑 | 已有 `/nfweb` 的联动分支使用配套的 Web 包和机器人、网关增量包。 |
| 虎扑 | Shaper · 1.4 | 使用验收过的虎扑 ZIP。虎扑云函数与数据库单独管理。 |
| 哔哩哔哩 Toy | M60 | 使用验收过的压缩 ZIP。保留 Toy 的存档键、渲染资源和平台接口。 |
| AstrBot | `release-plugin-1-4-2` · 1.4.2 | 仅从商店稳定分支归档。QQ 群插件独立更新。 |

## 共享与隔离

战斗、侠客和长码格式在 `web/frontend/toy`。Web 在 `realm` 提供论剑界面和成就，通过 `server/accounts.mjs` 显式启用 Web 周奖。六位码只在同服生效。跨端战书使用公开侠客长码，NF3 战报只供回放。自 2.1 起，Web 与联动版机器人在本人验证后可共用角色、积分与已适配道具。排行榜保持独立。虎扑及 B 站 Toy 的实际账号、余额与领奖状态未接入。

构建完 Web 后运行 `python tools/package_platforms.py 2.2-triad --linked`，得到 `web/` 运行包和 `linked-update/` 增量包。两个包的根目录均对应现有联动版仓库根目录。后者仅更新机器人指令、Python 网关与相应说明，依赖原有 Python 服务、资源和 QQ 客户端。不可上传到 AstrBot 商店或用于覆盖 1.4.2。升级前请阅读 [联动配置及一致性备份](../web/README.md#linux-正式部署)。

## 从仓库根目录构建

使用 Node 24.13.1 或兼容版本、Python 3.10 以上版本。完整 Web 部署及 QQ 回归见 [Web 说明](../web/README.md)。下方脚本只写入全新输出目录，不上传、不发布。

```sh
cd web/frontend
npm ci
node --test server/*.test.mjs toy/*.test.mjs
npm run build:world
cd ../..
python tools/package_platforms.py 2.0
```

生成 `output/releases/2.0/web/NameFight-web-2.0.zip`、`manifest.json` 与 `SHA256SUMS`。Web 包含静态站、现有 QQ 网关使用的图卷和 Node 运行文件。保持目录结构，在 `web/frontend` 中可用 `node server/web.mjs` 在本机试运行。正式服务沿用独立数据目录、私有套接字和 Web 网关。包里不含玩家数据、密钥、完整 Python 网关或 QQ 旧版客户端。更新前用 SQLite 在线备份并检查完整性，保留旧的哈希资源供未刷新页面使用。

## 同批归档

按平台单独验收。可附加任意组合的已有包，参数是平台版本号和源文件路径。使用新的批次名，避免覆盖旧件。

```sh
git archive --format=zip --prefix=astrbot_plugin_name_fight/ -o output/plugin.zip origin/release-plugin-1-4-2
python tools/package_platforms.py 2.0-bundle --hupu 1.4 path/to/hupu.zip --bili-toy M60 path/to/toy.zip --astrbot 1.4.2 output/plugin.zip
```

每端分别放在 `web/`、`hupu/`、`bili-toy/`、`astrbot/`。脚本核对 ZIP 路径、入口、完整性、平台存档标记与虎扑包体限制，复制时比对 SHA-256。归档沿用已验证的原始包，不会把 Web 新功能写进移动端。平台包不能交叉上传。新 Toy 构建见 [Toy 说明](../web/frontend/toy/README.md)。虎扑专有构建和发布凭证留在独立工作区。
