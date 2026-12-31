import { ease as smooth, unit } from './choreography.js';

const mix=(a,b,t)=>a+(b-a)*t;
const mid=(p,q,v)=>[mix(p[0],q[0],v),mix(p[1],q[1],v)];

// Project the actual receiver's anatomy at contact. All fragments are then
// sampled from the recorded time/seed, never spawned on a playback frame.
export function contactPoint(f,side,part) {
  const p=f.pose.points;
  const q=part==='head'?p[0]:part==='arm'?mid(p[5],p[6],.35):part==='leg'?p[9]:
    mid(p[1],p[2],part==='abdomen'?.76:.31);
  return projectJoint(f,side,q);
}
export function projectJoint(f,side,q) {
  const p=f.pose.points;
  const dir=(side==='a'?1:-1)*(f.pose.facing||1);
  const a=f.pose.lean,b=a+(f.pose.roll??0),dx=q[0]-p[2][0],dy=q[1]-p[2][1];
  return [f.x+dir*(p[2][0]*Math.cos(a)-p[2][1]*Math.sin(a)+dx*Math.cos(b)-dy*Math.sin(b)),
    324+f.lift+p[2][0]*Math.sin(a)+p[2][1]*Math.cos(a)+dx*Math.sin(b)+dy*Math.cos(b)];
}


// Constant gravity with linear air resistance. Sampling by age makes seeking,
// pausing and rendering at different frame rates produce the same droplets.
function flight(d,t){
  const k=d.drag,decay=Math.exp(-k*t),s=(1-decay)/k,terminal=d.gravity/k;
  return {x:d.vx*s,y:d.vy*s+terminal*(t-s),dx:d.vx*decay,dy:(d.vy-terminal)*decay+terminal};
}

// Use the displayed, mitigated direct damage. A world boss has far more HP
// than a duelist, but the same hit should throw the same quantity of ink.
// Reference: 90 is a short brushstroke, 150 approaches the full splash.
export function inkWeight(amount){
  const t=unit(amount/175);
  return .18*t+.82*smooth(t);
}

// One seeded emission per damage event, irrespective of how many strokes,
// projectiles or afterimages were drawn by the technique.
export function vermilion(ev,hand,victim,scroll){
  if(ev.type!=='damage'||ev.cause!=='strike'||!(ev.amount>0)||!ev.target)return;
  const [x,y]=contactPoint(victim,ev.target,ev.bodyPartKey);
  const dir=ev.target==='b'?1:-1;
  const cut=['blade','heavy_sword','sword','katana'].includes(hand.weapon);
  const needle=hand.arsenal?.i>=8||hand.weapon==='needles';
  const crit=!!ev.crit,weight=inkWeight(ev.amount);
  const seed=(ev.action??0)*1193+Math.round(y*23)+ev.time;
  let state=seed;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296;
  const range=(a,b)=>mix(a,b,rand());
  const scale=(.38+.88*weight)*(needle?.78:1);
  const speed=(.63+.54*weight)*(needle?.8:cut?1.16:1);
  const sword=Math.max(-1.1,Math.min(1.1,hand.pose.sword));
  const angle=cut?sword*.52-.21:needle?-.19:hand.weapon==='spear'?-.08:
    ev.bodyPartKey==='head'?-.44:ev.bodyPartKey==='abdomen'?-.14:crit?-.16:-.32;
  const drops=[],jets=[];
  function launch(delay,s,a,radius,main=false,mist=false){
    const ground=Math.max(1,324+range(-1,8)-y);
    const d={vx:s*Math.cos(a),vy:s*Math.sin(a),delay,
      drag:mist?range(5.2,6.3):main?range(3.8,4.6):range(2.8,6.4),
      gravity:mist?range(390,465):range(920,1160),
      radius,tone:crit&&main?3:Math.floor(rand()*5),tail:main?1.35:range(.12,1.17),seed:rand()*128,
      ground,land:0,pool:0,mist};
    // Along the falling branch y is monotone. Cache each landing once.
    let lo=0,hi=5;
    for(let j=0;j<19;j++){
      const t=(lo+hi)/2;
      if(flight(d,t).y<ground)lo=t;else hi=t;
    }
    d.land=hi;
    const pool=rand()<.26, spread=range(.91,1.94);
    if(!mist&&(main||radius>1.15&&pool))d.pool=radius*spread;
    drops.push(d);
    return d;
  }
  // A coherent tongue of ink draws out behind each leading drop, then tears.
  const count=1+Math.floor(3.25*weight);
  for(let i=0;i<count;i++){
    const a=angle+(i===0?range(-.11,.01):(i%2?-1:1)*(.21+i*.16+range(-.08,.07)));
    const width=(i===0?7.9:i===1?3.75:range(1.9,3.15))*scale;
    const s=(i===0?range(710,785):range(505,713))*speed;
    const head=launch(i?range(.009,.035):0,s,a,width*.51,true);
    jets.push({head,width,bend:(cut?-47:range(-21,14))*(i%2?-1:1),
      span:.18+.18*weight-i*.012,seed:rand()*64});
    for(let j=0;j<Math.round(4+11*weight);j++){
      launch(head.delay+range(0,.056),s*range(.63,1.41),a+range(-.21,.21),
        (.47+rand()**3*2.16)*scale);
    }
  }
  // Detached splatter. A handful of finer drops slow down quickly in air.
  const n=Math.round(6+75*weight);
  for(let i=0;i<n;i++){
    const mist=i<Math.round(1+6*weight);
    const a=mist?range(-1.46,-.55):i%12===0?range(2,4.1):angle+range(-1.03,1.13);
    const r=mist?range(.75,1.55):.49+rand()**3*2.62;
    const s=range(mist?420:175,mist?700:940)*speed;
    launch(range(.002,.066),s*(Math.cos(a)<0?.47:1),a,r*scale,false,mist);
  }
  // Fine flecks break ahead of the main stroke, clear of the retreating figure.
  for(let i=0;i<Math.round(2+11*weight);i++){
    const a=angle+(i%3===0?range(-.53,-.22):range(-.13,.13));
    launch(range(0,.028),range(840,1120)*speed,a,range(.67,2.04)*scale);
  }
  return {at:ev.time,x:x+scroll,y,dir,drops,jets,seed,scale,
    fade:1.6+2.35*weight,cut,bold:weight>.6,crit};
}

const colors=['#920e12','#ab1911','#bf1b10','#701320','#d53118'];
const twoPi=2*Math.PI;
const noise=(v)=>Math.sin(v*7.27)*.55+Math.sin(v*14.39)*.28+Math.sin(v*33.21)*.17;

// A wet irregular edge with a translucent bleed and a darker pigment core.
function bloom(c,x,y,rx,ry,seed,color,opacity){
  if(rx<.15||ry<.08||opacity<.01)return;
  c.save();c.translate(x,y);c.scale(rx,ry);
  c.beginPath();
  for(let i=0;i<34;i++){
    const a=twoPi*i/34;
    const r=1+.19*noise(i+seed)+.08*Math.sin(a*5+seed);
    c.lineTo(Math.cos(a)*r,Math.sin(a)*r);
  }
  c.closePath();c.fillStyle=color;c.globalAlpha*=opacity;c.fill();
  c.lineWidth=.25;c.strokeStyle='#bb2014';c.globalAlpha*=.22;c.stroke();
  c.restore();
}

// Fill a wavering, torn sheet from its thin end up to a round leading lobe.
// Several narrow channels draw away from the same wet mass as it stretches.
function ribbon(c,j,age,bold){
  const t=age-j.head.delay;
  if(t<0||t>=j.span||t>=j.head.land)return;
  const p=t/j.span,k=j.seed;
  const front=flight(j.head,t);
  const len=Math.hypot(front.x,front.y);
  if(len<1)return;
  const grow=smooth(t/.057),tear=smooth((p-(bold?.19:.31))/(bold?.69:.64));
  const start=tear*.96;
  const bend=(j.bend-105*t*t)*grow;
  const width=j.width*(.4+.78*grow)*(1-tear*.75);
  c.save();
  c.rotate(Math.atan2(front.y,front.x));
  function edge(u){
    return u*(1-u)*bend*1.6+width*noise(k+u*1.8)*.18*Math.sin(u*Math.PI);
  }
  function stripe(from,to,off,size,tone,opacity){
    c.beginPath();
    for(const sign of [1,-1]){
      for(let i=0;i<=36;i++){
        const q=(sign===1?i:36-i)/36,u=mix(from,to,q);
        const neck=.69+.25*Math.cos(u*11+k)+.13*Math.sin(24*u+3*k);
        const split=1-smooth((p-.16)/.38)*(.5+.5*Math.sin(u*24+k))**3;
        const ragged=1+.31*noise(u*16+sign*5+k);
        const r=width*size*neck*ragged*split*Math.sin(Math.PI*q)**.53;
        c.lineTo(u*len,edge(u)+width*off*Math.sin(u*Math.PI)+sign*r);
      }
    }
    c.closePath();c.fillStyle=tone;c.globalAlpha=opacity*(1-smooth((p-.53)/.47));c.fill();
  }
  stripe(start,1,0,1.45,'#d94e2d',.23);
  stripe(start,1,0,1,'#ae160e',.87);
  stripe(start+(1-start)*.07,1,-.13,.47,'#740a17',.78);
  const threads=bold?5:3;
  for(let i=0;i<threads;i++){
    const off=(i%2?1:-1)*(.54+i*.25);
    stripe(start+(1-start)*(.06+i*.055),1-(1-start)*(.08+i*.07),off,
      .18-i*.026,colors[i],.64);
  }
  c.restore();
}

function droplet(c,d,age,fade){
  const t=age-d.delay;
  if(t<0)return;
  if(t>=d.land){
    if(!d.pool)return;
    const a=t-d.land,x=flight(d,d.land).x;
    const alpha=1-smooth((age-fade*.55)/(fade*.45));
    const r=d.pool*(.47+.53*smooth(a/.105)+.18*smooth(a/1.16));
    bloom(c,x,d.ground,r*1.34,r*.25,d.seed,'#ba2c16',.27*alpha);
    bloom(c,x,d.ground,r,r*.19,d.seed,colors[d.tone],.68*alpha);
    if(r>3){
      bloom(c,x-r*1.27,d.ground+.84,r*.16,r*.08,d.seed+7,'#8a0d11',.74*alpha);
      bloom(c,x+r*1.45,d.ground-.9,r*.25,r*.095,d.seed+1,'#b2170c',.55*alpha);
    }
    if(a<.155&&d.pool>3){
      const u=a/.155;
      for(const sign of [-1,1]){
        const rx=x+sign*u*d.pool*(1.4+.6*Math.sin(d.seed+sign));
        const ry=d.ground-u*(1-u)*d.pool*2.75;
        bloom(c,rx,ry,.21*r,.125*r,d.seed+1,'#9f1610',.74*(1-u*u));
      }
    }
    return;
  }
  const {x,y,dx,dy}=flight(d,t);
  const speed=Math.hypot(dx,dy);
  const r=d.radius*(.65+.35*smooth(t/.034))*(1-.34*smooth(t/.65));
  const tail=r*d.tail*Math.min(6,speed*.007);
  c.save();
  c.translate(x,y);c.rotate(Math.atan2(dy,dx));
  c.globalAlpha=(d.mist?.8:.93)*(.5+.5*smooth(t/.055))*(1-smooth((age-fade*.62)/(fade*.38)));
  c.fillStyle=colors[d.tone];
  if(r<.93){
    c.beginPath();c.ellipse(0,0,r+tail*.23,r,0,0,twoPi);c.fill();
  }else{
    const a=Math.sin(d.seed)*.14*tail;
    c.beginPath();c.moveTo(-r-tail,a);
    c.bezierCurveTo(-r-tail*.4,a*.48,-r,-r*1.05,0,-r);
    c.bezierCurveTo(1.45*r,-r,r,1.23*r,-r*.15,r);
    c.bezierCurveTo(-r,r,-r-tail*.34,a*.27,-r-tail,a);c.fill();
    if(r>2.4){
      bloom(c,r*.12,0,r*.94,r*.9,d.seed,'#840e11',.71);
      bloom(c,-tail*.6-r*1.83,r*.88+a,r*.26,r*.21,d.seed+4,'#cc240c',.89);
    }
  }
  c.restore();
}

export function drawVermilion(c,b,time,scroll){
  const t=(time-b.at)/1000;
  if(t<0||t>=b.fade)return;
  c.save();c.translate(b.x-scroll,b.y);c.scale(b.dir,1);
  const pulse=1-smooth((t-.028)/(b.bold?.106:.08));
  if(pulse>0){
    const r=b.scale*(7+10*smooth(t/.06))*pulse;
    c.save();c.translate(t*98,-t*84);c.rotate(b.cut?.54:-.32);
    bloom(c,0,0,1.36*r,.79*r,b.seed,'#b92713',.34*pulse);
    for(let i=0;i<7;i++){
      const a=b.seed+i*2.4,q=r*(.39+.19*Math.sin(i+b.seed));
      bloom(c,r*.68*Math.cos(a),r*.47*Math.sin(a),q*1.5,q,i+b.seed,colors[i%5],.73*pulse);
    }
    bloom(c,0,0,r*.81,r*.43,b.seed+4,'#7b0810',(b.crit?.97:.76)*pulse);
    c.restore();
  }
  for(const j of b.jets)ribbon(c,j,t,b.bold);
  for(const d of b.drops)droplet(c,d,t,b.fade);
  c.restore();
}
