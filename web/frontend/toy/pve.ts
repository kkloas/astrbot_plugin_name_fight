import config from '../../../configs/pve_chapters.json' with { type: 'json' };
import { catalogs, fighter, fight, type Combatant, type Stats } from './game.ts';
import { firstBoss, gain, items, visit, type Save, type Item } from './progress.ts';

type Reward = { points: number; items: { item_id: string; quantity: number }[] };
type Modifier = { stat_multipliers?: Partial<Stats>; stat_additions?: Partial<Stats> };
type Effect = { player?: Modifier; enemy?: Modifier };
type Stage = {
  id: string; name: string; energy_cost: number; recommended_stars: number;
  kind: keyof typeof config.repeat_rewards; stat_scale: number;
  trait: Effect & { name: string; description: string;
    between_duels?: { side: string; mode: string; ratio: number } };
  enemies: { name: string; stats: Stats; martial_art_id: string; neigong_id: string; qinggong_id: string }[];
  first_clear: Reward;
};
export const dailyTrainingXP = 80;
export const chapters = config.chapters as { id: string; name: string; description: string;
  stages: Stage[]; chests: (Reward & { stars: number })[] }[];
export const stages = chapters.flatMap(c => c.stages);
export const chapterStars = (s: Save, chapter: number) => chapters[chapter].stages.reduce((sum, stage) => sum + (s.stars[stage.id] || 0), 0);
export const unlocked = (s: Save, i: number) => !!stages[i] && (!i || !!s.stars[stages[i-1].id]);
export const nextStage = (s: Save) => stages.findIndex(stage => !s.stars[stage.id]);

// Toy-only reward. Keep the original chapter catalog untouched.
export function firstClearReward(stage: Stage): Reward {
  const reward = stage.first_clear;
  return stage.id === firstBoss ? { ...reward, items: [
    ...reward.items, {item_id:'special_summon_token', quantity:1},
  ] } : reward;
}

export function describe(r: Reward) {
  const parts = r.items.map(i => items[i.item_id as Item].name + ' ×' + i.quantity);
  if (r.points) parts.unshift(r.points + ' 积分');
  return parts.join(' · ');
}
function grant(s: Save, r: Reward) {
  s.coins += r.points;
  for (const item of r.items) s.bag[item.item_id as Item] += item.quantity;
}

export function claim(s: Save, chapter: number, threshold: number) {
  const chest = chapters[chapter].chests.find(c => c.stars === threshold);
  const key = chapter + '-' + threshold;
  if (!chest || s.chests.includes(key) || chapterStars(s, chapter) < threshold) return;
  s.chests.push(key);
  grant(s, chest);
  return '宝箱 · ' + describe(chest);
}

function repeat(kind: Stage['kind'], roll: () => number): Reward {
  const rule = config.repeat_rewards[kind];
  const reward: Reward = { points: rule.points, items: [] };
  if ('drops' in rule) {
    for (const drop of rule.drops) if (roll() < drop.chance) reward.items.push(drop);
  } else {
    let n = roll() * rule.drop_table.reduce((sum, d) => sum + d.weight, 0);
    const drop = rule.drop_table.find(d => (n -= d.weight) < 0);
    if (drop?.item_id) reward.items.push({ item_id: drop.item_id, quantity: drop.quantity });
  }
  return reward;
}

function prepare(input: Combatant, modifier?: Modifier, scale = 1): Combatant {
  const stats = { ...input.stats };
  for (const k of Object.keys(stats) as (keyof Stats)[]) {
    if (k !== 'eva' && k !== 'crt') stats[k] = Math.round(stats[k] * scale);
    stats[k] = Math.max(1, stats[k] * (modifier?.stat_multipliers?.[k] ?? 1) + (modifier?.stat_additions?.[k] ?? 0));
  }
  stats.hp = Math.round(stats.hp);
  return { ...input, stats, currentHp: stats.hp };
}

export const tactics = ['强攻 · 攻击 +12%，防御 −6%', '固守 · 防御 +10%，接力回血 10%'];
export function relay(s: Save, index: number, tactic: number, roll = Math.random) {
  const stage = stages[index];
  const players = s.team.map(slot => {
    const player = prepare({ ...fighter(s.heroes[slot]), card: s.heroes[slot] }, stage.trait.player);
    if (index < 12) return player;
    return prepare(player, { stat_multipliers: tactic ? { def: 1.1 } : { atk: 1.12, def: .94 } });
  });
  const enemies = stage.enemies.map(e => prepare({
    name: e.name, stats: e.stats,
    martialArt: catalogs.art.find(a => a.id === e.martial_art_id)!,
    neigong: catalogs.inner.find(n => n.id === e.neigong_id)!,
    qinggong: catalogs.step.find(q => q.id === e.qinggong_id)!,
  }, stage.trait.enemy, stage.stat_scale));
  const rounds: ReturnType<typeof fight>[] = [];
  let i = 0, j = 0;
  while (players[i] && enemies[j]) {
    const round = fight({ ...players[i] }, { ...enemies[j] }, roll);
    rounds.push(round);
    if (!round.victor) { i++; j++; continue; }
    const win = round.victor === 'a';
    const survivor = win ? players[i] : enemies[j];
    const effect = stage.trait.between_duels;
    let ratio = win && tactic && index >= 12 ? .1 : 0;
    if (effect && effect.side === (win ? 'player' : 'enemy')) ratio += effect.ratio * (effect.mode === 'heal' ? 1 : -1);
    const hp = win ? round.hp.a : round.hp.b;
    survivor.currentHp = Math.max(1, Math.min(survivor.stats.hp, hp + Math.round(survivor.stats.hp * ratio)));
    if (win) j++; else i++;
  }
  return { rounds, stars: players.length - i };
}

// Only the explicit “去历练” shortcut puts this hero first. Keep the other slots in order.
export function leadTeam(s: Save, slot: number) {
  if (s.heroes[slot]) s.team = [slot,...s.team.filter(i=>i!==slot)].slice(0,3);
}

export function challenge(s: Save, index: number, tactic = 0, sweep = false, roll = Math.random) {
  const stage = stages[index];
  if (!unlocked(s, index) || !s.team.length || s.team.length > 3 || new Set(s.team).size !== s.team.length ||
      !s.team.every(i => s.heroes[i]) || s.energy < stage.energy_cost || (sweep && (s.team.length !== 3 || s.stars[stage.id] !== 3))) return;
  const result = sweep ? { rounds: [], stars: 3 } : relay(s, index, tactic, roll);
  s.energy -= stage.energy_cost;
  const first = result.stars > 0 && !s.stars[stage.id];
  visit(s);
  const xp = first ? 60 : result.stars ? 20 : 6;
  let text = '未通关 · 阅历 +' + xp;
  if (result.stars) {
    s.stars[stage.id] = Math.max(result.stars, s.stars[stage.id] || 0);
    const reward = first ? firstClearReward(stage) : repeat(stage.kind, roll);
    grant(s, reward);
    text = (first ? '首通' : sweep ? '扫荡' : '通关') + ' · ' + describe(reward) + ' · 阅历 +' + xp;
  }
  const daily = !s.trainedToday;
  s.firstJourney = true;
  s.trainedToday = true;
  if (daily) text += ' · 今日首练 +' + dailyTrainingXP + ' 阅历';
  gain(s, xp + (daily ? dailyTrainingXP : 0));
  return { ...result, text, title: stage.id + ' ' + stage.name };
}
