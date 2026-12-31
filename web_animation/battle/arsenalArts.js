import { inkAsset } from './inkAssets.js';
import {moves,needleTiming,needleCounts,rand} from './arsenalScores.js'
import {pose,pi,add,mix,polar,clamp,phase,ease} from './arsenalMotion.js'
import {dryStroke,flick} from './dryBrush.js'
import {drawDharmaWheel,getWulunAsset} from './wulunArts.js'
const urls={
 blossom:new URL('./assets/ink-blossom.png',import.meta.url),
 orbit:new URL('./assets/ink-orbit.png',import.meta.url),
}
const loaded=Object.fromEntries(Object.entries(urls).map(([key,url])=>[key,inkAsset(key,url)]))
export const waitForArsenalAssets=()=>Promise.all(Object.values(loaded).map(img=>img?.decode?.().catch(()=>{})))
function paint(c,key,[x,y],w,h,alpha,a=0){
 const img=loaded[key]||getWulunAsset(key)
 if(!img?.naturalWidth||alpha<=.002)return
 c.save();c.translate(x,y);c.rotate(a);c.globalAlpha=clamp(alpha)
 c.drawImage(img,-w/2,-h/2,w,h);c.restore()
}
const between=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
function cubic(a,b,c,d,t){
 const h=between(b,c,t)
 return between(between(between(a,b,t),h,t),between(h,between(c,d,t),t),t)
}
const amber='#bb7126',dark='#412d21'
function sparks(c,from,age,life,n,v,colors,dir,spread,g=96){
 if(age<0||age>life)return
 c.save()
 for(let j=0;j<n;j++){
  const p=age/(life*(.55+.45*rand(j+51)))
  if(p>=1)continue
  const ang=dir+(rand(j+76)-.5)*spread,speed=v*(.25+.75*rand(j+71))
  const tip=q=>add(add(from,polar(speed*(1-(1-q)**2),ang)),[0,g*q*q])
  const xy=tip(p)
  if(xy[1]>6)continue
  c.globalAlpha=(1-p)**.8
  flick(c,tip(Math.max(0,p-.12)),xy,1.4+rand(j+18)*3.2,colors[j%colors.length])
 }
 c.restore()
}
function glow(c,p,d,a,col){
 if(a<=0)return
 c.save();c.globalAlpha=clamp(a)
 const g=c.createRadialGradient(...p,0,...p,d)
 g.addColorStop(0,'#fffbed');g.addColorStop(.3,col+'ae');g.addColorStop(1,col+'00')
 c.fillStyle=g;c.fillRect(p[0]-d,p[1]-d,d*2,d*2);c.restore()
}
function wheelPath(i,j,t,hit){
 const m=moves[i],second=i===3&&j===1,k=second?0:1
 const start=m.release+j*(i===7?55:i===6?34:31),end=m.catchTime+(i===3?j*38:0)
 const goal=[595+(hit?0:66),-m.goal]
 const grip=at=>pose(i,at).hands[k]
 const f0=grip(start),f1=grip(end)
 const fan=i>5
 if(t<=start||t>=end)return grip(t)
 const dest=add(goal,[0,(j-.5)*(i===3?22:fan?5:0)])
 if(t>=950){
  const u=clamp((t-950)/(end-950))
  if(i===2)return cubic(dest,[466,-108],[333,-177],f1,u)
  if(i===4)return cubic(dest,[520,-239],[316,-191],f1,u)
  return cubic(dest,[goal[0]+(i===1?-44:83),second?-56:-212],[347,second?-65:i===0?-77:-274],f1,u)
 }
 const u=clamp((t-start)/(950-start))
 switch(i){
  case 0:return u<.52?cubic(f0,[353,-29],[413,-15],[467,-15],u/.52):cubic([467,-15],[535,-14],[529,-34],dest,(u-.52)/.48)
  case 1:return u<.76?cubic(f0,[376,-333],[462,-276],[528,-25],u/.76):cubic([528,-25],[540,-26],[563,-36],dest,(u-.76)/.24)
  case 2:return u<.67?cubic(f0,[422,-198],[708,-207],[704,-120],u/.67):cubic([704,-120],[698,-72],[647,-85],dest,(u-.67)/.33)
  case 3:return cubic(f0,...(j?[[347,-16],[537,-5]]:[[355,-260],[524,-275]]),dest,u)
  case 4:{
   const orbit=at=>{const f=pose(i,at),a=(at-start)*.014+1.03;return add([f.x,f.h-18],[Math.sin(a)*110,Math.cos(a)*47])}
   if(t<806)return between(f0,orbit(t),phase(t,start,63))
   return cubic(orbit(806),[367,-81],[508,-101],dest,(t-806)/144)
  }
  case 5:return u<.45?cubic(f0,[426,-85],[425,-42],[453,-42],u/.45):between([453,-42],dest,(u-.45)/.55)
  case 6:{
   const arch=[376+72*j,-278+13*(j-2)**2],launch=698+j*38
   return t<launch?cubic(f0,[f0[0]+33,-273],add(arch,[-49,-23]),arch,ease((t-start)/(launch-start))):
    cubic(arch,add(arch,[21,-7]),[dest[0]-74+j*26,-178],dest,((t-launch)/(950-launch))**1.58)
  }
  case 7:{
   const a=-pi/2+2*pi*j/5
   const nest=at=>add([595,-131],polar(112+8*Math.cos((at-800)*.02),a+(at-803)*.004))
   if(t<792)return cubic(f0,[344,-300+j*16],add(nest(792),[-69,-35]),nest(792),ease((t-start)/(792-start)))
   return between(nest(t),dest,phase(t,817,133))
  }
 }
}
function wheels(c,i,t,age,f,hit,low,front,effects){
 const m=moves[i],n=i===3?2:i>5?5:1
 const strength=phase(t,m.release-172,150)*(1-phase(t,971,238))
 if(effects&&!front){
  if([4,6,7].includes(i)){
   const sun=i===4?[f.x,f.h-25]:i===7?[595,-133]:[511,-205]
   const w=i===4?276:i===6?251:309
   paint(c,'orbit',sun,w,w*(i===4?.55:1),.57*strength,t*.008)
   if(i===7)paint(c,'dharma-wheel',sun,222,222,.13*strength,-t*.002)
  }
  if(i===0||i===1||i===5){
   const impact=[747,849,0,0,0,770][i],pos=i===0?467:i===1?528:453
   sparks(c,[pos,0],t-impact,340,low?5:26,112,[amber,dark,'#d6a858'],-1.86,2.8)
   if(i===5&&t>impact){
    const x=mix(pos,595,clamp((t-impact)/180)),op=1-phase(t,951,285)
    dryStroke(c,[[444,-3],[485,3],[x,-1]],14,dark,.83*op)
    if(!low)sparks(c,[x,-5],t-impact,308,30,152,[amber,dark,'#9d4b20'],-2.66,1.28,51)
   }
  }
 }
 for(let j=0;j<n;j++){
  const start=m.release+j*(i===7?55:i===6?34:31),end=m.catchTime+(i===3?j*38:0)
  const point=at=>wheelPath(i,j,at,hit)
  const p=point(t),going=t>=start&&t<end
  const depth=i===4&&t>=start&&t<805?Math.cos((t-start)*.014+1.03)>0:!going||t<start+32||t> end-28||t>913
  if(front!==depth)continue
  let op=1
  if(i>5&&j)op=phase(t,start,48)*(1-phase(t,957,105))
  if(i>5&&hit)op*=(1-phase(t,952,99))+(j===0?phase(t,end-85,160):0)
  if(op<.01)continue
  const roll=t*.022+j
  const alive=phase(t,start-18,88)*(1-phase(t,end-110,108))
  const radius=mix(20,[19,27,23,22,36,44,25,34][i],alive)
  if(effects&&going){
   const pts=Array.from({length:low?8:17},(_,a)=>point(Math.max(start,t-(1-a/(low?7:16))*(i===4?172:88))))
   dryStroke(c,pts,i===5?27:13,j%2?'#524f48':dark,.83*op)
   dryStroke(c,pts.map(([x,y])=>[x,y-3]),5,j%2?'#d1c3a6':amber,.9*op)
   if(!low)paint(c,'orbit',p,radius*3.1,radius*2.8,.61*op,roll)
  }
  const squash=i===5?1:i===4?.47:i===0?.43:.82+.17*Math.cos(t*.014+j)
  drawDharmaWheel(c,...p,radius,roll,op,mix(.91,squash,alive),.28*Math.sin(roll*.34),j%2?'silver':'gold',false,false)
 }
 if(!effects||!front||age<0||!hit)return
 const p=[595,-m.goal],v=phase(age,0,92),fade=1-phase(age,54,327)
 if([4,6,7].includes(i))paint(c,'mandala-burst',p,(65+v*152),(65+v*152),fade*.83,age*.0045)
 else paint(c,'orbit',p,71+v*78,59+v*53,fade*.78,age*.012)
 glow(c,p,i===7?87:45,1-phase(age,0,179),'#edb555')
 sparks(c,p,age,418,low?9:i===7?63:30,i===7?162:95,[dark,amber,'#f8cf82','#903b1c'],-.48,5.8)
}

const silver='#263e50',ice='#f3f6ef'
function dart(c,p,angle,s,col,op){
 c.save();c.translate(...p);c.rotate(angle);c.scale(s,s);c.globalAlpha=clamp(op)
 flick(c,[-29,0],[1,0],2.35,col)
 flick(c,[-25,-.46],[0,-.46],.8,ice)
 c.fillStyle=col;c.beginPath();c.ellipse(-26,0,3.7,1.4,0,0,2*pi);c.fill()
 c.restore()
}
function petal(c,x,y,a,s,col,alpha){
 c.save();c.translate(x,y);c.rotate(a);c.scale(s,s*(.54+.42*Math.sin(a*2)))
 c.fillStyle='#fbfaf5';c.globalAlpha=clamp(alpha);c.strokeStyle=col;c.lineWidth=1.07
 c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-8,-10,-21,1,-15,4);c.bezierCurveTo(-15,11,-5,6,0,0);c.fill();c.stroke()
 flick(c,[0,0],[-12,3],1.2,col);c.restore()
}
function spec(i,j,count,goal){
 const m=moves[i],k=i-8,rain=k>=6
 const off=j-(count-1)/2,u=off/Math.max(1,(count-1)/2)
 const {back,spawn,lag}=needleTiming(i,j)
 const center=pose(i,spawn).hands[back?0:1]
 const y=-m.goal+u*[45,27,0,26,7,34,48,61][k],x=goal-1+(rain?(rand(j)-.5)*38:0)
 function point(t){
  const a=(t-spawn)/(950+lag-spawn)
  const v=clamp(a),b=Math.sin(v*pi),side=back?1:-1
  let dx=mix(center[0],x,a),dy=mix(center[1],y,a)
  if(rain){
   const mid=[(k===7?509:476)+(goal-595)*.74+u*(k===7?213:182),-299+64*u*u+rand(j+55)*34]
   const apex=.45+rand(j)*.13
   if(a<apex){
    const h=1-(1-a/apex)**1.9
    dx=mix(center[0],mid[0],h);dy=mix(center[1],mid[1],h)-13*b
   }else{
    const q=((a-apex)/(1-apex))**1.64
    dx=mix(mid[0],x,q);dy=mix(mid[1],y,q)-13*b
   }
  }else if(k===0)dy+=u*72*b
  else if(k===1)dy+=side*32*b
  else if(k===3)dy+=u*24*b
  else if(k===4)dy+=b*(26+off*10)
  else if(k===5)dy+=side*(37+5*(j%3))*b*Math.cos(v*pi*1.7)
  return [dx,dy]
 }
 return {point,spawn,lag}
}
const tracks=new Map()
function needles(c,i,t,age,f,hit,low,front,effects,goal){
 const m=moves[i],k=i-8,rain=k>=6
 const col=k===5?'#276d62':k===3?'#87392d':silver
 const count=needleCounts[k],time=age>=0?950+age:t
 const strength=phase(t,m.release-161,146)*(1-phase(t,891,261))
 if(!front){
  if(effects&&rain){
   const bloom=phase(t,m.release-165,270),q=k===7?258:182
   const center=k===7?[294,-190]:[360,-217]
   paint(c,'blossom',center,q*bloom,q*bloom,strength*.73,-.82+t*.002)
   if(!low)for(let j=0;j<(k===7?42:23);j++){
    const v=clamp((t-m.release+125-167*rand(j))/736)
    if(!v||v>=1)continue
    const p=add(center,[v*(158+339*rand(j+13)),(rand(j+3)-.54)*268*Math.sin(v*pi)+98*v*v])
    petal(c,...p,rand(j+34)*5+v*9,.38+rand(j+11)*.79,j%5?silver:'#995148',Math.sin(v*pi)*.78)
   }
  }else if(effects){
   const curl=pose(i,m.release-67).hands[1],w=54+strength*36
   if(k!==2)paint(c,'blossom',curl,w,w,strength*.46,.004*t)
   const line=Array.from({length:13},(_,j)=>pose(i,t-j*8).hands[1]).reverse()
   dryStroke(c,line,10,col,strength*.72)
  }
  // Keep one set of paths per move, replacing it on a viewport change.
  if(tracks.get(i)?.goal!==goal){
   tracks.set(i,{goal,paths:Array.from({length:count},(_,j)=>spec(i,j,count,goal))})
  }
  const all=tracks.get(i).paths
  all.forEach(({point,spawn,lag},j)=>{
   if(time<spawn || (low&&count>10&&j%2))return
   const elapsed=age-lag
   const a=1-phase(elapsed,0,hit?78:177)
   if(a<=0)return
   const end=hit?Math.min(950+lag,time):time
   const p=point(end),q=point(Math.max(spawn,end-5))
   const dir=Math.atan2(p[1]-q[1],p[0]-q[0])
   const tail=Array.from({length:9},(_,z)=>point(Math.max(spawn,end-(8-z)*(k===2?10:6))))
   if(effects)dryStroke(c,tail,k===2?11:rain?3:4.8,col,a*(rain?.52:.75))
   dart(c,p,dir,k===2?1.57:rain?.79:1.03,col,a)
   if(effects&&((rain&&j%4===0)||(k===0&&j%3===0)))petal(c,...tail[3],dir+t*.022+j*.8,.56,col,a*.82)
   if(effects&&hit&&elapsed>=0&&elapsed<135){
    const hitAt=point(950+lag)
    sparks(c,hitAt,elapsed,144,low?2:5,31,[col,ice,'#bc9380'],-.31,4.8,13)
   }
  })
  return
 }
 if(t<m.release)for(let n=-1;n<=1;n++){
  const a=f.pose.limbs[1].wrist+n*.23
  dart(c,add(f.hands[1],polar(23,a)),a,.78,col,.98)
 }
 if(!effects||!hit||age<0)return
 const v=phase(age,0,147),fade=1-phase(age,80,340),p=[goal,-m.goal],s=26+(rain?130:47)*v
 if(k!==2)paint(c,'blossom',p,s,s,.69*fade,-.6+age*.003)
 if(k===2)dryStroke(c,[[goal-48,p[1]+3],p,[goal+v*111,p[1]-3]],12,col,fade*.85)
 sparks(c,p,age,367,low?6:rain?31:14,77,[col,'#bd6355',ice,'#637883'],-.54,5.75,39)
 if(!low)for(let j=0;j<(rain?24:7);j++){
  const z=age/(364+rand(j+31)*250)
  if(z>1)continue
  const pos=add(add(p,polar((40+rand(j+2)*101)*(1-(1-z)**3),j*2.399)),[0,z*z*95])
  if(pos[1]<7)petal(c,...pos,z*8+j,.5+rand(j)*.64,j%5?col:'#944a3d',1-z)
 }
}

// The score uses a 390-unit gap and contact at 950 ms. Match the recorded
// outcome without stretching bones. Hold the wrist, not the post-hit sparks.
export function arsenalFrame(i,local,contact,hit,home,dir,gap){
 const age=local-contact
 const hold=hit?(i%8===7?82:i>=8?33:55):0
 const t=age<0?950*Math.max(0,local)/Math.max(1,contact):950+Math.max(0,age-hold)
 // Throws keep their authored steps. Extend the flight, not the shooter's stride.
 const goal=i>=8?205+gap:595
 const shift=i>=8?0:(gap-390)*phase(t,130,710)*(1-phase(t,1080,640))
 const origin=home+dir*(shift-205)
 const f=pose(i,t)
 return {x:home+dir*(shift+(f.x-205)),pose:f.pose,arsenal:{origin,dir,i,t,age,hit,f,goal}}
}
// Leave room beyond the target for the far wheel and the widest rain arc.
export function fitArsenal(ctx,{i,t,dir},width,reduced,anchor){
 if(width>700 || ![2,6,7,14,15].includes(i))return
 const weight=reduced?1:phase(t,125,330)*(1-phase(t,1110,465))
 const pullback=(i===7||i===15 ? .14 : .09)*weight
 // Preserve the caster's footing when the tracking camera already pans.
 ctx.translate(anchor===undefined ? width*pullback/2-dir*32*weight : anchor*pullback,324*pullback)
 ctx.scale(1-pullback,1-pullback)
}
export function drawArsenalLayer(ctx,frame,front,effects,low){
 const {origin,dir,i,t,age,hit,f}=frame
 ctx.save()
 // The painted wheel follows the hand through a low counter leap.
 ctx.translate(origin,324+(frame.lift??0))
 ctx.scale(dir,1)
 const layer=i<8?wheels:needles
 layer(ctx,i,t,age,f,hit,low,front,effects,frame.goal)
 ctx.restore()
}
