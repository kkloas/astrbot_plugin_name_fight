import type { PoseRefiner } from '../../../web_animation/battle/InkStage.js';
import { rigLengths, twoBone } from '../../../web_animation/battle/sampleMotion.js';

type Point=[number,number];
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function smooth(value:number) {
  const t=Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
}

// Solve in shallow depth. As the hand folds across the shoulder, the forearm
// comes towards the viewer instead of reversing the elbow's bend in one frame.
function elbow(root:Point,hand:Point,front:boolean):Point {
  const dx=hand[0]-root[0],dy=hand[1]-root[1];
  const slack=Math.sqrt(Math.max(0,4*rigLengths.arm**2-dx*dx-dy*dy));
  const z=.52*slack;
  // As a guard drops, open the elbow outwards. Keeping the pole vertical
  // here would hide the projected forearm inside the upper arm.
  const low=smooth((dy+5)/37);
  const guard=smooth((dx-21)/19);
  const poleX=front?mix(.32,-.58,low):mix(mix(-.74,.32,guard),-1.25,low);
  const poleY=front?1:mix(1,.25,low);
  const projection=(dx*poleX+dy*poleY)/(dx*dx+dy*dy+z*z);
  const px=poleX-dx*projection,py=poleY-dy*projection,pz=-z*projection;
  // As a free arm opens behind the body, let the bend resolve in depth.
  // In profile this reads as one long stroke instead of a hooked wrist.
  const open=front?0:smooth((-dx-14)/27)*smooth((dy-4)/24);
  const radius=(1-.68*open)*.5*Math.sqrt(slack*slack-z*z)/Math.max(.001,Math.hypot(px,py,pz));
  return [root[0]+dx*.5+px*radius,root[1]+dy*.5+py*radius];
}

// These authored jumps switch their ankle targets at a fixed altitude.
const bounds=new Set(['palm_xianglong','whip_baimang','sword_xuantie','staff_bainiaochaofeng','sword_xuanmo','blade_chixiao']);

export const refinePose:PoseRefiner=(source,{time,lift,art})=>{
  const p=source.points.slice();
  const [head0,neck0,hip0]=p;
  const upright=smooth((-hip0[1]-16)/38);
  const grounded=1-smooth(-lift/24);
  const breath=Math.sin(time/495)*upright;
  // Bend into the stance through the pelvis. The shoulder and head lead
  // slightly while the authored hand and foot targets remain in stage space.
  const axis=Math.atan2(neck0[0]-hip0[0],hip0[1]-neck0[1]);
  const guard=grounded*smooth((-hip0[1]-52)/22)*(1-smooth(Math.abs(axis)/.58));
  const hip:Point=[hip0[0]-2*guard,hip0[1]+(8+breath*1.55)*guard];
  const tilt=axis+(.125+.018*breath)*guard;
  const neck:Point=[hip[0]+rigLengths.torso*Math.sin(tilt),hip[1]-rigLengths.torso*Math.cos(tilt)];
  const gaze=Math.atan2(head0[0]-neck0[0],neck0[1]-head0[1])+
    upright*(.12+guard*.17+.18*Math.sin(axis));
  // Make room for a high guard without moving the fist or its weapon.
  const dx=p[6][0]-neck[0]-21*Math.sin(gaze),dy=p[6][1]-neck[1]+21*Math.cos(gaze);
  const look=gaze-.43*smooth((26-Math.hypot(dx,dy))/15)*smooth(dx/10)*upright;
  p[0]=[neck[0]+21*Math.sin(look),neck[1]-21*Math.cos(look)];
  p[1]=neck;p[2]=hip;
  const shoulders:[Point,Point]=[[0,0],[0,0]];
  for(const i of [0,1] as const) {
    const hand=p[4+i*2];
    const sx=neck[0]+(i?4:-4)-Math.sin(tilt)*5,sy=neck[1]+Math.cos(tilt)*5;
    const dx=hand[0]-sx,dy=hand[1]-sy;
    // A small shoulder reach precedes full extension. Both grips stay on
    // the authored path used to draw the weapon and the contact effects.
    const d=Math.hypot(dx,dy);
    const excess=d-(2*rigLengths.arm-5);
    const reach=(excess+Math.hypot(excess,6))/(2*Math.max(1,d));
    const socket:Point=[sx+dx*reach,sy+dy*reach];
    shoulders[i]=socket;
    const bend=elbow(socket,hand,!!i);
    bend[1]=mix(Math.min(-4,bend[1]),bend[1],upright);
    p[3+i*2]=bend;
  }

  // Holy tokens use full somersaults. The smaller turns of sword and palm
  // forms still need a continuous knee bend through takeoff and landing.
  if(!source.roll || art!=='short_shenghuoling') {
    const leap=art && bounds.has(art) && lift<0;
    const air=leap?smooth(-lift/8):0;
    const tuck=smooth(-lift/92);
    const lean=Math.tan(source.lean||0);
    const rest=smooth((hip[1]+35)/21)*smooth((Math.abs(axis)-.85)/.6);
    for(const foot of [8,10]) {
      let [x,y]=p[foot];
      if(foot===8) x+=25*rest;
      if(leap) {
        const front=foot===10;
        x=mix(x,front?mix(49,26,tuck):mix(-49,-34,tuck),air);
        y=mix(y,(front?-32:-24)*tuck,air);
      }
      // Plant in stage space even when the torso leans. Shorten the stance
      // at full reach rather than lifting a planted foot off the ground.
      const plant=smooth((y+16)/11)*(1-air);
      const floor=-lean*x;
      y=Math.min(floor,mix(y,floor,plant));
      const radius=Math.sqrt(Math.max(0,(2*rigLengths.leg-2)**2-(y-hip[1])**2));
      x=hip[0]+Math.max(-radius,Math.min(radius,x-hip[0]));
      [p[foot-1],p[foot]]=twoBone(hip,[x,Math.min(-lean*x,y)],rigLengths.leg,-1);
      if(foot===8) {
        // In a low stance the far knee opens away from the viewer. Shorten
        // its projected bend so it cannot cross the supporting shin.
        const depth=(.62*smooth((86-Math.hypot(x-hip[0],y-hip[1]))/40)+.34*guard)*upright*(1-air)+.9*rest;
        p[7]=[mix(p[7][0],(hip[0]+x)/2,depth),mix(p[7][1],(hip[1]+y)/2,depth)];
      }
    }
  }
  return {...source,points:p,shoulders};
};
