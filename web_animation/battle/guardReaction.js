// Incoming guard and follow-through share the hit clock. A raised guard is
// visual only. It cannot create a block or change a recorded outcome.
import { ease } from './choreography.js'
import { twoBone } from './sampleMotion.js'
import { constrainRig } from './rig.js'

const mix=(a,b,u)=>a+(b-a)*u
const blend=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)]
const phase=(t,a,b)=>ease((t-a)/(b-a))
const arc=(a,b,w)=>a+w*Math.atan2(Math.sin(b-a),Math.cos(b-a))
const towards=(p,d,a)=>[p[0]+d*Math.sin(a),p[1]-d*Math.cos(a)]
const orientation=(p,q)=>Math.atan2(q[0]-p[0],p[1]-q[1])
const safe=m=>m&&!m.dodge&&!m.save&&m.outcome.type==='damage'&&m.outcome.hpAfter>0&&m.outcome.amount>0

// At an impact the raised wrists are still there. First the original spine
// yields, then the hands are carried by that moving shoulder and open up.
// Blade/shaft grips rotate about the actual wrist, with no extra footfalls.
function cover(f,m,age,since,solve,time){
 const src=f.pose,p=src.points,wp=f.weapon
 const part=m.outcome.bodyPartKey, low=part==='leg', middle=part==='abdomen', high=part==='head'
 const deep=m.special||m.heavy
 const lash=wp==='whip',qin=wp==='zither',staff=wp==='spear',edge=wp==='heavy_sword'
 const katana=wp==='katana',double=staff||edge||katana
 const early=m.attack.martialArtId==='whip_baimang'||m.attack.martialArtId==='palm_xianglong'||(wp==='needles'&&deep)
 const start=m.attack.time-m.at-(wp==='needles'?258:early?140:deep?82:lash?68:28)
 const rise=phase(age,start,start+(wp==='needles'?315:lash?224:274))
 const wind=phase(age,start+12,-177)
 const catchUp=early?.7*phase(age,-438,-109)+.3*phase(age,-271,20):phase(age,-264,24)
 const push=phase(age,11,deep?183:lash?184:142)
 const bend=Math.sin(Math.PI*catchUp)
 const knock=Math.sin(Math.PI*push)
 const release=phase(age,deep?97:76,edge?(low?481:555):lash?360:deep?335:281)
 const handWeight=rise*(1-release)
 const carry=since===null?0:phase(since,138,413)*.77
 const chain=carry*(1-handWeight)
 const total=Math.max(chain+handWeight,edge?phase(age,252,366)*(1-phase(age,376,579)):0)
 if(total<=1e-6)return f
 const brace=wind*(1-phase(age,-151,deep?189:148))
 const crouch=brace*((low?16:qin?9:deep?14:10)+bend*3)
 const shift=brace*((low||middle?-3:-6)+3*catchUp)
 const hip=[p[2][0]+shift,p[2][1]+crouch]
 const spine=orientation(p[2],p[1])+brace*((low||middle?.185:qin?.14:.096)-.15*catchUp)
 const gaze=orientation(p[1],p[0])+brace*(qin?.36:high?.23:.17)
 const neck=towards(hip,Math.hypot(p[1][0]-p[2][0],p[1][1]-p[2][1]),spine)
 const head=towards(neck,Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1]),gaze)
 const at=(x,y)=>[neck[0]+x,neck[1]+y]
 const c=catchUp,j=push
 let lead,rear,angle=src.sword
 if(lash){
  // Keep the flexible end bundled. The free arm comes round in front on
  // the first punch. The next one rolls the opposite forearm up instead.
  if(high){
   lead=at(42-13*c+21*j,9-34*c+24*j-6*knock)
   rear=at(25+22*c-26*j,23-18*c+15*j)
  }else if(m.chain){
   lead=at(31+19*c-14*j,-14+25*c+26*j)
   rear=at(13+17*c-30*j,29-42*c+24*j)
  }else{
   lead=at(33+14*c+10*j,-10+17*c+22*j)
   rear=at(15+12*c-28*j,29-36*c+32*j-8*bend)
  }
 }else if(qin){
  // The board is fixed at (5,-83). Keep a hand on the strings as the
  // leading forearm comes up. A volley makes the player duck behind it.
  rear=[-24-7*c+6*j,-89+2*bend]
  lead=m.special ? at(51-18*c+20*j,14-39*c+26*j-9*bend)
                 : at(20+28*c-13*j,27-34*c+32*j-9*bend)
 }else if(wp==='needles'){
  // Fold the throwing wrist away from the cheek, outside the other arm.
  angle=-.61+.37*c+.45*j
  lead=at(36+6*c+11*j,16+8*c+15*j+6*bend)
  rear=at(57-(m.special?23:15)*c-13*j,4-(m.special?36:26)*c+23*j-8*bend)
 }else if(staff){
  // Raise the pole across the attack line. Both hands follow the shaft.
  angle=m.special ? -.49-.61*c+.79*j : -.34-.55*c+.68*j
  lead=at(33+12*c-16*j,13-19*c+18*j-6*bend)
 }else if(edge){
  // Check a low sweep with the flat. Turn the blade upright for a thrust.
  angle=low ? -.75+1.01*c+.025*j : -.61-.69*c+.64*j
  lead=low ? at(39+7*c-13*j,9+32*c+13*j)
           : at(39+7*c-16*j,25-4*c-17*j-5*bend)
 }else if(wp==='unarmed'){
  if(low||middle){
   lead=at(49-14*c+10*j,-7+(low?56:39)*c+13*j+5*bend)
   rear=at(14+23*c-18*j,27-42*c+38*j)
  }else if(m.attack.martialArtId==='whip_baimang'){
   lead=at(55-19*c+13*j,-5-28*c+45*j-5*bend)
   rear=at(14+34*c-25*j,27-28*c+15*j-8*bend)
  }else if(high&&deep){
   lead=at(54-22*c+23*j,-7-20*c+53*j)
   rear=at(18+27*c-26*j,21-30*c+9*j-10*bend)
  }else if(high){
   lead=at(38+14*c-11*j,15-16*c+29*j-5*bend)
   rear=at(12+29*c-19*j,25-47*c+16*j)
  }else{
   lead=at(39+15*c-24*j,-22+26*c+38*j)
   rear=at(13+19*c-31*j,21-32*c+23*j)
  }
 }else{
  // Short blades, brush, flute and paired tokens keep their own wrist.
  // Cross the cut for a high guard and turn the edge down for a low one.
  const short=wp==='brush'||wp==='tokens'||wp==='chakram'
  angle=(low?.23:high?-1.18:-.74)+(low?.28:-.33)*c+.39*j
  lead=at((short?39:47)-11*c-12*j,12+(low?36:high?-18:0)*c+18*j-7*bend)
  rear=at((wp==='tokens'?36:16)+11*c-17*j,32-(high?42:20)*c+14*j)
 }

 const a=arc(src.sword,angle,handWeight)
 // The wrist stays on a short moving guard between successive punches.
 // Preserve the underlying recovery, including its world-space retreat.
 const bridge=betweenPunches(since??0,at)
 const hand=blend(blend(p[6],bridge.lead,carry),lead,handWeight)
 let free=double?[hand[0]-(staff?61:katana?13:16)*Math.cos(a),hand[1]-(staff?61:katana?13:16)*Math.sin(a)]:
   blend(blend(p[4],bridge.rear,carry),rear,handWeight)
 if(edge){
  // Let the supporting hand release into a short open guard instead of
  // crossing the entire screen to match the bare-handed spear reaction.
  const support=handWeight*(1-phase(age,141,395))
  const open=phase(age,139,330)*(1-phase(age,359,579))
  const wrist=at(3-18*Math.sin(open*Math.PI),48+10*open)
  free=blend(blend(p[4],wrist,open),free,phase(support,0,.81))
 }else if(staff||katana)free=blend(p[4],free,phase(total,0,.74))
 const q=p.slice()
 q[0]=head;q[1]=neck;q[2]=hip;q[4]=free;q[6]=hand
 // Only socket and elbow solutions are needed. Disable the rest-stance
 // offset in the refiner, which was already applied by the stance.
 const arms=solve({...src,points:q},{time,lift:-24})
 const sockets=[0,1].map(i=>blend(src.shoulders?.[i]||p[1],arms.shoulders[i],total))
 for(const k of [3,5])q[k]=blend(p[k],arms.points[k],total)
 if(brace>0){
  for(const k of [8,10]){
   const [before]=twoBone(p[2],p[k],48,-1)
   const [after]=twoBone(hip,p[k],48,-1)
   q[k-1]=[p[k-1][0]+(after[0]-before[0])*(k===8?.62:1),p[k-1][1]+after[1]-before[1]]
  }
 }
 const pose={...src,points:q,shoulders:sockets,sword:a}
 if(lash&&src.whip?.length){
  const dx=hand[0]-p[6][0],dy=hand[1]-p[6][1]
  pose.whip=src.whip.map(([x,y],i,all)=>{
   const u=i/(all.length-1),gain=1-.7*ease(u)
   return [x+dx*gain,y+dy*gain+6*Math.sin(Math.PI*u)*handWeight*(bend-knock)]
  })
 }
 return {...f,pose}
}

function betweenPunches(age,at){
 const recover=phase(age,90,590)
 const fold=Math.sin(Math.PI*recover)
 const ready=phase(age,550,1410)
 return {lead:at(46-14*recover,18-25*recover+10*fold+17*ready),rear:at(10+17*recover+16*ready,34-10*recover-19*fold-21*ready)}
}

// Let the upper body settle over the planted legs after a fast knockback.
// Only the catch after the initial shock has follow-through. Sample the
// same battle deterministically so seeking has no dependence on frame rate.
function followRecoil(f,age,m,previous){
 const deep=m.heavy||m.special
 const w=phase(age,deep?168:125,deep?246:209)*(1-phase(age,307,462))
 if(!w||m.school||m.outcome.bodyPartKey==='leg')return f
 const poses=[f.pose,...[38,78,118].map(ms=>previous(ms).pose)]
 const weights=[1-.74*w,.31*w,.25*w,.18*w]
 const sum=fn=>poses.reduce((acc,p,i)=>acc+fn(p)*weights[i],0)
 const p=poses[0],q=p.points.slice(),hip=q[2]
 const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
 q[1]=towards(hip,mix(length(p.points[1],hip),52,w),sum(v=>orientation(v.points[2],v.points[1])))
 q[0]=towards(q[1],mix(length(p.points[0],p.points[1]),21,w),sum(v=>orientation(v.points[1],v.points[0])))
 const avg=fn=>[0,1].map(i=>sum(v=>fn(v)[i]))
 for(const k of [3,4,5,6])q[k]=avg(v=>v.points[k])
 const shoulders=[0,1].map(i=>avg(v=>v.shoulders?.[i]??v.points[1]))
 const sword=sum(v=>v.sword)
 if(f.weapon==='spear')q[4]=blend(q[4],[q[6][0]-61*Math.cos(sword),q[6][1]-61*Math.sin(sword)],w)
 const pose={...p,points:q,shoulders,sword}
 if(p.whip)pose.whip=p.whip.map(([x,y],k,a)=>{
  const lead=1-ease(k/(a.length-1))
  return [x+lead*(q[6][0]-p.points[6][0]),y+lead*(q[6][1]-p.points[6][1])]
 })
 return {...f,pose}
}

export function guardFrame(f,s,t,m,refinePose,previous){
 if(!safe(m)||s!==m.target||!f.armed||f.sheathed||f.school||f.river||f.arsenal||f.pose.limbs)return f
 const age=t-m.at
 const adjacent=age<0?m.incoming?.l:m.outgoing?.r
 const repeated=f.weapon==='whip'&&safe(adjacent)&&adjacent.target===s&&Math.abs(m.at-adjacent.at)<2240
 const since=repeated?t-(age<0?adjacent.at:m.at):null
 if(!repeated&&(age<m.attack.time-m.at-258||age>579))return f
 const settled=followRecoil(f,age,m,previous)
 return cover(settled,m,age,since,refinePose||constrainRig,t)
}
