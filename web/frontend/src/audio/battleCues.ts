import { schoolIndex, schoolSounds } from '../../../../web_animation/battle/threeSchools/timeline.js';
import { arsenalIndex, moves, needleCounts, needleTiming, rand } from '../../../../web_animation/battle/arsenalScores.js';
import type { BattleEvent, ReplayBattle } from '../battle/replay';
import { impactFor } from '../../../../web_animation/battle/choreography.js';
import { techniqueFor } from '../../../../web_animation/battle/martialVisuals.js';
import type { Cue } from './player';

// Last column is the lead time from the start of the swing to contact, in ms.
const weapons: Record<string,[Cue,Cue,number]> = {
  fist_zuixian:['wine','punch',310], umbrella_yanyu:['parasol','snap',255],
  hammer_duanyue:['chain','stone',480], wheel_wulun:['wheel','cut',395],
  claw_jiuyin:['claw','punch',150], flute_yuxiao:['flute','pierce',120],
  unarmed:['swing','punch',165], palm:['sweep','palm',210], leg:['sweep','kick',235],
  sword:['slash','cut',195], blade:['saber','chop',255], staff:['staff','pole',215],
  short_weapon:['dart','pierce',140], hidden_weapon:['whistle','pierce',260],
  flexible_weapon:['whip','lash',245], musical_instrument:['zither','wave',380],
};

export type StrikeSound = { time:number; id:Cue; volume:number; rate:number; accent:boolean; arsenal?:boolean; fade?:number; trim?:number };

// Match the renderer's turn clock. Only the approach is stretched. Once a
// projectile reaches the target, its sparks and ring decay in real replay ms.
function scoreWeapon(sounds:StrikeSound[], i:number, turn:number, outcome:BattleEvent) {
  const contact=outcome.time;
  const hit=outcome.type==='damage' && (outcome.amount??0)>0;
  const add=(at:number,id:Cue,volume:number,rate=1,fade=0)=>{
    const time=at<950 ? turn+(contact-turn)*at/950 : contact+at-950;
    sounds.push({time:Math.max(0,time),id,volume:volume*.8,rate,accent:false,arsenal:true,fade});
  };
  if (i<8) {
    add(moves[i].release-28,'wheel',.52,1.03+i*.024);
    if(i>5) add(690,'wheel',.26,1.53);
    if(hit) add(950,i===7||i===4?'seal':'cut',.84,.97);
    if(i<6) add(moves[i].catchTime-12,'pluck',.29,.78);
  } else if (i<16) {
    const k=i-8, count=needleCounts[k], group=[3,2,1,1,2,3,4,6][k];
    const air=[.75,.77,.96,.93,.78,.78,.76,.81][k];
    const metal=[.75,.84,.96,.94,.81,.8,.82,.8][k];
    for(let j=0;j<count;j++){
      const {spawn,lag}=needleTiming(i,j);
      const accent=j%group===0;
      const gain=(accent ? 1 : count>10 ? .32 : .64)*(.89+.18*rand(j+40));
      const rate=count===1 ? 1 : .92+.2*rand(j+53);
      add(spawn,j%2?'flight1':'flight0',gain*air,rate*(accent?1:1.29),group===1 ? 0 : accent ? .079 : .049);
      if(hit) add(950+lag,'steel',metal*gain,count===1 ? 1 : .78+.26*rand(j+22),group===1 ? 0 : accent ? .073 : .046);
    }
  } else {
    const speed=[1.52,1.32,1.06,1.17,1.15,1.32,1.09,1][i-16];
    add(188+(i%3)*49,'links',.57,1.03+(i%4)*.063);
    add(944-622/speed,'rush',.68,speed);
    if(hit) add(945,[18,20,23].includes(i)?'ruin':'crush',1.13,speed*.48+.48);
  }
  if(outcome.type==='dodge' && (i<8||i>=16)) add(927,'dodge',.33,1.12);
}

export function battleCues(match:ReplayBattle) {
  const sounds:StrikeSound[] = [];
  const contacts = new Map<number|undefined,BattleEvent>();
  const saves = new Set<number|undefined>();
  for (const e of match.events) {
    if (e.type==='dodge' || (e.type==='damage' && e.cause==='strike')) contacts.set(e.action,e);
    if (e.type==='heal' && e.cause==='fatal_block') saves.add(e.action);
  }
  let attack:BattleEvent | undefined;
  let turn:BattleEvent|undefined;
  let scored=false;
  let guard = 1;
  let hits = 0;
  for (const e of match.events) {
    const add = (id:Cue,volume=.65,offset=0,accent=false,rate=1) =>
      sounds.push({time:Math.max(0,e.time+offset),id,volume,accent,rate});
    if (e.type==='turn_start') turn=e;
    if (e.type==='attack') {
      scored=false;
      attack = e;
      guard = 1;
    }
    const art = attack?.martialArtId;
    const weapon = art==='sword_xuantie' ? 'blade' : attack?.weaponType || 'unarmed';
    const [swing,hit,lead] = weapons[art || ''] ?? weapons[weapon] ?? weapons.unarmed;
    const special = attack?.move==='摧坚神爪' || attack?.move==='碧波逐浪' || /^绝[技招]/.test(attack?.move || '');
    switch (e.type) {
      case 'battle_start': add('gong',.46); break;
      case 'attack': {
        const i=arsenalIndex(e), outcome=contacts.get(e.action);
        const form=schoolIndex(e);
        if(form>=0 && outcome){
          scored=true;
          sounds.push(...schoolSounds(form,turn?.action===e.action && turn ? turn.time : Math.max(0,e.time-550),outcome));
          break;
        }
        if(i>=0 && outcome){
          scored=true;
          scoreWeapon(sounds,i,turn && turn.action===e.action ? turn.time : Math.max(0,e.time-550),outcome);
          break;
        }
        const untilContact = (contacts.get(e.action)?.time ?? e.time+400)-e.time;
        if (special) add('charge',.55,-450,true);
        if (art==='claw_jiuyin' && special) add('hiss',.48,-170,true);
        else if (art==='flute_yuxiao' && special) add('wave',.52,-190,true);
        else if (art==='palm_xianglong' && special) add('dragon',.68,-195,true);
        else if (art==='staff_bainiaochaofeng' && special) add('phoenix',.45,-140,true);
        else if (art==='whip_baimang' && special) add('hiss',.52,-130,true);
        else if (special && weapon==='sword') add('draw',.47,-170);
        else if (special && weapon==='palm') add('wave',.48,-150,true);
        if (weapon==='leg' || weapon==='palm' || weapon==='unarmed') add('sleeve',.32,-35);
        add(swing,.61,untilContact-lead,false,.94+((e.action||0)%4)*.036);
        break;
      }
      case 'guard': guard = e.multiplier ?? 1; break;
      case 'dodge': if(scored) break; add('dodge',.62); add('land',.28,205); break;
      case 'status_apply':
        if (e.status==='stacking_offense') add('elephant',.19+.035*(e.stacks??1),0,false,1.13);
        if (e.status==='riposte' && e.duration) add('parasol',.38,0,false,1.23);
        break;
      case 'passive_trigger':
        if (e.effect==='dodge_gauge_boost') add('wing',.55);
        if (e.sourceSkill?.id==='luoxuan_jiuying') add('sweep',.4,0,false,1.22);
        if (e.sourceSkill?.id==='qimen_bagua_bu') add('dodge',.42,0,false,1.16);
        break;
      case 'heal':
        if (e.sourceSkill?.id==='jiuyin_zhenjing') add('hiss',.28,0,false,.82);
        if (e.sourceSkill?.id==='bihai_xinjing') add('wave',.48);
        add(e.cause==='fatal_block'?'revive':'heal',e.cause==='fatal_block' ? .72 : .34); break;
      case 'damage': {
        if (e.cause==='mark_detonate') {
          add('seal',.8,40,true);
          break;
        }
        if (e.cause!=='strike') {
          add(e.cause==='thorns'||e.cause==='part_counter'?'counter':'bleed',.43);
          break;
        }
        if (e.amount===0) break;
        const actor = e.actor==='b' ? match.defender : match.attacker;
        const victim = e.target==='a' ? match.attacker : match.defender;
        const {force,heavy} = impactFor(e,e.maxHp || victim.stats.hp,techniqueFor(attack,actor));
        const finish = e.hpAfter===0 && !saves.has(e.action);
        const metal = weapon==='sword' || weapon==='blade' || weapon==='short_weapon';
        const blocked = guard<1;
        if (blocked) add(metal?'parry':'guard',Math.min(.59,.18+(1-guard)*1.2));
        if (guard>1) add('crack',.34);
        const rate = 1.04-.12*force+((hits++%3)-1)*.047;
        const volume = (.63+.31*force)*(blocked ? Math.max(.55,guard) : 1);
        if(!scored) add(hit==='punch' && force<.27 ? 'jab':hit,volume,0,false,rate);
        // Preserve the weapon transient even on critical finishers. The crack
        // and the low-frequency aftershock occupy separate parts of the mix.
        if (e.crit) add('critical',.81,0,true);
        if (finish) add('finish',.77,38,true);
        else if (!scored && special) add('quake',.43+.28*force,32,true);
        else if (!scored && heavy) add('heavy',.36+.25*force,24,!e.crit);
        break;
      }
      case 'victory_start': if (e.victoryKind!=='draw') add('fall',.53); break;
    }
  }
  return sounds.sort((a,b)=>a.time-b.time);
}
