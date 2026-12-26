import type { SceneFrames } from '../../../web_animation/battle/InkStage';
import type { BattleEvent, ReplayBattle, Side } from '../src/battle/replay';

const clamp=(n:number)=>Math.max(0,Math.min(n,1));
const smooth=(n:number)=>clamp(n)**2*(3-2*clamp(n));
const fighter=(match:ReplayBattle,side:Side)=>side==='a'?match.attacker:match.defender;
// On the 600-unit phone stage the opening gap grows from 318 to 414.
export const extraDistance=96;

// Reuse the recorded grading. Sides are assigned by the match, not the viewer.
const results = {
  quick: ['秒杀','速败'], dominant: ['完胜','惨败'], standard: ['获胜','落败'],
  clutch: ['险胜','惜败'], judged: ['略胜','憾负'],
} as const;

export function battleTitle(match: { victor: Side | null; events: BattleEvent[] }, side: Side = 'a', stars?: number) {
  const end = match.events.find(e=>e.type==='victory_start');
  // A v1 draw has only battle_end after its 1500 ms closing pose.
  const at = end?.time ?? Math.max(0, match.events[match.events.length-1].time - 1500);
  if (!match.victor) {
    // Both fighters can fall and still leave a reserve on the player's team.
    if (stars !== undefined) return {at, word:stars ? '通关':'惜败'};
    return {at, word:'平局'};
  }
  const kind = end?.victoryKind;
  const won = match.victor === side;
  const pair = results[kind && kind!=='draw' ? kind : 'standard'];
  return {at, word:pair[won ? 0 : 1]};
}

export function lifeTrail(match:ReplayBattle,side:Side,time:number,hp:number) {
  const last=match.events.find(e=>e.target===side && e.type==='damage' && e.time<=time && time-e.time<590);
  if(!last) return hp;
  const before=last.hpBefore ?? (last.hpAfter??0)+(last.amount??0);
  return hp+Math.max(0,Math.min(before,fighter(match,side).stats.hp)-hp)*(1-smooth((time-last.time-115)/475));
}

// Knockouts must survive end-of-turn passives. A single hpAfter=0 can be a life save.
export function finishingBlow(match:ReplayBattle) {
  for (let i=match.events.length-1;i>=0;i--) {
    const e=match.events[i];
    if(e.hpAfter===undefined || !e.target) continue;
    if(e.type==='damage' && !e.hpAfter && !match.events.slice(i+1).some(next=>
      next.target===e.target && (next.hpAfter??0)>0)) return e;
  }
}
function technique(match:ReplayBattle,hit:BattleEvent) {
  if(hit.cause==='strike') return match.events.find(e=>e.action===hit.action&&e.type==='attack')?.move;
  if(hit.cause==='mark_detonate') return '梵轮引爆';
  if(hit.cause==='bleeding') return '流血';
  if(hit.cause==='deferred_damage') return '暗劲发作';
  if(hit.cause==='thorns'||hit.cause==='part_counter') return (hit.sourceSkill?.name||'护体')+'反震';
  return hit.sourceSkill?.name;
}
export function recap(match:ReplayBattle) {
  const blow=finishingBlow(match);
  const label=!match.winner ? blow?'同归于尽':'平分秋色'
    : blow ? technique(match,blow) || '决胜一击' : '气血占优';
  const lastTurn=match.events.filter(e=>e.type==='turn_start').pop();
  const start=match.events.find(e=>e.type==='turn_start' && e.action===blow?.action)??lastTurn;
  const at=start ? Math.max(0,start.time-(blow?.cause==='strike'?250:1400)):0;
  return { at,label,action:blow?.action??lastTurn?.action };
}

export function direction(match:ReplayBattle,time:number,turn?:BattleEvent) {
  const victory=match.events.find(e=>e.type==='victory_start'&&e.time<=time);
  if(victory) {
    return { title:match.winner?match.winner+' · 胜':recap(match).label,side:match.winner?victory.actor:undefined,
      zoom:0,finish:true };
  }
  const attack=turn&&match.events.find(e=>e.type==='attack'&&e.action===turn.action);
  const hit=attack&&match.events.find(e=>e.action===turn.action&&e.type==='damage'&&e.cause==='strike');
  const saved=match.events.find(e=>e.type==='heal' && e.cause==='fatal_block' && e.action===turn?.action &&
    time>=e.time && time-e.time<830 && !(attack && e.time<attack.time && time>=attack.time));
  if(saved && !match.events.some(e=>e.target===saved.target && e.time>saved.time && e.time<=time && e.hpAfter===0)) {
    const t=time-saved.time;
    return {title:'神照护心',side:saved.target,drain:1-smooth((t-90)/165),
      zoom:.06*smooth(t/125)*(1-smooth((t-160)/660)),finish:false};
  }
  const age=hit?time-hit.time:0;
  const charged=attack?.move?.startsWith('绝技')||attack?.move?.startsWith('绝招');
  const end=hit?.hpAfter===0&&hit===finishingBlow(match);
  const strength=end ? .11 : hit?.hpAfter===0 ? 0 : charged ? .085 : hit?.crit ? .07 : (hit?.amount??0)/Math.max(1,hit?.maxHp??1)>=.22 ? .06 : 0;
  const zoom=hit?strength*smooth((age+355)/400)*(1-smooth((age-110)/570)):0;
  const show=attack&&time>=attack.time-280&&time-attack.time<1250;
  const skip=turn&&match.events.find(e=>e.type==='turn_skip'&&e.action===turn.action&&e.time<=time);
  const title=skip ? (skip.reason==='disarmed'?'重整架势':skip.reason==='fallen'?'力竭':'眩晕') :
    show ? attack.move?.replace(/^绝[技招]·/,'') : turn?'':'起势';
  return {title,side:turn?.actor,zoom,finish:false};
}

// Keep both silhouettes inside the paper, even during knockback or a fall.
// All calculations use rig space, independent of device width and pixel ratio.
export function framing(frames:SceneFrames,width:number,zoom:number,focus:number) {
  let left=width,right=0,top=324;
  for(const side of ['a','b'] as const) {
    const {pose,x,lift}=frames[side];
    const dir=(side==='a'?1:-1)*(pose.facing||1);
    const [hx,hy]=pose.points[2];
    const spin=pose.roll??0;
    const cos=Math.cos(spin),sin=Math.sin(spin),c=Math.cos(pose.lean),s=Math.sin(pose.lean);
    for(const [u,v] of pose.points) {
      const dx=(u-hx)*cos-(v-hy)*sin+hx,dy=(u-hx)*sin+(v-hy)*cos+hy;
      const px=x+dir*(dx*c-dy*s);
      left=Math.min(left,px-31);right=Math.max(right,px+31);
      top=Math.min(top,324+lift+dx*s+dy*c-20);
    }
  }
  const scale=Math.min(.92+zoom,width/Math.max(1,right-left),267/Math.max(1,324-top));
  // Follow the approach part way, leaving room beyond the target for the
  // impact. Track the striker, so a recoil cannot jerk the camera back.
  const fromLeft=focus>.5;
  const advance=fromLeft?frames.a.x:width-frames.b.x;
  const step=Math.max(0,advance-(width*.235-extraDistance/2));
  const follow=focus===.5?0:(fromLeft?1:-1)*width*.17*Math.tanh(step/(width*.34))*scale;
  const ideal=(1-scale)*width/2-zoom*width*(focus-.5)-follow;
  return {scale, offset:Math.max(-left*scale,Math.min(ideal,width-right*scale))};
}
