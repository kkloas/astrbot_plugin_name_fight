import type { Combatant } from './game.ts';
import type { BattleEvent, ReplayBattle, Side } from '../src/battle/replay';
import { statusLabels } from '../../../web_animation/battle/replay.js';
import rules from './rules.json' with { type: 'json' };

// Offline counterpart of CombatEngine. Both the arena service and the browser run this file.
const parts = rules.BODY_PARTS;
type Part = keyof typeof parts;
type Weights = Partial<Record<string, number>>;
export type MoveEffect = {
  type: string; chance: number; duration?: number; max_stacks?:number; detonate_scale?:number; part_bonus?: Weights;
  atk_multiplier?: number; def_multiplier?: number; spd_multiplier?: number; atk_scale?: number;
};
type ArtRule = {type:string; limit?:number; bonus:number; block?:number; def_multiplier?:number; duration?:number};
type Move = {
  armor_pierce?:number; crit_bonus?:number; spend?:boolean; guard?:boolean; detonate_mark?:boolean; detonate_scale?:number;
  name: string; target_weights?: Weights; target_bias?: Weights; effects?: MoveEffect[];
  damage_multiplier?: number; power_min?: number; power_max?: number;
};
export type Passive = {
  type: string; gauge_boost?:number; limit?: number; chance?: number; trigger_hp_ratio?: number; survive_hp?: number;
  heal_ratio?: number; leech_ratio?: number; reflect_ratio?: number; trigger_parts?: string[];
  defer_ratio?: number; def_bonus_ratio?: number; max_stacks?: number; bonus_per_turn?: number;
  bonus_per_stack?: number; damage_bonus_ratio?: number;
};
type State = { type: string; duration: number; value: number };
type EventData = Omit<BattleEvent, 'type' | 'time'>;
type Result = ReplayBattle & { attacker: Combatant; defender: Combatant; victor: Side | null; hp: Record<Side, number> };

// Match Python round for half-way values.
const round = (n: number) => n % 1 === .5 ? Math.round(n / 2) * 2 : Math.round(n);
const bodyNames: Record<string,string> = rules.TEXT_PART_TO_KEY;
function targetPart(art: {target_bias?: Weights}, move: Move, roll: number) {
  const weights = move.target_weights ?? Object.fromEntries(Object.entries(parts).map(([key, p]) =>
    [key, p.weight * (art.target_bias?.[key] ?? 1) * (move.target_bias?.[key] ?? 1)]));
  const entries = Object.entries(weights);
  let cursor = roll * entries.reduce((sum, [, n]) => sum + (n ?? 0), 0);
  const label = (entries.find(([, n]) => (cursor -= n ?? 0) < 0) ?? entries[entries.length-1])[0];
  const key = (bodyNames[label] ?? (label in parts ? label : 'chest')) as Part;
  return { bodyPartKey:key, bodyPart:label in parts ? parts[key].label : label };
}

function actor(f: Combatant, side: Side) {
  const qi: Passive | undefined = f.qinggong.special_effect_data;
  const passives: Passive[] = f.neigong.passives;
  const states = new Map<string,State>();
  const value = (type:string, fallback=0) => states.get(type)?.value ?? fallback;
  return {
    f, side, qi, rule:(f.martialArt as {mechanic?:ArtRule}).mechanic, passives, states, used:new Map<string,number>(), ready:true, ag:0, priority:false,
    hp:Math.max(0, Math.min(f.stats.hp, f.currentHp ?? f.stats.hp)), max:f.stats.hp,
    set(type:string, duration:number, value=0) { states.set(type,{type,duration,value}); },
    atk:()=>f.stats.atk * value('weakened',1) * (1+value('stacking_offense')),
    def:()=>f.stats.def * value('armor_broken',1) * (1+value('crisis_defense')) * (1+value('stacking_defense')),
    spd:()=>Math.max(1,f.stats.spd * value('slowed',1) * (1+value('action_spd_stack'))),
    value,
  };
}
type Actor = ReturnType<typeof actor>;
function consume(a: Actor, p: Passive, limit=p.limit ?? 1) {
  const n = a.used.get(p.type) ?? 0;
  if (n >= limit) return 0;
  a.used.set(p.type,n+1);
  return n+1;
}
function source(a: Actor, category: 'neigong'|'qinggong'|'martial_art' = 'neigong') {
  const { id, name } = category === 'martial_art' ? a.f.martialArt : a.f[category];
  return {category,id,name};
}

export function fight(attacker: Combatant, defender: Combatant, roll = Math.random, leftFirst=true, mirror=false, randomInitiative=true): Result {
  const a = actor(attacker,'a'), b = actor(defender,'b');
  const sides = leftFirst ? [a,b] : [b,a];
  const events: BattleEvent[] = [];
  const gauge = () => ({a:a.ag,b:b.ag});
  const speeds = () => ({a:a.spd(),b:b.spd()});
  const snapshot = (x:Actor) => Array.from(x.states.values(),({type,duration})=>({type,duration}));
  let action = 0, time = 0;
  function emit(x: Actor, type: string, data: EventData = {}) {
    time = Math.max(time,(events[events.length-1]?.time ?? -40)+40);
    events.push({type,action,time,actor:x.side,...data});
  }
  function heal(x:Actor, amount:number, cause:string, from?:Actor) {
    amount = Math.min(x.max-x.hp,amount);
    if (amount<=0) return;
    const hpBefore = x.hp;
    x.hp += amount;
    const label = cause==='fatal_block' ? '护心免死 · 保留 '+x.hp+' 点气血' :
      (cause==='vampirism'?'吸血':cause==='burst_heal'?'回春':'调息')+' +'+amount;
    emit(x,'heal',{cause,amount,target:x.side,fromSide:from?.side,hpBefore,hpAfter:x.hp,maxHp:x.max,
      sourceSkill:source(x),logs:[x.f.name+' · '+x.f.neigong.name+' '+label]});
  }
  function hurt(x:Actor, amount:number, cause:string, from?:Actor, detail:EventData={}) {
    const hpBefore=x.hp;
    x.hp=Math.max(0,x.hp-amount);
    const label = cause==='bleeding'?'流血':cause==='deferred_damage'?'暗劲':from?.f.neigong.name+'反震';
    emit(from??x,'damage',{cause,amount,target:x.side,fromSide:from?.side,hpBefore,hpAfter:x.hp,maxHp:x.max,
      sourceSkill:cause==='strike'||cause==='bleeding'?undefined:source(from??x),
      logs:[x.f.name+' · '+label+' −'+amount],...detail});
    // The same one-use guard applies to strikes, reflected damage and turn-start damage.
    if (!x.hp) for (const p of x.passives) {
      if (p.type==='fatal_block' && consume(x,p)) {
        heal(x,p.survive_hp ?? 1,p.type);
        break;
      }
    }
  }
  function footwork(x:Actor, text:string, fields:EventData) {
    emit(x,'passive_trigger',{target:x.side,effect:x.qi!.type,sourceSkill:source(x,'qinggong'),
      logs:[x.f.name+' · '+x.f.qinggong.name+' '+text],...fields});
  }
  function defense(x:Actor, p:Passive, bonus:number, stacks?:number) {
    x.set(p.type,9999,bonus);
    emit(x,'status_apply',{target:x.side,status:p.type,duration:9999,stacks,sourceSkill:source(x),
      logs:[x.f.name+' · '+x.f.neigong.name+(p.type==='stacking_offense'?' 攻击 +':' 防御 +')+Number((bonus*100).toFixed(2))+'%']});
  }
  function thresholds(x:Actor) {
    const ratio=x.hp/x.max;
    for (const p of x.passives) {
      if (!p.trigger_hp_ratio || ratio>p.trigger_hp_ratio || !consume(x,p)) continue;
      if (p.type==='burst_heal') heal(x,Math.max(1,Math.floor(x.max*p.heal_ratio!)),p.type);
      if (p.type==='crisis_defense') defense(x,p,p.def_bonus_ratio!);
    }
    const q=x.qi;
    if (q?.type==='low_hp_extra_action' && ratio<=q.trigger_hp_ratio! && consume(x,q)) {
      x.ag+=100;
      x.priority=true;
      footwork(x,'额外出手',{gaugeValue:x.ag});
    }
  }
  function startTurn(x:Actor) {
    const stun=x.states.get('stunned');
    if (stun) {
      stun.duration--;
      emit(x,'turn_skip',{reason:'stunned',logs:[x.f.name+' 眩晕，错失出手机会']});
      return false;
    }
    for (const s of x.states.values()) {
      if (s.type==='bleeding') {
        hurt(x,Math.max(1,round(s.value-x.def()*.25)),s.type);
      } else if (s.type==='deferred_damage') {
        const amount=Math.ceil(s.value/s.duration);
        s.value-=amount;
        hurt(x,amount,s.type);
      } else continue;
      s.duration--;
      if (!x.hp) {
        emit(x,'turn_skip',{reason:'fallen'});
        return false;
      }
    }
    for (const p of x.passives) {
      if (p.type==='stacking_defense'||p.type==='stacking_offense') {
        const stacks=consume(x,p,p.max_stacks);
        if (stacks) defense(x,p,p.bonus_per_turn!*stacks,stacks);
      }
      if (p.type==='regeneration' && roll()<=(p.chance??1)) heal(x,Math.max(1,Math.floor(x.max*p.heal_ratio!)),p.type);
    }
    return true;
  }
  function artState(x:Actor,status:string,stacks:number) {
    if (x.value(status)===stacks) return;
    if (stacks) x.set(status,9999,stacks);
    else x.states.delete(status);
    emit(x,'status_apply',{target:x.side,status,stacks,duration:stacks?9999:0,
      sourceSkill:source(x,'martial_art'),logs:[x.f.name+' · '+statusLabels[status]+(stacks?' '+stacks+' 层':'释放')]});
  }
  function gainWine(x:Actor) {
    if (x.hp&&x.rule?.type==='wine') artState(x,'wine',Math.min(x.rule.limit!,x.value('wine')+1));
  }
  function detonate(x:Actor,y:Actor,stacks:number,scale:number) {
    y.states.delete('wheel_mark');
    const damage=Math.max(1,round(x.atk()*scale*stacks));
    hurt(y,damage,'mark_detonate',x,{stacks,sourceSkill:source(x,'martial_art'),
      logs:[y.f.name+' · 梵轮印引爆 −'+damage]});
  }
  function attack(x:Actor,y:Actor) {
    if (!x.ready) {
      x.ready=true;
      emit(x,'turn_skip',{reason:'disarmed',logs:[x.f.name+' 被缴械，本回合重整架势']});
      return;
    }
    const art=x.f.martialArt;
    const moveIndex=Math.floor(roll()*art.moves.length);
    const move:Move=art.moves[moveIndex];
    time=action*1900+550;
    emit(x,'attack',{target:y.side,move:move.name,moveIndex,martialArtId:art.id,weaponType:art.type,
      logs:[x.f.name+' · '+move.name]});
    time=action*1900+950;
    if (roll()*100 < (y.states.has('stunned') ? 0 : y.f.stats.eva)) {
      emit(x,'dodge',{target:y.side,sourceSkill:source(y,'qinggong'),logs:[y.f.name+' · '+y.f.qinggong.name+' 闪避']});
      if (y.qi?.type==='dodge_damage_boost') {
        y.set('next_attack_bonus',9999,y.value('next_attack_bonus')+y.qi.damage_bonus_ratio!);
        footwork(y,'蓄势',{status:'next_attack_bonus',speedAfter:y.spd()});
      }
      if (y.qi?.type==='dodge_gauge_boost') {
        y.ag+=Math.min(y.qi.gauge_boost!,Math.max(0,100-y.ag));
        footwork(y,'金羽抢先',{gaugeValue:y.ag,speedAfter:y.spd()});
      }
      gainWine(y);
      return;
    }
    const hit=targetPart(art,move,roll());
    const key=hit.bodyPartKey;
    let bonus=x.value('next_attack_bonus');
    const rule=x.rule;
    const smash=rule?.type==='momentum'&&x.value('momentum')>=rule.limit!;
    if (rule?.type==='wine'&&move.spend) {
      bonus+=x.value('wine')*rule.bonus;
      artState(x,'wine',0);
    }
    if (rule?.type==='canopy'&&x.value('riposte')) {
      bonus+=rule.bonus;
      artState(x,'riposte',0);
    }
    if (rule?.type==='momentum') {
      if (smash) bonus+=rule.bonus;
      artState(x,'momentum',smash?0:x.value('momentum')+1);
    }
    const variance=.92+roll()*.16;
    const power=move.damage_multiplier ?? move.power_min!+roll()*(move.power_max!-move.power_min!);
    const guard=(y.f.neigong.part_guard as Weights)[key] ?? 1;
    const raw=x.atk()*power*variance*parts[key].damage_multiplier*(1+bonus)-y.def()*(1-(move.armor_pierce??0))*.5;
    x.states.delete('next_attack_bonus');
    const crit=roll()*100<x.f.stats.crt+(move.crit_bonus??0);
    let amount=Math.max(1,Math.floor(x.atk()*.1),round(raw*guard))*(crit?2:1);
    if (guard!==1) emit(y,'guard',{target:y.side,multiplier:guard,bodyPartKey:key,sourceSkill:source(y)});
    if (y.value('canopy')) {
      amount=Math.max(1,round(amount*(1-y.rule!.block!)));
      artState(y,'canopy',0);
      artState(y,'riposte',1);
    }
    for (const p of y.passives) if (p.type==='damage_defer') {
      const deferred=round(amount*p.defer_ratio!);
      if (!deferred) continue;
      amount=Math.max(1,amount-deferred);
      y.set('deferred_damage',2,y.value('deferred_damage')+deferred);
      emit(y,'status_apply',{target:y.side,status:'deferred_damage',effect:p.type,duration:2,
        amount:deferred,sourceSkill:source(y),logs:[y.f.name+' · '+y.f.neigong.name+' 延后承受 '+deferred+' 点伤害']});
    }
    hurt(y,amount,'strike',x,{...hit,crit,logs:[x.f.name+' · '+move.name+' 命中'+hit.bodyPart+(crit?' 暴击':'')+' −'+amount]});
    for (const p of x.passives) if (p.type==='vampirism') heal(x,Math.floor(amount*p.leech_ratio!),p.type,y);
    for (const p of y.passives) {
      if (p.type==='thorns' || (p.type==='part_counter' && p.trigger_parts!.includes(key))) {
        hurt(x,Math.max(1,Math.floor(amount*p.reflect_ratio!)),p.type,y);
      }
    }
    thresholds(y);
    thresholds(x);
    gainWine(y);
    if (x.hp&&move.guard) artState(x,'canopy',1);
    if (!y.hp) return;
    if (smash) {
      y.set('armor_broken',rule.duration!,rule.def_multiplier);
      emit(x,'status_apply',{target:y.side,status:'armor_broken',duration:rule.duration,speedAfter:y.spd(),
        sourceSkill:source(x,'martial_art'),logs:[y.f.name+' · 重锤破甲']});
    }
    for (const e of move.effects ?? []) {
      if (roll()>e.chance+(e.part_bonus?.[key]??0)) continue;
      if (e.type==='wheel_mark') {
        const stacks=y.value(e.type)+1;
        if (stacks>=e.max_stacks!) detonate(x,y,stacks,e.detonate_scale!);
        else {
          y.set(e.type,9999,stacks);
          emit(x,'status_apply',{target:y.side,status:e.type,stacks,duration:9999,
            sourceSkill:source(x,'martial_art'),logs:[y.f.name+' · 梵轮印 '+stacks+' 层']});
        }
        continue;
      }
      if (e.type==='disarmed') y.ready=false;
      const value=e.type==='bleeding'?x.atk()*e.atk_scale!:e.atk_multiplier??e.def_multiplier??e.spd_multiplier;
      y.set(e.type,e.duration??1,value);
      emit(x,'status_apply',{target:y.side,status:e.type,duration:e.duration,speedAfter:y.spd(),
        sourceSkill:source(x,'martial_art'),logs:[move.name+' · '+y.f.name+' '+statusLabels[e.type]]});
    }
    if (move.detonate_mark&&y.hp&&y.value('wheel_mark')) detonate(x,y,y.value('wheel_mark'),move.detonate_scale!);
  }

  emit(a,'battle_start');
  for (const x of sides) if (x.qi?.type==='battle_start_first_strike') {
    x.ag=100;
    footwork(x,'抢得先机',{gaugeValue:x.ag});
  }
  let ticks=0;
  while (!mirror && a.hp && b.hp && ticks<100 && action<50) {
    const gaugeFrom=gauge(), before=ticks;
    do {
      ticks++;
      for (const x of sides) x.ag+=x.spd();
    } while (a.ag<100 && b.ag<100 && ticks<100);
    const ready=sides.filter(x=>x.ag>=100);
    if (!ready.length) break;
    emit(a,'gauge_charge',{gaugeFrom,gauge:gauge(),speeds:speeds(),ticksAdvanced:ticks-before,endTime:(action+1)*1900-100});
    // Like engine.py, take one roll per ready actor, after priority and gauge.
    // Never roll inside a comparator (sort calls differ between engines).
    const ties = new Map(ready.map(x=>[x, randomInitiative ? roll() : 0]));
    ready.sort((x,y)=>Number(y.priority)-Number(x.priority)||y.ag-x.ag||ties.get(y)!-ties.get(x)!);
    for (const x of ready) {
      const y=x===a?b:a;
      const gaugeBefore=gauge();
      x.ag-=100;
      x.priority=false;
      time=++action*1900;
      emit(x,'turn_start',{target:y.side,gaugeBefore,gauge:gauge(),speeds:speeds()});
      if (startTurn(x)) {
        attack(x,y);
        const q=x.qi;
        if (q?.type==='action_spd_stack') {
          const stacks=consume(x,q,q.max_stacks);
          if (stacks) {
            x.set(q.type,9999,q.bonus_per_stack!*stacks);
            footwork(x,'提速 '+stacks+' 层',{status:q.type,speedAfter:x.spd()});
          }
        }
      }
      for (const s of x.states.values()) {
        if (['weakened','slowed','disarmed','armor_broken'].includes(s.type)) s.duration--;
        if (s.duration<=0) x.states.delete(s.type);
      }
      time=action*1900+1600;
      emit(x,'turn_end',{states:{a:snapshot(a),b:snapshot(b)},weaponsReady:{a:a.ready,b:b.ready},gauge:gauge(),speeds:speeds()});
      if (!a.hp || !b.hp || action>=50) break;
    }
  }
  const diff=a.hp/a.max-b.hp/b.max;
  const judged=!!(a.hp && b.hp);
  const winner=mirror || !diff || (judged && Math.abs(diff)<.01) ? null : diff>0?a:b;
  time=(action+1)*1900;
  const remaining = winner ? winner.hp/winner.max : 0;
  const victoryKind = !winner?'draw':judged?'judged':action<=5?'quick':remaining>=.55?'dominant':remaining<=.2?'clutch':'standard';
  emit(winner??a,'victory_start',{victoryKind,victoryVariant:action%3});
  time+=1800;
  emit(winner??a,'battle_end',{final:{a:{hp:a.hp,maxHp:a.max},b:{hp:b.hp,maxHp:b.max}}});
  return {attacker,defender,hp:{a:a.hp,b:b.hp},events,winner:winner?.f.name??null,victor:winner?.side??null};
}
