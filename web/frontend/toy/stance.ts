import type { Stance } from '../../../web_animation/battle/InkStage.js';

type Point=[number,number];
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const toward=(a:Point,b:Point,t:number):Point=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
function ease(t:number) {
  const u=Math.min(1,Math.max(0,t));
  return u*u*(3-2*u);
}

// Only idle targets. The shared stage blends these into the authored move,
// then solves the limbs. No frame history, timers or changes to combat events.
export const stance:Stance=(idle,{time,side,weapon,victory,reducedMotion})=>{
  const p=idle.points.slice();
  const heavy=weapon==='heavy_sword',pole=weapon==='spear',qin=weapon==='zither';
  const light=weapon==='sword'||weapon==='needles'||weapon==='brush'||weapon==='flute'||weapon==='whip';
  const blade=weapon==='blade',katana=weapon==='katana';
  const pace=heavy?464:light?440:blade?399:351;
  const beat=(reducedMotion?0:time)/(side==='a'?pace:pace+48)+(side==='a'?0:1.8);
  const sway=Math.sin(beat*.77);
  const breath=Math.sin(beat-.7);
  const wrist=Math.sin(beat-1.1);
  const opening=reducedMotion?1800:time-(side==='b'?145:0);
  const salute=1-ease((opening-430)/590);
  const step=ease((opening-550)/490);
  const raise=ease((opening-245)/590)*(1-ease((opening-830)/490));
  const age=victory?time-victory.time:0;
  const kind=victory?.victoryKind;
  const draw=kind==='draw',won=victory?.actor===side&&!draw;
  const clutch=won && kind==='clutch';
  const flourish=won && (kind==='dominant'||kind==='quick');
  const finish=ease(age/540);
  const settle=ease((age-980)/670);
  const collect=ease((age-350)/475);
  const bow=(1-ease((opening-380)/390))*ease(opening/355)+
    ease((age-(clutch?80:440))/430)*(1-ease((age-945)/660));
  const accent=raise+finish*(1-settle);
  const rest=salute+finish;
  const active=1-.58*rest;
  // A short range check between breaths, with a different phase per side.
  const probe=reducedMotion?0:ease((Math.sin(beat*.56-.9)-.85)/.15)*(1-rest);
  // A slow opening and closing of the guard. The wrist turns a little
  // later than the waist, with no change of footing during the cycle.
  const flow=Math.sin(beat*.77-1.05);
  const turn=Math.sin(beat*.77-1.55);
  const sink=(clutch?18:4)*bow;
  // Pressure moves from the back foot to the ball of the front one.
  // The feet stay fixed during breathing. Only the lead foot takes a step.
  const base=light?30:blade||heavy?44:39;
  p[8]=[-base,0];
  p[10]=[22+(base-20)*(step-collect),-21*Math.sin(Math.PI*(step+collect))**2];
  const shift=-6+active*(light?7:5)*sway+3*rest+3*probe;
  const span=Math.max(shift-p[8][0],p[10][0]-shift);
  const height=(light?85:blade||heavy?75:79)-active*3.8*breath-sink-4*raise+4*settle-2*probe;
  const hip:Point=[shift,-Math.min(height,Math.sqrt(94*94-span*span))];
  const tilt=.115+.071*Math.sin(beat*.77-.35)*active-.17*rest+bow*(flourish ? .12 : .34)
    -(light ? .19 : katana ? .09 : 0)*(1-rest);
  const neck:Point=[hip[0]+52*Math.sin(tilt),hip[1]-52*Math.cos(tilt)];
  const look=tilt+.07*Math.sin(beat-.8)+.24*bow-.09*settle;
  p[0]=[neck[0]+21*Math.sin(look),neck[1]-21*Math.cos(look)];
  p[1]=neck;p[2]=hip;

  // Hand positions are targets, not elbow angles. Keep the free arm long
  // when trailing and bring it forward in a separate plane when guarding.
  const arc=active*(heavy?2.8:6.5);
  // Sword and brush: hang the free hand below the belt. The small pendulum
  // trails the shoulder even when the weapon rises or tests the distance.
  const relaxed:Point=[neck[0]-36-2*turn-2*probe,neck[1]+81+1.5*wrist];
  let hand:Point,rear:Point,angle:number;
  if(weapon==='unarmed') {
    const guard:Point=[48+arc*Math.sin(beat-.15)+11*probe,-128+arc*wrist-4*probe];
    const clasp:Point=[neck[0]+31,neck[1]+15+3*breath];
    hand=toward(guard,clasp,rest);
    rear=toward([18+4*sway,-104+5*breath],[clasp[0]-8,clasp[1]+1],rest);
    hand[1]-=11*raise;rear[1]-=6*raise;
    hand=toward(hand,[31,-83+4*breath],settle*(won ? .96 : .55));
    rear=toward(rear,[-14,-76+3*wrist],settle*(won ? .96 : .55));
    angle=0;
  } else if(qin) {
    // The instrument is anchored at y = -83 in drawHeldWeapon.
    hand=[40+7*wrist-15*probe,-89+2*breath-8*accent];
    rear=[-26+6*sway+5*probe,-89-3*wrist];
    angle=0;
  } else if(pole||heavy||katana) {
    const raised=accent*(flourish ? .88 : .44);
    angle=(heavy?-.32:katana?-.47:-.23)+.072*wrist-raised+settle*.46-.1*probe;
    hand=[(heavy?35:44)+arc*(sway+probe),-107+arc*breath-8*accent+10*settle];
    if(katana) {
      hand=[39+6*flow+8*probe,-89+5*wrist-13*accent+9*settle];
      angle+=.16*turn+.55*salute;
    }
    // Keep both hands on the shaft as it rolls through the leading palm.
    const gap=pole?61:katana?13:16;
    rear=[hand[0]-gap*Math.cos(angle),hand[1]-gap*Math.sin(angle)];
  } else if(weapon==='sword') {
    // Let the point lead.
    hand=toward([57+7*flow+7*probe,-102+7*wrist-5*probe],[37,-81+3*wrist],rest);
    hand[1]-=18*accent;
    rear=relaxed;
    angle=mix(-.36+.21*turn-.11*probe,.48+.06*wrist,rest)-accent*(flourish?1.54:1.14);
  } else if(weapon==='needles') {
    // Pinch the needles clear of the cheek and sight over the open palm.
    hand=toward([neck[0]+35+4*flow+5*probe,neck[1]-15+5*wrist+5*probe],[neck[0]+35,-112+4*wrist],rest);
    hand[1]-=14*accent;
    rear=toward([neck[0]+62+4*sway,neck[1]+41-5*flow],[neck[0]+51,-76+4*breath],rest);
    angle=mix(-1.15+.22*turn+.27*probe,-.51,rest)-.58*accent;
  } else if(blade) {
    // A low, broad base. The open palm shields the chest above the hilt.
    hand=toward([51+5*flow+6*probe,-83+4*wrist-7*probe],[36,-77+3*breath],rest);
    hand[0]+=14*accent;
    hand[1]-=10*accent;
    rear=toward([neck[0]+40+4*sway,neck[1]-6+4*flow-3*probe],[neck[0]+31,-108+4*breath],rest);
    angle=mix(-.74+.14*turn+.2*probe,.56+.05*wrist,rest)-accent*(flourish?1.32:.77);
  } else if(weapon==='brush'||weapon==='flute') {
    hand=toward([49+9*flow,-108+9*turn-11*probe],[30,-89],rest);
    hand[1]-=15*accent;
    rear=relaxed;
    angle=mix(-1.08+.27*wrist+.45*probe,-.28,rest)-.71*accent;
  } else if(weapon==='whip') {
    hand=[49+7*flow,-101+arc*breath-13*accent+11*settle];
    angle=-.16+.14*turn-.37*accent+.39*settle-.12*probe;
    rear=toward([neck[0]-60-5*flow-3*probe,neck[1]+55-11*turn-8*probe],
      [neck[0]-39+3*sway,neck[1]+62+4*wrist],rest);
  } else {
    // Twin tokens rotate in opposition. Keep the lower one clear of the hip.
    hand=[46+arc*flow+7*probe,-118+6*wrist-14*accent+25*rest];
    rear=[-61+4*breath,-68-6*turn-13*accent];
    angle=-1.1+.18*turn-.23*accent+.36*rest;
  }
  p[4]=rear;p[6]=hand;
  return {...idle,points:p,sword:angle};
};
