import { blocked, compose, deal, restoreHand, ID, validTiles, type Profile } from './names.ts';
import config from '../../../configs/pve_chapters.json' with { type: 'json' };
import rules from './rules.json' with { type: 'json' };
import type { Lobby, RecordLine } from './ladder.ts';
import { beijingDay as day } from './day.ts';
import { newId, catalogs, code, decode, draw, editions, fivePoints, displayName, fighter, fullName, isPortraitId, pack, pinOriginalPortrait, portraitCount, type Edition, type Stats, validHero, validCard, type Card, type Hero, type Skill } from './game.ts';

export const items = {
  portrait_mirror: { name: '易容镜', price: 50, category: 'appearance', description: '随机三选一，改变侠客立绘' },
  ...rules.ITEM_CATALOG,
  focus_token: { name: '定向召唤令', price: 120, category: 'summon', description: '任选一项六维偏好，三侠选一' } };
export type Item = keyof typeof items;
export const itemKeys = Object.keys(items) as Item[];
export const slots = rules.MAX_FIGHTERS_PER_USER;
const requirements: Record<string, number> = rules.STAR_EXP_REQUIREMENTS;
export const need = (stars: number) => requirements[stars.toFixed(1)] || 0;
export const levelCost = (level: number) => Math.round(Math.min(200, 50 + (level - 1) * 12.5));
export const bonus = (level: number) => level % 5 ? 8 : 15;
export const breakthroughLevel = 12;
export const packLevels = { trio:1, five:2, ten:3, focus:5, special:10, fate:15 } as const;
export type PackMode = keyof typeof packLevels;
export const packModes = Object.keys(packLevels) as PackMode[];
export const firstFateLevel = packLevels.fate;
export const fateInterval = 10;
export const firstBoss = '1-6';
export const duelLimit = 10;
export const packPrice = 20;
export const supportPacks = 5;
export const supportTasks = { like:'点赞视频', coin:'投币支持', follow:'关注作者' };
export type SupportTask = keyof typeof supportTasks;
export { day };
export const storageKey = 'name-fight:toy:v2';
export const oldStorageKey = 'name-fight:toy:v1';
export const tick = config.energy.recovery_seconds * 1000;
export const maxEnergy = config.energy.maximum;
type ArenaLedger = Pick<Lobby,'uid'|'coins'|'xp'|'fighters'|'awards'>;
export type Save = {
  vault?: Hero[];
  portraitPool?: number;
  arenaLedger?: ArenaLedger;
  cloudSlot?: string; cloudRevision?: string;
  // Links to legacy snapshots created before the server stored the roster id.
  arenaAliases?: Record<string,string>;
  firstJourney?: boolean;
  soloRank?: import('./soloRank.ts').SoloRank;
  offlineReports?: RecordLine[];
  invitation?: string;
  heroes: Hero[]; active: number; team: number[];
  level: number; xp: number; packs: number; coins: number; signed: string;
  supportClaimed?: Partial<Record<SupportTask, true>>;
  days: number; visited: string; trainedToday: boolean; duelsToday: number; fatePacks: number; nextFateLevel: number;
  energy: number; last: number; bag: Record<Item, number>;
  stars: Record<string, number>; chests: string[];
  hand?: string[]; forged?: Hero;
  pending?: { kind?: Edition; focus?: keyof Stats; cards: Card[]; xp: number; bonus: number; selected?: number };
  summonHand?: string[];
  summon?: Card;
  choice?: { slot: number; options: number[]; skill: Skill; heroId?: string; originalId?: string };
};
export type Commit = (fn: (next: Save) => string | void) => void;
export function canOpen(s: Save, kind: PackMode) {
  return s.level >= packLevels[kind] || (kind === 'special' && !!s.stars[firstBoss]);
}

export function tokenLevel(s: Save, id: Item) {
  if (id === 'focus_token' && !canOpen(s,'focus')) return packLevels.focus;
  if (id === 'special_summon_token' && !canOpen(s,'special')) return packLevels.special;
}

export function fresh(): Save {
  return { portraitPool: portraitCount, heroes: [], active: 0, team: [], level: 1, xp: 0, packs: 10, coins: 0, signed: '',
    days: 1, visited: day(), trainedToday: false, duelsToday: 0, fatePacks: 0, nextFateLevel: firstFateLevel,
    energy: maxEnergy, last: Date.now(), stars: {}, chests: [],
    bag: Object.fromEntries(itemKeys.map(k => [k, 0])) as Record<Item, number> };
}

export function readSave(): Save {
  try {
    const data = localStorage.getItem(storageKey);
    return parseSave(data || localStorage.getItem(oldStorageKey) || 'null', !data);
  } catch { return fresh(); }
}

export function parseSave(text: string, legacy = false): Save {
  const old = JSON.parse(text);
  if (!Array.isArray(old?.heroes) || old.heroes.length > slots || !old.heroes.every(validHero)) throw new Error('存档格式错误');
  const base = fresh();
  const save: Save = !legacy ? { ...base, ...old } : { ...base, heroes: old.heroes, active: old.active };
  if (save.trainedToday) save.firstJourney=true;
  if (save.offlineReports) save.offlineReports=Array.isArray(save.offlineReports)
    ? save.offlineReports.filter(r=>r?.offline && r.rules===3 && validCard(r.localHero!) && code(r.localHero!)===r.a && decode(r.b)
      && Number.isInteger(r.seed) && r.seed!>=0 && r.seed!<2**32).slice(0,10) : [];
  save.bag = { ...base.bag, ...save.bag };
  if (!Number.isSafeInteger(save.bag.portrait_mirror) || save.bag.portrait_mirror < 0) save.bag.portrait_mirror = 0;
  if (old.days === undefined) {
    // Older versions only recorded the most recent check-in.
    save.visited = save.signed || day();
    save.bag.focus_token += Math.floor(save.level / packLevels.focus);
    if (save.level >= packLevels.special) save.bag.special_summon_token++;
  }
  if (old.nextFateLevel === undefined) {
    // Upgrade existing clears once. A moved weekly counter means the old Lv.20 gift was paid.
    if (save.stars[firstBoss]) save.bag.special_summon_token++;
    if (old.nextFate > 7) save.nextFateLevel += fateInterval;
  } else if (old.nextFateLevel >= 20 && old.nextFateLevel % fateInterval === 0) {
    // Old saves tracked the next unclaimed milestone (20, 30, ...).
    save.nextFateLevel = old.nextFateLevel - 20 + firstFateLevel;
  }
  // Settle carried XP from the previous curve through the normal reward path.
  save.xp = Math.round(save.xp);
  const cost = levelCost(save.level);
  if (save.level >= 1 && save.xp >= cost && save.xp < 2 * cost) gain(save,0);
  else grantFatePacks(save);
  visit(save);
  if (!save.heroes[save.active]) save.active = 0;
  for (const key of ['hand','summonHand'] as const) {
    const hand = save[key];
    if (hand) save[key] = restoreHand(hand);
  }
  if (save.forged && !validHero(save.forged)) delete save.forged;
  if (legacy) save.team = save.heroes.slice(0,3).map((_, i) => i);
  if (save.pending && (save.pending.cards.length !== editions[save.pending.kind ?? 'trio']?.size || !save.pending.cards.every(validCard))) delete save.pending;
  if (save.summon && !validCard(save.summon)) delete save.summon;
  // V1 predates the ink roster. Pin existing K cards once, before drawing from the expanded pool.
  if (!legacy && old.portraitPool === undefined) {
    for (const card of [...save.heroes, ...(save.pending?.cards ?? []), save.summon, save.forged]) {
      if (card) pinOriginalPortrait(card);
    }
    for (const report of save.offlineReports ?? []) pinOriginalPortrait(report.localHero!);
  }
  // Refund a letter-only pack opened in the old version. No stats were drawn yet.
  if (save.hand && !save.pending) { delete save.hand; save.packs++; }
  if (save.pending && (!save.hand || !save.pending.cards[save.pending.selected!])) delete save.pending.selected;
  if (!save.summon) delete save.summonHand;
  reconcileSkillChoice(save);
  refresh(save);
  return save;
}

export function refresh(s: Save, now = Date.now()) {
  const n = Math.max(0, Math.floor((now - s.last) / tick));
  s.energy = Math.min(maxEnergy, s.energy + n);
  s.last = s.energy === maxEnergy ? now : s.last + n * tick;
}

// Count played dates, not elapsed days. Reopening the same save never duplicates gifts.
export function visit(s: Save, today = day()) {
  if (today > s.visited) {
    s.days++;
    s.visited = today;
    s.duelsToday = 0;
    s.trainedToday = false;
  }
}

function grantFatePacks(s: Save) {
  if (s.level < s.nextFateLevel) return;
  const count = 1 + Math.floor((s.level - s.nextFateLevel) / fateInterval);
  s.fatePacks += count;
  s.nextFateLevel += count * fateInterval;
}

export function gain(s: Save, xp: number) {
  s.xp += xp;
  let packs = 0;
  while (s.xp >= levelCost(s.level)) {
    s.xp -= levelCost(s.level);
    packs += bonus(++s.level);
    if (s.level % packLevels.focus === 0) s.bag.focus_token++;
    if (s.level === packLevels.special) s.bag.special_summon_token++;
  }
  grantFatePacks(s);
  s.packs += packs;
  return packs;
}

export function sign(s: Save) {
  const today = day();
  visit(s, today);
  if (s.signed >= today) return;
  s.signed = today;
  s.coins += rules.SIGNIN_POINTS;
  s.packs += 2;
  return '签到成功 · 50 积分 · 侠客包 ×2';
}

export function claimSupport(s: Save, task: SupportTask) {
  if (!Object.prototype.hasOwnProperty.call(supportTasks,task) || s.supportClaimed?.[task]) return;
  s.supportClaimed = { ...s.supportClaimed, [task]:true };
  s.packs += supportPacks;
  return supportTasks[task]+' · 侠客包 +'+supportPacks;
}

export function openPack(s: Save, kind: PackMode = 'trio', focus: keyof Stats = 'atk') {
  if (!canOpen(s,kind)) return;
  visit(s);
  if (kind === 'special') {
    if (!s.summon && s.bag.special_summon_token > 0) s.summon = draw(5);
    return;
  }
  if (s.pending || s.forged || s.hand) return;
  const { cost } = editions[kind];
  const points = kind === 'five' ? fivePoints : 0;
  if (s.packs < cost || s.coins < points) return;
  if (kind === 'focus') {
    if (!s.bag.focus_token) return;
    s.bag.focus_token--;
  }
  if (kind === 'fate') {
    if (s.fatePacks <= 0) return;
    s.fatePacks--;
  }
  const cards = pack(kind,focus);
  s.packs -= cost;
  s.coins -= points;
  const xp = 5 * Math.max(1,cost);
  s.pending = { kind, ...(kind === 'focus' ? {focus} : {}), cards, xp, bonus: gain(s,xp) };
}

export function beginNaming(s: Save, index: number, special = false) {
  if (special) {
    if (s.summon && s.bag.special_summon_token) s.summonHand ??= deal();
  } else if (s.pending?.cards[index]) {
    s.pending.selected = index;
    s.hand ??= deal();
  }
}

// Compare full names, never the abbreviated nicknames displayed on cards.
export function hasNamesake(heroes: Hero[], candidate: Card, exceptSlot = -1) {
  const name = fullName(candidate);
  return heroes.some((hero,slot) => slot !== exceptSlot && fullName(hero) === name);
}

export function forge(s: Save, parts: string[], profile?: Profile, special = false) {
  const hand = special ? s.summonHand : s.hand;
  const card = special ? s.summon : s.pending?.cards[s.pending.selected!];
  if (!card || !hand || !validTiles(parts,hand)) return '请先选定侠客和名字';
  const hasUserId = parts.includes(ID);
  if (hasUserId && !profile?.nickname.trim()) return '请先读取 B 站昵称';
  const name = compose(parts, profile?.nickname ?? '');
  if (!hasUserId && blocked(name)) return '此名因果过重，请换字重铸';
  if (special && s.forged && fullName(s.forged) === name) return '待入库侠客已用此名，请换个组合';
  if (!special && s.summon?.title?.final_name===name) return '特殊召唤候选已用此名，请换个组合';
  if (s.heroes.some(h => fullName(h) === name) || s.vault?.some(h => fullName(h) === name))
    return '仓库中已有此侠客，请换个组合';
  card.title = { final_name: name, hasUserId, ...(hasUserId ? {nickname: profile!.nickname} : {}) };
  if (special) {
    if (s.heroes.length < slots) recruitSummon(s,s.heroes.length);
    return;
  }
  s.forged = { ...card, fights: 0, wins: 0, exp: 0 };
  delete s.hand;
  delete s.pending;
  if (s.heroes.length < slots) storeForged(s,s.heroes.length);
}

export function storeForged(s: Save, slot: number) {
  if (!s.forged || slot < 0 || slot > s.heroes.length || slot >= slots || s.choice?.slot === slot) return;
  if (hasNamesake(s.heroes,s.forged,slot)) return '同名侠客不能同时出战，请调换同名侠客';
  enlist(s, s.forged, slot);
  delete s.forged;
}

export function recruitSummon(s: Save, slot: number) {
  if (!s.summon?.title || slot < 0 || slot > s.heroes.length || slot >= slots || s.choice?.slot === slot) return;
  if (hasNamesake(s.heroes,s.summon,slot)) return '同名侠客不能同时出战，请调换同名侠客';
  const candidate=consumeSummon(s);
  if (candidate) enlist(s, { ...candidate, fights: 0, wins: 0, exp: 0 }, slot);
}

// Only confirmed recruitment or forfeiture spends the token. Leaving a preview is free.
export function consumeSummon(s: Save) {
  if (!s.summon || !(s.bag.special_summon_token>0)) return;
  const candidate=s.summon;
  s.bag.special_summon_token--;
  delete s.summon;
  delete s.summonHand;
  return candidate;
}

export function identifyRoster(s: Save) {
  for (const h of s.heroes) h.heroId ??= newId();
}
function enlist(s: Save, hero: Hero, slot: number) {
  hero.heroId = newId();
  s.heroes[slot] = hero;
  if (s.team.length < 3 && !s.team.includes(slot)) s.team.push(slot);
  s.active = slot;
}

export function buyPack(s: Save) {
  if (s.coins < packPrice) return;
  s.coins -= packPrice;
  s.packs++;
  return '侠客包 +1 · 现有 ' + s.packs + ' 包';
}

export function buy(s: Save, id: Item) {
  if (tokenLevel(s,id) || s.coins < items[id].price) return;
  s.coins -= items[id].price;
  s.bag[id]++;
  return items[id].name + '已放入背包';
}

// Offers live only in the open dialog. Previewing or cancelling never spends a mirror.
export function mirrorOffer(s: Save, slot: number, roll = Math.random) {
  const hero = s.heroes[slot];
  if (!hero || !s.bag.portrait_mirror) return;
  const current = fighter(hero).portrait;
  const pool = Array.from({ length: portraitCount }, (_, i) => i + 1).filter(id => id !== current);
  const options = Array.from({ length: 3 }, () => pool.splice(Math.floor(roll() * pool.length), 1)[0]);
  return { slot, heroId: hero.heroId, current, options };
}

export function useMirror(s: Save, offer: ReturnType<typeof mirrorOffer>, id: number) {
  if (!offer || !(s.bag.portrait_mirror > 0) || !isPortraitId(id) || !offer.options.includes(id)) return;
  const hero = s.heroes[offer.slot];
  if (!hero || hero.heroId !== offer.heroId || fighter(hero).portrait !== offer.current || id === offer.current) return;
  hero.portraitId = id;
  s.bag.portrait_mirror--;
  return '「' + displayName(hero) + '」易容成功 · 易容镜 −1';
}

function promote(s: Save, h: Hero, rating: number) {
  identifyRoster(s);
  (s.arenaAliases ??= {})[code(h)] = h.heroId!;
  if (h.rating === undefined) h.legacy = true;
  h.rating = rating;
}

export function feed(s: Save, id: 'star_exp_pill_s' | 'star_exp_pill_m', all = false) {
  const h = s.heroes[s.active];
  if (!h || !s.bag[id]) return;
  let stars = fighter(h).stars;
  if (stars >= 5) return '五星后请用破境丹';
  const count = Math.min(s.bag[id], all ? Math.ceil((need(stars) - (h.exp || 0)) / items[id].star_exp) : 1);
  h.exp = (h.exp || 0) + count * items[id].star_exp;
  s.bag[id] -= count;
  const before = stars;
  while (stars < 5 && h.exp >= need(stars)) {
    h.exp -= need(stars);
    stars += .5;
    promote(s, h, stars);
  }
  if (stars === 5) h.exp = 0;
  return stars > before ? '升星成功 · ' + before + ' → ' + stars + ' 星' : '星尘经验 +' + count * items[id].star_exp;
}

export function breakthrough(s: Save) {
  const h = s.heroes[s.active];
  if (!h || fighter(h).stars !== 5 || !s.bag.breakthrough_pill) return;
  if (s.level < breakthroughLevel) return breakthroughLevel + ' 级可使用破境丹';
  s.bag.breakthrough_pill--;
  promote(s, h, 6);
  h.ascended = true;
  return '破境成功 · 六星';
}

export function restore(s: Save) {
  if (!s.bag.energy_pill || s.energy >= maxEnergy) return;
  s.bag.energy_pill--;
  s.energy = Math.min(maxEnergy, s.energy + items.energy_pill.energy_restore);
  return '已服行气丹 · 当前体力 ' + s.energy;
}

function equippedId(hero: Hero, skill: Skill) {
  const f = fighter(hero);
  return { art: f.martialArt, inner: f.neigong, step: f.qinggong }[skill]?.id;
}

// Older offers only stored a slot. Resolve it against the last saved roster,
// never the incoming occupant. Switching slots or training another skill is OK.
export function reconcileSkillChoice(s: Save, prior: Save = s) {
  const offer = s.choice;
  if (!offer) return;
  const previous = prior.heroes[offer.slot];
  if (s === prior && previous && !offer.heroId && !previous.heroId) identifyRoster(s);
  const heroId = offer.heroId ?? previous?.heroId;
  const originalId = offer.originalId ?? (previous && equippedId(previous, offer.skill));
  const slot = s.heroes.findIndex(h => h.heroId === heroId);
  if (!heroId || !originalId || slot < 0 || equippedId(s.heroes[slot], offer.skill) !== originalId) {
    delete s.choice;
    return;
  }
  s.choice = { ...offer, slot, heroId, originalId };
}

export function reroll(s: Save, skill: Skill, choice = false) {
  const hero = s.heroes[s.active];
  const id = choice ? 'martial_token_choice' : skill === 'art' ? 'martial_token_basic' : 'martial_token_type';
  if (!hero || !s.bag[id] || s.choice) return;
  const f = fighter(hero);
  const current = { art: f.martialArt, inner: f.neigong, step: f.qinggong }[skill];
  const pool = catalogs[skill].map((entry, i) => entry.id === current.id ? -1 : i).filter(i => i >= 0);
  const one = () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  s.bag[id]--;
  if (choice) {
    identifyRoster(s);
    s.choice = { slot: s.active, options: [one(), one(), one()], skill, heroId: hero.heroId, originalId: current.id };
    return '请选择一门武学';
  }
  promote(s, hero, f.stars);
  hero[skill] = one();
  return '习得「' + catalogs[skill][hero[skill]!].name + '」';
}

export function chooseSkill(s: Save, index: number) {
  reconcileSkillChoice(s);
  if (!s.choice?.options.includes(index)) return;
  const h = s.heroes[s.choice.slot];
  promote(s, h, fighter(h).stars);
  const skill = s.choice.skill;
  h[skill] = index;
  delete s.choice;
  return '习得「' + catalogs[skill][index].name + '」';
}

export function settleDuel(s: Save, win: boolean, h = s.heroes[s.active]) {
  h.fights++;
  h.wins += Number(win);
  visit(s);
  if (s.duelsToday >= duelLimit) return '今日战书奖励已领满，战绩照常记录';
  s.duelsToday++;
  const coins = rules.BATTLE_POINT_REWARDS[win ? 'accepted_1v1_win' : 'accepted_1v1_loss'];
  s.coins += coins;
  const xp = win ? 15 : 8;
  gain(s, xp);
  return '积分 +' + coins + ' · 阅历 +' + xp;
}

const awardKeys=['packs','focus','special','fate'] as const;
// The arena server returns cumulative totals, including rewards earned while away.
type ArenaStats = ArenaLedger['fighters'][number];
const fighterKey = (f: ArenaStats) => (f.heroId ?? '') + ':' + f.card;
function creditedFighters(ledger?: ArenaLedger) {
  return new Map(ledger?.fighters?.map(f => [fighterKey(f), f]));
}
function creditedHero(s: Save, stats: ArenaStats) {
  const id = stats.heroId || s.arenaAliases?.[stats.card];
  const matches = (h: Hero) => id ? h.heroId === id : code(h) === stats.card;
  return s.heroes.find(matches) ?? s.vault?.find(matches);
}

export function needsCredit(s: Save, totals: ArenaLedger) {
  const prev = s.arenaLedger?.uid === totals.uid ? s.arenaLedger : undefined;
  const credited = creditedFighters(prev);
  return totals.coins > (prev?.coins ?? 0) || totals.xp > (prev?.xp ?? 0)
    || awardKeys.some(k=>(totals.awards?.[k] ?? 0)>(prev?.awards?.[k] ?? 0))
    || totals.fighters.some(f => f.fights > (credited.get(fighterKey(f))?.fights ?? 0) && !!creditedHero(s, f));
}

export function creditArena(s: Save, totals: ArenaLedger) {
  const prev = s.arenaLedger?.uid === totals.uid ? s.arenaLedger : undefined;
  const coins = Math.max(0,totals.coins - (prev?.coins ?? 0));
  const xp = Math.max(0,totals.xp - (prev?.xp ?? 0));
  // Balances belong to the platform. Only advance a fighter's counters when
  // that fighter is available, as an offline guard can be on another save.
  const credited = creditedFighters(prev);
  for (const stats of totals.fighters) {
    const key = fighterKey(stats);
    const before = credited.get(key);
    if (before && stats.fights <= before.fights) continue;
    const hero = creditedHero(s, stats);
    if (!hero) continue;
    hero.fights += Math.max(0,stats.fights - (before?.fights ?? 0));
    hero.wins += Math.max(0,stats.wins - (before?.wins ?? 0));
    credited.set(key, {...stats});
  }
  s.coins += coins;
  gain(s,xp);
  const awards={packs:0,focus:0,special:0,fate:0};
  const delta=awardKeys.map(k=>{
    const received=prev?.awards?.[k] ?? 0;
    awards[k]=Math.max(received,totals.awards?.[k] ?? 0);
    return awards[k]-received;
  });
  s.packs+=delta[0];
  s.bag.focus_token+=delta[1];
  s.bag.special_summon_token+=delta[2];
  s.fatePacks+=delta[3];
  s.arenaLedger = {awards,uid:totals.uid,fighters:[...credited.values()],coins:(prev?.coins ?? 0)+coins,xp:(prev?.xp ?? 0)+xp};
  if (!coins && !xp && !delta.some(Boolean)) return;
  return ['擂台奖励',coins?'积分 +'+coins:'',xp?'阅历 +'+xp:'',
    ...delta.map((n,i)=>n?['侠客包','定向召唤令','特殊召唤令','天命包'][i]+' ×'+n:'')].filter(Boolean).join(' · ');
}
