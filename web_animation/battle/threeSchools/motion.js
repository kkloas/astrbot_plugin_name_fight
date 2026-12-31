import {spearSpan} from './gear.js'
import {drawClear} from './hands.js'
import {steps,hands,hit,kind} from './forms.js'
import {phase,polar,pi,R,mix,sample,add} from './math.js'
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]]
const lerp=(a,b,s)=>[mix(a[0],b[0],s),mix(a[1],b[1],s)]
function limit(pt,root,r=79.8){
 const d=Math.hypot(...sub(pt,root))
 return d>r?lerp(root,pt,r/d):pt
}
function rig(row,i,t,grip,projection=1){
 const [bx,by,fx,fy,weight,desired,pitch,lift,yaw]=row
 const x=mix(bx,fx,weight),a=pitch*R
 const clearance=(foot,y)=>Math.sqrt(Math.max(0,95.5**2-(x-foot)**2))+y
 const h=Math.min(desired,clearance(bx,by),clearance(fx,fy))
 const hip=[0,-h],neck=add(hip,polar(52,a-pi/2))
 const head=add(neck,polar(21,a*.54-pi/2))
 const roots=[-1,1].map(j=>add(neck,polar(10*j*yaw,a)))
 const world=pt=>add([x,-lift],pt)
 const local=(dx,dy)=>add(neck,[dx,dy])
 function knee(foot,y){
   const ankle=[foot-x,-y],d=Math.hypot(...sub(ankle,hip))
   const depth=Math.sqrt(Math.max(0,48**2-d*d/4))
   const sign=i===5?Math.tanh(2*yaw):1
   const joint=add(lerp(hip,ankle,.5),[(h-y)*sign*depth/d,-ankle[0]*depth/d*sign])
   if(joint[1]<-3)return [joint,ankle]
   // After lifting a low knee off the ground, keep its distance from
   // the planted ankle within the projected 48-unit shin.
   joint[1]=-3
   const span=Math.sqrt(Math.max(0,48**2-(ankle[1]+3)**2))
   joint[0]=Math.max(ankle[0]-span,Math.min(ankle[0]+span,joint[0]))
   return [joint,ankle]
 }
 let front,back,line,len=0,saya,slide=0,view=1,point,tail=0
 const [u,v,w,z,q,r]=grip
 if(i===0||i===4||i===5){
   line=w*R
   const half=i===0?16:z/2
   const shift=polar(half*projection,line)
   let center=i===0?sub(local(u,v),shift):local(u,v)
   // Project the common grip midpoint into both reach discs. This keeps
   // both palms on the handle through overhead rotations and sliding thrusts.
   for(let n=0;n<6;n++){
     center=limit(center,add(roots[0],shift))
     center=limit(center,sub(roots[1],shift))
   }
   front=add(center,shift);back=sub(center,shift)
   tail=i===0?42:q+z
   len=i===0?140:spearSpan-tail
   if(i===0)saya={at:world(add(hip,[2,-8])),angle:-.18}
 }else if(i===1){
   slide=Math.min(1,u)
   line=v*R
   view=w*(1-.16*(1-phase(t,drawClear,105)+phase(t,2290,130)))
   len=140;tail=42
   front=limit(local(z,q),roots[1])
   const mouth=sub(front,polar((12+128*slide)*.84,line))
   const release=phase(t,drawClear,172)*(1-phase(t,2280,140))
   back=lerp(mouth,add(hip,[-34,-14]),release)
   saya={at:world(back),angle:mix(line,-.22,release)}
   // After the crossing cut, keep the feet and torso on the same rig.
   // Roll the closed hilt out of depth before exposing the edge, then
   // take the same 13-unit two-handed grip as the regular guard.
   if(t>2910){
     const recover=phase(t,2910,357),roll=phase(t,2910,228)
     line=mix(line,-.34,recover)
     front=lerp(front,local(51,38-9*Math.sin(pi*recover)),recover)
     view=mix(view,1,roll)
     slide=mix(slide,1,phase(t,3020,235))
     back=lerp(back,sub(front,polar(13,line)),recover)
     saya={at:lerp(saya.at,world(add(hip,[2,-8])),recover),angle:mix(saya.angle,-.18,recover)}
   }
 }else{
   line=w*R;len=104;tail=24
   front=add(roots[1],polar(80*Math.sin(v*R*.5),u*R))
   back=add(roots[0],polar(80*Math.sin(q*R*.5),z*R))
   point=r*R
 }
 const arms=[back,front].map((hand,j)=>{
   const root=roots[j],[dx,dy]=sub(hand,root),d=Math.max(.01,Math.hypot(dx,dy))
   const k=Math.sqrt(Math.max(0,40**2-d*d/4))
   // Rotate the plane of the elbow into depth when crossing the rib cage.
   const bend=Math.tanh((dx+(j?8:-8))/20)*k
   const elbow=add(lerp(root,hand,.5),[-dy*bend/d,dx*bend/d])
   return {root,hand,elbow,plant:0,palm:0,wrist:Math.atan2(hand[1]-elbow[1],hand[0]-elbow[0])}
 })
 // Turn in place without changing the world positions of wrists or feet.
 const pose={lean:0,limbs:arms,shoulders:roots,sword:line,points:[head,neck,hip,arms[0].elbow,back,arms[1].elbow,front,...knee(bx,by),...knee(fx,fy)]}
 if(i===5 && yaw<0){
   const mirror=([x,y])=>[-x,y]
   pose.facing=-1
   pose.points=pose.points.map(mirror)
   pose.shoulders=pose.shoulders.map(mirror)
   pose.limbs=pose.limbs.map(l=>({...l,root:mirror(l.root),hand:mirror(l.hand),elbow:mirror(l.elbow),wrist:pi-l.wrist}))
 }
 const hand=world(front),second=world(back)
 // The weapon points out of plane through the draw. Keep the tip above
 // the hand as it sweeps through the centre of the camera.
 let edgeAngle=line,axis=view*projection
 if(i===1 && t>drawClear && t<2420){
   const arc=-.43*(1-Math.min(1,Math.abs(view))) * phase(t,drawClear,42)*(1-phase(t,2390,30))
   axis=Math.hypot(view,arc)
   edgeAngle=line+Math.atan2(arc,view)
 }
 if(i===1 && t>2910 && t<3138){
   // The hilt remains visible when the edge points towards the camera.
   const arc=-.4*Math.sin(pi*phase(t,2910,228))
   axis=Math.hypot(view,arc)
   edgeAngle=line+Math.atan2(arc,view)
 }
 const pointAt=d=>add(hand,polar(axis*d,edgeAngle))
 return {x,lift,pose,hand,second,line,point,tail,len,view,saya,slide,axis,edgeAngle,
    tip:pointAt(len),butt:pointAt(-tail)}
}
export function frame(i,t,miss=false){
 const knd=kind[i]
 // Katana and jian already accelerate through their authored grip keys.
 // Let them carry past contact without freezing and catching up on recoil.
 // Retain the original planted impact for the spear.
 if(i>=16&&!miss&&t>hit){
   const delay=[35,41,69,75,54,56,46,71][i-16]
   t=Math.max(hit,t-delay*(1-phase(t,hit+delay,560)))
 }
 const keys=steps[i], row=sample(keys,t)
 // Lift during a travelling step. Keep the loaded ankle fixed and use a
 // shallower gliding step during the swordsman's approach.
 for(const j of [0,2]){
   const k=keys.findIndex(key=>key[0]>t)
   if(k<1)continue
   const l=keys[k-1],r=keys[k]
   if(l[j+2]||r[j+2]||l[8]||r[8])continue
   const travel=Math.abs(r[j+1]-l[j+1])
   if(travel<16)continue
   const air=Math.sin(Math.PI*(t-l[0])/(r[0]-l[0]))
   row[j+1]=air*air*Math.min(knd<2?5:14,travel*.19)
 }
 const g=sample(hands[i],t)
 if(i>=8&&i<=15){
   // The free arm follows the change of waist a little later. Smooth
   // angles in their continuous score space, never blended screen joints.
   const dt=i===13?86:55
   const pre=sample(hands[i],t-dt),lead=sample(hands[i],t+dt)
   g[3]=.43*pre[3]+.29*g[3]+.28*lead[3]
   g[5]=.44*pre[5]+.34*g[5]+.22*lead[5]
   // Relax into the final guard without sending the point out again.
   const exhale=phase(t,1740,333)*(1-phase(t,2080,347))
   row[5]-=1.9*exhale
   g[1]-=2*exhale
   g[2]+=1.4*exhale
   g[3]-=3*exhale
 }
 // A waist cut and the spiral feints turn partly out of the picture plane.
 const swivel=i===4?.72*phase(t,782,339)*(1-phase(t,1254,246))+.64*phase(t,1500,247)*(1-phase(t,1930,330)):
   i===20?.34*(Math.sin((t-513)*.017)**2)*phase(t,343,215)*(1-phase(t,1260,202)):0
 return rig(row,knd,t,g,1-swivel)
}
// Force, forward fold and loss of height vary with each strike.
// Keep the same initial spacing in both hit and evade previews.
const reactions=[
 [41,10,21],[53,19,24],[53,-33,8],[66,-23,10],[43,28,26],[18,-4,9],[55,22,32],[-91,23,12],
 [11,22,16],[48,-17,13],[64,27,34],[42,-28,12],[79,-30,14],[23,-13,8],[38,28,24],[58,31,33],
 [47,-24,10],[17,-29,31],[21,26,40],[76,25,23],[51,-21,18],[55,-30,6],[48,-27,13],[82,-38,13]
]
const depth=[13,28,25,9,38,-42,26,88,5,7,7,6,6,4,6,8,10,39,28,15,18,21,15,27]
export const centers=depth.map((d,i)=>frame(i,hit).tip[0]-d)
export function opponent(i,t,miss,pursuit=138){
 const guard=phase(t,460,760)*(1-phase(t,1680,906))
 const power=miss?0:phase(t,hit,i===13?80:i>=8&&i<16?128:159)*(1-phase(t,i===7?3100:1920,810))
 const evade=miss?phase(t,1110,370)*(1-phase(t,i===7?3400:1800,840)):0
 const pull=i===8?phase(t,1610,341)*(1-phase(t,2090,790))*(miss?0:1):0
 const chase=i===23?phase(t,520,910)*(1-phase(t,2000,920)):0
 const lifted=!miss&&[2,17,21].includes(i)?Math.sin(Math.PI*phase(t,hit,476))*(i===21?47:18):0
 const lift=evade*(i===7?198:i===17?96:58)+lifted
 const [distance,bow,sink]=reactions[i]
 const x=centers[i]+(i===23?pursuit*(1-chase):0)+evade*(i===7?-69:Math.min(134,843-centers[i]))+power*distance-75*pull
 const walk=Math.sin(chase*pi*2)
 const pitch=6+bow*power+21*pull-19*evade
 const fall=phase(t,hit+42,213)*(1-phase(t,1890,735))*(miss?0:1)
 const step=Math.sin(pi*phase(t,hit,239))*Math.min(1,Math.abs(distance)/60)*(miss?0:1)
 const row=[x-37-12*fall,Math.max(0,walk)*25+step*17,x+37+13*fall,Math.max(0,-walk)*25+lifted*.43,.5,77-sink*power-evade*14,pitch,lift,1]
 const recoil=i===5?-51:i===8?-12:bow>0?57:-19
 return rig(row,-1,t,[34-42*guard+recoil*power,124-10*guard+31*power,0,128-58*guard+(bow>0?46:86)*power,127+20*power,0])
}
export function impact(i){
 const f=frame(i,hit)
 const x=i===5?centers[i]-76:centers[i]
 return [x,f.hand[1]+(x-f.hand[0])*Math.tan(f.line)]
}
