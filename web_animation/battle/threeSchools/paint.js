import {tipTrail} from '../tipTrail.js'
import {inkFighter} from '../curvedFigure.js'
import {dryStroke,dryArc,flick} from '../dryBrush.js'
import {add,pi,phase,clamp,mix,polar} from './math.js'
import {frame as samplePose,impact} from './motion.js'
import {gear,sheath} from './gear.js'
import {hit,kind} from './forms.js'
import { inkAsset } from '../inkAssets.js'
const frame=(i,t,miss)=>samplePose([0,7,8,15,18,23][i],t,miss)
const kun=inkAsset('xiaoyao-kun',new URL('../assets/ink-xiaoyao-kun.png',import.meta.url))
const peng=inkAsset('xiaoyao-peng',new URL('../assets/ink-xiaoyao-peng.png',import.meta.url))
export const waitForSchoolAssets=()=>Promise.all([kun,peng].map(im=>im?.decode?.().catch(()=>{})))
const band=(t,s,m,e)=>phase(t,s,m-s)*(1-phase(t,m,e-m))
function silhouette(c,i,t,f,last,side){
 c.save();c.translate(0,-324)
 inkFighter(c,f.x,side,{...f.pose,facing:side==='a'?1:-1},t,'unarmed',1,-f.lift,false,'',[{x:last.x,lift:-last.lift}])
 c.restore()
 if(i>=0)gear(c,i,t,f,last)
}
function image(c,im,x,y,w,rot,a){
 if(a<=0||!im?.naturalWidth)return
 c.save();c.translate(x,y);c.rotate(rot);c.globalAlpha=a
 const h=w*im.height/im.width
 c.drawImage(im,-w/2,-h/2,w,h)
 c.restore()
}
function edge(c,i,t,f,miss){
 if(i===1){
   const flash=band(t,1424,1521,1819)
   c.save();c.globalAlpha=flash
   const x=clamp((t-1420)/170)*503+338
   const y=-74-(x-338)*.126
   flick(c,[319,-69],[x,y],9,'#192e4066')
   flick(c,[338,-74],[x,y],3.6,'#fafefb')
   flick(c,[x-35,y-3],[391,-84],1.6,'#ebfafa')
   for(let j=0;j<12;j++){
     const u=j*29,v=3*Math.sin(j*2)
     flick(c,[x-u,y+u*.126+v],[x-u-43,y+u*.126+v+6],1.1,'#29374c')
   }
   c.restore()
   const glint=band(t,1080,1200,1360)+band(t,2730,2900,3030)
   const [gx,gy]=f.saya.at
   c.save();c.globalAlpha=glint
   flick(c,[gx-22,gy+4],[gx+31,gy-4],3,'white')
   flick(c,[gx-2,gy-14],[gx+2,gy+13],2,'#fffdf4');c.restore()
   return
 }
 const a=band(t,1260,1493,1720)
 if(!a)return
 const flow=tipTrail(17,j=>frame(i,Math.min(1570,t)-(16-j)*9,miss).tip)
 dryStroke(c,flow,22,'#273a49',a*.81)
 dryStroke(c,flow.map(([x,y])=>[x+1,y-2]),5,'#ffffff',a)
}
function tao(c,i,t,f,miss){
 const flow=i===2?band(t,272,1045,1720):band(t,137,665,1167)
 const ink='#174949',jade='#679e90'
 if(flow>0){
   const u=i===2?phase(t,294,1954):phase(t,153,1025)
   const x=i===2?f.x+117:f.x+51,y=i===2?-126:-87
   const theta=-2.5+u*4.6
   const radius=i===2?100-40*phase(t,1441,518):81
   // Each brush follows the other across the same empty centre.
   for(let j=0;j<2;j++){
     const points=Array.from({length:40},(_,k)=>{
       const s=k/39,q=theta+s*3.54+j*pi
       return add([x,y],polar(radius*(.98-.47*s**3),q))
     })
     dryStroke(c,points,j?31:17,j?jade:ink,flow*.56,'tide')
     dryStroke(c,points.map(([x,y])=>[x+4,y-4]),9,j?'#ffffee':'#142f30',flow*.6)
   }
   image(c,kun,x,y,radius*2.36,theta+1.72,flow*.95)
 }
 if(i===3){
   const a=band(t,865,1318,1710)
   image(c,peng,f.x-7+56*phase(t,1000,606),-151-f.lift*.74,452,-.15+.24*phase(t,1195,443),a*.91)
 }
 const wave=band(t,382,1320,1840)
 if(wave){
   for(let j=0;j<3;j++){
     const path=Array.from({length:42},(_,k)=>{
       const s=k/41
       return [f.x-209+320*s,6-(10+8*j+8*Math.sin(8*s+t*.009+j))*(Math.sin(pi*s)**1.3)-f.lift*s*.82]
     })
     dryStroke(c,path,10-j*2,j===1?'#e0f3e6':jade,wave*.59,'tide')
   }
 }
 const pulse=i===2?band(t,632,1240,1870):band(t,1140,1494,1760)
 if(pulse>0){
   const stroke=tipTrail(27,k=>frame(i,t-(26-k)*(i===2?12:8),miss).tip)
   dryStroke(c,stroke,23,ink,pulse*.72,'tide')
   dryStroke(c,stroke.map(([x,y])=>[x+4,y]),5,'#faffee',pulse)
 }
 if(i===2)for(let j=0;j<14;j++){
    const v=phase(t,990+21*j,768),pt=add([f.x+76,-108],polar((1-v)*184+18,j*2.4+v*2.5))
    c.save();c.globalAlpha=Math.sin(v*pi)*.8
    flick(c,pt,add(pt,polar(13,j*2.4+v*2.5+2)),j%3+1,ink);c.restore()
 }
}
function spear(c,i,t,f,miss){
 const a=band(t,1325,1514,1690)
 if(a){
   const path=Array.from({length:16},(_,j)=>frame(i,t-9*(15-j),miss).tip)
   dryStroke(c,path,11,'#4b3429',a*.58)
 }
 for(const [start,x] of i===4?[[1490,480],[1570,655]]:[[1050,160],[1450,326]]){
   const u=phase(t,start,476)
   if(u<=0||u>=1)continue
   c.save();c.globalAlpha=(1-u)*.67
   for(let j=0;j<43;j++){
     const d=Math.sin(j*7.13)*u*121,y=-Math.sin(u*pi)*(5+36*(.5+.5*Math.cos(j*3.17)))
     flick(c,[x+d,4+y],[x+d*1.24,5+y*.88],1+j%3,j%3?'#624326':'#997351')
   }
   c.restore()
 }
}
function variations(c,id,t,f,miss,side){
 const trace=(time,length,n=22)=>{
   const tip=j=>samplePose(id,time-length*(1-j/(n-1)),miss).tip
   return id<16?tipTrail(n,tip):Array.from({length:n},(_,j)=>tip(j))
 }
 const a=band(t,1180,1488,1760),b=band(t,626,1185,1592)
 const [x,y]=impact(id)
 const up=phase(t,1020,474)
 const water=(pts,size,alpha,tone='#236561')=>dryStroke(c,pts,size,tone,alpha,'tide')
 if(id<8){
   const strength=id===5?band(t,1375,1500,1620):a
   if(id===3||id===4){
     c.save();c.globalAlpha=a
     const h=id===3?3:8
     flick(c,[f.tip[0]-302,f.tip[1]+h],f.tip,h+2,'#3748588f')
     flick(c,[f.tip[0]-228,f.tip[1]+h],f.tip,h*.7,'#f9feff')
     c.restore()
   }
   if(id===6){
     const n=band(t,1080,1287,1735)
     dryStroke(c,trace(Math.min(1325,t),223),19,'#354955',n*.89)
     c.save();c.globalAlpha=a*.65
     flick(c,[x-137,y+64],[x+29,y-29],4,'#354861')
     flick(c,[x-144,y+62],[x+18,y-23],2,'#fffef7')
     c.restore()
   }
   if(id===0||id===7)return edge(c,id===7?1:0,t,f,miss)
   if(strength>0){
     const path=trace(Math.min(t,1580),[0,181,159,134,174,89,171][id])
     dryStroke(c,path,id===5?11:19,'#233b51',strength*.81)
     dryStroke(c,path.map(([x,y])=>[x+2,y-1]),4,'#fffdf7',strength)
   }
   return
 }
 if(id>=16){
   if(id===18||id===23)return spear(c,id===18?4:5,t,f,miss)
   const ink='#77452c'
   if(a>0)dryStroke(c,trace(t,107),id===16?6:12,ink,a*.58)
   if(id===20||id===22){
     const burst=band(t,450,1100,1620)
     if(burst){
       const path=trace(t,id===22?172:218,30)
       dryStroke(c,path,id===22?9:13,'#9a3822',burst*.46,'feather')
       if(id===22)for(const k of [0,8,16,24]){
         c.save();c.globalAlpha=burst*.35
         flick(c,add(path[k],[-76,1]),path[k],4,'#9a3021')
         c.restore()
       }
     }
   }
   if(id===17||id===19||id===21){
     const start=id===21?1150:1320
     const v=phase(t,start,510)
     if(v&&v<1){
       c.save();c.globalAlpha=Math.sin(v*pi)*.66
       for(let j=0;j<29;j++){
         const d=120*Math.sin(j*47.6),z=4-Math.sin(pi*v)*(13+12*Math.cos(7*j))
         const px=(id===19?382:511)+d*v+80*v
         flick(c,[px,z],[px+d*.18,z-5],1.3+j%3,'#75533b')
       }
       c.restore()
     }
   }
   return
 }
 if(id===8||id===15)tao(c,id===8?2:3,t,f,miss)
 else{
   const ink=id===10?'#ad6b2c':'#174848'
   if(id===9){
     for(const [when,px] of [[490,300],[826,243],[1245,386],[1630,492]]){
       const u=phase(t,when,522)
       if(u>0&&u<1)for(let j=0;j<3;j++)dryArc(c,px,4,75*u+j*9,12*u+3*j,-.7,.93*pi*2,3-j*.7,ink,Math.sin(pi*u)*.65)
     }
   }
   if(id===10&&b){
     for(let j=0;j<6;j++){
       const q=(j-2.5)*.44*(1-up)
       const end=add(f.tip,[-(1-up)*Math.abs(j-2.5)*34,(1-up)*(j-2.5)*Math.min(37,Math.max(0,(f.tip[1]+330)/2.6))])
       const start=add(end,polar(-118,f.line+q))
       c.save();c.globalAlpha=b*.72
       flick(c,start,end,6,ink);flick(c,add(start,[2,0]),end,2.4,'#fff6cf')
       c.restore()
     }
   }
   if(id===11&&b){
     for(const lag of [126,278,463]){
       const ghost=samplePose(id,t-lag)
       c.save();c.globalAlpha=b*(.34-lag*.00043)
       silhouette(c,2,t-lag,ghost,samplePose(id,t-lag-71),side);c.restore()
     }
   }
   if(id===12&&a){
     const tail=add(f.tip,[-410,75])
     c.save();c.globalAlpha=a
     flick(c,tail,f.tip,17,'#42757770')
     flick(c,add(tail,[67,-11]),f.tip,6,'#fffef6')
     c.restore()
   }
   if(id===13&&b){
     const p=trace(Math.min(1330,t),327)
     water(p,16,b*(1-up))
     c.save();c.globalAlpha=b
     c.fillStyle='#faf8e6';c.beginPath();c.arc(...f.tip,2.4+6*(1-up),0,2*pi);c.fill()
     c.restore()
   }
   if(id===14&&b){
     for(const sign of [-1,1]){
       const path=Array.from({length:32},(_,j)=>{
         const p=j/31,r=3.7*p+t*.008
         return add([f.x+108,-132],polar((1-up*.85)*(113-36*p),r+(sign<0?pi:0)))
       })
       water(path,17,b*.78,sign<0?'#163539':'#7ab3a4')
     }
   }
   if(a)water(trace(Math.min(t,1570),id===13?61:161),id===13?7:21,a*.74,ink)
 }
 // The two washes collapse onto the contact. No impact seal on an evasion.
 if(!miss&&t>1350&&t<1710){
   const shrink=phase(t,1350,156),alpha=band(t,1350,1495,1710)
   for(const sign of [-1,1]){
     const points=Array.from({length:21},(_,j)=>{
       const s=j/20
       return [x-(1-s)*(106-57*shrink),y+sign*((1-shrink)*63+8)*Math.sin(pi*s)]
     })
     water(points,9,alpha*.76,sign<0?'#143c40':'#a9d3be')
   }
 }
}
function contact(c,id,t){
 const u=clamp((t-hit)/(id===13?185:278))
 if(t<hit||u===1)return
 const p=impact(id),sword=id>=8&&id<16
 const tone=id<8?'#253949':sword?id===10?'#a26225':'#143f42':'#6d3722'
 c.save();c.globalAlpha=(1-u)**1.5
 if(sword){
   const r=id===13?30:54
   const a=[.47,-.81,1.1,-.58,-.18,-.06,.61,.94][id-8]
   flick(c,add(p,polar(-r,a)),add(p,polar(r*.94,a)),8,tone)
   flick(c,add(p,polar(-r*1.12,a)),add(p,polar(r*.83,a)),3,'#fffdec')
   flick(c,add(p,polar(-r*.4,a+1.57)),add(p,polar(r*.56,a+1.57)),4,'#fffcdf')
 }
 for(let j=0;j<(id===13?10:22);j++){
   const a=j*2.4,r=(45+25*Math.sin(7*j))*(.18+Math.sqrt(u))
   const q=add(p,polar(r,a));q[1]+=26*u*u
   flick(c,q,add(q,polar(-r*.42,a)),1+j%3,j%3?tone:'#fffdf2')
 }
 c.restore()
}

// Keep the two grips and the weapon in the exact same authored coordinates.
// Translate the whole strike to bridge the real distance between actors.
export function drawSchoolLayer(c,shot,front,effects,low){
 const {id,t,f,dir,origin,miss,landed,alpha}=shot
 if(alpha<=0)return
 c.save()
 c.translate(origin,324)
 c.scale(dir,1)
 c.globalAlpha*=alpha
 if(front){
   gear(c,kind[id],t,f,samplePose(id,t-85,miss))
   if(effects && landed && !low){
     contact(c,id,t)
     if(id===7&&t>=2810&&t<=3020){
       // A small glint at the scabbard mouth, not a second cut in empty space.
       const a=Math.sin(pi*phase(t,2810,210)),[x,y]=f.saya.at
       dryStroke(c,[[x-12,y+5],[x,y],[x+12,y-5]],3,'#e6d8b3',a*.82)
     }
   }
 }else{
   if(effects&&!low)variations(c,id,t,f,!landed,dir===1?'a':'b')
   sheath(c,f)
 }
 c.restore()
}
