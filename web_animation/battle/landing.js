import {twoBone} from './sampleMotion.js'
import {fitSchool} from './threeSchools/replay.js'

import {fitArsenal} from './arsenalArts.js'
import {fitRiver} from './riverArts.js'

const mix=(a,b,t)=>a+(b-a)*t
const unit=t=>Math.max(0,Math.min(1,t))
const ease=(t,a,b)=>{const u=unit((t-a)/(b-a));return u*u*(3-2*u)}
const pair=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]

// Transform one fixed point through the shot without adding any shake.
function space(base,m,t,width){
 const cam=base.camera(t),scroll=base.scroll(t)
 let k=1,x=0
 if(m.custom){
  const a=base.frameAt(m.side,t,m.turn)
  const projection={translate(dx){x+=dx*k},scale(z){k*=z}}
  if(a.school)fitSchool(projection,a.school,width,false)
  if(a.arsenal)fitArsenal(projection,a.arsenal,width,false,a.x)
  if(a.river)fitRiver(projection,a.river,width,false)
 }
 return {cam,k,project:u=>((u-scroll)*k+x-cam.cx)*cam.z}
}
function landing(base,m,width){
 if(m.dodge||m.save||!(m.outcome.hpAfter>0)||!(m.outcome.amount>0))return
 const {at,dir,target,turn,stagger}=m,f=base.frameAt(target,at,turn),p=f.pose
 if(f.school||f.arsenal||f.river||p.limbs||Math.abs(f.lift)>.1||p.facing===-1)return
 const root=f.x+base.scroll(at),start=space(base,m,at,width).project(root)
 const w=m.weight,stop=170+72*w,end=stop+128+54*w
 const samples=[320,410,500].map(dt=>{
  const t=at+dt,v=space(base,m,t,width),g=base.frameAt(target,t,turn)
  return dir*(v.project(g.x+base.scroll(t))-start)
 })
 // A large authored step that already reads clearly needs no second step.
 const visible=Math.min(...samples)
 if(visible>=42)return
 const goal=20+28*w
 const add=Math.min(7+2*w,Math.max(0,.81*goal-visible)*.45)
 const distance=stagger+add,split=Math.min(distance*.88,32+15*w)
 const move=dir*(base.frameAt(target,at+680,turn).x+base.scroll(at+680)-root)-stagger
 const next=base.marks.find(n=>n.at>at)
 const hold=!!next&&!m.school&&!next.custom&&next.at-at>1600&&Math.abs(move)<6
 // Suppress the overlay if it would overlap an unusually early next contact.
 if(next&&next.at-at<1060)return
 const rush=unit((-move-36)/46)
 return {m,root,start,stop,end,add,distance,split,goal,hold,rush,ankles:[p.points[8],p.points[10]]}
}

// A stronger blow carries the stance along the floor. The rear leg catches
// the body and bears weight before the lead foot closes the stance.
function catchStep(f,plan,age,scroll){
 const {m,root,stop,end,add,distance,split,ankles}=plan
 const back=ease(age,12,stop),front=ease(age,stop-5,end)
 const drag=(distance-split)*ease(age,16,stop)
 const land=[drag+split*back,drag+split*front]
 const sink=Math.sin(Math.PI*ease(age,14,end+32))
 const travel=(land[0]+land[1])*.5+3.5*sink
 // Blend back into the next existing stride. No offset persists at the
 // next weapon reveal, pre-contact guard, strike or replay boundary.
 const handoff=ease(age,end+12*(1-plan.rush),end+235+58*plan.rush)
 const carry=add*(1-(plan.hold?ease(age,1010,1420):ease(age,end+105,875)))
 const x=mix(root+m.dir*travel-scroll,f.x+m.dir*carry,handoff)
 const blend=1-handoff
 if(blend<=0)return {...f,x}
 const p=f.pose,q=p.points.map(pt=>[...pt])
 const goals=ankles.map(([u,v],i)=>{
  const phase=i?front:back
  const low=m.outcome.bodyPartKey==='leg'
  const lift=i?(low?9:5)+4*m.weight:(low?6:8)+5*m.weight
  return pair([u+travel-land[i],v-lift*Math.sin(Math.PI*phase)],q[i?10:8],handoff)
 })
 // Keep both ankle contacts within a 48+48 leg, using knee flexion
 // instead of stretching the shins. The original torso recoil survives.
 const hip=q[2]
 // Keep the knee above the floor even in a deep crouching reaction.
 const desired=2.7*sink,limit=-49-hip[1]
 let down=(desired+limit-Math.hypot(desired-limit,3))*.5*blend*ease(age,0,60)
 for(const [u,v] of goals)down=Math.max(down,(v-hip[1]-Math.sqrt(Math.max(0,93.9**2-(u-hip[0])**2)))*blend)
 goals[0][1]-=6*plan.rush*Math.sin(Math.PI*handoff)
 for(let i=0;i<=6;i++)q[i][1]+=down
 const pose={...p,points:q}
 if(p.whip)pose.whip=p.whip.map(([u,v],i,a)=>[u,v+down*(1-i/a.length)])
 if(p.shoulders)pose.shoulders=p.shoulders.map(([u,v])=>[u,v+down])
 for(let i=0;i<2;i++){
  const j=7+2*i
  const [knee,ankle]=twoBone(hip,goals[i],48,-1)
  q[j+1]=pair(goals[i],ankle,blend)
  const joint=pair(q[j],knee,ease(age,0,108)*blend)
  // The animated shin and the incoming thigh may use different axes.
  // Keep the blended knee inside both reach discs during that transfer.
  const foot=q[j+1],dx=foot[0]-hip[0],dy=foot[1]-hip[1],d=Math.hypot(dx,dy)||1
  const along=Math.min(48,Math.max(d-48,((joint[0]-hip[0])*dx+(joint[1]-hip[1])*dy)/d))
  const limit=Math.sqrt(Math.max(0,48**2-Math.max(along,d-along)**2))
  const across=Math.max(-limit,Math.min(limit,((joint[1]-hip[1])*dx-(joint[0]-hip[0])*dy)/d))
  q[j]=[hip[0]+(dx*along-dy*across)/d,hip[1]+(dy*along+dx*across)/d]
 }
 return {...f,x,pose,lift:f.lift*handoff}
}

// Plan on first use to keep long matches cheap to open. Projection samples
// the uncorrected path, so looking ahead cannot feed back into the camera.
export function withLandings(base,width,longSide){
 const planned=new Map()
 function active(t){
  const m=base.marks.findLast(h=>h.at<t)
  if(!m||t-m.at>=1420)return
  if(!planned.has(m))planned.set(m,landing(base,m,width))
  return planned.get(m)
 }
 function frameAt(s,t,turn){
  const f=base.frameAt(s,t,turn),p=active(t)
  if(!p||s!==p.m.target||t-p.m.at>=(p.hold?1420:875)||f.school||f.arsenal||f.river||f.pose.limbs)return f
  return catchStep(f,p,t-p.m.at,base.scroll(t))
 }
 function camera(t){
  const p=active(t)
  if(!p||t-p.m.at>=1270||(p.m.cast&&p.m.side===longSide))return base.camera(t)
  const {m,start,root,distance,goal,end}=p,age=t-m.at
  // Measure the tracking loss at the contact point. Let the camera follow
  // only once the step is visible, then ease back into the original shot.
  const u=Math.min(age,490),v=space(base,m,m.at+u,width)
  const loss=m.dir*(start-v.project(root))
  const paid=.78*ease(u,14,p.stop)+.22*ease(u,p.stop,end)
  const free=Math.max(0,distance*v.k*v.cam.z-goal)*paid
  const shift=Math.max(0,Math.min(58,(loss-free)/v.cam.z))
  const c=age>490?base.camera(t):v.cam
  const linger=ease(age,0,46)*(1-ease(age,p.hold?560:490,1270))
  const catchUp=p.rush*(1-ease(m.weight,.56,.8))*19*ease(age,end+22,525)*(1-ease(age,537,830))
  const request=shift*linger+catchUp
  const room=base.panRoom(t,c,m.dir)
  return {...c,cx:c.cx-m.dir*Math.min(request,room)}
 }
 return {...base,frameAt,camera}
}
