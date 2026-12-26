import arts from '../../../configs/martial_arts.json' with { type: 'json' };
import inners from '../../../configs/neigong.json' with { type: 'json' };
import steps from '../../../configs/qinggong.json' with { type: 'json' };
import { sha256 } from '@noble/hashes/sha2';
import MersenneTwister from 'mersenne-twister';
import folds from './casefold.json' with { type: 'json' };
import rules from './rules.json' with { type: 'json' };
import type { Card, Stats } from './game.ts';

// Stable numeric IDs for offline battles. Append only, including after the original 88.
export const glyphs = '刘非锅王小大白夜江湖雨雪风云山河秋月影花春竹剑刀龙虎猫鱼熊马狗兔仙侠梦一笑酒天星墨火雷电光羽三七九黑红青无心长空飞流海尘落听寒初安宁糖茶满胖虾豆饭咸圣狂神皇帝魔绝战玄灵凤霜破玉' +
  '李张陈杨黄赵吴周徐孙朱胡林郭何高罗郑梁谢宋唐许韩冯邓曹彭曾萧田董袁潘于蒋蔡余杜叶程苏吕丁沈任姚卢姜崔钟方陆范' +
  '金石孟秦尹夏段顾侯邵史黎贺毛莫温颜易楚兰齐万洛柳慕东上官司傅南宫欧阳独孤百里公诸葛轩辕凌清地宇宙洪荒日辰冬西' +
  '北川晨午时晚霞明晴旭朝暮樱桃木水土炎冰岩泉鸟鹿赤紫蓝银轻最强第超真极双逍遥情人世间我你他她是的有不没很想爱喜' +
  '欢看见今好开快乐甜和平生自由在而行二四五六八十零千之子少年女兄弟姐妹同学桌美帅哥老师先君后主太郎将军武士客尊' +
  '问道野丽莲早纯愿暖露如歌琉璃远丸汤圆瓜米面包可牛奶咖啡草莓芒果葡萄橙苹布咪英雄玩家队友角传奇才冠路话吃肥宅暴' +
  '富幸运锦鲤放下课班打工摸咕噜喵呜阿哈鸣佐助雏来也门索隆娜宾艾斯治香克乔巴护琪亚染犬叉桔梗斗悟贝吉塔杰犽力炭善' +
  '逸伊义勇杏寿条伏惠杖悠仁乙骨油埼诺利威尔伦笠智刚寻目柯灰原哀基德新次室透静夫枫井狼知晓焰本音未绫波嗣园薰立泷' +
  '使凉纱雾泽唯澪反乃团结衣辉坂儿凛切桐丝姆拉埋修沐楷希文忘机魏羡怜城动昊凡舞麟岚宝哪吒敖丙景葵离迪华甘菱刻凝优' +
  '菈砂纳妲丹恒元萤雀';
export const handSize = 15;

// Seed each scatter with three playable names, then shuffle all their letters
// into the common pool. These strings never select artwork or affect a build.
export const namePools = [
  '鸣人 佐助 小樱 雏田 我爱罗 自来也 水门 路飞 索隆 娜美 罗宾 艾斯 山治 香克斯 乔巴 一护 露琪亚 蓝染 犬夜叉 桔梗 夜斗 银时 神乐 悟空 悟饭 悟天 贝吉塔 小杰 奇犽 雷欧力 炭治郎 善逸 伊之助 义勇 杏寿郎 五条悟 伏黑惠 虎杖 悠仁 乙骨 夏油杰 埼玉 杰诺斯 利威尔 艾伦 三笠 阿明 影山 小智 小霞 小刚 小遥'.split(' '),
  '千寻 龙猫 白龙 夏目 柯南 小兰 灰原哀 小哀 快斗 基德 新一 平次 和叶 安室透 小新 风间 大雄 静香 小夫 花子 丸子 流川枫 樱木 花道 三井寿 小狼 知世 小圆 晓美焰 木之本 初音 未来 明日香 绫波丽 真嗣 宫园薰 立花泷 三叶 友利 天使 凉宫 春日 纱雾 平泽唯 秋山澪 千反田 雪乃 团子 结衣 辉夜 千花 白银 早坂爱 龙儿 大河 远坂凛 士郎 切嗣 桐人 亚丝娜 雷姆 拉姆 小埋'.split(' '),
  '叶修 苏沐橙 黄少天 周泽楷 王杰希 韩文清 蓝忘机 魏无羡 谢怜 花城 沈清秋 洛冰河 萧炎 薰儿 林动 石昊 叶凡 唐三 小舞 唐舞麟 韩立 王林 李星云 陆雪琪 张小凡 张楚岚 宝儿姐 王也 诸葛青 哪吒 敖丙 罗小黑 小白 小青 景天 雪见 龙葵 李逍遥 赵灵儿 林月如 钟离 温迪 雷电影 绫华 万叶 胡桃 甘雨 香菱 刻晴 夜兰 凝光 优菈 神子 砂糖 纳西妲 丹恒 三月七 景元 流萤 黄泉 花火 银狼 青雀'.split(' '),
];

export const ID = '@';
export type Profile = { nickname: string; avatar?: string };
export const guest: Profile = { nickname: '路人甲' };
export type Imprint = {
  final_name: string; hasUserId: boolean; appearanceSeed: string;
  raw: Stats; nickname?: string; avatar?: string;
};

export function deal() {
  const letters = new Set<string>();
  for (const pool of namePools) {
    const word = pool[Math.floor(Math.random() * pool.length)];
    for (const c of word) letters.add(c);
  }
  const filler = [...glyphs].filter(c => !letters.has(c));
  const take = (from: string[]) => from.splice(Math.floor(Math.random() * from.length), 1)[0];
  while (letters.size < handSize) letters.add(take(filler));
  const cards = [...letters];
  return Array.from({length: handSize}, () => take(cards));
}

// Keep old letters and extend pending eight-letter drafts identically on every reload.
export function restoreHand(hand: string[]) {
  if (!Array.isArray(hand) || ![8,handSize].includes(hand.length) || new Set(hand).size !== hand.length
      || !hand.every(c => typeof c === 'string' && c.length === 1 && glyphs.includes(c))) return;
  if (hand.length === handSize) return hand;
  const offset = hand.reduce((sum,c) => sum + glyphs.indexOf(c), 0);
  const extra = namePools.map(p => p[offset % p.length]).join('');
  return [...new Set([...hand,...extra,...glyphs])].slice(0,handSize);
}

export function validTiles(parts: string[], hand: string[] = [...glyphs]) {
  return Array.isArray(parts) && parts.length <= 3 && new Set(parts).size === parts.length
    && parts.every(p => p === ID || hand.includes(p))
    && (parts.length >= 2 || parts[0] === ID);
}

export function compose(parts: string[], nickname: string) {
  return parts.map((p,i) => (i && (p === ID || parts[i-1] === ID) ? '-' : '') + (p === ID ? nickname : p)).join('');
}
export const blocked = (s: string) => /傻逼|操你|去死|妈的|垃圾|废物|死狗|狗日|狗屎|王八|法轮|博彩|代充|加微|招嫖/.test(s.replace(/[\s·_-]/g,''));

export function shortID(name: string) {
  const letters = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('zh').segment(name), item => item.segment) : [...name];
  return letters.length > 6 ? letters.slice(0,6).join('') + '…' : name;
}
export function seedFor(name: string) {
  const map: Record<string,string> = folds;
  const normalized = [...name.trim()].map(c => map[c] ?? c.toLowerCase()).join('');
  const digest = sha256(new TextEncoder().encode(normalized));
  return new DataView(digest.buffer, digest.byteOffset).getBigUint64(0).toString().padStart(20,'0');
}

export function namedCard(final_name: string, profile?: Profile, appearanceSeed = seedFor(final_name)): Card {
  // Python random.Random(integer) uses little-endian 32-bit words and rejection sampling.
  const n = BigInt(appearanceSeed), lo = Number(n & 0xffffffffn), hi = Number(n >> 32n);
  const mt = new MersenneTwister(hi ? [lo,hi] : [lo]);
  const skills = new MersenneTwister(hi ? [lo,hi] : [lo]);
  const below = (size: number, rng = mt) => {
    let v;
    do { v = rng.random_int() >>> Math.clz32(size); } while (v >= size);
    return v;
  };
  // Challenge codes carry the skills, but reconstruct the original stat rolls
  // from the seed. Keep rejection sampling for those rolls on the v1 stream.
  below(20); below(14); below(11);
  const art = below(arts.length, skills), inner = below(inners.length, skills), step = below(steps.length, skills);
  const six = mt.random_long() < rules.INITIAL_SIX_STAR_CHANCE;
  const pool = six ? rules.INNATE_SIX_STAR_POOL : 340 + below(121);
  const rating = six ? 6 : 1 + Math.round((pool - 340) / 15) / 2;
  const raw = { hp: 110 + below(81), atk: 42 + below(55), def: 32 + below(57),
    spd: 22 + below(43), crt: 6 + below(21), eva: 6 + below(19) };
  scale(raw, pool);
  return { seed: Number(n % 10000n), alias: 0, hp: 0, atk: 0, spd: 0, art, inner, step, rating,
    imprint: { final_name, hasUserId: !!profile, appearanceSeed, raw, ...profile } };
}

export function scale(s: Stats, pool: number, accurate = false) {
  // Match Python 3.12+ compensated float sums on the second normalization.
  let sum = 0, correction = 0;
  for (const n of Object.values(s)) {
    const next = sum + n;
    if (accurate) correction += sum >= n ? (sum - next) + n : (n - next) + sum;
    sum = next;
  }
  const factor = pool / (sum + correction);
  for (const k of Object.keys(s) as (keyof Stats)[]) s[k] *= factor;
  s.crt = Math.max(4, Math.min(38, s.crt));
  s.eva = Math.max(4, Math.min(38, s.eva));
}
export function safeAvatar(value: unknown) {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value.startsWith('//') ? 'https:' + value : value);
    return url.protocol === 'https:' && /(^|\.)(hdslb|bilibili)\.com$/.test(url.hostname) ? url.href : undefined;
  } catch { return undefined; }
}
export function validImprint(p: Imprint) {
  if (!p || typeof p.final_name !== 'string' || !p.final_name || typeof p.hasUserId !== 'boolean'
      || p.appearanceSeed !== seedFor(p.final_name) || !p.raw) return false;
  if (p.hasUserId ? typeof p.nickname !== 'string' || !p.nickname || !p.final_name.includes(p.nickname)
    : !validTiles([...p.final_name]) || p.final_name.includes(ID)) return false;
  if (p.avatar !== undefined && !safeAvatar(p.avatar)) return false;
  return (['hp','atk','def','spd','crt','eva'] as const).every(k => Number.isFinite(p.raw[k]) && p.raw[k] > 0);
}
