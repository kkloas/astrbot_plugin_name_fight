import { spearSpan, spearReady } from './threeSchools/gear.js';
import { withRecovery } from './recovery.js';
import { sourceRecording } from './replayTiming.js';
import { usesBladeMotion } from './motionVariants.js';
import { guardFrame } from './guardReaction.js';
import { withLandings } from './landing.js';
import { twoBone } from './sampleMotion.js';
import { moves as throws } from './arsenalScores.js';
import { constrainRig } from './rig.js';
import { weaponFor } from './martialVisuals.js';
import { unit as clamp, ease as smooth } from './choreography.js';
import { inkWeight, vermilion, drawVermilion } from './vermilion.js';

const mix=(a,b,u)=>a+(b-a)*u;
const sign=s=>s==='a'?1:-1;
const other=s=>s==='a'?'b':'a';
const band=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
const sides=['a','b'];
const blend=(p,q,w)=>[mix(p[0],q[0],w),mix(p[1],q[1],w)];
const angle=(a,b,w)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*w;

// The loose end follows the wrist with progressively more delay. Blend the
// entire painted curve into the authored whip, including when it changes hands
// between an attack pose and a guard with the standard weapon painter.
function whip(p,t,u) {
  if(p.whip?.length) {
    const pos=u*(p.whip.length-1),i=Math.floor(pos);
    return blend(p.whip[i],p.whip[Math.min(p.whip.length-1,i+1)],pos-i);
  }
  const x=8+171*u, y=Math.sin(8.1*u-t/100)*Math.sin(Math.PI*u)*19;
  const c=Math.cos(p.sword),s=Math.sin(p.sword);
  return [p.points[6][0]+x*c-y*s,p.points[6][1]+x*s+y*c];
}
// A heavy sword rolls over the shoulder on a signed arc. Picking the
// shortest angle anew on every frame can swap direction halfway through.
function joinPose(raw,guard,w,flex,t,overhead=false) {
  const p={...raw,points:raw.points.map((a,i)=>blend(a,guard.points[i],w)),
    shoulders:[0,1].map(i=>blend(raw.shoulders?.[i]??raw.points[1],guard.shoulders?.[i]??guard.points[1],w)),
    sword:(overhead?mix:angle)(raw.sword,guard.sword,w),lean:mix(raw.lean,0,w),roll:(raw.roll??0)*(1-w)};
  if(flex) p.whip=Array.from({length:65},(_,i)=>blend(whip(raw,t,i/64),whip(guard,t,i/64),w));
  return p;
}

// The outgoing wrist traces a recovery arc. The incoming shoulder winds up
// under that arc and enters the next move at its real preparation pose.
// A guard never has to become a second, fully settled idle.
function carry(raw,side,t,first,link,g,original,refinePose,skipWhip=false) {
  const opening=!link&&t<first.at;
  if(!link&&!opening)return;
  const r=opening?first:link.r,l=link?.l;
  const press=side===r.side,chain=press&&l?.side===side;
  const weapon=raw.weapon,staff=weapon==='spear',blade=weapon==='heavy_sword',katana=weapon==='katana';
  const pluck=weapon==='zither',lash=weapon==='whip';
  const begin=opening?65:link.start;
  const end=r.at-(press?lash?498:pluck?475:blade?395:staff?450:r.attack.martialArtId==='fist_qishang'?519:435:204);
  if(t<=begin||t>=end)return;
  const horizon=r.turn.time;
  const dur=end-begin, u=clamp((t-begin)/dur);
  const enter=smooth((t-begin)/Math.min(opening?590:338,dur*.43));
  const depart=smooth((t-Math.max(horizon+2,end-(press?409:468)))/Math.max(1,Math.min(end-horizon-2,press?409:468)));
  const weight=enter*(1-depart);
  if(weight<.00001)return;
  const anticipation=smooth((t-(horizon-(opening?625:367)))/(opening?798:576));
  const gather=smooth((u-.22)/.61), arc=Math.sin(Math.PI*u), sweep=Math.sin(2*Math.PI*u);
  const load=press?Math.sin(Math.PI*(u+.035)):arc;
  const moving=g.reach*g.beat;
  const parry=!press&&l?.side!==side;
  const dodge=press&&l?.dodge;
  const reach=press?(r.cast?7:18):5;
  const transfer=chain?11*Math.sin(2*Math.PI*(u+.08)):press?9*(gather-.4):parry?-5*gather:7*sweep;
  const hx=(chain?8:5)*sweep*arc+moving*2+(press?3:-4)*anticipation;
  const sink=load*(dodge?16:r.special&&press?13:chain?11:7);
  const hip=[hx,-73+sink-4*Math.abs(moving)];
  const lean=clamp(.5+(reach+transfer+3*moving-(press?.5:3)*load)/76)*76-38;
  const neck=[hip[0]+lean,hip[1]-Math.sqrt(52*52-lean*lean)];
  const head=[neck[0]+5-4*sweep,neck[1]-20];
  let back,lead,sword=0;
  if(pluck) {
    back=[-27+9*gather,-87-7*arc];
    lead=[25-18*gather+6*sweep,-86-17*arc-4*sweep];
    neck[0]*=.6;head[0]=neck[0]+3;
  }else if(lash){
    const fold=press?1-gather:gather;
    lead=[neck[0]+41-15*fold+9*sweep,neck[1]+18-33*gather+14*sweep];
    back=[neck[0]+(press?16-56*gather:27)+7*moving,neck[1]+24-9*arc];
    sword=-.11-.63*fold;
  }else if(blade||staff||katana){
    // A heavy blade settles edge-down into a low draw. A spear travels
    // back along its shaft, under the forward hand.
    sword=blade?(press?-.96+1.45*gather-.25*sweep:-.17-1.1*gather):-.09-.3*arc+.07*sweep;
    lead=[neck[0]+(blade?44:56)-(press?25:14)*gather+5*moving,neck[1]+(blade?24:21)+(press?14:-12)*gather-6*sweep];
    const grip=staff?61:katana?13:17;
    back=[lead[0]-grip*Math.cos(sword),lead[1]-Math.sin(sword)*grip];
  }else if(weapon==='needles'){
    sword=-.12-.94*gather;
    lead=[neck[0]+43-56*gather,neck[1]+19-28*arc];
    back=[neck[0]+16+18*arc,neck[1]+30-22*gather];
  }else{
    const coil=press?gather:1-gather;
    const armed=weapon!=='unarmed';
    const crossing=chain?1:.58;
    const follow=press?1:-1;
    sword=-.81-(press?.66:.43)*arc+.35*sweep;
    // Fold the striking arm while the other hand cuts across the centre.
    // The second extension belongs to the authored blow.
    lead=[neck[0]+46-32*coil+10*sweep+moving*10,neck[1]+8+crossing*26*arc-18*gather+12*sweep];
    back=[neck[0]+(armed?-18:-11)+crossing*36*arc-13*sweep-moving*9,
          neck[1]+32-35*arc+12*follow*sweep];
    if(dodge){lead[1]-=14*arc;back[0]-=14*arc}
  }
  const rig=constrainRig({lean:0,sword,points:[head,neck,hip,back,back,lead,lead,
    [-32,0],[-32,0],[35,0],[35,0]]});
  let bridge=refinePose?refinePose(rig,{time:t,lift:0}):rig;
  if(lash&&!skipWhip){
    const h=bridge.points[6];
    bridge.whip=Array.from({length:65},(_,i)=>{
      const k=i/64,bend=Math.sin(Math.PI*k),trail=4.1*k-4.9*u;
      return [h[0]+k*(117-37*arc)+36*bend*Math.cos(trail),h[1]+k*(30+19*Math.sin(trail))+bend*(38*Math.sin(trail)-24*gather)]
    });
  }
  // Look ahead to the next actual wrist/grip, including the alternate
  // starting hand in the seven-injury sequences. Do not re-time its release.
  if(press&&!r.custom&&anticipation>0){
    const cache=r.approach??=original(side,Math.max(horizon,end-46),r.turn);
    if(!cache.pose.limbs&&!cache.pose.roll&&cache.lift>-24){
      const follow=smooth((anticipation-.04)/.96)*.78;
      bridge=joinPose(bridge,cache.pose,follow,lash&&!skipWhip,t,blade);
      bridge.lean=mix(bridge.lean,cache.pose.lean,follow);
    }
  }
  raw.lift=mix(raw.lift,0,weight);
  raw.pose=joinPose(raw.pose,bridge,weight,lash&&!skipWhip,t,blade);
}

// The slack lash falls into a loop beside the guarding arm. Leaving it
// extended here would look like a second attack through the oncoming fist.
function gatherWhip(p,t,weight) {
  if(weight<=0)return;
  const arm=p.shoulders?.[1]??p.points[1];
  const raised=[arm[0]+32,arm[1]+16];
  const [elbow,grip]=twoBone(arm,raised,36,1);
  p.points[5]=blend(p.points[5],elbow,weight);
  const hand=blend(p.points[6],grip,weight);
  const depth=Math.min(65,Math.max(25,-hand[1]-24));
  const slack=Array.from({length:65},(_,i)=>{
    const u=i/64,swing=Math.sin(Math.PI*u);
    const x=hand[0]+31*Math.sin(u*4.6)-52*u*u+9*swing*Math.sin(t/168-u*4);
    const y=hand[1]+depth*swing+19*u+6*u*Math.sin(t/140-u*5);
    return blend(whip(p,t,u),[x,y],weight);
  });
  p.points[6]=hand;
  p.whip=slack;
}

// Secondary recoil follows the existing body-part response. Rotate both
// wrists together so a two-handed grip stays on the weapon. No extra hit.
function recoil(f,h,side,t) {
  if(!h || side===h.side || h.dodge || !h.weight || h.outcome.hpAfter===0 || h.save)return;
  const age=t-h.at;
  if(age<0||age>540)return;
  const p=f.pose, [x,y]=p.points[2],part=h.outcome.bodyPartKey;
  const jolt=band(age,4,83,110,246)-.58*band(age,155,310,335,528);
  const amount=(.043+.15*h.weight)*jolt*(part==='abdomen'?-1:part==='leg'?.5:1);
  function rotate(q,a) {
    return [x+(q[0]-x)*Math.cos(a)-(q[1]-y)*Math.sin(a),
      y+(q[1]-y)*Math.cos(a)+(q[0]-x)*Math.sin(a)];
  }
  for(const i of [0,1,3,4,5,6])p.points[i]=rotate(p.points[i],-amount);
  if(p.shoulders)p.shoulders=[rotate(p.shoulders[0],-amount),rotate(p.shoulders[1],-amount)];
  p.sword-=amount;
}

function between(path,t){
  let lo=0,hi=path.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(path[mid].t<=t)lo=mid+1;else hi=mid;
  }
  const a=path[Math.max(0,lo-1)],b=path[lo]??a;
  const u=clamp((t-a.t)/Math.max(1,b.t-a.t));
  const span=b.t-a.t;
  const run=span>=485&&Math.abs(b.x-a.x)>117&&b.move!=='bound'&&b.move!=='slide';
  const progress=travelProgress(u,run)+(b.move==='slide' ? .09*Math.sin(Math.PI*u)**2 : 0);
  return {x:mix(a.x,b.x,progress),u,progress,run,span,travel:b.x-a.x,move:b.move};
}

// Choose once per exchange, on the replay clock. A light weapon can spring
// clear after a heavy blow. A zither or long haft stays close to the ground.
function escapeStep(weapon,hit,distance,prior) {
  if(distance<=spacing.smallStep)return;
  const forced=hit.chain||hit.heavy||hit.special;
  const spring=weapon==='whip'||weapon==='chakram';
  const low=weapon==='needles'||weapon==='chakram';
  const primary=low ? 'slide' : 'step';
  const alternate=low ? 'step' : 'slide';
  const move=spring && distance>spacing.leapMin && forced && !hit.dodge ? 'bound' :
    forced || hit.dodge ? alternate : primary;
  if(move!==prior)return move;
  return move===primary ? alternate : primary;
}

// Load the legs while sliding out or collecting the instrument. Keep every
// grip relative to its weapon, and release it before the next authored pose.
function brace(f,move,u,w) {
  const pose=f.pose,q=pose.points;
  const zither=f.weapon==='zither',slide=move==='slide';
  const load=Math.sin(Math.PI*u)*w;
  const down=load*(slide ? zither ? 9 : 14 : 6);
  const shift=point=>[point[0]-load*(slide?8:4),point[1]+down];
  // The original legs also follow the pelvis during partial blends. The
  // planted targets below then take over without stretching either thigh.
  for(let i=0;i<q.length;i++)q[i]=shift(q[i]);
  if(pose.shoulders)pose.shoulders=pose.shoulders.map(shift);
  if(pose.whip)pose.whip=pose.whip.map(shift);
  if(zither || f.weapon==='needles'){
    for(const i of [0,1]){
      const target=zither ? (i?[36,-85]:[-35,-82]) :
        (i?[32,-91+down*.4]:[48,-111+down]);
      const [joint,hand]=twoBone(pose.shoulders?.[i]??q[1],target,40,zither && !i ? -1 : 1);
      const k=i?5:3;
      q[k]=blend(q[k],joint,load);
      q[k+1]=blend(q[k+1],hand,load);
    }
  }
}

// The distance curve belongs to a footfall, never to the playback clock.
// Support remains on the ground until the opposite ankle takes the weight.
function travelProgress(u,run) {
  if(!run)return smooth(u);
  const a=.16;
  if(u<a)return u*u/(2*a*(1-a));
  if(u>1-a)return 1-(1-u)*(1-u)/(2*a*(1-a));
  return (u-a/2)/(1-a);
}
function gait(k,side,weapon){
  const dx=k.travel*sign(side),d=Math.abs(dx),dir=Math.sign(dx)||1;
  const {u,progress,move,span}=k;
  const near=weapon==='whip'?[39,42]:[32,35];
  const rest=[-near[0],near[1]],foot=rest.map(x=>[x,0]);
  if(move==='slide'||move==='bound'||d<.5)return {foot,reach:0,beat:0,dir};
  const step=span>365,run=k.run;
  const shift=progress*dx;
  let beat=0;
  if(run){
    // The two contacts surrounding each transfer are in world space.
    // An even count keeps the front leg forward on the last plant.
    const n=Math.max(2,Math.ceil((d-22)/177)*2);
    const first=dir>0?0:1,plant=rest[1-first];
    const end=dx+rest[first];
    for(let j=0;j<n;j++){
      const index=(first+j)%2;
      const landing=j===n-1?dx+plant:mix(plant,end,(j+1)/(n-1));
      const ph=clamp(u*n-j);
      const f=smooth(ph);
      const arc=Math.sin(Math.PI*ph)**2;
      if(ph>0){
        const front=index===1;
        foot[index]=[mix(foot[index][0],landing,f),-arc*(front?26:23)];
        beat+=arc*(front?1:-1);
      }
    }
    for(const p of foot)p[0]-=shift;
  }else if(d>=29&&step){
    // Small fighting step. The leading foot opens the stance, the other
    // follows the hips. A small amount of toe drag keeps the weight low.
    for(let j=0;j<2;j++){
      const i=(dir>0?1-j:j),p=clamp((progress-j*.31)/.69);
      const high=Math.min(j?9:15,d*.17);
      foot[i]=[rest[i]+dx*smooth(p)-shift,-high*Math.sin(p*Math.PI)**2];
      beat+=(j?-1:1)*Math.sin(p*Math.PI)**2;
    }
  }else {
    // A planted pivot or a knockback. Do not manufacture two steps just
    // because a recoil key moved a few units.
    for(let i=0;i<2;i++){
      const front=(i===1)===(dir>0);
      const f=front?smooth(progress/.82):smooth((progress-.18)/.82);
      foot[i][0]+=dx*(f-progress);
      foot[i][1]=-(front?1.5:.75)*Math.sin(Math.PI*f)**2;
    }
  }
  return {foot,beat,dir,reach:run?1:step?smooth((d-25)/92):0};
}

function feet(f,delta,u,weight,move,braceWeight,k,g) {
  const p=f.pose.points;
  if(weight<.001)return;
  const bound=move==='bound',slide=move==='slide';
  if(braceWeight && (slide||move==='step'))brace(f,move,u,weight*braceWeight);
  const air=bound||slide?Math.sin(Math.PI*u):0;
  const rise=bound?Math.min(42,Math.abs(delta)*.15)*air:move==='step'?2.4*Math.sin(Math.PI*u)**2:0;
  f.lift=mix(f.lift,-rise,weight);
  const rot=f.pose.lean||0,cos=Math.cos(rot),sin=Math.sin(rot);
  for(const index of [8,10]){
    const base=f.weapon==='whip'?(index===10?42:-39):(index===10?35:-32);
    const [tx,ty]=g.foot[index===10?1:0];
    const ay=ty-f.lift;
    const goal=bound?[base-air*(index===10?23*u:16),-air*(index===10?19:8)]:
      slide?[base+air*(index===10?19-29*u:-22+12*u),-air*(index===10?6*u:8*(1-u))]:
      [tx*cos+ay*sin,ay*cos-tx*sin];
    const [knee,ankle]=twoBone(p[2],goal,48,-1);
    if(move&&!bound&&knee[1]>-6-f.lift){
      knee[1]=-6-f.lift;
      const reach=Math.sqrt(Math.max(0,48*48-(ankle[1]-knee[1])**2));
      ankle[0]=Math.max(knee[0]-reach,Math.min(knee[0]+reach,ankle[0]));
    }
    // Let the far knee resolve a little in depth as the legs pass.
    if(index===8&&k.run){
      const depth=.38*smooth((78-Math.abs(goal[0]))/60);
      for(const axis of [0,1])knee[axis]=mix(knee[axis],(p[2][axis]+ankle[axis])/2,depth);
    }
    p[index-1]=blend(p[index-1],knee,weight);
    p[index]=blend(p[index],ankle,weight);
  }
}

// Group by the recorded action ID, not the index. A skipped turn may be
// present between strikes and some spectator recordings start mid-duel.
function exchanges(battle){
  const turns=new Map();
  for(const e of battle.events){
    if(e.type==='turn_start'){
      turns.set(e.action,{turn:e,side:e.actor,hits:[],index:turns.size});
      continue;
    }
    const m=turns.get(e.action);
    if(!m)continue;
    if(e.type==='attack')m.attack=e;
    if(e.type==='turn_skip')m.skip=true;
    if(e.cause==='fatal_block')m.save=true;
    if(e.type==='dodge'||(e.type==='damage'&&e.cause==='strike')){
      m.outcome??=e;
      if(e.type==='damage'&&e.amount>0&&e.target)m.hits.push(e);
    }
  }
  return [...turns.values()].filter(m=>m.attack&&m.outcome&&!m.skip&&sides.includes(m.side));
}

// World-space distances, independent of the camera and device pixels.
// See RANGED_FOOTWORK.md for the motion table and replay checks.
const spacing={
  longGuard:233, extendedMove:185, farMove:235, advantage:48,
  crowdLimit:300, crowdRatio:.85, give:18, smallStep:72, leapMin:120,
};

// Each stance describes how much space the fighter wants between exchanges.
// A thrown wheel and a chain hammer use the bare-hand rig for their painter.
// Their fighting distance belongs to the equipment, not that temporary rig.
function guardRange(art) {
  switch(art.id){
    case 'wheel_wulun': case 'hidden_baoyulihua': return 366;
    case 'hammer_duanyue': return 267;
    case 'umbrella_yanyu': return 184;
  }
  switch(weaponFor({martialArt:art})){
    case 'zither': case 'needles': case 'whip': return 366;
    case 'spear': return spacing.longGuard;
    case 'unarmed': return 94;
    case 'brush': case 'tokens': return 126;
    default: return 172;
  }
}

// Place the contact by moving the fighter who wants to change the distance.
// An extending punch chases a retreating guard. A counter from that guard
// opens the gap by stepping back, leaving the pursuer free to follow.
function placeExchange(m,prev,home,ranges) {
  const {side,target,dir,at,gap,chain}=m;
  const from=prev?.pos??home;
  const span=dir*(from[target]-from[side]);
  // A pass-through finishes behind the opponent only inside the authored
  // strike. Recover onto the proper side before the following footwork.
  const separation=gap<50 ? Math.max(78,Math.abs(gap)) : gap;
  const change=separation-span;
  const own=gap>=spacing.farMove ? gap : Math.min(ranges[side],separation);
  const reach=ranges[target];
  // A projectile can use a bare-hand rig. Mixed schools qualify by this
  // strike's reach, so a short finisher still closes the gap normally.
  const cast=m.ranged || gap>=spacing.farMove ||
    (ranges[side]>=spacing.longGuard && gap>=spacing.extendedMove);
  const close=!cast && own+spacing.advantage<=reach;
  const pressure=close && reach>=spacing.longGuard;
  const step=chain?(at-prev.at>2450?148:prev.dodge?106:94+30*prev.weight):22+24*(prev?.weight??0);
  let advance;
  if(cast){
    // Different throws can have different authored contact distances.
    // Only pressure from a previous close move can force the caster back.
    const crowded=prev && !prev.cast && span<Math.min(spacing.crowdLimit,separation*spacing.crowdRatio);
    advance=crowded ? -Math.max(0,change)-spacing.give : 0;
  } else if(pressure){
    // Only concede a short step to the incoming punch, on top of actual
    // knockback. Save the larger escape for the ranged counterattack.
    advance=(chain ? prev.stagger : 0)+spacing.give-change;
  } else if(close){
    // The shorter weapon makes up the whole deficit and the defender's step.
    advance=(chain?step:prev?36:22)-change;
  } else if(!prev){
    advance=-change*.65;
  } else {
    advance=(chain?step:-step)-change*.5;
  }
  const pos={};
  pos[side]=from[side]+dir*advance;
  pos[target]=pos[side]+dir*separation;
  return {pos,shift:pos[target]-home[target],close,cast,pressure};
}

// The counter starts on its authored clock. Let the legs finish during the
// first release, leaving the full impact and any later releases untouched.
// These are fractions of the wind-up expressed on the 950-unit action clock.
function plantPhase(weapon,raw) {
  if(raw.arsenal)return throws[raw.arsenal.i].release+110;
  if(weapon==='zither'||weapon==='flute')return 710;
  if(weapon==='whip')return 630;
  if(weapon==='spear')return 660;
  if(raw.river)return 690;
  return 600;
}

function counterFlow(weapon,raw,m,prev,prior) {
  if(!m.cast || prev.cast || prev.side===m.side)return;
  const delta=m.pos[m.side]-prev.pos[m.side];
  // Recoil has already paid for part of the retreat.
  const move=escapeStep(weapon,prev,-m.dir*delta-prev.stagger,prior);
  if(!move)return;
  const scale=Math.min(1,(m.at-prev.at)/1600);
  const ready=prev.at+(prev.heavy?352:271)*scale;
  const phase=n=>m.turn.time+(m.at-m.turn.time)*n/950;
  const landed=Math.min(phase(plantPhase(weapon,raw)),m.at-180);
  if(landed-ready<320)return;
  // Extend a grounded step rather than delaying its start. A low leap
  // stays short even when there is room for a longer sliding retreat.
  const duration=move==='step'?1300:move==='slide'?1385:855;
  const start=Math.max(ready,landed-duration);
  const hands=m.custom ? m.turn.time : phase(440);
  return {move,start,landed,hands,from:prev,delta};
}

// A single contact translation is applied to BOTH actors, their equipment
// and the miss destination. This keeps the authored reach on all viewports.
export function planPursuit(battle,width,extra,original,refinePose){
  const marks=exchanges(battle);
  const compressed=sourceRecording(battle)!==battle;
  const interrupted=new Map();
  if(!marks.length)return;
  const mid=width/2;
  const home=s=>mid-sign(s)*(width*.53+extra)/2;
  const byAction=new Map(), tracks={a:[],b:[]};
  const push=(s,t,x,move)=>tracks[s].push({t:Math.max(t,tracks[s].at(-1)?.t??0),x,move});
  const weapons={a:weaponFor(battle.attacker),b:weaponFor(battle.defender)};
  const lastEscape={};
  const homes={a:home('a'),b:home('b')};
  const ranges={a:guardRange(battle.attacker.martialArt),b:guardRange(battle.defender.martialArt)};
  const longSide=sides.find(s=>ranges[s]>=spacing.longGuard && ranges[other(s)]<spacing.longGuard);
  for(const [i,m] of marks.entries()){
    const {side,attack,turn,outcome}=m,dir=sign(side),target=other(side);
    const at=outcome.time,prev=marks[i-1],chain=prev?.side===side;
    const raw=original(side,at,turn);
    const ranged=!!raw.arsenal||raw.weapon==='zither'||raw.weapon==='needles';
    const dodge=outcome.type==='dodge',weight=dodge?0:inkWeight(outcome.amount||0);
    const heavy=weight>=.72, special=/^绝[技招]/.test(attack.move??'');
    const gap=dir*(home(target)-raw.x);
    const stagger=m.save?0:dodge?(ranged?79:58):24+54*weight;
    Object.assign(m,{at,dir,target,chain,ranged,gap,dodge,weight,heavy,special,stagger,school:!!raw.school,
      custom:!!(raw.arsenal||raw.school||raw.river)});
    Object.assign(m,placeExchange(m,prev,homes,ranges));
    byAction.set(turn.action,m);
    if(prev&&(prev.index+1===m.index||compressed)&&!prev.save&&prev.outcome.hpAfter!==0){
      const start=prev.at+(prev.dodge?146:prev.special?313:prev.heavy?281:184);
      const end=at-146;
      if(end>start+200){
        m.incoming={l:prev,r:m,start,end};
        prev.outgoing=m.incoming;
        if(prev.index+1<m.index){
          for(const e of battle.events){
            if(e.type==='turn_skip'&&e.time>prev.at&&e.time<turn.time)interrupted.set(e.action,m.incoming);
          }
        }
        m.flow=counterFlow(weapons[side],raw,m,prev,lastEscape[side]);
        if(m.flow)lastEscape[side]=m.flow.move;
      }
    }
  }
  const first=marks[0],last=marks.at(-1);
  for(const s of sides){
    const d=first.pos[s]-home(s);
    push(s,0,home(s));
    push(s,Math.min(550,first.at*.12),home(s));
    if(first.pressure && s===first.target){
      push(s,first.at-Math.min(660,first.at*.5),home(s));
      push(s,first.at-135,first.pos[s]);
      continue;
    }
    const boxing=s===first.side&&first.attack.martialArtId==='fist_qishang';
    const lunge=s===first.side&&!first.cast?Math.min(Math.abs(d)*.35,boxing?17:60):0;
    // One continuous approach. No second take-off in the same stride.
    push(s,first.at-Math.min(boxing?543:395,first.at*.34),first.pos[s]-first.dir*lunge);
    if(lunge)push(s,first.at-Math.min(boxing?500:347,first.at*.27),first.pos[s]-first.dir*lunge);
  }
  for(const [i,m] of marks.entries()){
    const {dir,pos,stagger,at}=m,next=marks[i+1];
    for(const s of sides){
      const attack=s===m.side;
      push(s,at,pos[s]);
      if(!next){
        push(s,at+(attack?175:50),pos[s]);
        push(s,at+(attack?790:280),pos[s]+dir*(attack ? m.cast ? 0 : -32 : stagger));
        continue;
      }
      const run=next.at-at, scale=Math.min(1,run/1600);
      const after=attack?(m.cast?0:next.chain?9:2):stagger;
      const recovery=pos[s]+dir*after;
      push(s,at+(attack?174:m.dodge?32:68)*scale,pos[s]);
      push(s,at+(m.heavy?352:271)*scale,recovery);
      const travel=next.dir*(next.pos[s]-recovery);
      if(next.pressure && s===next.target){
        push(s,next.at-660*scale,recovery);
        push(s,next.at-135*scale,next.pos[s]);
        continue;
      }
      if(next.flow && s===next.side){
        const {start,landed,move}=next.flow;
        push(s,start,recovery);
        push(s,landed,next.pos[s],move);
        continue;
      }
      // Let the advance deliver the wrists into fighting range by the
      // first of the seven-injury accents. Only the final inches belong
      // to the last extension. Contact and every attack beat stay fixed.
      const boxing=s===next.side&&next.attack.martialArtId==='fist_qishang';
      const lunge=s===next.side&&!next.cast?Math.min(Math.max(0,travel),boxing?17:next.gap<120?57:39):0;
      const prep=next.pos[s]-next.dir*lunge;
      // Step through the space over the entire handoff. Reserve just the
      // last stride for the actual lunge; a planted cast has no lunge.
      if(run>2400)push(s,at+run*.5,mix(recovery,prep,.65));
      push(s,next.at-(next.cast?385:boxing?543:465)*scale,prep);
      if(lunge)push(s,next.at-(boxing?500:321)*scale,prep);
    }
  }
  // Keep both combatants in a common frame. No extra ready-to-strike pan.
  const scroll=t=>{
    const a=between(tracks.a,t).x,b=between(tracks.b,t).x;
    return (a+b)/2-mid;
  };

  // Align the entrance and exit of each independently painted rig with
  // the actual starting/finishing grip, even when its last sample precedes
  // the turn boundary. No changes inside the prop's authored animation.
  const seams={a:[],b:[]};
  for(const [i,m] of marks.entries()){
    if(!m.custom)continue;
    const s=m.side,until=marks[i+1]?.turn.time;
    const start=m.turn.time;
    const firstPose=original(s,start,m.turn);
    if(!m.flow)seams[s].push({at:start,inward:true,q:firstPose,ms:326});
    if(!until&&!m.school)continue;
    const stop=m.school?Math.min(until??Infinity,m.at+830):until;
    const finalPose=original(s,stop-.01,m.turn);
    if(finalPose.arsenal||finalPose.school||finalPose.river)
      seams[s].push({at:stop,inward:false,q:finalPose,ms:274});
  }
  // At a rapid follow-up the outgoing grip has priority at its own edge,
  // then releases into the next preparation before that move takes over.
  for(const list of Object.values(seams)){
    for(const seam of list){
      if(!seam.inward&&seam.q.school?.id===7){
        const next=list.find(v=>v.inward&&v.at>seam.at);
        if(next)seam.ms=Math.min(seam.ms,next.at-seam.at);
      }
    }
    list.sort((a,b)=>Number(b.inward)-Number(a.inward));
  }
  function matchStock(f,q,w){
    if(!q.school)return;
    const [x,y]=q.pose.points[6],[u,v]=q.pose.points[4];
    const gap=Math.hypot(x-u,y-v);
    f.pose.stockWeight=w;
    if(f.weapon==='spear'){
      f.pose.spearLength=mix(spearReady,q.school.f.len,w);
      f.pose.stockGap=mix(61,gap,w);
    }else if(f.weapon==='katana'&&(q.school.id!==7||q.school.t>=3267)){
      // Slide the support hand from the close guard to the two-handed cut.
      f.pose.stockGap=mix(13,gap,w);
    }else if(f.weapon==='katana'){
      // Roll the edge towards the sheath before the authored draw takes over.
      const {axis,slide}=q.school.f;
      f.pose.drawIn={axis:mix(1,axis,w),show:mix(1,slide,w),weight:w};
    }
  }
  function alignGrip(f,side,t){
    for(const {at,inward,q,ms} of seams[side]){
      const dt=inward?at-t:t-at;
      if(dt<0||dt>=ms)continue;
      const strength=1-smooth(dt/ms);
      const lean=f.pose.lean;
      f.pose=joinPose(f.pose,q.pose,strength,false,t);
      f.pose.lean=mix(lean,q.pose.lean,strength);
      matchStock(f,q,strength);
      f.lift=mix(f.lift,q.lift,strength);
    }
  }
  function movingFrame(side,t,turn,forBounds=false){
    const f=original(side,t,turn),old=f.x;
    const k=between(tracks[side],t),m=byAction.get(turn?.action);
    const age=m?t-m.at:0,press=m?.side===side;
    const shot=f.school||f.arsenal||f.river;
    const link=m?(age<0?m.incoming:m.outgoing):interrupted.get(turn?.action);
    // Do not bend a separately authored skeleton away from its painted grip.
    const custom=shot||f.pose.limbs;
    const flow=k.move && (press?m?.flow:m?.outgoing?.r.flow);
    const pluck=flow && f.weapon==='zither' && !press;
    const g=gait(k,side,f.weapon);
    if(!custom&&!(flow&&f.weapon==='zither'))carry(f,side,t,first,link,g,original,refinePose,forBounds);
    if(link&&link.start<t&&t<link.end&&!custom){
      // Some poses carry a second, painted rig. Enter or leave its actual
      // boundary posture instead of snapping between it and a generic guard.
      const boundary=link.r.turn.time,dt=t-boundary;
      if(Math.abs(dt)<230){
        const adjacent=dt<0?link.r:link.l;
        if(adjacent.side===side||adjacent.school){
          const end=original(side,dt<0?boundary:boundary-1,adjacent.turn);
          if((dt<0&&link.r.flow&&(end.school||end.arsenal||end.river||end.pose.limbs))||pluck){
            const w=1-smooth(Math.abs(dt)/230);
            f.pose=joinPose(f.pose,end.pose,w,false,t);
            f.pose.lean=mix(f.pose.lean,end.pose.lean,w);
            matchStock(f,end,w);
            f.lift=mix(f.lift,end.lift,w);
          }
        }
      }
    }
    let w=0;
    if(m){
      if(press&&m.cast)w=0;
      else if(press&&shot)w=band(age,-765,-424,153,585);
      else if(press)w=band(age,-208,-54,69,211);
      else w=band(age,-230,-126,92,254);
    }
    f.x=mix(k.x,old+(m?.shift??0),w)-scroll(t);
    if(shot)shot.origin+=f.x-old;
    // Hand the upper body back to the original move while the trailing foot
    // is still moving. Do not reposition a hand once its projectile is live.
    const movingRig=flow && press && shot;
    if((!custom || movingRig)&&!(m?.save&&!press&&age>=0)&&!(side===last.target&&t>=last.at)){
      let weight=m?1-band(age,press?-459:-234,press?-178:-98,press?145:120,press?388:319):1;
      // A travelling footfall must release the ankle as the swordsman
      // takes off, even when a new spacing segment starts in mid-air.
      if(press&&!shot&&f.lift<0&&usesBladeMotion(m.attack))weight*=1-smooth(-f.lift/24);
      if(flow && press){
        const settle=smooth((flow.landed-t)/125);
        // Spears and chain weapons have their own pivots and airborne poses.
        // Return the legs early without changing the grip or the prop layer.
        if(movingRig && !f.arsenal)weight=1-smooth((t-m.turn.time)/240);
        else weight=Math.max(custom?0:weight,settle);
      }
      const enabled=smooth((t-Math.min(460,first.at*.11))/240)*(1-smooth((t-last.at-240)/450));
      const braceWeight=flow?smooth((flow.hands-t)/250):1;
      const lift=f.lift;
      feet(f,k.travel*sign(side),k.u,weight*enabled,k.move,braceWeight,k,g);
      if(movingRig && !f.arsenal)f.lift=lift;
      if(movingRig && f.arsenal)f.arsenal.lift=f.lift;
      recoil(f,m,side,t);
    }
    if(!custom)alignGrip(f,side,t);
    if(!forBounds && f.weapon==='whip' && !f.sheathed && !(side===last.target&&last.outcome.hpAfter===0&&t>=last.at)){
      const gap=Math.abs(between(tracks[other(side)],t).x-k.x);
      const free=press ? 1-band(age,-925,-570,330,665) : 1;
      const guard=1-smooth((t-last.at-220)/440);
      gatherWhip(f.pose,t,free*guard*smooth((282-gap)/143));
    }
    return f;
  }

  function frameAt(side,t,turn){
    const f=movingFrame(side,t,turn);
    return guardFrame(f,side,t,byAction.get(turn?.action),refinePose,
      ms=>movingFrame(side,t-ms,turn));
  }

  // Lazily prepare the few active sprays. A long raid replay does not need
  // every particle or every camera frame computed before its first paint.
  function paint(c,t){
    const shift=scroll(t);
    for(const m of marks){
      if(m.at>t)break;
      for(const e of m.hits){
        if(t<e.time||t-e.time>3950)continue;
        m.ink??=new Map();
        if(!m.ink.has(e)){
          const hand=final.frameAt(m.side,e.time,m.turn),victim=final.frameAt(e.target,e.time,m.turn);
          m.ink.set(e,vermilion(e,hand,victim,scroll(e.time)));
        }
        drawVermilion(c,m.ink.get(e),t,shift);
      }
    }
  }
  // Sample a short window on the replay clock, not wall time. Looking both
  // ways lets the camera open before a leap and avoids following a rotating
  // blade through a one-frame whip pan. Cache scalar bounds, never poses.
  const turns=battle.events.filter(e=>e.type==='turn_start');
  const keys=new Map(),shots=new Map(),step=20;
  const duration=battle.events.at(-1).time;
  const maxIndex=Math.ceil(duration/step);
  const pad=battle.boss?46:24,headroom=battle.boss?60:30;
  const settle=longSide && ranges[longSide]<spacing.crowdLimit ? spacing.extendedMove : 260;
  function sample(i){
    i=Math.max(0,Math.min(maxIndex,i));
    if(keys.has(i))return keys.get(i);
    const t=Math.max(0,Math.min(i*step,duration));
    const turn=turns.findLast(e=>e.time<=t),m=byAction.get(turn?.action);
    const box=bounds(movingFrame('a',t,turn,true),movingFrame('b',t,turn,true));
    const x=between(tracks.a,t).x,y=between(tracks.b,t).x;
    const close=smooth((Math.min(560,width*.53+106)-Math.abs(x-y))/(width*.53*.8+30));
    const age=m?t-m.at:0,dir=m?.dir??0,hit=m?band(age,-390,-5,130,705):0;
    const contact=m?.dodge?.035:.066+.13*(m?.weight??0);
    const wide=smooth((Math.abs(x-y)-220)/165);
    let steady=longSide ? smooth((Math.abs(x-y)-settle+75)/75) : 0;
    const z=mix(.99+.192*close-.082*wide+hit*contact*.57*(1-.55*steady),.98,smooth((t-last.at-215)/670));
    const offset=scroll(t);
    const cx=mid;
    const anchor=(longSide==='a'?x:y)-offset;
    // Frame the planted caster and anticipate the widest wrist/weapon arc.
    // Allow extra space behind the arm when a dart or wheel winds up.
    const room=mid-pad,limit=room*(longSide && weapons[longSide]==='whip' ? .71 : .62);
    // A planted caster owns a stable screen position, even while the other
    // fighter is knocked back. Give up the anchor gradually during a chase.
    const offsetAim=longSide?(home(longSide)-mid)*.93:0;
    const goal=Math.max(-limit,Math.min(limit,offsetAim));
    let aim=goal;
    const flow=longSide && (m?.side===longSide ? m.flow : m?.outgoing?.r.flow);
    if(flow && t>=flow.from.at && t<flow.landed){
      const start=flow.from.at;
      const first=flow.from.pos[longSide]-scroll(start)-mid;
      const progress=((longSide==='a'?x:y)-flow.from.pos[longSide])/flow.delta;
      aim=mix(first,goal,clamp(progress));
      steady=Math.max(steady,smooth((t-start)/160));
    }
    const fit=Math.min(2,(room+aim)/Math.max(1,anchor-box.left),(room-aim)/Math.max(1,box.right-anchor));
    const key={...box,z,cx,close,anchor,aim,steady,ceiling:mix(2,fit,steady)};
    keys.set(i,key);
    return key;
  }
  function fitted(i){
    if(shots.has(i))return shots.get(i);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    let z=0,cx=0,close=0,sum=0,ceiling=2;
    for(let j=-34;j<=34;j++){
      const k=sample(i+j),d=Math.max(0,Math.abs(j)-1);
      const w=Math.exp(-j*j/38);
      ceiling=Math.min(ceiling,k.ceiling+d*.012);
      left=Math.min(left,k.left+d*5);right=Math.max(right,k.right-d*5);
      top=Math.min(top,k.top+d*4);bottom=Math.max(bottom,k.bottom-d*2.2);
      cx+=k.cx*w;z+=k.z*w;close+=k.close*w;sum+=w;
    }
    const horizon=324+11*close/sum+21*smooth((116-top)/207);
    z=Math.min(z/sum,ceiling,(width-2*pad)/(right-left),(409-headroom)/(bottom-top),
      (horizon-headroom)/Math.max(1,324-top),(409-291)/Math.max(1,bottom-324));
    cx/=sum;
    const {anchor,aim,steady}=sample(i);
    cx=mix(cx,anchor-aim/z,steady);
    const floor=Math.min(horizon,409-(bottom-324)*z);
    const room=(mid-pad)/z;
    cx=Math.max(right-room,Math.min(left+room,cx));
    const key={z,cx,floor,left,right};
    shots.set(i,key);
    return key;
  }
  function camera(t){
    const p=Math.max(0,Math.min(duration,t))/step,i=Math.floor(p),u=p-i;
    const a=fitted(i),b=fitted(i+1);
    return {cx:mix(a.cx,b.cx,u),z:mix(a.z,b.z,u),floor:mix(a.floor,b.floor,u)};
  }
  // Allow delayed tracking only within the room left by the forecast.
  function panRoom(t,c,dir){
    const p=Math.max(0,Math.min(duration,t))/step,i=Math.floor(p);
    const a=fitted(i),b=fitted(i+1),room=(mid-pad)/c.z;
    const edge=dir>0?mix(a.right,b.right,p-i):mix(a.left,b.left,p-i);
    return Math.max(0,room-dir*(edge-c.cx));
  }
  // A few fixed brush marks on the river bank make the step against the
  // tracking camera legible. Only the world scroll moves them.
  function ground(c,t){
    const offset=scroll(t);
    c.save();
    c.strokeStyle='rgba(85,69,41,.29)';
    c.lineWidth=.9;
    c.beginPath();
    for(let i=Math.floor(offset/106)-3;i<=(offset+width)/106+3;i++){
      const x=i*106-offset,d=Math.sin(i*83);
      c.moveTo(x,336+d*2);
      c.quadraticCurveTo(x+42,337+d*2,x+84+d*16,336+d*2);
      c.moveTo(x+50,341+d*5);
      c.quadraticCurveTo(x+57,339+d*5,x+68,341+d*5);
    }
    c.stroke();c.restore();
  }
  const missOffset=(t,turn)=>(byAction.get(turn?.action)?.shift??0)-scroll(t);
  const landed=withLandings({frameAt,camera,panRoom,scroll,paint,ground,missOffset,tracks,marks},width,longSide);
  // Apply floor and wrist constraints after the landing has changed the lift.
  const supported={...landed,frameAt(side,t,turn){
    const f=landed.frameAt(side,t,turn);
    if(side===last.target&&last.outcome.hpAfter===0&&t>=last.at)return f;
    return supportGrip(f,refinePose,t);
  }};
  const final=withRecovery(supported,battle);
  return final;
}

// Project the same joints and held weapons as the ink painter, including
// roll around the pelvis. Leave breathing room for hair and weapon tips.
function bounds(a,b) {
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const f of [a,b]){
    const p=f.pose,dir=(f===a?1:-1)*(p.facing||1);
    const [hx,hy]=p.points[2],roll=p.roll??0;
    const c=Math.cos(p.lean+roll),s=Math.sin(p.lean+roll);
    const ox=f.x+dir*(hx*Math.cos(p.lean)-hy*Math.sin(p.lean));
    const oy=324+f.lift+hx*Math.sin(p.lean)+hy*Math.cos(p.lean);
    function include(u,v,r){
      const x=ox+dir*((u-hx)*c-(v-hy)*s),y=oy+(u-hx)*s+(v-hy)*c;
      left=Math.min(left,x-r);right=Math.max(right,x+r);
      top=Math.min(top,y-r);bottom=Math.max(bottom,y+r);
    }
    p.points.forEach(([u,v],i)=>include(u,v,i===0?28:14));
    if(f.sheathed||f.school)continue;
    const [u,v]=p.points[6],cs=Math.cos(p.sword),sn=Math.sin(p.sword);
    function tip(d,h=0){
      const feet=bottom;
      include(u+d*cs-h*sn,v+d*sn+h*cs,11);
      // A downward cut can continue into a ground effect. Keep the fighter
      // in view without framing a fictitious length of blade below the floor.
      bottom=Math.max(feet,Math.min(349,bottom));
    }
    if(f.weapon==='spear'){tip(f.pose.spearLength??140);tip(f.pose.spearLength!==undefined?f.pose.spearLength-spearSpan:-94);}
    if(f.weapon==='heavy_sword'){tip(110);tip(-23);}
    if(f.weapon==='sword')tip(109);
    if(f.weapon==='katana'){
      tip(140,-16);tip(-42);
      include(hx-114,hy+23,10);
    }
    if(f.weapon==='blade'){tip(104,-23);tip(-22);}
  }
  return {left,right,top,bottom};
}


// A generic hit reaction can release the rear wrist or lower a long pole
// through the floor. Keep the lead wrist and rotate the weapon around it.
// Dedicated school poses already solve both contacts, including a sliding grip.
function supportGrip(f,refine,time){
  const p=f.pose,katana=f.weapon==='katana';
  if(f.school||f.sheathed||!f.armed||(!katana&&!p.spearLength))return f;
  const q=p.points.slice(),[x,y]=q[6],[hx,hy]=q[2],roll=p.roll||0,tilt=p.lean+roll;
  const height=-f.lift-hx*Math.sin(p.lean)-hy*Math.cos(p.lean)
    -(x-hx)*Math.sin(tilt)-(y-hy)*Math.cos(tilt)-5;
  const low=-Math.asin(clamp(height/(katana?42:spearSpan-p.spearLength)));
  const high=katana?Math.asin(clamp(height/Math.hypot(140,16)))+Math.atan2(16,140):
    Math.asin(clamp(height/p.spearLength));
  const sword=Math.max(low,Math.min(high,p.sword+tilt))-tilt;
  const gap=p.stockGap??(katana?13:61);
  const target=[x-gap*Math.cos(sword),y-gap*Math.sin(sword)];
  q[4]=p.drawIn?blend(target,q[4],p.drawIn.weight):target;
  const pose={...p,points:q,sword};
  const arms=refine?refine(pose,{time,lift:-24}):constrainRig(pose);
  // Preserve the projected elbow of the incoming rig at each handoff.
  const weight=p.stockWeight??0;
  q[3]=blend(arms.points[3],p.points[3],weight);
  pose.shoulders=[blend(arms.shoulders[0],p.shoulders?.[0]??q[1],weight),p.shoulders?.[1]??q[1]];
  return {...f,pose};
}

// Hold the plan for this immutable replay while the React wrappers refresh
// their HUD props. A device rotation or a different rig needs a new plan.
const plans=new WeakMap();
export function pursuitFor(battle,width,mode,options,original){
  const key=[width,mode,!!options.webEnhanced,options.extraDistance??0,
    options.refinePose,options.stance,options.defense];
  const prior=plans.get(battle);
  if(prior&&prior.events===battle.events&&key.every((v,i)=>v===prior.key[i]))return prior.plan;
  const plan=planPursuit(battle,width,options.extraDistance??0,original,options.refinePose);
  plans.set(battle,{key,plan,events:battle.events});
  return plan;
}
