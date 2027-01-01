import { glyphs, namedCard, validImprint, validTiles, blocked, scale, seedFor, shortID, type Imprint } from './names.ts';
import arts from '../../../configs/martial_arts.json' with { type: 'json' };
import inner from '../../../configs/neigong.json' with { type: 'json' };
import steps from '../../../configs/qinggong.json' with { type: 'json' };
import type { BattleEvent, ReplayBattle, Side } from '../src/battle/replay';
import rules from './rules.json' with { type: 'json' };

import { fight } from './combat.ts';
import { loadOldFriends, recordedStats } from './oldFriends.ts';
export { fight, random as battleRandom };

export const catalogs = { art: arts, inner, step: steps };
export type Skill = keyof typeof catalogs;
export type Card = {
  publicName?: string;
  qqFighter?: {id:string; name:string; stats:Stats; raw?:Stats; portrait?:string; portraitRevision?:string; rating:number; art:number; inner:number; step:number; ascended?:boolean};
  seed: number; alias: number; hp: number; atk: number; spd: number;
  imprint?: Imprint; // Pre-draft saves generated from a name.
  title?: Pick<Imprint, 'final_name' | 'hasUserId' | 'nickname'>;
  rating?: number; ascended?: boolean; legacy?: boolean;
  art?: number; inner?: number; step?: number;
  portraitId?: number; // Cosmetic only. Challenge codes and combat rolls stay unchanged.
};
export type Hero = Card & { heroId?: string; fights: number; wins: number; exp?: number };
// The LAN preview on a phone may not be a secure context.
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;
  bytes[8]=(bytes[8]&63)|128;
  return Array.from(bytes,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('');
}
export const cap = 6;
export const spent = (c: Card) => c.hp + c.atk + c.spd;
export const points = (h: Hero) => Math.min(cap, h.fights) - spent(h);

// The order of these tables and the catalogs is part of the v1 challenge format.
const surnames = '沈顾苏叶柳萧陆林白谢';
const given = ['听雨', '无咎', '照夜', '闻溪', '长风', '归舟', '不迟', '飞雪', '小满', '惊鸿'];
export const nameOf = (alias: number) => surnames[Math.floor(alias / 10)] + given[alias % 10];

export const fullName = (c: Card) => c.title?.final_name ?? c.imprint?.final_name ?? nameOf(c.alias);
export function displayName(c: Card) {
  if(c.qqFighter)return c.qqFighter.name;
  if(c.publicName)return c.publicName;
  const nick = c.title?.nickname ?? c.imprint?.nickname;
  return nick ? fullName(c).replace(nick, () => shortID(nick)) : fullName(c);
}

function random(seed: number) {
  let x = seed;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

export type Stats = Record<'hp' | 'atk' | 'def' | 'spd' | 'crt' | 'eva', number>;
export const focusLabels = { hp:'气血', atk:'攻击', def:'防御', spd:'速度', crt:'暴击', eva:'闪避' };
export const fivePoints = 10;
export const editions = {
  trio: { name:'侠客', size:3, cost:1, floor:1, title:'初出江湖' },
  five: { name:'五连', size:5, cost:1, floor:3.5, title:'五岳会盟' },
  ten: { name:'十连', size:10, cost:3, floor:4, title:'十方论剑' },
  focus: { name:'定向', size:3, cost:0, floor:1, title:'独门绝学' },
  fate: { name:'天命', size:3, cost:0, floor:5, title:'天命无双' },
} as const;
export type Edition = keyof typeof editions;

// Integer basis points per candidate. 5.5 is not a playable tier.
export const starRates = [
  [1,1000], [1.5,1800], [2,2100], [2.5,2000], [3,1600],
  [3.5,950], [4,400], [4.5,99], [5,50], [6,1],
] as const;
export const innateChance = rules.INITIAL_SIX_STAR_CHANCE;
export function rollStars(roll = Math.random) {
  let ticket = Math.floor(roll() * 10000);
  for (const [rating,weight] of starRates) {
    if (ticket < weight) return rating;
    ticket -= weight;
  }
  throw new Error('抽卡权重或随机数越界');
}

export function packRatings(kind: Edition, roll = Math.random) {
  const {size, floor} = editions[kind];
  const stars = Array.from({length:size}, () => kind === 'fate'
    ? (roll() < innateChance ? 6 : 5) : rollStars(roll));
  if (stars.every(v => v < floor)) stars[size - 1] = floor;
  return stars;
}

// Each numbered portrait is shared by all star tiers, including legacy cards.
export const portraitCount = 76;
const originalPortraitCount = 49;
export const isPortraitId = (id: unknown): id is number =>
  typeof id === 'number' && Number.isInteger(id) && id >= 1 && id <= portraitCount;

// Preserve the first seeded roll used by the original 49-portrait roster.
export function pinOriginalPortrait(card: Card) {
  if (!isPortraitId(card.portraitId)) {
    card.portraitId = 1 + Math.floor(random(card.seed + 1)() * originalPortraitCount);
  }
}

export const oldFriends = loadOldFriends(catalogs, originalPortraitCount);
// Only the defending side of a ranked match accepts an archive reference.
export const rankedOpponent = (key: string) => oldFriends.get(key)?.card ?? decode(key);

// Old saves without explicit skill IDs must keep their original rolls.
const originalSize = { art: 20, inner: 14, step: 11 };
export function draw(rating = rollStars(), roll = Math.random): Card {
  return { seed: Math.floor(roll() * 10000), alias: Math.floor(roll() * 100),
    hp: 0, atk: 0, spd: 0, rating,
    art: Math.floor(roll()*arts.length), inner: Math.floor(roll()*inner.length),
    step: Math.floor(roll()*steps.length) };
}

export function pack(kind: Edition = 'trio', focus: keyof Stats = 'atk') {
  const cards = packRatings(kind).map(rating => draw(rating));
  const portraits = new Set<number>(), styles = new Set<number>();
  for (const card of cards) {
    while (styles.has(card.art!)) card.art = (card.art! + 1) % arts.length;
    styles.add(card.art!);
    const available = (seed: number) => {
      while (portraits.has(fighter({...card,seed}).portrait)) seed = (seed + 137) % 10000;
      return seed;
    };
    card.seed = available(card.seed);
    if (kind === 'focus') {
      // Compare three seeds with identical stars and schools. Codes still reproduce the winner.
      for (let i = 0; i < 2; i++) {
        const seed = available(Math.floor(Math.random() * 10000));
        if (fighter({...card,seed}).stats[focus] > fighter(card).stats[focus]) card.seed = seed;
      }
    }
    portraits.add(fighter(card).portrait);
  }
  return cards;
}

const pools: Record<string, number> = rules.STAR_POOL_BY_RATING;
const even = (n: number) => n % 1 === .5 ? Math.round(n / 2) * 2 : Math.round(n);

// Suppress one school's modifiers for the manual's before/after comparison only.
// Keep the same draws, caps, rounding, level and breakthrough in both calculations.
export function fighter(c: Card, omit?: Skill) {
  const roll = random(c.seed + 1);
  const face = roll();
  const rarity = roll();
  const original = rarity < .1 ? 5 : rarity < .45 ? 4 : 3;
  const stars = c.rating ?? original;
  const legacy = c.rating === undefined || c.legacy;
  const portrait = isPortraitId(c.portraitId) ? c.portraitId : 1 + Math.floor(face * portraitCount);
  // Consume the same rolls when a scroll replaces one skill.
  const a = arts[Math.floor(roll()*originalSize.art)];
  const n = inner[Math.floor(roll()*originalSize.inner)];
  const q = steps[Math.floor(roll()*originalSize.step)];
  const martialArt = c.art === undefined ? a : arts[c.art];
  const neigong = c.inner === undefined ? n : inner[c.inner];
  const qinggong = c.step === undefined ? q : steps[c.step];
  const source=c.qqFighter;
  const unchanged=source&&source.rating===stars&&source.art===c.art&&source.inner===c.inner&&source.step===c.step;
  const recorded = unchanged&&!omit ? source.stats : recordedStats(c);
  if (recorded) return { name: displayName(c), portrait, stars, martialArt, neigong, qinggong, stats: {...recorded} };
  const m = omit==='art' ? { atk:1, spd:1, crt:1, eva:1 } : martialArt.stat_modifiers;
  const hpFactor = omit==='inner' ? 1 : neigong.hp_multiplier;
  const defFactor = omit==='inner' ? 1 : neigong.def_multiplier;
  const speedFactor = omit==='step' ? 1 : qinggong.spd_multiplier;
  const evadeBonus = omit==='step' ? 0 : qinggong.eva_bonus;
  const base = (lo: number, range: number) => (lo + roll() * range) * (1 + (Math.min(5, stars) - 3) * .04);
  const integer = (min: number, max: number) => min + Math.floor(roll() * (max - min + 1));
  let stats: Stats;
  const exact=!!(c.imprint||source?.raw);
  const round = exact ? even : Math.round;
  const two = (n: number) => !exact ? Math.round(n * 100) / 100
    : n % .25 === .125 ? even(n * 100) / 100 : Number(n.toFixed(2));
  if (legacy) stats = {
    hp: Math.round(base(370, 95) * hpFactor) + c.hp * 35,
    atk: Math.round(base(85, 25) * m.atk) + c.atk * 7,
    def: Math.round(base(22, 14) * defFactor),
    spd: Math.round(base(70, 18) * m.spd * speedFactor) + c.spd * 6,
    crt: Math.round(base(9, 11) * (m.crt ?? 1)),
    eva: Math.round(base(2, 5) * (m.eva ?? 1) + evadeBonus),
  };
  else {
    const raw = source?.raw ? {...source.raw} : c.imprint ? { ...c.imprint.raw } : { hp: integer(110,190), atk: integer(42,96), def: integer(32,88),
      spd: integer(22,64), crt: integer(6,26), eva: integer(6,24) };
    const pool = stars === 6 && !c.ascended ? rules.INNATE_SIX_STAR_POOL : pools[Math.min(5, stars).toFixed(1)];
    scale(raw, pool, exact);
    stats = {
      hp: round(raw.hp * hpFactor * rules.HP_BATTLE_SCALE),
      atk: round(raw.atk * m.atk), def: round(raw.def * defFactor),
      spd: two(raw.spd * m.spd * speedFactor),
      crt: two(Math.min(65, raw.crt * (m.crt ?? 1))),
      eva: two(Math.min(65, raw.eva * (m.eva ?? 1) + evadeBonus)),
    };
  }
  if (c.ascended) {
    const b = rules.BREAKTHROUGH_BONUS;
    stats = { hp: round(stats.hp * b.hp), atk: round(stats.atk * b.atk),
      def: round(stats.def * b.def), spd: two(stats.spd * b.spd),
      crt: two(stats.crt + b.crt), eva: two(stats.eva + b.eva) };
  }
  return { name: displayName(c), portrait, stars, martialArt, neigong, qinggong, stats };
}

// 84 possible allocations of up to six points fit in two decimal digits.
const builds: Pick<Card, 'hp' | 'atk' | 'spd'>[] = [];
for (let hp = 0; hp <= cap; hp++)
  for (let atk = 0; atk <= cap - hp; atk++)
    for (let spd = 0; spd <= cap - hp - atk; spd++) builds.push({ hp, atk, spd });

// Values through 41579 belong to v1. Reserve the upper range for the appended schools.
const extendedBase = 42000;
const oldRadices = [21, 15, 12] as const;
const newRadices = [22, 16, 13] as const;

// V2 never emitted triples that fit V1. Pair those unused slots with
// the new combinations in fixed catalog order, independently for each tier.
const extraSlots = new Map<number,number>();
const extraSkills = new Map<number,number>();
const tierSize=22*16*13;
const overflowBase=extendedBase+11*tierSize;
// Preserve the published Jiuyin/Yuxiao slot order first. Append the new
// tuples only afterwards, otherwise older codes would point at other skills.
for (const previous of [true,false]) {
  for (let a=0; a<=arts.length; a++) for (let n=0; n<=inner.length; n++) for (let q=0; q<=steps.length; q++) {
    if (a<22 && n<16 && q<13) continue;
    if ((a<24 && n<18 && q<15)!==previous) continue;
    const i=extraSlots.size;
    // Last 156 combinations share the tail above all eleven published tiers.
    const slot=i<3780 ? Math.floor(i/180)*208 + Math.floor(i/12)%15*13 + i%12 : tierSize+i-3780;
    if (slot>=tierSize && overflowBase+(slot-tierSize)*11+10>=100000) throw Error('Challenge code slots exhausted');
    const skills=(a*19+n)*16+q;
    extraSlots.set(skills,slot);
    extraSkills.set(slot,skills);
  }
}

declare const __NF_WEB__: boolean;
const aliasFor = (tag:string) => '无名剑客·'+tag.slice(0,4);
const publicTag = (key:string) => BigInt(seedFor('arena/'+key)).toString(16).toUpperCase().padStart(16,'0');

// Internal Web arena records only. Keep these out of numeric challenge codes.
// Freeze the six actual values, not the raw rolls or identifying profile fields.
function guardSnapshot(c: Card) {
  const source=c.qqFighter!;
  const tag=source.id.startsWith('public:') ? source.id.slice(7) : publicTag('qq/'+source.id);
  const {stars,martialArt,neigong,qinggong,stats:{hp,atk,def,spd,crt,eva}}=fighter(c);
  // Web-born fighters mirrored in the Bot may have implicit seeded skills.
  return 'Q1:'+tag+':'+[stars,Number(!!c.ascended),arts.indexOf(martialArt),inner.indexOf(neigong),
    steps.indexOf(qinggong),hp,atk,def,spd,crt,eva].join(',');
}

function readGuard(s:string):Card|null {
  if(s.length>180 || !/^Q1:[0-9A-F]{16}:[0-9.,]+$/.test(s))return null;
  const [,tag,values]=s.split(':');
  const nums=values.split(',').map(Number);
  if(nums.length!==11||!nums.every(Number.isFinite))return null;
  const [rating,up,art,innerId,step,hp,atk,def,spd,crt,eva]=nums;
  if(rating<1||rating>6||!Number.isInteger(rating*2)||!(up===0||up===1&&rating===6)
    || !arts[art]||!inner[innerId]||!steps[step]||nums.slice(5).some(n=>n<=0||n>1000000))return null;
  const build={rating,ascended:!!up,art,inner:innerId,step};
  const card:Card={...build,seed:parseInt(tag.slice(-8),16)%10000,alias:0,hp:0,atk:0,spd:0,
    qqFighter:{...build,id:'public:'+tag,name:aliasFor(tag),stats:{hp,atk,def,spd,crt,eva}}};
  return guardSnapshot(card)===s?card:null;
}

export function code(c: Card) {
  if(c.qqFighter)return guardSnapshot(c);
  const build = builds.findIndex(b => b.hp === c.hp && b.atk === c.atk && b.spd === c.spd);
  let body = String(c.seed * 100 + c.alias).padStart(6, '0');
  const p = c.title ?? c.imprint;
  if (p) {
    const ids = p.hasUserId ? [] : [...p.final_name].map(k => glyphs.indexOf(k) + 1);
    const width = ids.some(id => id > 99) ? 3 : 2;
    const letters = ids.map(id => String(id).padStart(width,'0')).join('').padEnd(3*width,'0');
    // Preserve old 16-digit codes. Only larger glyph IDs need the 19-digit format.
    if (c.title) body = String(c.seed).padStart(4,'0') + letters;
    else body = p.hasUserId ? c.imprint!.appearanceSeed : '7' + letters;
  }
  if (c.rating === undefined || c.legacy) body += String(build).padStart(2, '0');
  if (c.rating !== undefined) {
    // Mixed radix skill overrides. Zero means the original seeded skill.
    const tier = c.ascended ? 10 : c.rating === 6 ? 9 : c.rating * 2 - 2;
    const extended = (c.art ?? -1) >= originalSize.art || (c.inner ?? -1) >= originalSize.inner || (c.step ?? -1) >= originalSize.step;
    const [a,n,q] = extended ? newRadices : oldRadices;
    const extra = (c.art ?? -1)>=21 || (c.inner ?? -1)>=15 || (c.step ?? -1)>=12;
    const slot = extra ? extraSlots.get((((c.art ?? -1)+1)*19+(c.inner ?? -1)+1)*16+(c.step ?? -1)+1) : undefined;
    const loadout = slot !== undefined && slot>=tierSize ? overflowBase+(slot-tierSize)*11+tier :
      slot !== undefined ? extendedBase + tier*a*n*q + slot : (extended ? extendedBase : 0) +
      ((tier * a + (c.art ?? -1) + 1) * n + (c.inner ?? -1) + 1) * q + (c.step ?? -1) + 1;
    body += String(loadout).padStart(5, '0');
  }
  const check = [...body].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0);
  return body + check % 10;
}

export function decode(s: string): Card | null {
  if(typeof s!=='string')return null;
  if(s.startsWith('Q1:'))return readGuard(s);
  if (!/^(?:\d{9}|\d{12,14}|\d{16}|\d{19}|\d{26})$/.test(s)) return null;
  let c: Card;
  if ([13,16,19].includes(s.length)) {
    const names = s.slice(s.length === 13 ? 1 : 4,-6);
    const width = names.length / 3;
    const parts = [0,width,width*2].map(i => Number(names.slice(i,i+width))).filter(Boolean).map(n => glyphs[n-1]);
    const anon = s.length === 16 && names === '000000';
    if (!anon && (!validTiles(parts) || blocked(parts.join('')))) return null;
    if (s.length === 13) c = namedCard(parts.join(''));
    else c = { seed: Number(s.slice(0,4)), alias: 0, hp: 0, atk: 0, spd: 0,
      title: anon ? {final_name:'本名侠客',hasUserId:true,nickname:'本名侠客'}
        : {final_name:parts.join(''),hasUserId:false} };
  } else if (s.length === 26) {
    const seed = s.slice(0,20);
    if (BigInt(seed) > 0xffffffffffffffffn) return null;
    // The opponent gets a reproducible build without a nickname or avatar URL.
    c = namedCard('本名侠客', {nickname:'本名侠客'}, seed);
  } else {
    const build = builds[s.length === 12 ? 0 : Number(s.slice(6, 8))];
    if (!build) return null;
    c = { seed: Number(s.slice(0, 4)), alias: Number(s.slice(4, 6)), ...build };
  }
  if (s.length > 9) {
    let loadout = Number(s.slice(-6, -1));
    let [a,n,q]:number[] = loadout >= extendedBase ? [...newRadices] : [...oldRadices];
    if (loadout >= extendedBase) {
      loadout -= extendedBase;
      const size = a*n*q;
      const overflow=loadout-11*size;
      const skills = extraSkills.get(overflow>=0?tierSize+Math.floor(overflow/11):loadout%size);
      if (overflow>=0&&skills===undefined) return null;
      if (skills !== undefined) {
        [a,n,q] = [28,19,16];
        loadout = (overflow>=0?overflow%11:Math.floor(loadout/size))*a*n*q + skills;
      }
    }
    for (const [k, radix] of [['step',q], ['inner',n], ['art',a]] as const) {
      if (loadout % radix) c[k] = loadout % radix - 1;
      loadout = Math.floor(loadout / radix);
    }
    if (loadout > 10) return null;
    c.rating = loadout >= 9 ? 6 : 1 + loadout / 2;
    if (loadout === 10) c.ascended = true;
    if (s.length === 14) c.legacy = true;
  }
  if(code(c)!==s)return null;
  // Display-only. Older letters and imported profiles retain their exact format.
  if(typeof __NF_WEB__!=='undefined' && __NF_WEB__ && (c.title?.hasUserId||c.imprint?.hasUserId))
    c.publicName=aliasFor(publicTag('web/'+s.slice(0,-6)));
  return c;
}

export function validHero(h: Hero) {
  return !!h && ['seed', 'alias', 'hp', 'atk', 'spd', 'fights', 'wins'].every(k => {
    const n = h[k as keyof Hero];
    return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
  }) && h.seed < 10000 && h.alias < 100 && h.wins <= h.fights && points(h) >= 0
    && validCard(h) && Number.isSafeInteger(h.exp ?? 0) && (h.exp ?? 0) >= 0;
}

export function validCard(c: Card) {
  return !!c && !c.qqFighter && Number.isInteger(c.seed) && c.seed >= 0 && c.seed < 10000 && Number.isInteger(c.alias)
    && (c.title === undefined || (!!c.title && !c.imprint && c.rating !== undefined && !c.legacy
      && typeof c.title.final_name === 'string' && typeof c.title.hasUserId === 'boolean'
      && (c.title.hasUserId ? typeof c.title.nickname === 'string' && !!c.title.nickname && c.title.final_name.includes(c.title.nickname)
        : validTiles([...c.title.final_name]) && !c.title.final_name.includes('@') && !blocked(c.title.final_name))))
    && (c.imprint === undefined || (c.rating !== undefined && !c.legacy && validImprint(c.imprint)))
    && c.alias >= 0 && c.alias < 100 && (!c.ascended || c.rating === 6)
    && (c.rating === undefined || [1,1.5,2,2.5,3,3.5,4,4.5,5,6].includes(c.rating))
    && (Object.keys(catalogs) as Skill[]).every(k => c[k] === undefined ||
      (Number.isInteger(c[k]) && c[k]! >= 0 && c[k]! < catalogs[k].length));
}

export type Combatant = Pick<ReturnType<typeof fighter>, 'stats' | 'martialArt' | 'neigong' | 'qinggong' | 'name'> & { currentHp?: number; card?: Card };
// A new name cannot change who wins a tie or which dice are rolled.
export const combatKey = (c: Card) => c.imprint||c.qqFighter ? 1e14 + Number(seedFor(code(c)).slice(-14))
  : c.rating === undefined ? c.seed * 1000 + c.hp * 100 + c.atk * 10 + c.spd
  : Number(code({ ...c, alias: 0, title: undefined }).slice(0,-1)) + (c.legacy ? 1e12 : 1e8);

export function power(card: Card) {
  const { hp, atk, def, spd, crt, eva } = fighter(card).stats;
  return Math.round(hp + atk * 4 + def * 3 + spd * 3 + crt * 6 + eva * 6);
}

export const battleVersion = 3;
export function newBattleSeed() {
  return globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? Math.floor(Math.random()*2**32);
}
export function duel(left: Card, right: Card, version = battleVersion, seed?: number) {
  const a = fighter(left), b = fighter(right);
  if (a.name === b.name) {
    a.name += '·甲';
    b.name += '·乙';
  }
  if (version===3) {
    return fight({...a,card:left},{...b,card:right},random(seed ?? newBattleSeed()),true,false,true);
  }
  if (version!==1 && version!==2) throw Error('未知战报版本');
  const l = combatKey(left), r = combatKey(right);
  const roll = random(Math.imul(Math.min(l, r), 7919) + Math.max(l, r));
  const attacker={...a,card:left}, defender={...b,card:right};
  if (version===1) return legacyFight(attacker,defender,roll,l<r,l===r);
  return fight(attacker,defender,roll,l<r,l===r,false);
}

export function replayDuel(r: {a:string; b:string; rules:number; seed?:number|null; offline?:boolean; ranked?:boolean; localHero?:Card}) {
  const a=decode(r.a), b=r.ranked ? rankedOpponent(r.b) : decode(r.b);
  if (!a || !b || (r.rules===3 && (!Number.isInteger(r.seed) || r.seed!<0 || r.seed!>=2**32))) {
    throw Error('战报数据不完整');
  }
  return duel(r.offline && r.localHero && code(r.localHero)===r.a?r.localHero:a,b,r.rules,r.seed ?? undefined);
}

// Only for replays recorded before full combat effects were available.
function legacyFight(a: Combatant, b: Combatant, roll = Math.random, leftFirst = true, mirror = false):
  ReplayBattle & { attacker: Combatant; defender: Combatant; victor: Side | null; hp: Record<Side, number> } {
  const fighters = { a, b };
  const hp = { a: a.currentHp ?? a.stats.hp, b: b.currentHp ?? b.stats.hp };
  const next = { a: 1 / a.stats.spd, b: 1 / b.stats.spd };
  const events: BattleEvent[] = [{ type: 'battle_start', time: 0 }];
  let time = 250;
  for (let action = 1; action <= 32 && hp.a && hp.b && !mirror; action++) {
    const actor: Side = next.a < next.b || (next.a === next.b && leftFirst) ? 'a' : 'b';
    const target: Side = actor === 'a' ? 'b' : 'a';
    const f = fighters[actor], t = fighters[target];
    next[actor] += 1 / f.stats.spd;
    const art = f.martialArt;
    const moveIndex = Math.floor(roll() * art.moves.length);
    const move = art.moves[moveIndex];
    const turn = { action, actor, target };
    events.push({ ...turn, type: 'turn_start', time },
      { ...turn, type: 'attack', time: time + 550, martialArtId: art.id, weaponType: art.type, move: move.name, moveIndex });
    const hit = { ...turn, time: time + 950 };
    if (roll() * 100 < t.stats.eva) {
      events.push({ ...hit, type: 'dodge', logs: [t.name + ' 使出' + t.qinggong.name + '，避开一击'] });
    } else {
      const power = 'damage_multiplier' in move ? move.damage_multiplier : move.power_min + roll() * (move.power_max - move.power_min);
      const crit = roll() * 100 < f.stats.crt;
      const amount = Math.max(1, Math.round((f.stats.atk * power - t.stats.def * .55) * (crit ? 1.6 : 1)));
      hp[target] = Math.max(0, hp[target] - amount);
      events.push({ ...hit, type: 'damage', amount, crit, cause: 'strike', bodyPartKey: 'chest',
        hpAfter: hp[target], maxHp: t.stats.hp, logs: [f.name + ' · ' + move.name + (crit ? ' 暴击 ' : '  −') + amount] });
    }
    time += 1800;
    events.push({ type: 'turn_end', action, time });
  }
  const diff = hp.a / a.stats.hp - hp.b / b.stats.hp;
  const victor = diff > 0 ? 'a' : diff < 0 ? 'b' : null;
  if (victor) events.push({ type: 'victory_start', time, actor: victor, victoryKind: 'standard' });
  events.push({ type: 'battle_end', time: time + 1500 });
  return { attacker: a, defender: b, winner: victor ? fighters[victor].name : null, victor, events, hp };
}
