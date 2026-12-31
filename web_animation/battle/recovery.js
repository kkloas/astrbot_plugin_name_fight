import { sample, R } from './threeSchools/math.js';
import { weaponFor } from './martialVisuals.js';
import { constrainRig } from './rig.js';
import { sourceRecording } from './replayTiming.js';
import { projectJoint, contactPoint } from './vermilion.js';
import { drawWeapon } from './inkWeapons.js';
import { hammer, paintParasol } from './riverArts.js';
import { sheath, spearReady } from './threeSchools/gear.js';
import { dryStroke } from './dryBrush.js';

const mix=(a,b,w)=>a+(b-a)*w;
const blend=(p,q,w)=>[mix(p[0],q[0],w),mix(p[1],q[1],w)];
const unit=x=>Math.max(0,Math.min(1,x));
const ease=(t,a,b)=>{const u=unit((t-a)/Math.max(1,b-a));return u*u*(3-2*u)};
const angle=(a,b,w)=>a+w*Math.atan2(Math.sin(b-a),Math.cos(b-a));
const sign=side=>side==='a'?1:-1;
const ground={umbrella:13,hammer:9,heavy_sword:15,chakram:21,zither:14,whip:15,spear:9,katana:7};
export function recoveryGear(actor){
  const id=actor.martialArt.id;
  return id==='umbrella_yanyu'?'umbrella':id==='hammer_duanyue'?'hammer':weaponFor(actor);
}

// A status can be applied several actions before its owner spends a turn.
// In particular a stun can expire while the disarmed weapon is still down.
// Close the drop only on the recorded ready snapshot, never on a timer.
function schedule(battle,marks){
  const actions=[],pending={},drops=[],stages=[],byAction=new Map();
  for(const e of battle.events){
    if(e.type==='turn_start')actions.push({turn:e});
    const a=actions.at(-1);
    if(e.type==='status_apply'&&e.status==='disarmed'&&e.duration!==0&&e.target&&!pending[e.target]){
      const actor=e.target==='a'?battle.attacker:battle.defender;
      const drop={side:e.target,kind:recoveryGear(actor),art:actor.martialArt.id,at:e.time,until:Infinity};
      pending[e.target]=drop;
      if(drop.kind!=='unarmed')drops.push(drop);
    }
    if(!a||e.action!==a.turn.action)continue;
    if(e.type==='turn_skip'&&['disarmed','stunned'].includes(e.reason)){
      a.skip=e;
      if(e.reason==='disarmed')a.drop=pending[e.actor];
    }
    if(e.type==='turn_end'){
      a.end=e;
      for(const side of ['a','b']){
        if(pending[side]&&e.weaponsReady?.[side]){
          pending[side].until=e.time;
          delete pending[side];
        }
      }
    }
  }
  for(const [i,a] of actions.entries()){
    const {turn,skip,drop,end}=a;
    if(!skip||!end)continue;
    const side=skip.actor,next=actions[i+1]?.turn;
    const follow=next&&marks.find(m=>m.turn.action===next.action);
    const incoming=follow&&follow.target===side,own=follow?.side===side;
    const stun=skip.reason==='stunned',pickup=!!drop&&drop.kind!=='unarmed';
    const boundary=next?.time??end.time+140;
    const start=Math.max(actions[i-1]?.skip?turn.time:turn.time-(stun?595:own?414:237),
      (drop?.at??-Infinity)+190);
    const finish=incoming ? follow.at-(follow.dodge?190:stun?107:pickup?-125:46) :
      boundary-(own?76:33);
    if(finish<=start)continue;
    const touch=incoming?Math.min(finish-315,turn.time+(follow.dodge?508:664)):
      Math.min(finish-170,turn.time+(own?165:372));
    const stage={side,start,finish,touch,stun,pickup,kind:drop?.kind,follow,incoming};
    if(pickup&&Number.isFinite(drop.until)){
      drop.until=Math.max(drop.until,finish);
      drop.stage=stage;
    }
    stages.push(stage);
    if(incoming)byAction.set(next.action,follow);
  }
  return {stages,drops,byAction};
}

// Author in local coordinates so both sides and all camera widths use the
// exact same wrist, knees and point of pickup. The pursuit owns root motion.
function recover(f,s,t){
  const {start,touch,finish,pickup,stun,kind}=s;
  const depth=ease(t,start,touch)*(1-ease(t,touch+48,finish));
  if(!depth||f.school||f.river||f.arsenal||f.sheathed)return f;
  const wave=Math.sin((t-start)*.006),p=f.pose;
  const hip=pickup?[0,-37]:[0,stun?-55:-62];
  const neck=pickup?[44,-65]:stun?[19*wave,-104]:[16,-112];
  const head=pickup?[58,-81]:stun?[30*wave,-120]:[19,-133];
  const hand=pickup?[55,-(ground[kind]??9)]:stun?[29+11*wave,-66]:[52,-111];
  const other=pickup?(kind==='spear'||kind==='zither'?[1,-17]:[26,-88]):
    stun?[-23,-74+12*wave]:[27,-131];
  const foot=i=>[Math.min(67,Math.max(-67,p.points[i][0])),0];
  const r=constrainRig({lean:0,sword:0,points:[head,neck,hip,other,other,hand,hand,
    foot(8),foot(8),foot(10),foot(10)]});
  const points=p.points.map((q,i)=>blend(q,r.points[i],depth));
  const shoulders=[0,1].map(i=>blend(p.shoulders?.[i]??p.points[1],r.shoulders[i],depth));
  const pose={...p,points,shoulders,lean:p.lean*(1-depth),roll:(p.roll||0)*(1-depth),
    sword:angle(p.sword,pickup?0:-.56,depth)};
  // The rear hand comes under the shaft as the weapon leaves the ground.
  if(pickup&&kind==='spear'&&s.incoming&&t>touch){
    // Keep the point low until the blow has landed. An early high guard
    // reads like a counter-thrust, particularly with the long Yue shaft.
    const low=ease(t,touch,touch+188)*(1-ease(t,s.follow.at-28,finish));
    pose.sword=angle(pose.sword,.067,low);
    points[6][1]+=17*low;
    points[5][1]+=9*low;
  }
  if(pickup&&t>touch&&(kind==='katana'||kind==='spear')){
    const gap=kind==='katana'?13:61,hand=points[6],a=pose.sword;
    const grip=[hand[0]-gap*Math.cos(a),hand[1]-gap*Math.sin(a)];
    points[4]=blend(points[4],grip,ease(t,touch,touch+185)*depth);
  }
  if(p.whip)pose.whip=p.whip.map(q=>[q[0]+points[6][0]-p.points[6][0],q[1]+points[6][1]-p.points[6][1]]);
  return {...f,lift:f.lift*(1-depth),pose};
}

function prop(drop,f,t,get,scroll){
  const {side,kind,at,stage}=drop,dir=sign(side);
  const fan=kind==='umbrella',pole=kind==='spear',qin=kind==='zither';
  const floor=-(ground[kind]??9),age=t-at;
  const wrist=q=>{
    const [x,y]=projectJoint(q,side,q.pose.points[6]);
    return [x,y-324];
  };
  if(!drop.path){
    const before=get(side,at-.01);
    const [x,y]=wrist(before);
    const anchor=stage?stage.touch:at+558;
    const dest=get(side,anchor).x+dir*55+scroll(anchor);
    const a=fan?-1.76:qin?0:before.pose.sword+before.pose.lean+(before.pose.roll||0);
    drop.path={x:x+scroll(at),y,dest,a};
  }
  const path=drop.path;
  const lift=stage&&t>=stage.touch;
  let x,y,a,open=fan?1:0,bend=1;
  if(!lift){
    const land=Math.min(fan?612:pole?563:476,(stage?.touch??Infinity)-at-75);
    const p=unit(age/Math.max(1,land)),bounce=Math.sin(Math.PI*unit((age-land)/161));
    x=mix(path.x,path.dest,p)-scroll(t);
    y=mix(path.y,floor,p*p)-4*p*(1-p)*(fan?22:26)-bounce*6;
    a=angle(path.a,0,ease(p,0,1))-.045*bounce;
    if(fan)open=mix(1,.08,ease(p,0,.93));
    if(pole)bend=1-.49*Math.sin(Math.PI*p)**2;
  }else{
    [x,y]=wrist(f);
    const u=ease(t,stage.touch,stage.finish);
    if(pole&&stage.incoming)bend-=.14*Math.sin(Math.PI*u);
    a=fan?-1.76*u:f.pose.sword+f.pose.lean+(f.pose.roll||0);
    if(fan)open=mix(.08,1,ease(u,.04,.85));
    if(qin){
      const center=projectJoint(f,side,[-5,-83]);
      x=mix(x,center[0],u);y=mix(y,center[1]-324,u);a=0;
    }
    if(pole||kind==='katana')bend-=(pole?.35:.21)*Math.sin(Math.PI*u)**2;
  }
  if(pole){
    const clearance=Math.max(0,-y-4)/bend;
    a=Math.max(-Math.asin(unit(clearance/164)),Math.min(a,Math.asin(unit(clearance/156))));
  }
  return {kind,art:drop.art,x,y,a,open,bend,shadow:ease(y,-65,floor)};
}

export function paintRecovery(ctx,f,dir,time){
  const {kind,art,x,y,a,open,bend,shadow}=f.groundGear;
  ctx.save();
  if(kind==='katana'){
    const [hx,hy]=f.pose.points[2];
    ctx.save();ctx.translate(f.x,324+f.lift);ctx.scale(dir,1);ctx.rotate(f.pose.lean);
    sheath(ctx,{saya:{at:[hx+2,hy-8],angle:-.18}});ctx.restore();
  }
  ctx.translate(x,324);ctx.scale(dir,1);
  if(shadow){
    const spread=kind==='spear'?131:kind==='needles'?21:kind==='zither'?67:54;
    ctx.fillStyle='rgba(42,36,32,'+.21*shadow+')';
    ctx.beginPath();ctx.ellipse(spread>64?0:spread*.72,3,spread,3,0,0,Math.PI*2);ctx.fill();
  }
  if(kind==='umbrella')paintParasol(ctx,{base:[0,y],a,open},time*.14);
  else if(kind==='hammer')hammer(ctx,{pose:f.pose,fh:[0,y],tip:[28,Math.min(-18,y+77)],orbit:1.19},time);
  else{
    ctx.translate(0,y);ctx.rotate(a);ctx.scale(bend,1);
    drawWeapon(ctx,kind,'#333a37',time,undefined,art==='staff_yuejiaqiang'?spearReady:undefined);
  }
  ctx.restore();
}

// Keep the blade on the winding side until release. Some legacy variants
// otherwise pass through the crouching opponent once during preparation.
const coil=[
  [-865, 5,42,-95,32,-120,-52],[-567,-4,18,-121,52,-113,-98],
  [-320,-11,-30,-126,47,-99,-146],[-185,-6,-14,-149,29,-94,-142],
  [-115,4,14,-161,5,-94,-116],[-70,13,39,-145,-20,-101,-79]
];
const point=[
  [-865,7,42,-88,33,-118,-37],[-598,0,36,-79,51,-110,-23],
  [-409,-9,6,-81,49,-125,-14],[-217,-15,-12,-100,46,-96,-17],
  [-110,8,19,-95,3,-121,-23],[-70,18,43,-101,-11,-115,-14]
];
function windUp(f,m,t,aim){
  const age=t-m.at,slash=m.attack.move==='回风斩';
  const w=ease(age,-920,-569)*(1-ease(age,24,198));
  if(!w)return f;
  const [tilt,x,y,bx,by,edge]=sample(slash?coil:point,age);
  const strike=ease(age,-105,0);
  const dst=m.dodge?[151,-101]:aim();
  const hx=Math.min(96,Math.max(50,dst[0]-77));
  const hy=Math.min(-70,Math.max(-131,dst[1]-(slash?5:0)));
  const palm=blend([x,y],[hx,hy],strike),rear=blend([bx,by],[-28,-97],strike);
  const hip=[0,-64],a=mix(tilt,24,strike)*R,neck=[52*Math.sin(a),-64-52*Math.cos(a)];
  const head=[neck[0]+4+6*strike,neck[1]-20];
  const p=f.pose;
  const r=constrainRig({points:[head,neck,hip,rear,rear,palm,palm,...p.points.slice(7)],lean:0,sword:0});
  const hand=r.points[6];
  const target=Math.atan2(dst[1]-hand[1],Math.max(8,dst[0]-hand[0]));
  const yaw=mix(edge*R,target,ease(age,slash?-148:-112,0));
  const points=p.points.map((pt,i)=>i>6?pt:blend(pt,r.points[i],w));
  const shoulders=r.shoulders.map((u,i)=>blend(p.shoulders?.[i]??p.points[1],u,w));
  const pose={...p,points,shoulders,lean:p.lean*(1-w),roll:(p.roll||0)*(1-w),sword:angle(p.sword,yaw,w)};
  return {...f,pose,lift:f.lift*(1-w)};
}

// Only the next *recorded* offensive action can strike. Keep the incoming
// wrist tied to the logged body point for ordinary cuts and palm strikes.
// Bespoke weapon rigs and projectiles keep their own contact solvers.
function release(f,m,t,target){
  const age=t-m.at;
  if(m.dodge||f.pose.facing===-1||age< -305||age>=254||!f.armed||f.sheathed||f.school||f.river||f.arsenal||f.pose.limbs)return f;
  const palm=m.attack.weaponType==='palm'&&f.weapon==='unarmed';
  const edge=['sword','blade','brush','flute','heavy_sword'].includes(f.weapon);
  if(!palm&&!edge)return f;
  const dir=m.dir,p=f.pose,k=ease(age,-165,0)*(1-ease(age,40,243));
  const points=p.points.slice(),q={...p,points};
  const raw=projectJoint(f,m.side,points[6]),dest=target();
  const dx=dir*(dest[0]-raw[0]),dy=dest[1]-raw[1];
  const tilt=p.lean+(p.roll||0);
  if(palm){
    if(Math.hypot(dx,dy)>83)return f;
    const step=Math.min(34,Math.max(0,dx-2))*k;
    const reach=[points[6][0]+(dx*k-step)*Math.cos(tilt)+dy*k*Math.sin(tilt),
      points[6][1]+dy*k*Math.cos(tilt)-(dx*k-step)*Math.sin(tilt)];
    const chamber=ease(age,-304,-139)*(1-ease(age,-139,0));
    points[6]=blend(reach,[76,-76],chamber);
    points[8]=[points[8][0]-.58*step,points[8][1]];
    points[10]=[points[10][0]-.15*step,points[10][1]];
    f={...f,x:f.x+dir*step};
  }else{
    if(dx<5)return f;
    q.sword=angle(p.sword,Math.atan2(dy,dx)-tilt,k);
  }
  points[5]=points[5].map((v,i)=>v+(points[6][i]-p.points[6][i])*.54);
  return {...f,pose:q};
}

export function withRecovery(base,battle){
  if(!battle.events.some(e=>e.type==='turn_skip'||e.status==='disarmed'))return base;
  const {stages,drops,byAction}=schedule(battle,base.marks);
  if(!stages.length&&!drops.length)return base;
  const turns=battle.events.filter(e=>e.type==='turn_start');
  const get=(s,t)=>base.frameAt(s,t,turns.findLast(e=>e.time<=t));
  const active=sourceRecording(battle)!==battle;
  function frameAt(s,t,turn){
    let f=base.frameAt(s,t,turn);
    const stage=stages.find(v=>v.side===s&&t>=v.start&&t<v.finish);
    if(stage)f=recover(f,stage,t);
    const drop=drops.find(v=>v.side===s&&t>=v.at&&t<v.until);
    if(drop)f={...f,groundGear:prop(drop,f,t,get,base.scroll)};
    // Recovery stops before the owner can begin an authored attack.
    const m=byAction.get(turn?.action);
    if(!m||!active)return f;
    if(s===m.side){
      const target=()=>m.contact??=contactPoint(frameAt(m.target,m.at,m.turn),m.target,m.outcome.bodyPartKey);
      if(m.attack.martialArtId==='sword_falling_plum'&&['回风斩','寒枝点雪'].includes(m.attack.move)){
        f=windUp(f,m,t,()=>{
          const [x,y]=target();
          return [m.dir*(x-get(m.side,m.at).x),y-324];
        });
        f.followEdge=true;
      }else f=release(f,m,t,target);
    }else if(m.dodge){
      // Give a successful slip some daylight. Never steer the attacking
      // weapon towards a target which has already stepped aside.
      const age=t-m.at;
      const amount=m.cast?0:m.attack.weaponType==='palm'?28:30;
      const w=ease(age,-280,-50)*(1-ease(age,60,362));
      if(w)f={...f,x:f.x+m.dir*amount*w};
    }
    return f;
  }
  return {...base,frameAt};
}

// Legacy falling-plum effects used an unrelated fixed-height arc. Follow
// the blade instead, leaving no horizontal slash at a dodging target.
export function followEdge(ctx,at,time,outcome,side){
  const age=time-outcome.time,dodge=outcome.type==='dodge';
  const fade=dodge?116:229,span=dodge?53:150;
  if(age< -span||age>fade)return;
  const end=Math.min(time,outcome.time),points=[];
  for(let j=19;j>=0;j--){
    const t=end-j*span/19,f=at(t),p=f.pose;
    const [x,y]=p.points[6],a=p.sword,r=dodge?97:76;
    points.push(projectJoint(f,side,[x+r*Math.cos(a),y+r*Math.sin(a)]));
  }
  const alpha=Math.min(1,(age+span)/62,1-Math.max(0,age-18)/(fade-18));
  dryStroke(ctx,points,dodge?6.8:12.4,'#536678',alpha*(dodge?.58:.76));
}
