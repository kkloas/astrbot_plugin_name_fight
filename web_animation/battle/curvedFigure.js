import { katana, sheath, spearReady } from './threeSchools/gear.js';
import { drawSerpentWhip } from './serpentMotion.js';
import { drawWeapon } from './inkWeapons.js';
// A fixed, slightly uneven rim. Keep the brush grain attached to the head
// instead of sampling new noise on each frame, ghost or replay.
const rim=Array.from({length:72},(_,i)=>{
  const t=i*Math.PI/36;
  const r=14.3+.33*Math.sin(t*3)+.16*Math.cos(t*9)+.21*Math.sin(i*37);
  return [r*Math.cos(t),r*Math.sin(t)];
});

export const inkFighter=(ctx,x,side,pose,time,weapon,alpha=1,lift=0,sheathed=false,art,history)=>{
  const [head,neck,hip,backElbow,backHand,elbow,hand,knee,foot,leadKnee,leadFoot]=pose.points;
  const [back,front]=pose.shoulders??[neck,neck];
  const dir=(side==='a'?1:-1)*(pose.facing||1);
  const ink=side==='a'?'#211f1c':'#1b2525';
  const far=side==='a'?'#504c46':'#435050';
  const accent=side==='a'?'#aa3221':'#236965';
  const detail=alpha>.35;
  function dot(cx,cy,r,color) {
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
  }

  // Each stroke has a pressed root, a lighter tip and a few dry hairs.
  // Round caps keep the silhouettes connected as the elbow/knee closes.
  function brush(a,b,r,s,color,bow) {
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    if(d<.01) return;
    ctx.save();ctx.translate(...a);ctx.rotate(Math.atan2(dy,dx));
    const mid=(r+s)/2;
    ctx.beginPath();ctx.moveTo(0,-r);
    ctx.quadraticCurveTo(d*.4,bow-mid-1,d,-s);
    ctx.arc(d,0,s,-Math.PI/2,Math.PI/2);
    ctx.quadraticCurveTo(d*.6,bow+mid-.4,0,r);
    ctx.arc(0,0,r,Math.PI/2,Math.PI*1.5);
    ctx.fillStyle=color;ctx.fill();
    if(detail && d>16) {
      ctx.strokeStyle=color+'72';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(-1,-r*.9);
      ctx.quadraticCurveTo(d*.36,bow-mid-3,d*1.06,-s*.76);
      ctx.moveTo(d*.17,r+.6);ctx.quadraticCurveTo(d*.72,bow+mid+.4,d*.93,s+.55);
      ctx.stroke();
      ctx.strokeStyle='#f7f1df50';ctx.lineWidth=.65;
      ctx.beginPath();ctx.moveTo(d*.14,r-.95);
      ctx.quadraticCurveTo(d*.49,bow*.8+mid-1.25,d*.78,s-.95);ctx.stroke();
    }
    ctx.restore();
  }
  function leg(joint,ankle,color) {
    const air=Math.max(0,Math.min(1,(-lift-ankle[1])/48));
    const heel=[ankle[0],ankle[1]+1];
    const folded=Math.max(0,Math.min(1,(joint[0]-ankle[0]-16)/32));
    const angle=air*(.55+1.28*folded)-(pose.lean||0);
    brush(hip,joint,5.3,4.35,color,-1.25);
    brush(joint,heel,4.45,3.35,color,1.7);
    brush(heel,[heel[0]+12*Math.cos(angle),heel[1]+2+10*Math.sin(angle)],4,2,color,-1.1);
  }
  function arm(root,joint,wrist,color) {
    const limb=pose.limbs?.[root===front?1:0];
    if(limb){
      const {plant,palm,wrist:angle}=limb;
      const dx=Math.cos(angle),dy=Math.sin(angle);
      const pivot=[wrist[0]-7*dx,Math.min(-3,wrist[1]-7*dy)];
      brush(root,joint,4.6,3.85,color,-1.2);
      brush(joint,pivot,4.1,2.75,color,1.45);
      brush(pivot,wrist,2.86,3.65,color,-.4);
      const end=[wrist[0]+(1-plant)*dx*8+plant*10,Math.min(-1,wrist[1]+(1-plant)*dy*8+plant*1.3)];
      dot(...wrist,4.9-1.26*palm,color);
      if(palm>.02)brush(wrist,[wrist[0]+(end[0]-wrist[0])*palm,wrist[1]+(end[1]-wrist[1])*palm],3.25,1.58,color,.64);
      return;
    }
    brush(root,joint,4.45,3.95,color,-1.15);
    brush(joint,wrist,4.05,3.25,color,1.5);
    dot(...wrist,weapon==='unarmed'?4.95:4.15,color);
  }
  function face() {
    ctx.save();ctx.translate(...head);
    ctx.rotate(Math.atan2(head[0]-neck[0],neck[1]-head[1]));
    if(detail) {
      dot(-.3,-.1,15.1,ink+'35');
      ctx.strokeStyle=ink+'70';ctx.lineWidth=1;
      ctx.beginPath();ctx.arc(-.45,.4,15.1,1.9,4.05);ctx.stroke();
    }
    const wash=ctx.createRadialGradient?.(6,-12,1,6,-12,29);
    if(wash){wash.addColorStop(0,ink);wash.addColorStop(.64,ink);wash.addColorStop(1,far);}
    ctx.fillStyle=wash||ink;ctx.beginPath();
    for(const [u,v] of rim)ctx.lineTo(u,v);
    ctx.closePath();ctx.fill();
    if(detail) {
      ctx.strokeStyle=ink+'9c';ctx.lineWidth=1.6;
      ctx.beginPath();ctx.arc(.1,-.1,13.2,-.6,2.55);ctx.stroke();
      ctx.strokeStyle='#f5ead939';ctx.lineWidth=.65;
      ctx.beginPath();ctx.arc(.25,0,12.9,2.7,3.6);ctx.stroke();
      for(let i=19;i<36;i+=2) {
        const [u,v]=rim[i],k=.88+.11*Math.cos(i*7);
        dot(u*k,v*k,.38+.18*Math.sin(i*4),'#efe6cf54');
      }
    }
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha*=alpha;
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.translate(x,324+lift);ctx.scale(dir,1);ctx.rotate(pose.lean||0);
  if(pose.roll) {
    ctx.translate(...hip);ctx.rotate(pose.roll);ctx.translate(-hip[0],-hip[1]);
  }
  if(detail && !pose.roll) {
    // A faint contact print only on the supporting foot.
    for(const [u,v] of [foot,leadFoot]) {
      const height=lift+u*Math.sin(pose.lean)+v*Math.cos(pose.lean);
      if(Math.abs(height)>6) continue;
      ctx.save();ctx.translate(u,v);ctx.rotate(-pose.lean);ctx.globalAlpha*=1-Math.abs(height)/6;
      ctx.fillStyle=ink+'39';ctx.beginPath();ctx.ellipse(5,5,22,1.8,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=ink+'57';ctx.lineWidth=.85;ctx.beginPath();
      ctx.moveTo(-25,5);ctx.lineTo(18,4.6);ctx.moveTo(-11,6.7);ctx.lineTo(14,6.3);ctx.stroke();
      ctx.restore();
    }
  }
  // The school shot paints its own scabbard and passes 'unarmed' here.
  if(weapon==='katana'&&!sheathed) {
    const w=pose.drawIn?.weight||0;
    const at=[hip[0]+2,hip[1]-8].map((u,i)=>u+(backHand[i]-u)*w);
    sheath(ctx,{saya:{at,angle:-.18+(pose.sword+.18)*w}});
  }
  leg(knee,foot,far);
  if(weapon!=='zither') {
    arm(back,backElbow,backHand,far);
    // One tapered mark distinguishes sword fingers and an open guarding
    // palm from a closed fist. Fold it away as the arm comes back in.
    const [u,v]=backHand;
    const extend=Math.max(0,Math.min(1,(-hip[1]-38)/25));
    const spread=(reach)=>extend*Math.max(0,Math.min(1,(reach-19)/19));
    if(weapon==='sword'||weapon==='brush'||weapon==='flute'||weapon==='whip'){
      const f=spread(back[0]-u);
      const drop=weapon==='whip'?0:Math.min(1,Math.max(0,(v-back[1]-46)/17));
      brush(backHand,[u-(10-7*drop)*f,v+(3+7*drop)*f],2.8*f,1.1*f,far,.6*f);
    } else if(weapon==='blade'||weapon==='needles') {
      const f=spread(u-back[0])*Math.min(1,Math.hypot(u-hand[0],v-hand[1])/34);
      brush(backHand,[u+(weapon==='blade'?3:10)*f,v-(weapon==='blade'?10:4)*f],2.9*f,1.3*f,far,-.7*f);
    }
  }
  leg(leadKnee,leadFoot,ink);
  brush(head,neck,3.8,5.2,ink,0);
  brush(neck,hip,6.3,5.7,ink,2);
  brush(back,front,4.6,4.6,ink,0);
  if(weapon==='zither') {
    // The strings sit behind both hands, including during a pluck.
    drawHeldWeapon(ctx,pose,time,weapon,sheathed,ink);
    arm(back,backElbow,backHand,far);
  }
  arm(front,elbow,hand,ink);

  // A single vermilion / jade stroke. Sample the replay rather than the
  // preceding screen frame so the ribbon also works while scrubbing.
  const past=history?.[history.length-1];
  const speed=Math.tanh((x-(past?.x??x))*dir/70);
  const fall=Math.tanh((lift-(past?.lift??lift))/45);
  const up=Math.max(0,Math.min(1,(-hip[1]-15)/38));
  const ripple=Math.sin(time/275+(side==='a'?0:2))*4;
  ctx.save();ctx.translate(...neck);
  ctx.rotate(Math.atan2(head[0]-neck[0],neck[1]-head[1]));
  if(up>0) {
    const end=-(51+speed*16)*up;
    const y=(11+ripple-14*speed-18*fall)*up;
    const silk=ctx.createRadialGradient?.(0,0,0,0,0,Math.hypot(end,y));
    if(silk){silk.addColorStop(0,accent);silk.addColorStop(.64,accent);silk.addColorStop(1,accent+'91');}
    ctx.fillStyle=silk||accent;ctx.beginPath();ctx.moveTo(0,-6);
    ctx.bezierCurveTo(end*.49,-13,end*.56,y+3,end,y-4);
    ctx.bezierCurveTo(end*.54,y+10,end*.47,-5,0,1);ctx.fill();
    ctx.strokeStyle=accent+'b0';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-2,-4);
    ctx.bezierCurveTo(end*.43,-15,end*.61,y+5,end*1.07,y-5);ctx.stroke();
    if(detail && up>.8) {
      dot(end-1,y-1,.85,accent+'ac');
      dot(end-5,y-2,.46,accent+'8e');
    }
  }
  brush([-6,-3],[6,-3],3,2.35,accent,1.5);
  ctx.restore();
  face();
  if(weapon==='needles' && !sheathed) {
    // A small fan pinched at a single point, following the throwing wrist.
    ctx.save();ctx.translate(...hand);ctx.rotate(pose.sword);
    for(const i of [-1,0,1]) {
      brush([1,i*1.6],[i===0?29:23,i*7],1.35,.32,ink,0);
      dot(4,i*2.3,1.35,accent);
    }
    ctx.restore();
  } else if(weapon==='brush' && !sheathed) {
    ctx.save();ctx.translate(...hand);ctx.rotate(pose.sword);
    brush([-14,0],[25,0],2.55,2.8,ink,0);
    dot(-14,0,3,'#8c5423');
    ctx.fillStyle='#aa7939';ctx.fillRect(18,-3.5,7,7);
    ctx.fillStyle='#fff2cb';ctx.fillRect(20,-3.5,1.5,7);
    ctx.beginPath();ctx.moveTo(25,-3.5);ctx.quadraticCurveTo(34,-9,45,0);
    ctx.quadraticCurveTo(31,8,25,3.5);ctx.closePath();
    ctx.fillStyle='#f0e1c1';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=1.35;ctx.stroke();
    brush([34,0],[45,0],3.6,.5,'#a62212',-.5);
    ctx.restore();
  } else if(weapon!=='zither' && (weapon!=='unarmed'||sheathed)) drawHeldWeapon(ctx,pose,time,weapon,sheathed,ink,art);
  ctx.restore();
};

// Older callers pass the effective direction, including the pose's facing.
export function drawCurvedFigure(ctx, x, dir, pose, time, weapon, alpha, lift, sheathed, artId) {
    const side = dir * (pose.facing || 1) > 0 ? 'a' : 'b';
    inkFighter(ctx, x, side, pose, time, weapon, alpha, lift, sheathed, artId);
}

export function drawHeldWeapon(ctx, pose, time, weapon, sheathed, ink, art) {
    const p = pose.points;
    ctx.save();
    if (sheathed && weapon === 'katana') {
        const at = [p[2][0]+2,p[2][1]-8];
        sheath(ctx, {saya: {at, angle: -.18}});
        ctx.translate(...at); ctx.rotate(-.18); ctx.translate(12,0); ctx.scale(-1,1);
        katana(ctx, 0);
    }
    else if (sheathed) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p[2][0] - 65, p[2][1] + 12);
        ctx.lineTo(p[2][0] + 12, p[2][1] - 3);
        ctx.stroke();
    }
    else {
        if (weapon === 'tokens') {
            ctx.save(); ctx.translate(...p[4]); ctx.rotate(-pose.sword - .8);
            drawWeapon(ctx, weapon, ink, time); ctx.restore();
        }
        if (weapon === 'whip' && pose.whip) drawSerpentWhip(ctx, pose.whip);
        const hand = weapon === 'zither' ? [5, -83] : p[6];
        ctx.translate(...hand);
        ctx.rotate(weapon === 'zither' ? 0 : pose.sword);
        if (weapon === 'katana' && pose.drawIn) {
            const {axis,show,weight}=pose.drawIn;
            // Turn in depth without a one-frame reversal of the blade.
            const cross=-.48*Math.sin(Math.PI*weight);
            ctx.rotate(Math.atan2(cross,axis));
            ctx.scale(Math.hypot(axis,cross),axis<0?-1:1);
            katana(ctx,show);
        }
        else if (weapon !== 'whip' || !pose.whip) drawWeapon(ctx, weapon, ink, time, pose.spearFlex,
            pose.spearLength ?? (art==='staff_yuejiaqiang' ? spearReady : undefined));
    }
    ctx.restore();
}
