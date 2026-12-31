import { inkAsset } from './inkAssets.js';
import {dryArc,dryStroke,flick} from './dryBrush.js';
import {qishangBody} from './qishangMotion.js';
import {drawTrigger,drawAura,drawFootwork} from './inkEffects.js';
import {drawCalligraphicFeather} from './holyMotion.js';
import {drawTaijiBaguaSeal} from './wuxiaMasterArts.js';
const innerIds=['evergreen_breath','iron_wall_art','blood_moon_skill','golden_wind_record','hunyuan_qigong','biyun_xinfa','xiantian_qigong','shenzhao_jing','jinzhong_zhao','jiayi_shengong','zixia_shengong','qiankun_danuoyi','taiji_xuanmo_gong','chixiao_shaxin_jue','xianglong_hunyuan_gong','jiuyin_zhenjing','bihai_xinjing','longxiang_banruo'];
const lightIds=['cloud_step','shadow_drift','earth_root','lightning_flash','phantom_lotus','swan_shadow','shadow_fragrance','wind_rider','star_shifter','taxue_wuhen','zongyun_ti','youlong_tabu','luoxuan_jiuying','qimen_bagua_bu','jialuoluo_shenfa'];
const innerLightAssets=typeof Image==='undefined'?{}:Object.fromEntries(['jiuyin-neigong','luoxuan-step','bihai-neigong','qimen-step','swan-wing','longxiang-phantom','jialuoluo-wing'].map(name=>{const image = inkAsset(name, new URL(`./assets/ink-${name}.png`,import.meta.url));return [name,image];}));
const hasInnerAsset=name=>Boolean(innerLightAssets[name]?.complete&&innerLightAssets[name].naturalWidth>0);
export function waitForInnerLightAssets(){const imgs=Object.values(innerLightAssets).filter(Boolean);if(!imgs.length)return Promise.resolve();return Promise.all(imgs.map(img=>{if(img.complete&&img.naturalWidth>0)return Promise.resolve();if(typeof img.decode==='function')return img.decode().catch(()=>{});return new Promise(resolve=>{img.addEventListener('load',()=>resolve(),{once:true});img.addEventListener('error',()=>resolve(),{once:true});});})).then(()=>{});}
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,p)=>a+(b-a)*p,seed=n=>{const x=Math.sin(n*127.1)*43758.54;return x-Math.floor(x)};
function line(ctx,pts,c,w=1,a=1){ctx.globalAlpha=Math.min(1, Math.pow(Math.max(0, (clamp(a))), .65) * 1.15);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();}
function ellipse(ctx,x,y,rx,ry,c,w=1,a=1){ctx.globalAlpha=Math.min(1, Math.pow(Math.max(0, (clamp(a))), .65) * 1.15);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);ctx.stroke();}
function dot(ctx,x,y,r,c,a=1){ctx.globalAlpha=Math.min(1, Math.pow(Math.max(0, (clamp(a))), .65) * 1.15);ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function shards(ctx,x,y,age,count,color){
 const p=clamp(age/1000),a=(1-p)*ease(age/65);
 if(a<=0)return;
 ctx.save();
 for(let j=0;j<count;j++){
  const an=j*2.399,dx=Math.cos(an),dy=Math.sin(an),v=45+seed(j)*105;
  const px=x+dx*v*p,py=y+dy*v*p+p*p*42,size=3+seed(j+20)*7;
  ctx.globalAlpha=a*(.5+seed(j+11)*.45);
  flick(ctx,[px-dx*size,py-dy*size],[px+dx*size,py+dy*size],1.4+seed(j)*2.6,j%3?color:'#b59158');
 }
 ctx.restore();
}
// A low sweep at the foot and two broken contours around the body.
function ripple(ctx,x,y,rx,ry,color,alpha){
 dryArc(ctx,x,y,rx,ry,-.48,3.68,2.8,color,alpha);
 dryArc(ctx,x,y,rx*.9,ry*.86,3.35,2.45,1.5,color,alpha*.65);
}
function mantle(ctx,x,y,rx,ry,color,alpha){
 dryArc(ctx,x,y,rx,ry,-1.28,2.94,4.8,color,alpha);
 dryArc(ctx,x,y,rx+4,ry+2,1.98,2.62,3.4,color,alpha*.84);
 dryArc(ctx,x,y,rx+9,ry+4,-.93,1.98,1.6,color,alpha*.65);
}
function crisisAura(ctx,time,alpha){
 mantle(ctx,0,2,38,67,'#a17d3e',alpha*.83);
 for(let j=0;j<12;j++){
  const a=j*Math.PI/6+time*.0006;
  dot(ctx,Math.cos(a)*42,Math.sin(a)*70,1.4,'#c8a566',alpha*.72);
 }
}
function leaf(ctx,x,y,s,angle,c,a){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=Math.min(1, Math.pow(Math.max(0, (clamp(a))), .65) * 1.15);ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(-s,0);ctx.quadraticCurveTo(0,-s*.6,s,0);ctx.quadraticCurveTo(0,s*.6,-s,0);ctx.fill();line(ctx,[[-s,0],[s,0]],'#c2a473',.6,a*.7);ctx.restore();}
function curve(ctx,points,c,w,a){ctx.globalAlpha=Math.min(1, Math.pow(Math.max(0, (clamp(a))), .65) * 1.15);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...points[0]);ctx.bezierCurveTo(...points[1],...points[2],...points[3]);ctx.stroke();}
function spiral(ctx,x,y,r,c,a,phase=0,flat=1){const pts=[];for(let j=0;j<=70;j++){const u=j/70,an=u*Math.PI*4+phase;pts.push([x+Math.cos(an)*r*u,y+Math.sin(an)*r*u*flat]);}dryStroke(ctx,pts,7,c,a);}
function body(ctx,f,fn){const b=qishangBody(f,f.dir);ctx.save();ctx.transform(...b.right,...b.down,...b.center);fn();ctx.restore();}
function motes(ctx,c,age,origin=[0,0],count=24,spread=65,up=false){const p=clamp(age/950);for(let j=0;j<count;j++){const a=j*2.399,r=spread*(.2+seed(j)*.8)*p,x=origin[0]+Math.cos(a)*r,y=origin[1]+(up?-p*(20+seed(j+11)*100):Math.sin(a)*r+p*p*20);dot(ctx,x,y,1+seed(j+31)*1.8,c,(1-p)*.8);}}
function mist(ctx,age,alpha,kind){
 const healing=kind==='healing',count=healing?16:13;
 const color=healing?'105,156,145':'132,54,43';
 ctx.save();
 for(let j=0;j<count;j++){
  const phase=(age/(healing?2700:1400)+seed(j+23))%1;
  const life=Math.sin(phase*Math.PI),angle=j*2.399+age*(healing?.00055:.0011);
  const radius=(healing?30:39)+seed(j+47)*27;
  const x=Math.cos(angle)*radius*(.65+phase*.35);
  const y=(healing?45:53)-phase*(healing?120:108)+Math.sin(angle)*12;
  const size=(healing?21:19)+seed(j+71)*18+phase*7;
  const gradient=ctx.createRadialGradient(x,y,0,x,y,size);
  gradient.addColorStop(0,`rgba(${color},${(healing?.16:.19)*life})`);
  gradient.addColorStop(.48,`rgba(${color},${(healing?.075:.085)*life})`);
  gradient.addColorStop(1,`rgba(${color},0)`);
  ctx.globalAlpha=clamp(alpha);ctx.fillStyle=gradient;
  ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();
}
function internal(ctx,i,f,t,layers,weak,otherX,isGuard=false){
 const age=t-900;if(age<0)return;
 const p=clamp(age/1150),open=ease(age/250),fade=1-ease((age-650)/600),persist=ease(age/250)*(1-ease((t-3100)/450));
 const c=['#588a50','#78867c','#a14854','#bf983b','#9e8e61','#51a298','#bca968','#e6bd63','#c29c45','#b56344','#9568a4','#668b99','#0ea5e9','#dc2626','#d97706','#7c3aed','#0d9488','#d97706'][i];
 // Keep the apparition upright even when the owner rolls or inverts.
 const anchor=i===17 ? (paint)=>{
  ctx.save();ctx.translate(f.x,224);paint();ctx.restore();
 } : (paint)=>body(ctx,f,paint);
 anchor(()=>{
  if(i===0){for(let j=0;j<18;j++){const q=clamp((age-j*17)/1020),a=j*2.399,x=Math.cos(a)*(53-25*q),y=64-q*145;curve(ctx,[[x,64],[x-17,23],[x+18,-10],[x,y]],c,1.2,fade*.22);leaf(ctx,x,y,6+seed(j)*5,a-q*2,c,fade*.85);}motes(ctx,c,age,[0,35],24,65,true);}
  if(i===1){
   // Same seven plates, with a dark pressed rim and a rubbed brass glint.
   for(let j=0;j<7;j++){
    const x=(j%3-1)*24,y=Math.floor(j/3)*27-32;
    ctx.globalAlpha=fade*.23;ctx.fillStyle='#546863';
    ctx.beginPath();ctx.moveTo(x-13,y-15);
    ctx.quadraticCurveTo(x,y-11,x+13,y-16);
    ctx.quadraticCurveTo(x+17,y+7,x,y+19);
    ctx.quadraticCurveTo(x-17,y+7,x-13,y-15);ctx.fill();
    ctx.globalAlpha=fade*.82;
    flick(ctx,[x-13,y-13],[x-4,y+16],3.6,'#384d4c');
    flick(ctx,[x+13,y-15],[x,y+19],2.5,'#667872');
    flick(ctx,[x,y-10],[x+2,y+9],1.8,'#bb9359');
   }
   motes(ctx,'#92825f',age,[30,0],16,80);
  }
  if(i===2){ctx.save();ctx.beginPath();ctx.ellipse(0,0,23,43,0,0,Math.PI*2);ctx.clip();for(let j=0;j<13;j+=2){const pts=[];for(let k=0;k<=16;k++){const u=k/16;pts.push([(j-6)*3.5+Math.sin(u*15+j)*3,(u-.5)*90]);}line(ctx,pts,j%3?'#993b47':'#76252f',j%3?1:1.8,fade*(.55+Math.sin(age*.016)*.15));}ctx.restore();for(let j=0;j<10;j++)dot(ctx,(seed(j)-.5)*28,(seed(j+40)-.5)*70,1.5,'#9d323d',fade*.85);}
  if(i===3){for(let j=0;j<9;j++){const a=j*2.399+age*.003,r=16+seed(j)*25;leaf(ctx,Math.cos(a)*r,Math.sin(a)*r,5+seed(j+20)*4,a,c,fade*.8);}spiral(ctx,0,0,45,c,fade*.78,age*.005);}
  if(i===4){
   const squeeze=1-Math.sin(p*Math.PI)*.25;
   mantle(ctx,0,0,43*open*squeeze,54*open,c,fade*open);
   motes(ctx,c,age,[25,0],16,75);
  }
  if(i===5){const linger=ease(age/240)*(1-ease((age-1650)/950));mist(ctx,age,linger,'healing');for(let j=0;j<10;j++){const q=(age/1900+seed(j+90))%1,a=j*2.399+age*.0004,r=25+seed(j+111)*38;dot(ctx,Math.cos(a)*r,45-q*105,0.8+seed(j+130),c,linger*.3*Math.sin(q*Math.PI));}}
  if(i===6){crisisAura(ctx,age,persist);motes(ctx,c,age,[0,20],15,50,true);}
  if(i===8){
   const color=weak?'#a35439':'#a67b36',shake=Math.sin(age*.05)*(1-p)*3;
   ctx.translate(shake,0);
   for(const side of [-1,1]){
    const bell=Array.from({length:23},(_,k)=>{
     const u=k/22;
     return [side*(39*(1-(1-u)**3)+8*u**5),-70+142*u*u];
    });
    dryStroke(ctx,bell,15,color,fade);
   }
   ripple(ctx,0,72,48,8,color,fade);
   dryArc(ctx,0,79,45+open*52,11,-.35,3.9,2.7,color,fade*.68);
   if(weak){
    line(ctx,[[-4,9],[10,19],[-5,29],[9,39]],'#a73d2f',3,fade);
    motes(ctx,'#b88945',age,[0,24],18,60);
   }
  }
  if(i===11){for(let j=0;j<2;j++){const a=age*.007+j*Math.PI;const pts=[];for(let n=0;n<=42;n++){const an=a+n/42*Math.PI*1.5,r=34+n*.25;pts.push([Math.cos(an)*r,Math.sin(an)*r]);}dryStroke(ctx,pts,j?8:13,j?'#859582':'#385866',fade*.9);}motes(ctx,c,age,[25,-5],16,45);}
  if(i===12){drawTaijiBaguaSeal(ctx,0,-4,38*open,age*.0045,c,fade*.9,false);motes(ctx,'#38bdf8',age,[0,0],22,55);}
  if(i===13){mist(ctx,age,fade*open,'crimson');for(let j=0;j<9;j++){const q=(age/1100+seed(j+200))%1,a=j*2.399+age*.001,r=20+seed(j+220)*32;dot(ctx,Math.cos(a)*r,45-q*100,0.7+seed(j+240),j%3?'#a94e37':'#d58b51',fade*open*.45*Math.sin(q*Math.PI));}}
  if(i===14){mantle(ctx,0,4,39,66,'#ad7936',persist*.76);for(let j=0;j<2;j++){const a=age*.006+j*Math.PI;const pts=[];for(let n=0;n<=32;n++){const an=a+n/32*Math.PI*1.35,r=28+n*.4;pts.push([Math.cos(an)*r,Math.sin(an)*r*1.18]);}dryStroke(ctx,pts,j?7:10,j?'#b98438':'#332c22',fade*.72);}motes(ctx,'#c39552',age,[0,16],20,54,true);}
  if(i===15){if(isGuard){if(age<420){const gf=Math.sin(clamp(age/420)*Math.PI);ellipse(ctx,0,2,34,52,'#7c3aed',1.4,gf*.24);}}else{if(hasInnerAsset('jiuyin-neigong')){const img=innerLightAssets['jiuyin-neigong'],outer=158*open,inner=106*open;const g=ctx.createRadialGradient(0,-4,10,0,-4,outer*.60);g.addColorStop(0,`rgba(221,214,254,${clamp(fade*.28)})`);g.addColorStop(.5,`rgba(124,58,237,${clamp(fade*.18)})`);g.addColorStop(1,'rgba(124,58,237,0)');ctx.fillStyle=g;ctx.globalAlpha=1;ctx.beginPath();ctx.arc(0,-4,outer*.60,0,Math.PI*2);ctx.fill();ctx.save();ctx.translate(0,-4);ctx.rotate(age*.0024);ctx.globalAlpha=clamp(fade*.76);ctx.drawImage(img,-outer*.5,-outer*.5,outer,outer);ctx.restore();ctx.save();ctx.translate(0,-4);ctx.rotate(-age*.0036);ctx.globalAlpha=clamp(fade*.50);ctx.drawImage(img,-inner*.5,-inner*.5,inner,inner);ctx.restore();}else{for(let j=0;j<2;j++){const rot=age*.0055+j*Math.PI;const pts=[];for(let n=0;n<=38;n++){const u=n/38,an=rot+u*Math.PI*2.2,r=(20+u*30)*open;pts.push([Math.cos(an)*r,Math.sin(an)*r*1.25]);}line(ctx,pts,j?'#c4b5fd':'#7c3aed',j?1.8:3.0,fade*.82);}for(let j=0;j<8;j++){const an=j*Math.PI/4+age*.002,r0=20*open,r1=(48+12*Math.sin(age*.008+j))*open;line(ctx,[[Math.cos(an)*r0,Math.sin(an)*r0*1.1],[Math.cos(an)*r1,Math.sin(an)*r1*1.1]],j%2?'#f1f5f9':'#a78bfa',1.3,fade*.62);}}motes(ctx,'#f1f5f9',age,[0,28],22,52,true);motes(ctx,'#a78bfa',age,[0,22],18,62,true);}}
  if(i===16){if(isGuard){if(age<420){const gf=Math.sin(clamp(age/420)*Math.PI);ellipse(ctx,0,2,34,52,'#0d9488',1.4,gf*.24);}}else{if(hasInnerAsset('bihai-neigong')){const img=innerLightAssets['bihai-neigong'],outer=164*open,inner=108*open;const g=ctx.createRadialGradient(0,-4,10,0,-4,outer*.60);g.addColorStop(0,`rgba(94,234,212,${clamp(fade*.30)})`);g.addColorStop(.5,`rgba(13,148,136,${clamp(fade*.20)})`);g.addColorStop(1,'rgba(13,148,136,0)');ctx.fillStyle=g;ctx.globalAlpha=1;ctx.beginPath();ctx.arc(0,-4,outer*.60,0,Math.PI*2);ctx.fill();ctx.save();ctx.translate(0,-4);ctx.rotate(age*.0022);ctx.globalAlpha=clamp(fade*.84);ctx.drawImage(img,-outer*.5,-outer*.5,outer,outer);ctx.restore();ctx.save();ctx.translate(0,-4);ctx.rotate(-age*.0032);ctx.globalAlpha=clamp(fade*.56);ctx.drawImage(img,-inner*.5,-inner*.5,inner,inner);ctx.restore();}else{for(let j=0;j<2;j++){const rot=age*.005+j*Math.PI;const pts=[];for(let n=0;n<=38;n++){const u=n/38,an=rot+u*Math.PI*2.2,r=(20+u*32)*open;pts.push([Math.cos(an)*r,Math.sin(an)*r*1.2]);}line(ctx,pts,j?'#fda4af':'#0d9488',j?1.8:3.0,fade*.84);}for(let j=0;j<8;j++){const an=j*Math.PI/4+age*.002,r0=20*open,r1=(48+10*Math.sin(age*.007+j))*open;line(ctx,[[Math.cos(an)*r0,Math.sin(an)*r0*1.1],[Math.cos(an)*r1,Math.sin(an)*r1*1.1]],j%2?'#5eead4':'#fda4af',1.3,fade*.68);}}motes(ctx,'#5eead4',age,[0,28],22,56,true);motes(ctx,'#fda4af',age,[0,20],14,64,true);}}
  if(i===17){if(isGuard){if(age<360){const gf=Math.sin(clamp(age/360)*Math.PI);line(ctx,[[-22,-26],[-16,-50]],'#fbbf24',1.8,gf*.30);line(ctx,[[22,-26],[16,-50]],'#fbbf24',1.8,gf*.30);}}else{const sc=.94+Math.min(4,layers-1)*.058,pw=164*sc,ph=238*sc,rise=ease(age/320)*14;const g=ctx.createRadialGradient(-20,-58-rise,18,-20,-58-rise,pw*.68);g.addColorStop(0,`rgba(251,191,36,${clamp(fade*.18)})`);g.addColorStop(.52,`rgba(217,119,6,${clamp(fade*.09)})`);g.addColorStop(1,'rgba(217,119,6,0)');ctx.fillStyle=g;ctx.globalAlpha=1;ctx.beginPath();ctx.arc(-20,-58-rise,pw*.68,0,Math.PI*2);ctx.fill();if(hasInnerAsset('longxiang-phantom')){ctx.save();ctx.translate(-20,82-rise);ctx.globalAlpha=clamp(fade*.32);ctx.drawImage(innerLightAssets['longxiang-phantom'],-pw*.5,-ph,pw,ph);ctx.restore();}else{for(let j=0;j<3;j++){const ox=(j-1)*26;line(ctx,[[ox,58-rise],[ox+(j-1)*12,-14-rise],[ox*1.3,-82-rise*1.2]],j===1?'#fbbf24':'#d97706',j===1?2.8:1.8,fade*.34);}}for(let j=0;j<10;j++){const u=(age/1150+seed(j+310))%1,ox=(seed(j+330)-.5)*96*sc;line(ctx,[[ox,54-u*150*sc],[ox,40-u*150*sc]],j%2?'#fbbf24':'#d97706',1.2,fade*Math.sin(u*Math.PI)*.42);}motes(ctx,'#fbbf24',age,[0,34],12,56,true);}}
 });
 // Replenishment travels back to its owner; counterforce travels toward the attacker.
 if(i===0)ripple(ctx,f.x,326,35+open*28,7+open*4,c,fade*.78);
 if(i===1||i===8)shards(ctx,f.x+27,239,age,i===8?26:21,i===8?'#ac7f37':'#4b625e');
 if(i===2&&age<1150){for(let j=0;j<23;j++){const local=age-j*15;if(local<0)continue;const scatter=clamp(local/180),q=clamp((local-140)/650),a=j*2.399,r=15+j%5*6,sx=otherX+Math.cos(a)*r*scatter,sy=239+Math.sin(a)*r*scatter;ctx.globalAlpha=Math.min(1, Math.pow(Math.max(0, (fade*(1-q*.65)*.85)), .65) * 1.15);ctx.fillStyle=j%3?'#953140':'#b14b45';ctx.beginPath();ctx.ellipse(mix(sx,f.x,q),mix(sy,248,q)-Math.sin(q*Math.PI)*(15+j%4*8),2+j%3,1.2+j%2,a,0,Math.PI*2);ctx.fill();}}
 if(i===3&&age<1150){for(let j=0;j<18;j++){const q=clamp((age-j*18-90)/650);leaf(ctx,mix(otherX,f.x,q),230-Math.sin(q*Math.PI)*(18+j%4*11),3+j%3,q*5+j,c,fade*.8);}}
 if((i===4||i===11)&&age<1400){for(let j=0;j<6;j++){const local=age-75*j;if(local<0||local>850)continue;const q=local/850,r=i===11?10+(j%3)*10+q*12:22+q*21,x=mix(f.x+20,otherX,ease(q)),a=(1-q)*.75;dryArc(ctx,x,246,r,r,-1.55+.25*Math.sin(j),3.08,4.3,i===11&&j%2?'#748576':c,a);dryArc(ctx,x,246,r+4,r+4,-1.2,2.5,1.4,c,a*.63);}}
 if(i===12){ellipse(ctx,f.x,327,40+open*24,7+open*3,c,1.8,fade*.72);if(age<1300&&Math.abs(otherX-f.x)>25){for(let j=0;j<5;j++){const local=age-70*j;if(local<0||local>820)continue;const q=local/820,rx=mix(f.x+22,otherX,ease(q));drawTaijiBaguaSeal(ctx,rx,242,14+q*12,local*.008,c,(1-q)*.75,false);}}}
 if(i===13&&age<1150){for(let j=0;j<12;j++){const local=age-j*28;if(local<0)continue;const q=clamp(local/680),sx=mix(otherX,f.x,q),sy=mix(238,244,q)-Math.sin(q*Math.PI)*(22+(j%4)*9);dot(ctx,sx,sy,.8+seed(j+270),j%3?'#9e4135':'#c8834e',fade*Math.sin(q*Math.PI)*.55);}}
 if(i===14)ripple(ctx,f.x,327,42+open*26,7+open*4,'#ae803b',fade*.72);
 if(i===15){if(isGuard){if(age<420){const gf=Math.sin(clamp(age/420)*Math.PI);ellipse(ctx,f.x,327,32+gf*12,5,'#c4b5fd',1.1,gf*.28);}}else{if(hasInnerAsset('jiuyin-neigong')){const img=innerLightAssets['jiuyin-neigong'],gd=92+open*56;ctx.save();ctx.translate(f.x,327);ctx.scale(1,.22);ctx.rotate(age*.002);ctx.globalAlpha=clamp(fade*.84);ctx.drawImage(img,-gd*.5,-gd*.5,gd,gd);ctx.restore();}ellipse(ctx,f.x,327,36+open*26,6+open*3.5,'#7c3aed',2.2,fade*.78);ellipse(ctx,f.x,327,52+open*30,8.5+open*4,'#c4b5fd',1.2,fade*.62);}}
 if(i===16){if(isGuard){if(age<420){const gf=Math.sin(clamp(age/420)*Math.PI);ellipse(ctx,f.x,327,32+gf*12,5,'#5eead4',1.1,gf*.28);}}else{if(hasInnerAsset('bihai-neigong')){const img=innerLightAssets['bihai-neigong'],gd=96+open*58;ctx.save();ctx.translate(f.x,327);ctx.scale(1,.22);ctx.rotate(age*.0019);ctx.globalAlpha=clamp(fade*.86);ctx.drawImage(img,-gd*.5,-gd*.5,gd,gd);ctx.restore();}ellipse(ctx,f.x,327,38+open*28,6.5+open*3.5,'#0d9488',2.2,fade*.82);ellipse(ctx,f.x,327,54+open*32,9+open*4,'#5eead4',1.2,fade*.66);}}
 if(i===17&&!isGuard){const w=(42+open*48)*(1+Math.min(4,layers-1)*0.08);line(ctx,[[f.x-w,328],[f.x+w,328]],'#d97706',2.2,fade*.68);line(ctx,[[f.x-w*.65,331],[f.x+w*.65,331]],'#fbbf24',1.4,fade*.62);}
}
function foot(ctx,i,x,y,a,t,layers){
 if(i===0){
  // Two unequal cloud folds. Only the leading step leaves a lifted wisp.
  const drift=Math.sin(t*.007+x*.021)*3;
  dryStroke(ctx,[[x-60,y-2],[x-39,y-4],[x-24,y-12+drift],[x-9,y-6],[x+2,y-8],[x+14,y-2],[x+37,y-5]],12,'#49786f',a*.77,'tide');
  dryArc(ctx,x-20,y-8+drift,13,7,2.94,3.92,2.5,'#537e76',a*.8);
  dryStroke(ctx,[[x-38,y+1],[x-16,y+3],[x+9,y],[x+30,y+1]],5,'#77948a',a*.63);
  if(a>.6)dryArc(ctx,x+4,y-6,9,5,3.12,3.72,2,'#648e84',a);
 }
 if(i===1){
  // A low, split brush races along the ground and thins to a pointed shadow.
  const h=16+3*Math.sin(t*.021);
  dryStroke(ctx,[[x-82,y-h],[x-52,y-h+1],[x-34,y-h+5],[x-14,y-3],[x+6,y],[x+20,y-3]],15,'#304452',a*.8);
  ctx.save();ctx.globalAlpha=clamp(a*.74);
  flick(ctx,[x-29,y-4],[x-72,y-7],3.2,'#344753');
  flick(ctx,[x-3,y-2],[x-59,y-1],2,'#6e8086');
  ctx.restore();
 }
 if(i===2){
  for(let j=0;j<7;j++){
   const px=x+(seed(j)-.5)*65,py=y-seed(j+10)*11;
   leaf(ctx,px,py,2+seed(j)*4,j,'#86775c',a*.7);
  }
  ripple(ctx,x,y,35,5,'#76684e',a*.54);
 }
 if(i===3){
  const spark=.5+.5*Math.sin(t*.041+Math.sin(t*.017));
  const bolt=[[x-75,y-5],[x-48,y-7],[x-32,y-16-spark*5],[x-37,y-7],[x-16,y-11],[x-4,y-3],[x+15,y-5]];
  dryStroke(ctx,bolt,10,'#534e79',a*.9);
  ctx.save();ctx.globalAlpha=clamp(a*(.57+.36*spark));
  flick(ctx,bolt[2],bolt[3],2.6,'#fff7d9');
  flick(ctx,bolt[4],[x-34,y-29],2.7,'#887ba3');
  if(a>.55)for(let j=0;j<4;j++){
   const v=(t/230+seed(j))%1,dx=14+seed(j+9)*38;
   ctx.globalAlpha=clamp(a*(1-v));
   flick(ctx,[x-dx*v,y-45*v*(1-v)],[x-dx*v-6,y-45*v*(1-v)-5],2.6,'#9e733b');
  }
  ctx.restore();
 }
 if(i===4){
  for(let j=0;j<7;j++){
   const an=j*Math.PI/3.5;
   leaf(ctx,x+Math.cos(an)*12,y+Math.sin(an)*5,10+seed(j)*4,an,'#5e8873',a*.65);
  }
  ripple(ctx,x,y+3,34,6,'#688b7e',a*.58);
 }
 if(i===5){drawCalligraphicFeather(ctx,x,y,40,3.35,.12,'#527f78','#acbba0',a*.65);}
 if(i===6){for(let j=0;j<4;j++)leaf(ctx,x+(j-2)*10,y-8-seed(j)*13,5,j+t*.001,'#846b8e',a*.65);curve(ctx,[[x-30,y],[x-23,y-20],[x+18,y+9],[x+24,y-6]],'#695c78',7,a*.14);}
 if(i===7){
  for(let j=0;j<layers+2;j++){
   dryArc(ctx,x-23-j*3,y,62+j*4,54+j*8,Math.PI+.06*j,2.95-.11*j,j===0?5:2.1,'#527d73',a*(.63-j*.065));
  }
 }
 if(i===8){
  ctx.save();ctx.globalAlpha=clamp(a);
  flick(ctx,[x-9,y],[x+9,y],2.5,'#7d608c');
  flick(ctx,[x,y-11],[x,y+12],3.8,'#9579a2');
  ctx.restore();
  dot(ctx,x,y,1.9,'#f1e6ff',a);
 }
 if(i===9){
  ripple(ctx,x,y,24,4.5,'#527e93',a*.62);
  for(let k=0;k<4;k++){
   const an=k*Math.PI/2+t*.0015;
   dot(ctx,x+Math.cos(an)*11,y-3+Math.sin(an)*5,1.5,'#82acbd',a*.9);
  }
  dot(ctx,x,y-2,2.4,'#ffffff',a*.9);
 }
 if(i===10){
  for(let k=0;k<Math.min(4,layers+1);k++)
   dryArc(ctx,x-k*5,y-k*9,26-k*3,4.5,-.32,3.86,3.3,'#a24c39',a*(.8-k*.14));
  for(let k=0;k<5;k++)dot(ctx,x+(seed(k)-.5)*36,y-6-seed(k+9)*22,1.5,'#c38952',a*.8);
 }
 if(i===11){
  ripple(ctx,x,y,30,5.5,'#a57b34',a*.6);
  dryStroke(ctx,[[x-42,y-2],[x-24,y-9],[x-11,y-8],[x+6,y-2],[x+18,y-1],[x+32,y-4]],9,'#624c2b',a*.77);
  for(let k=0;k<4;k++)dot(ctx,x+(seed(k+50)-.5)*34,y-4-seed(k+70)*16,1.4,'#b68a42',a*.75);
 }
 if(i===12){ellipse(ctx,x,y,32,5.5,'#7c3aed',1.9,a*.68);ellipse(ctx,x,y,22,3.5,'#c4b5fd',1.1,a*.72);if(hasInnerAsset('luoxuan-step')){const img=innerLightAssets['luoxuan-step'];ctx.save();ctx.translate(x-10,y-14);ctx.rotate(Math.sin(t*.006)*.14);ctx.globalAlpha=clamp(a*.88);ctx.drawImage(img,-48,-22,96,44);ctx.restore();}else{curve(ctx,[[x-46,y-2],[x-22,y-20],[x+10,y+6],[x+32,y-4]],'#1b1724',3.0,a*.42);curve(ctx,[[x-38,y-5],[x-14,y-15],[x+14,y+4],[x+30,y-5]],'#7c3aed',1.6,a*.75);curve(ctx,[[x-30,y-3],[x-10,y-11],[x+12,y+2],[x+26,y-4]],'#c4b5fd',0.95,a*.78);}for(let k=0;k<5;k++)dot(ctx,x+(seed(k+90)-.5)*38,y-5-seed(k+110)*18,1.5,'#a78bfa',a*.8);}
 if(i===13){ellipse(ctx,x,y,32,5.5,'#0d9488',1.9,a*.68);ellipse(ctx,x,y,22,3.5,'#5eead4',1.1,a*.72);if(hasInnerAsset('qimen-step')){const img=innerLightAssets['qimen-step'];ctx.save();ctx.translate(x-10,y-14);ctx.rotate(Math.sin(t*.006)*.12);ctx.globalAlpha=clamp(a*.90);ctx.drawImage(img,-48,-22,96,44);ctx.restore();}else{curve(ctx,[[x-44,y-2],[x-20,y-18],[x+12,y+6],[x+30,y-4]],'#142622',2.8,a*.42);curve(ctx,[[x-36,y-4],[x-14,y-14],[x+14,y+4],[x+28,y-5]],'#0d9488',1.5,a*.78);curve(ctx,[[x-28,y-3],[x-10,y-10],[x+12,y+2],[x+24,y-4]],'#5eead4',0.95,a*.78);}for(let k=0;k<5;k++)dot(ctx,x+(seed(k+130)-.5)*38,y-5-seed(k+150)*18,1.6,k%2?'#fda4af':'#5eead4',a*.85);}
 // Gold down trails the step. The full wings open only on a successful dodge.
 if(i===14){
  for(let k=0;k<3;k++){
   const px=x-12-k*14,py=y-3-seed(k+170)*14;
   drawCalligraphicFeather(ctx,px,py,9-k,Math.PI+.24*Math.sin(t*.01+k),0,'#986c39','#cea45b',a*.55);
  }
 }
}

// Paint behind the silhouette, using the same hip pivot and facing as the figure.
function swanWake(ctx,frame,dir,age,reducedMotion){
 if(age<=0||age>=1150)return;
 const wing=hasInnerAsset('swan-wing')?innerLightAssets['swan-wing']:null;
 const {pose,x,lift}=frame, sign=dir*(pose.facing||1);
 const [cx,cy]=pose.points[2],[nx,ny]=pose.points[1];
 const power=ease(age/170)*(1-ease((age-475)/460)), drift=reducedMotion?0:ease((age-380)/600);
 ctx.save();
 ctx.translate(x,324+lift);ctx.scale(sign,1);
 ctx.rotate(pose.lean||0);ctx.translate(cx,cy);ctx.rotate(pose.roll||0);
 ctx.translate((nx-cx)*.81-1,(ny-cy)*.81);
 ctx.rotate(-(pose.lean||0)*.7);
 if(power>0)for(const far of [true,false]){
  const t=reducedMotion?310:age-(far?40:0),open=ease(t/300),back=ease((t-325)/560);
  const span=(far?88:102)*(.53+.47*open+.08*back);
  ctx.save();
  ctx.translate(-drift*12,far?-3:1);
  ctx.rotate((far?.46:-.16)-.64*(1-open)-back*(far?.65:.55));
  ctx.globalAlpha=power*(far?.53:.95);
  if(wing){
   // The painted root sits at (1501,971) on the 1536 x 1024 sprite.
   ctx.drawImage(wing,-span*.977,-span*.632,span,span*2/3);
  }else{
   for(let i=0;i<3;i++){
    drawCalligraphicFeather(ctx,0,0,span*(1.1-i*.16),Math.PI+.56-i*.15,-.12,
     '#426d67','#91a89b',power*(far?.26:.5));
   }
  }
  ctx.restore();
 }
 ctx.restore();
 ctx.save();ctx.translate(x,324);ctx.scale(sign,1);
 if(!reducedMotion)for(let j=0;j<3;j++){
  const q=clamp((age-310-j*88)/650);
  if(q===0||q===1)continue;
  ctx.save();ctx.translate(-40-j*13-q*(j===1?32:17)+Math.sin(q*7+j)*7,-108-j*14+q*(78+j*7)+Math.sin(q*8)*6);
  ctx.rotate(-.9+.39*j+Math.sin(q*6+j)*.63);
  ctx.globalAlpha=Math.sin(Math.PI*q)*.84;
  ctx.scale(1-j*.12,1-j*.12);
  ctx.fillStyle=j===1?'#a99259':'#50867f';ctx.beginPath();ctx.moveTo(-10,1);
  ctx.quadraticCurveTo(-4,-6,10,1);ctx.quadraticCurveTo(-3,-1,-10,1);ctx.fill();
  ctx.fillStyle='#638b81';ctx.beginPath();ctx.moveTo(-7,1);ctx.quadraticCurveTo(-1,0,10,1);ctx.quadraticCurveTo(-1,4,-7,1);ctx.fill();ctx.restore();
 }
 for(let j=0;j<2;j++){
  const p=reducedMotion?.5:clamp((age-j*145)/960);
  if(p>0&&p<1){
   const r=20+53*Math.sqrt(p),a=(reducedMotion?power:Math.sin(p*Math.PI))*.77;
   dryArc(ctx,-10,3,r,r*.135,-.32,3.5,2.4,'#386c68',a);
   dryArc(ctx,-12,3,r*.94,r*.12,3.32,2.51,1.6,'#67877b',a*.88);
  }
 }
 ctx.restore();
}

// Only real replay events emit bursts. Legacy revival, deferred damage and purple aura stay intact.
export function drawArtTrigger(ctx,event,frame,dir,other,age,reducedMotion=false){
 const id=event.sourceSkill?.id,effect=event.effect||event.cause||event.status,i=innerIds.indexOf(id),layers=Math.max(1,Math.min(5,event.stacks||1));
 if(age<0)return;
 if(id==='swan_shadow'&&effect==='battle_start_first_strike'){
  if(event.type==='passive_trigger')swanWake(ctx,frame,dir,age,reducedMotion);
  return;
 }
 ctx.save();
 const eligible=event.type==='heal'||event.type==='guard'||['thorns','part_counter','crisis_defense','fatal_block','stacking_offense'].includes(effect);
 if(i>=0&&![7,9,10].includes(i)&&eligible){
  if(age<=(i===5?2600:1400)){
   // Mirror the entire local scene while retaining the live torso orientation.
   ctx.translate(frame.x,0);ctx.scale(dir,1);
   const local={...frame,x:0,dir:1,pose:{...frame.pose,lean:frame.pose.lean*dir,roll:(frame.pose.roll||0)*dir}};
   internal(ctx,i,local,age+900,layers,(event.multiplier||1)>1,(other.x-frame.x)*dir,event.type==='guard');
  }
 }else{
  const customLight=(id==='wind_rider'&&effect==='action_spd_stack')||(id==='star_shifter'&&['dodge_damage_boost','next_attack_bonus'].includes(effect))||(id==='taxue_wuhen'&&['dodge_damage_boost','next_attack_bonus'].includes(effect))||(id==='zongyun_ti'&&effect==='action_spd_stack')||(id==='youlong_tabu'&&['dodge_damage_boost','next_attack_bonus'].includes(effect))||(id==='luoxuan_jiuying'&&effect==='battle_start_first_strike')||(id==='qimen_bagua_bu'&&effect==='low_hp_extra_action')||(id==='jialuoluo_shenfa'&&effect==='dodge_gauge_boost');
  if(!customLight)drawTrigger(ctx,event,frame.x,other.x,age);
  const fade=Math.sin(clamp(age/1150)*Math.PI),x=frame.x,y=324+(frame.lift||0);
  if(id==='shadow_fragrance'&&effect==='low_hp_extra_action'&&age<1150){for(let j=0;j<18;j++){const an=j*2.399,r=45*fade;leaf(ctx,x+Math.cos(an)*r,y-84+Math.sin(an)*r,5,an+age*.003,'#885a86',fade*.62);}}
  if(id==='wind_rider'&&effect==='action_spd_stack'&&age<1150)tornado(ctx,x,y,age,layers,fade);
  if(id==='star_shifter'&&['dodge_damage_boost','next_attack_bonus'].includes(effect)&&age<1150){const p=ease(age/1150);for(let j=0;j<12;j++){const a=j*2.399,r=(1-p)*(28+seed(j)*65),sx=x+Math.cos(a)*r,sy=y-80+Math.sin(a)*r;foot(ctx,8,sx,sy,fade*(j%3===0?.95:.6),age,layers);}for(let j=0;j<15;j++)dot(ctx,x+(seed(j)-.5)*150*(1-p),y-80+(seed(j+40)-.5)*130*(1-p),1+seed(j)*1.3,'#b69ace',fade*.7);}
  if(id==='taxue_wuhen'&&['dodge_damage_boost','next_attack_bonus'].includes(effect)&&age<1150){
   const p=ease(age/1150);
   ripple(ctx,x,y-2,44+p*26,8+p*4,'#548197',fade*.75);
   // Leave the broad imprint underfoot. Only snow flecks follow the swirl.
   ctx.save();
   for(let j=0;j<16;j++){
    const an=j*Math.PI/8+age*.003,r=(1-p)*(36+seed(j)*54);
    const sx=x+Math.cos(an)*r,sy=y-78+Math.sin(an)*r*.75;
    const size=5+seed(j+30)*8;
    ctx.globalAlpha=fade*.85;
    flick(ctx,[sx-size*Math.sin(an),sy+size*Math.cos(an)],[sx,sy],3,'#5f899a');
    dot(ctx,sx,sy,2,'#e2f2f5',fade*.9);
   }
   ctx.restore();
  }
  if(id==='zongyun_ti'&&effect==='action_spd_stack'&&age<1150){const h=90+layers*16;for(let k=0;k<layers+2;k++){const u=k/(layers+2),ry=y-u*h*.75;dryArc(ctx,x,ry,34-k*3,6,-.35+k*.13,3.85,3.5,'#a24c39',fade*.86);dryArc(ctx,x,ry,27-k*2,4,3.55,2.22,1.8,'#c38952',fade*.7);}for(let j=0;j<18;j++){const u=(age*.0008+j/18)%1,an=u*12+age*.004;dot(ctx,x+Math.cos(an)*(26+u*32),y-u*h,1.6,'#bd8751',fade*.8);}}
  if(id==='youlong_tabu'&&['dodge_damage_boost','next_attack_bonus'].includes(effect)&&age<1150){const p=ease(age/1150);ripple(ctx,x,y-2,46+p*24,8+p*3.5,'#ac7937',fade*.78);for(let j=0;j<2;j++){const pts=[];for(let n=0;n<=28;n++){const u=n/28,an=u*Math.PI*2.2+j*Math.PI+age*.005,r=22+(1-p)*28;pts.push([x+Math.cos(an)*r,y-14-u*105]);}dryStroke(ctx,pts,j?7:9,j?'#b48444':'#392f25',fade*.78);}for(let j=0;j<14;j++){const an=j*2.399+age*.003,r=(1-p)*(34+seed(j+120)*48);dot(ctx,x+Math.cos(an)*r,y-76+Math.sin(an)*r*.7,1.6,'#c49147',fade*.82);}}
  if(id==='luoxuan_jiuying'&&effect==='battle_start_first_strike'&&age<1150){const p=ease(age/1150);ellipse(ctx,x,y-2,36+p*44,6.5+p*5,'#7c3aed',2.2,fade*.82);ellipse(ctx,x,y-2,24+p*32,4.5+p*3,'#c4b5fd',1.2,fade*.78);if(hasInnerAsset('luoxuan-step')){const img=innerLightAssets['luoxuan-step'];for(let k=0;k<3;k++){const w=142-k*16,h=50-k*6,ry=y-18-k*44-p*28,ox=Math.sin(age*.008+k*2.1)*18;ctx.save();ctx.translate(x+ox,ry);ctx.scale(k%2?-1:1,1);ctx.rotate((k-1)*.08+Math.sin(age*.006+k)*.1);ctx.globalAlpha=clamp(fade*(.72-k*.14));ctx.drawImage(img,-w*.5,-h*.5,w,h);ctx.restore();}}for(let k=0;k<9;k++){const a0=k*(Math.PI*2/9)+age*.0065,rad=22+p*38,pts=[];for(let n=0;n<=14;n++){const u=n/14,ang=a0+u*2.15,rx=rad*(0.45+u*0.75);pts.push([x+Math.cos(ang)*rx,y-12-u*118+Math.sin(ang)*6]);}line(ctx,pts,k%3===0?'#1b1724':k%3===1?'#7c3aed':'#c4b5fd',k%3===0?2.0:k%3===1?1.4:0.9,fade*(k%3===0?.34:.52));}for(let j=0;j<18;j++){const an=j*2.399+age*.005,r=14+p*(36+seed(j+210)*44);dot(ctx,x+Math.cos(an)*r,y-68+Math.sin(an)*r*.68-p*18,1.5+seed(j+230)*1.1,j%2?'#c4b5fd':'#7c3aed',fade*.78);}}
  if(id==='qimen_bagua_bu'&&effect==='low_hp_extra_action'&&age<1150){const p=ease(age/1150);ellipse(ctx,x,y-2,38+p*46,6.5+p*5,'#0d9488',2.2,fade*.82);ellipse(ctx,x,y-2,24+p*30,4.5+p*3,'#5eead4',1.2,fade*.78);for(let s=0;s<8;s++){const ang=s*Math.PI/4+age*.0028,r0=22+p*14,r1=46+p*34;line(ctx,[[x+Math.cos(ang)*r0,y-76+Math.sin(ang)*r0*.65],[x+Math.cos(ang)*r1,y-76+Math.sin(ang)*r1*.65]],s%2?'#5eead4':'#0d9488',1.4,fade*.58);}if(hasInnerAsset('qimen-step')){const img=innerLightAssets['qimen-step'];for(let k=0;k<2;k++){const w=148-k*18,h=52-k*6,ry=y-28-k*52-p*26,ox=Math.sin(age*.007+k*2.4)*18;ctx.save();ctx.translate(x+ox,ry);ctx.scale(k%2?-1:1,1);ctx.rotate((k?0.1:-0.1)+Math.sin(age*.006+k)*.08);ctx.globalAlpha=clamp(fade*(.82-k*.12));ctx.drawImage(img,-w*.5,-h*.5,w,h);ctx.restore();}}else{for(let k=0;k<2;k++){const pts=[];for(let n=0;n<=22;n++){const u=n/22,ang=u*Math.PI*2.4+k*Math.PI+age*.006,rad=24+u*32;pts.push([x+Math.cos(ang)*rad,y-14-u*112]);}line(ctx,pts,k?'#5eead4':'#0d9488',k?1.6:2.6,fade*.74);}}for(let j=0;j<16;j++){const an=j*2.399+age*.0045,r=16+p*(38+seed(j+260)*42),px=x+Math.cos(an)*r,py=y-72+Math.sin(an)*r*.7-p*16;if(j%2===0){ctx.save();ctx.translate(px,py);ctx.rotate(an+age*.005);ctx.globalAlpha=clamp(fade*.9);ctx.fillStyle=j%4===0?'#f43f5e':'#fda4af';ctx.beginPath();ctx.moveTo(-4.2,0);ctx.quadraticCurveTo(0,-2.6,4.2,0);ctx.quadraticCurveTo(0,2.6,-4.2,0);ctx.fill();ctx.restore();}else{dot(ctx,px,py,1.6,'#5eead4',fade*.82);}}}
  if(id==='jialuoluo_shenfa'&&effect==='dodge_gauge_boost'&&age<1150){const p=ease(age/1150),span=196+p*64,ht=span*0.48;if(hasInnerAsset('jialuoluo-wing')){const img=innerLightAssets['jialuoluo-wing'];ctx.save();ctx.translate(x,y-86-p*18);ctx.scale(dir*(0.9+p*0.28),0.9+p*0.2);ctx.globalAlpha=clamp(fade*.94);ctx.drawImage(img,-span*.5,-ht*.5,span,ht);ctx.restore();}else{for(const s of [-1,1])curve(ctx,[[x,y-82],[x+s*44,y-126-p*16],[x+s*88,y-116],[x+s*112,y-92]],'#d97706',3.6,fade*.88);}for(let k=0;k<3;k++){const wy=y-62-k*28-p*10,sx=x-dir*(42+k*14+p*18),len=62+p*44;curve(ctx,[[sx,wy],[sx-dir*len*.38,wy-14+k*6],[sx-dir*len*.72,wy+8-k*4],[sx-dir*len,wy-6]],k===1?'#fbbf24':'#d97706',k===1?2.0:1.3,fade*(.62-k*.12));}for(let j=0;j<10;j++){const an=j*2.399+age*.005,r=28+p*62,px=x+Math.cos(an)*r,py=y-86+Math.sin(an)*r*.44;drawCalligraphicFeather(ctx,px,py,11+seed(j+340)*7,an,0,'#d97706','#fbbf24',fade*.68);}}
 }
 ctx.restore();
}
function tornado(ctx,x,y,t,layers,a){
 const height=105+layers*15;
 for(let j=0;j<layers+3;j++){
  const pts=[];
  for(let n=0;n<=90;n++){
   const u=n/90,ang=u*Math.PI*6+t*.007+j*.8,r=22+u*(35+layers*5);
   pts.push([x+Math.cos(ang)*r,y-u*height+Math.sin(ang)*8]);
  }
  if(j===0)dryStroke(ctx,pts,10,'#395f59',a*.86);
  else line(ctx,pts,'#558e80',j%2?1:1.6,a*.16);
 }
 for(let j=0;j<15;j++){
  const u=(t*.0006+j/15)%1,ang=u*15+t*.003;
  dot(ctx,x+Math.cos(ang)*(25+u*50),y-u*height,1.4,'#709985',a*.7);
 }
}
export function drawArtFootwork(ctx,id,x,dir,phase,time,trace=[],layers=1){
 const i=lightIds.indexOf(id);if(i<0){drawFootwork(ctx,id,x,dir,phase,time,trace);return;}
 if(trace.length && (i===0||i===1||i===3)){
  // On retreat the wash trails the step rather than the fighter's gaze.
  const tail=trace[trace.length-1];
  const facing=Math.abs(x-tail.x)>6?Math.sign(x-tail.x):dir;
  ctx.save();ctx.translate(x,0);ctx.scale(facing,1);
  const path=trace.map(p=>[(p.x-x)*facing,p.y+3]);
  if(i===1){
   dryStroke(ctx,path.slice().reverse(),13,'#384b59',phase*.5);
   foot(ctx,i,0,path[0][1],phase,time,layers);
  }else{
   for(let j=path.length-1;j>=0;j--){
    const [u,v]=path[j];
    const spacing=j?Math.hypot(u-path[j-1][0],v-path[j-1][1]):42;
    if(spacing>5)foot(ctx,i,u,v,phase*(1-j/path.length)*clamp(spacing/42),time-j*60,layers);
   }
  }
  ctx.restore();
  return;
 }
 ctx.save();ctx.translate(x,0);ctx.scale(dir,1);
 for(let j=trace.length-1;j>=0;j--){const p=trace[j];foot(ctx,i,(p.x-x)*dir,p.y+3,phase*(1-j/(trace.length+1)),time,layers);}
 ctx.restore();
}
export function drawArtAura(ctx,frame,dir,states,time,stacks,offenseStacks=0){
 drawAura(ctx,frame.x,324+frame.lift,states.filter(s=>s!=='crisis_defense'&&s!=='stacking_offense'&&s!=='wheel_mark'),time,stacks);
 if(states.includes('crisis_defense'))body(ctx,{...frame,dir},()=>crisisAura(ctx,time,1));
 if(states.includes('stacking_offense')&&offenseStacks>0){ctx.save();body(ctx,{...frame,dir},()=>{const count=Math.min(10,2+offenseStacks*2);for(let j=0;j<count;j++){const ph=(time*.0012+seed(j+401))%1,ox=(j%2?1:-1)*(18+seed(j+417)*24),oy=34-ph*92;line(ctx,[[ox,oy],[ox,oy-9-offenseStacks*1.4]],j%2?'#fbbf24':'#dc2626',1.5,Math.sin(ph*Math.PI)*.72);}});ctx.restore();}
}
