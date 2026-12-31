import { fighter, type Card, type Skill, type Stats } from './game.ts';
import { recordedStats } from './oldFriends.ts';
import type { MoveEffect, Passive } from './combat.ts';
import rules from './rules.json' with { type: 'json' };

export const names = {art:'武学',inner:'内功',step:'轻功'};
export const schools = ['art','inner','step'] as const;
const labels = {hp:'气血',atk:'攻击',def:'防御',spd:'速度',crt:'暴击',eva:'闪避'};
const num = (v:number)=>Number(v.toFixed(2));
const asPercent = (v:number)=>num(v*100)+'%';

const part = (key:string) => rules.BODY_PARTS[key as keyof typeof rules.BODY_PARTS].label;
function passive(p:Passive) {
  switch (p.type) {
    case 'fatal_block': return '每场对决可免死 '+p.limit+' 次。受到致命伤时保留 '+(p.survive_hp??1)+' 点气血，流血和反震也能触发。';
    case 'thorns': return '每次受击时，向对手反震所受伤害的 '+asPercent(p.reflect_ratio!)+'。';
    case 'part_counter': return '命中'+p.trigger_parts!.map(part).join('或')+'时，向对手反震所受伤害的 '+asPercent(p.reflect_ratio!)+'。';
    case 'regeneration': return '每次行动前回复气血上限的 '+asPercent(p.heal_ratio!)+'，眩晕时暂停。';
    case 'vampirism': return '命中对手后，将本次直接伤害的 '+asPercent(p.leech_ratio!)+' 转为自身气血。';
    case 'crisis_defense': return '交手后气血降至 '+asPercent(p.trigger_hp_ratio!)+' 或以下，防御提高 '+asPercent(p.def_bonus_ratio!)+'，持续至本场结束。';
    case 'burst_heal': return '交手后气血降至 '+asPercent(p.trigger_hp_ratio!)+' 或以下，回复气血上限的 '+asPercent(p.heal_ratio!)+'，每场限 '+p.limit+' 次。';
    case 'damage_defer': return '将直接伤害的 '+asPercent(p.defer_ratio!)+' 延至接下来两次行动前结算。再次受击，剩余暗劲合并分摊。';
    case 'stacking_offense': return '每次行动前攻击提高 '+asPercent(p.bonus_per_turn!)+'，最多叠加 '+p.max_stacks+' 层。';
    case 'dodge_gauge_boost': return '成功闪避时推进行动条 '+p.gauge_boost+' 点，最多补至 100。';
    case 'stacking_defense': return '每次行动前防御提高 '+asPercent(p.bonus_per_turn!)+'，最多叠加 '+p.max_stacks+' 层。';
    case 'battle_start_first_strike': return '开场获得 100 点行动值，抢占先机。';
    case 'low_hp_extra_action': return '交手后气血降至 '+asPercent(p.trigger_hp_ratio!)+' 或以下，额外获得一次行动机会，每场限 '+p.limit+' 次。';
    case 'action_spd_stack': return '每次行动后速度提高 '+asPercent(p.bonus_per_stack!)+'，最多叠加 '+p.max_stacks+' 层。';
    case 'dodge_damage_boost': return '每次闪避为下一次命中蓄势，招式威力提高 '+asPercent(p.damage_bonus_ratio!)+'。连续闪避可叠加。';
    default: throw Error('未知功法效果 '+p.type);
  }
}
function moveEffect(e:MoveEffect) {
  const rounds=e.duration+' 回合';
  let effect:string;
  switch (e.type) {
    case 'wheel_mark': effect='施加梵轮印，满 '+e.max_stacks+' 层引爆，每层造成攻击的 '+asPercent(e.detonate_scale!)+' 真伤'; break;
    case 'stunned': effect='眩晕 '+rounds+'，无法行动或闪避'; break;
    case 'disarmed': effect='缴械，下次行动重整架势'; break;
    case 'slowed': effect='迟缓 '+rounds+'，速度降低 '+asPercent(1-e.spd_multiplier!); break;
    case 'weakened': effect='虚弱 '+rounds+'，攻击降低 '+asPercent(1-e.atk_multiplier!); break;
    case 'armor_broken': effect='破甲 '+rounds+'，防御降低 '+asPercent(1-e.def_multiplier!); break;
    case 'bleeding': effect='流血 '+rounds+'，每次行动前按攻击的 '+asPercent(e.atk_scale!)+' 扣除防御的 25% 结算'; break;
    default: throw Error('未知招式效果 '+e.type);
  }
  const extra = Object.entries(e.part_bonus ?? {}).map(([key,v])=>part(key)+' '+asPercent(e.chance+v!));
  return asPercent(e.chance)+' 概率'+effect+(extra.length?'（命中'+extra.join('、')+'）':'');
}

export function manual(card:Card, school:Skill, previous?:Card) {
  const f = fighter(card);
  const skill = {art:f.martialArt,inner:f.neigong,step:f.qinggong}[school];
  // Historical records have final stats only, without unequipped rolls.
  const before = previous ? fighter(previous).stats : recordedStats(card) ? undefined : fighter(card,school).stats;
  const changes: {label:string; effect:string; from:string; to:string; delta:number}[] = [];
  function add(key:keyof Stats, factor:number, points=false) {
    const suffix = key==='eva' || key==='crt' ? '%' : '';
    const diff = num(points ? factor : (factor-1)*100);
    if (!diff && (!before || before[key]===f.stats[key])) return;
    changes.push({label:labels[key],effect:(diff>0?'+':'')+diff+(points?' 个百分点':'%'),
      from:before?before[key]+suffix:'—',to:f.stats[key]+suffix,delta:before?num(f.stats[key]-before[key]):0});
  }
  if (school==='art') {
    const m = f.martialArt.stat_modifiers;
    add('atk',m.atk); add('spd',m.spd); add('crt',m.crt??1); add('eva',m.eva??1);
  } else if (school==='inner') {
    add('hp',f.neigong.hp_multiplier); add('def',f.neigong.def_multiplier);
  } else {
    add('spd',f.qinggong.spd_multiplier); add('eva',f.qinggong.eva_bonus,true);
  }
  const moves = school==='art' ? f.martialArt.moves.map(m=>({
    name:m.name,effects:[
      ...('effects' in m ? m.effects.map(moveEffect) : []),
      ...('armor_pierce' in m ? ['无视 '+asPercent(m.armor_pierce!)+' 防御']:[]),
      ...('crit_bonus' in m ? ['暴击率提高 '+m.crit_bonus+' 点']:[]),
      ...('guard' in m ? ['命中获得伞势']:[]),
      ...('spend' in m ? ['命中消耗醉意']:[]),
      ...('detonate_mark' in m ? ['引爆全部梵轮印']:[]),
    ],power:'damage_multiplier' in m ? asPercent(m.damage_multiplier)
      : asPercent(m.power_min)+'–'+asPercent(m.power_max)
  })) : [];
  const effects = school==='art' && ('mechanic' in f.martialArt||f.martialArt.id==='wheel_wulun')
    ? [f.martialArt.combat_summary] : school==='inner' ? f.neigong.passives.map(passive)
    : school==='step' && f.qinggong.special_effect_data ? [passive(f.qinggong.special_effect_data)] : [];
  const guards = school==='inner' ? Object.entries(f.neigong.part_guard).filter(([,v])=>v!==1)
    .map(([key,v])=>({name:part(key),weak:v!>1,change:(v!>1?'+':'−')+asPercent(Math.abs(v!-1))})) : [];
  return {name:skill.name,description:skill.description,changes,moves,effects,guards};
}
