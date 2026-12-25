# 水墨武学 V3 实作记录

[制作规范](./INK_VFX_REFERENCE.md) · [共享舞台](./InkStage.js) · [Toy 演武入口](../../web/frontend/toy/README.md)

## 掌命判官笔 · short_panguanbi

[朱墨笔锋](./assets/ink-judge-flourish.png)由 [judgeBrush.js](./judgeBrush.js) 绘制。提腕蓄势，沿笔尖采样画飞白，战报命中后从接触点按招式角度展开朱墨。画地为牢压低笔势，生死立判竖落，一笔勾销先横扫再回钩。朱印单独绘制。落空只保留运笔，回钩不追加伤害。

原始 ImageGen 提示词

> Stylized-concept. A production game VFX sprite with true transparent alpha. One single long, explosive horizontal Chinese calligraphy brush flourish travelling left to right, a tapered wisp entering at left, gradually becoming a substantial powerful wet black ink stroke split by a vivid cinnabar red loaded streak, the press and flick of a brush then a sharp upturned pointed red hook at the right. Flow across a shallow upward-curving arc. Expressive deep black flying-white bristle texture, dry broken filaments, a few crisp ink spatters close to the line. Distinct ink contours legible very small over white paper. Wide landscape canvas, stroke spans 88% width, 38% height, fully visible with transparent margin. Isolated hand painted brush mark alone. No symbols, letters, characters, seal, brush object, people, scenery, paper texture, backdrop, shadows, frames, lines of light, or typography.

## 神照经 · shenzhao_jing

[金莲](./assets/ink-heart-lotus.png)由 [heartGuard.js](./heartGuard.js) 绘制。只在实战的 `heal / fatal_block` 事件后表现护心。先收膝和聚墨，后层花心自脚底打开，外瓣随之铺开，前层心口回光跟随胸腔。回合初流血触发时压缩到下一次出手前。开启减少动态效果后保留静态花形和心口光，省略跪地、追焦与粒子运动。

原始 ImageGen 提示词

> Stylized-concept. Production game VFX isolated on genuine transparent alpha. A single sacred golden lotus just unfurled, in strict front elevation, shallow bowl silhouette with a tall central petal and two tiers of open petals, side petals spreading and curving upwards. An original Chinese xieyi ink painting. Each petal is a bold flick of a calligraphy brush, dark burnt umber strokes at the roots and thin sepia ink contours, highly luminous antique golden and honey ochre leaf stippling, pale ivory and champagne gold translucent washes at tips, rich touches of dense black dry ink low at base, broken strands of flying white texture. Visible empty space between petals. A few upward flecks of gold dust very close to petals. Strong silhouette readable at thumbnail size against white rice paper. Wide horizontal aspect, lotus width twice its height, base centered, completely visible and centered with clear transparent padding. Flower head only. No background, circle, halo, stem, leaves, pond, text, humans, figures, deity, letters, stamps, shadow, border or mandala.

## 素材与验证

两张均由内置 ImageGen 生成原生透明 PNG，保留原始 Alpha 和着色，不走白蟒的青色映射。[inkSprites.js](./inkSprites.js) 通过静态 URL 引入，[waitForBattleAssets](./InkStage.js) 统一等待。缺图时保留笔迹、溅墨与程序莲瓣。

- Toy 在「玩法 → 观看演武 → 剑笔对招 → 一笔勾销」查看出笔。切回掌鞭对招选「神照护心」。默认 1 倍速，拖动进度复看命中。检查 320 与 390 像素宽的灰白山水、角色轮廓、招式名和气血。演武不会结算奖励。
- Web 在 `web/frontend` 运行 `npm run dev` 后，另开终端在同目录执行 `node verify-shared-runtime.cjs`。使用仓库配置作为本地预览数据，检查 150 招、双方朝向、命中与闪避。另对八式记录真实画布贴图调用，回退时间后复查护心。
- Bot 在仓库根目录执行 `python verify_bot_gif.py`。第六段用一笔勾销与神照经构造真实免死战报，检查 20 fps 导出。不会向群聊发送消息。
- 运行 `node --test web/frontend/toy/*.test.mjs` 检查无图回退、笔尖部位、免死与战报一致性。浏览器验证画面与本地原图分别留在 `output/` 和 `web_animation/battle/assets/raw/`，无需打入成品。

已验证本地手机视口、Web 画布与 Bot GIF。尚未验证 B 站真机容器和实际群聊发送。
