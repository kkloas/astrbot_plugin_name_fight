import type { Defense } from '../../../web_animation/battle/InkStage.js';
import { ease, unit } from '../../../web_animation/battle/choreography.js';

type Point = [number,number];
const mix = (a:number,b:number,w:number) => a+(b-a)*w;
const toward = (a:Point,x:number,y:number,w:number):Point => [mix(a[0],x,w),mix(a[1],y,w)];
const angle = (p:Point,q:Point) => Math.atan2(q[0]-p[0],p[1]-q[1]);
const along = ([x,y]:Point,length:number,a:number):Point => [x+length*Math.sin(a),y-length*Math.cos(a)];

// The stage supplies contact time after hit-stop. Only set targets here:
// the existing rig solves the elbows and knees in both facings.
export const defense:Defense=(idle,{age:t,outcome,weapon,footwork,force,heavy,height,distance})=>{
  const p=idle.points.slice();
  const phase=(from:number,to:number)=>ease((t-from)/(to-from));
  const pulse=(a:number,b:number,c:number,d:number)=>phase(a,b)*(1-phase(c,d));
  const dodge=outcome.type==='dodge';
  let lift=0, retreat:number, weight:number, dip:number;
  let tilt:number, gaze:number, blade:number, hand:Point, free:Point;

  // Step onto the rear foot, then gather the lead foot. On the return the
  // order reverses. Subtract the moving root so planted soles stay in place.
  function step(index:8|10,away:number,back:number,up:number) {
    const u=away-back;
    p[index]=[p[index][0]+retreat-distance*u, -up*Math.max(0,Math.sin(Math.PI*u))**.55];
  }
  if(dodge) {
    const low=footwork==='earth_root'||footwork==='lightning_flash'||footwork==='youlong_tabu';
    retreat=distance*pulse(-120,80,130,630);
    if(height>0) {
      const jump=unit((t+90)/450);
      lift=-height*4*jump*(1-jump);
      const tuck=pulse(-90,96,153,355);
      const land=pulse(260,365,385,595);
      const high=footwork==='zongyun_ti'||footwork==='swan_shadow'||footwork==='jialuoluo_shenfa';
      weight=pulse(-120,40,170,560);
      tilt=high?-.26:.26;gaze=.28;
      dip=9*pulse(-120,-80,-68,26)+20*land;
      // Reach down for the landing, then bring the back foot in last.
      const reach=phase(191,352);
      const ground=distance*(1-ease((360-130)/500));
      p[8]=[p[8][0]+reach*(retreat-ground*(1-phase(410,625))),-16*pulse(410,499,510,625)];
      p[8]=toward(p[8],-38,high?-12:-30,tuck);
      p[10]=toward(p[10],high?24:43,high?-55:-36,tuck);
      p[10][0]+=reach*(retreat-ground*(1-phase(348,526)));
      p[10][1]-=14*pulse(352,415,430,527);
      blade=high?-.8:-.18;hand=[49,high?15:38];free=[-54,high?19:42];
    } else {
      weight=pulse(-120,36,141,563);
      dip=weight*(low?36:16)+8*pulse(210,322,340,546);
      tilt=low ? .45 : -.58;gaze=low?-.12:.06;
      blade=low?-.22:-1.02;hand=low?[53,17]:[38,38];free=low?[-58,8]:[-31,55];
      step(8,phase(-120,58),phase(271,607),low?14:19);
      step(10,phase(-78,118),phase(170,504),low?13:18);
    }
  } else {
    const part=outcome.bodyPartKey;
    const shock=pulse(0,90,132,heavy?412:349);
    const catchStep=heavy?pulse(128,273,316,603):0;
    const shift=heavy ? .68*phase(0,120)+.32*phase(162,280) : phase(0,132);
    retreat=distance*shift*(1-phase(heavy?320:203,heavy?650:524));
    weight=shock*(.72+.28*force);
    dip=weight*(part==='leg'?39:part==='abdomen'?21:10)+19*catchStep;
    step(8,phase(0,heavy?161:133),phase(heavy?391:267,heavy?650:524),heavy?22:10);
    step(10,phase(heavy?44:37,heavy?218:170),phase(heavy?334:203,heavy?563:437),heavy?20:9);
    switch(part) {
      case 'head': // Chin snaps back, free hand lifts to cover the cheek.
        tilt=-.31;gaze=-1.07;blade=.29;hand=[44,41];free=[26,-4];break;
      case 'abdomen':
        tilt=.93;gaze=1.18;blade=.36;hand=[33,52];free=[-18,34];break;
      case 'leg':
        tilt=.45;gaze=.33;blade=-.38;hand=[48,35];free=[-49,32];
        p[10]=toward(p[10],15,-29,weight);break;
      case 'arm':
        tilt=-.24;gaze=.56;blade=.61;hand=[25,57];free=[13,39];break;
      default: // Ribs open and the hands fall apart before catching balance.
        tilt=-.65;gaze=-.26;blade=.12;hand=[57,32];free=[-32,51];
    }
    // The body folds forward over the catching leg after the initial shock.
    tilt=mix(tilt,.29,catchStep);
    gaze=mix(gaze,.57,catchStep);
    weight=Math.max(weight,.74*catchStep);
  }

  // Keep the chin clear of the fixed strings when folding over a zither.
  const spine=mix(angle(p[2],p[1]),weapon==='zither'?Math.min(tilt,.62):tilt,weight);
  const look=mix(angle(p[1],p[0]),gaze,weight);
  // Lower the pelvis if either grounded foot would exceed the leg span.
  let hipY=Math.min(weapon==='zither'?-65:-46,p[2][1]+dip);
  for(const foot of [p[8],p[10]]) {
    const span=Math.min(76,Math.abs(foot[0]-p[2][0]));
    hipY=Math.max(hipY,foot[1]-Math.sqrt(94**2-span**2));
  }
  p[2]=[p[2][0],hipY];
  p[1]=along(p[2],52,spine);
  p[0]=along(p[1],21,look);
  const [x,y]=p[1];
  let sword=mix(idle.sword,blade,weight);
  const gap=weapon==='spear'?61:weapon==='katana'?13:weapon==='heavy_sword'?16:0;
  if(weapon!=='zither') {
    const carried=(i:number,target:Point):Point=>[
      x+mix(p[i][0]-idle.points[1][0],target[0],weight),
      y+mix(p[i][1]-idle.points[1][1],target[1],weight),
    ];
    p[6]=carried(6,hand);
    // Keep both ends of long weapons clear of the floor, and the rear grip
    // within reach as the leading wrist drops.
    const pole=weapon==='spear';
    const reach=pole?140:weapon==='whip'?184:weapon==='katana'?140:112;
    const space=-p[6][1]-lift-(weapon==='heavy_sword'?14:weapon==='whip'?19:6);
    sword=Math.min(sword,Math.asin(unit(space/reach)));
    if(pole) sword=Math.max(sword,-Math.asin(unit(space/94)),-Math.asin(unit((y+66-p[6][1])/gap)));
    p[4]=gap?[p[6][0]-gap*Math.cos(sword),p[6][1]-gap*Math.sin(sword)]:carried(4,free);
    if(!gap && idle.points[4][0]>idle.points[1][0] && free[0]<0)
      p[4][1]+=68*weight*(1-weight);
  }
  return {pose:{...idle,points:p,sword},retreat,lift};
};
