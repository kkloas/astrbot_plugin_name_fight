import {moves} from './arsenalScores.js'
import {twoBone} from './sampleMotion.js'
export const pi=Math.PI,R=pi/180,clamp=n=>Math.max(0,Math.min(1,n)),mix=(a,b,t)=>a+(b-a)*t
export const ease=x=>clamp(x)**2*(3-2*clamp(x)),phase=(t,s,d)=>ease((t-s)/d)
export const add=([x,y],[u,v])=>[x+u,y+v],polar=(r,a)=>[r*Math.cos(a),r*Math.sin(a)]
// Tangents fall to zero at reversals. Progress through a moving contact stays continuous.
function sample(keys,t){
 let j=0
 while(j<keys.length-2&&keys[j+1][0]<t)j++
 const a=keys[j],b=keys[j+1],dt=b[0]-a[0],v=clamp((t-a[0])/dt)
 return a.slice(1).map((x,i)=>{
  const k=i+1
  function tangent(n){
   const l=keys[n-1],m=keys[n],r=keys[n+1]
   if(!l||!r)return 0
   const s=(m[k]-l[k])/(m[0]-l[0]),d=(r[k]-m[k])/(r[0]-m[0])
   return s*d>0?2*s*d/(s+d):0
  }
  return mix(x,b[k],ease(v))+v*(1-v)*dt*((1-v)*tangent(j)-v*tangent(j+1))
 })
}
function build(p,prior,lead,clock,idx){
 const [x,h,pitch,bx,by,fx,fy,a,flex,b,open]=p
 const angle=R*pitch,hip=[0,-h],neck=add(hip,polar(52,angle-pi/2))
 const head=add(neck,polar(21,angle*.67-pi/2))
 const arms=[b,a].map((d,j)=>{
  const k=j?7:9,flip=j?1:-1,turn=R*d,reach=R*(j?flex:open)
  const speed=Math.tanh((d-prior[k])/28)
  const root=add(add(neck,polar(flip*9,angle)),polar(j?6:5,lead[k]*R))
  const hand=add(root,polar(80*Math.sin(reach/2),turn))
  hand[1]=Math.min(-6,hand[1])
  const dx=hand[0]-root[0],dy=hand[1]-root[1],len=Math.hypot(dx,dy)
  // In profile the crook travels into depth when the hand sweeps across the chest.
  const bend=Math.tanh(2.35*Math.cos(turn)+flip*.54)
  const height=bend*Math.sqrt(Math.max(0,1600-len*len/4))
  const elbow=add(root,[dx*.5-dy*height/len,dy*.5+dx*height/len])
  elbow[1]=Math.min(-5,elbow[1])
  const flick=idx>=8&&idx<16?phase(clock,moves[idx].release-65,80)*(1-phase(clock,moves[idx].release+18,86)):0
  const wrist=Math.atan2(hand[1]-elbow[1],hand[0]-elbow[0])-.34*speed+R*(6*Math.sin(clock*.013+j*2)-flick*23)
  const palm=idx<8&&j?(phase(clock,moves[idx].release-12,42)*(1-phase(clock,moves[idx].catchTime-55,64))):1
  return {root,hand,elbow,plant:0,wrist,palm}
 })
 const [back,front]=arms
 const [bk,bf]=twoBone(hip,[bx-x,-by],48,-1),[fk,ff]=twoBone(hip,[fx-x,-fy],48,-1)
 for(const [knee,foot] of [[bk,bf],[fk,ff]])if(knee[1]>-4){
  knee[1]=-4
  const dx=Math.sqrt(Math.max(0,48*48-(foot[1]+4)**2))
  knee[0]=Math.max(foot[0]-dx,Math.min(foot[0]+dx,knee[0]))
 }
 return {x,h:-h,pose:{points:[head,neck,hip,back.elbow,back.hand,front.elbow,front.hand,bk,bf,fk,ff],
  lean:0,sword:front.wrist,shoulders:arms.map(l=>l.root),limbs:arms},
  hands:arms.map(l=>add([x,0],l.hand)),chest:add([x,0],neck)}
}
export function pose(i,t){
 const keys=moves[i].keys
 const current=sample(keys,t),past=sample(keys,t-40),next=sample(keys,t+43)
 // Forearm trails the shoulder. Absorb abrupt reversals without moving flight anchors.
 current[9]=current[9]*.58+past[9]*.3+next[9]*.12
 current[7]=current[7]*.8+past[7]*.12+next[7]*.08
 // 散花 plants both feet for the fan. Centre the weight over the original
 // stance as the needles land, independently of the distance to the target.
 if(i===8)current[0]=mix(current[0],205,phase(t,560,390)*(1-phase(t,950,410)))
 return build(current,past,next,t,i)
}
