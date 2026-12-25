import { ease, unit } from './choreography.js';
import { twoBone } from './sampleMotion.js';
import { heartLotus } from './inkSprites.js';

// A saved strike leaves ~870 ms to the next turn. Bleeding can also trigger
// before the survivor's own attack. Yield to that wind-up without delaying it.
export function heartBeat(event, attack, turn, time) {
    const until = attack && event.time < attack.time ? attack.time : turn.time+1900;
    return unit((time-event.time)/Math.min(830,Math.max(1,until-event.time)));
}

export function guardPose(idle, weapon, beat) {
    const weight = ease((beat-.08)/.30)*(1-ease((beat-.55)/.45));
    const rise = ease((beat-.4)/.36);
    const p = idle.points.slice();
    p[2] = [-1,-52];
    const lean = .66-.52*rise;
    const neck = p[1] = [p[2][0]+52*Math.sin(lean),p[2][1]-52*Math.cos(lean)];
    p[0] = [neck[0]+17-14*rise,neck[1]-10-11*rise];
    p[8] = [-50,-4];
    p[10] = [49,0];
    const sword = .15-.34*rise;
    const grip = { spear:61, heavy_sword:16, katana:13 }[weapon];
    p[6] = [65-10*rise,-45-36*rise];
    p[4] = grip ? [p[6][0]-grip*Math.cos(sword),p[6][1]-grip*Math.sin(sword)]
        : [neck[0]-4,neck[1]+19];
    if (weapon === 'zither') {
        p[6] = [36,-82]; p[4] = [-21,-81];
    }
    return {weight, pose:{points:p,lean:0,sword}};
}

// In the ordinary guard the rear leg is foreshortened. Bring its knee into
// the plane of the floor while kneeling, after the standard rig refinement.
export function plantKnee(pose, weight) {
    const p = pose.points;
    const [knee] = twoBone(p[2],p[8],48,-1);
    p[7] = p[7].map((v,i)=>v+(knee[i]-v)*weight);
}

function glow(ctx,x,y,r,strength) {
    const g = ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fffce4');
    g.addColorStop(.15,'#ffe396');
    g.addColorStop(.42,'#f6b7409e');
    g.addColorStop(1,'#d77b0c00');
    ctx.save(); ctx.globalAlpha*=strength; ctx.fillStyle=g;
    ctx.fillRect(x-r,y-r,r*2,r*2); ctx.restore();
}

function lotus(ctx,open) {
    ctx.save();
    ctx.scale(.35+.65*open,.48+.52*open);
    ctx.beginPath(); ctx.ellipse(0,3,85,9,0,0,Math.PI*2);
    ctx.fillStyle='#66513133'; ctx.fill();
    ctx.strokeStyle='#b2823e'; ctx.lineWidth=1.4; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0,3,73,6,0,0,Math.PI*2);
    ctx.strokeStyle='#fff2b5'; ctx.stroke();
    // Side petals unfurl first. Leave paper visible between the veins.
    for (let j=3;j>=0;j--) for (const sign of j?[1,-1]:[1]) {
        const h=35+j*11, w=15+j*1.5;
        ctx.save(); ctx.rotate(sign*j*(.18+.27*open));
        const pigment=ctx.createLinearGradient(0,0,0,-h);
        pigment.addColorStop(0,'#a55a14d4');
        pigment.addColorStop(.58,'#f9c55dd4');
        pigment.addColorStop(1,'#fffae3eb');
        ctx.fillStyle=pigment; ctx.strokeStyle='#966014'; ctx.lineWidth=1.3;
        ctx.beginPath(); ctx.moveTo(0,2);
        ctx.bezierCurveTo(-w,-h*.25,-w*.65,-h*.65,0,-h);
        ctx.bezierCurveTo(w*.85,-h*.62,w,-h*.27,0,2);
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle='#fff6cd'; ctx.lineWidth=1.8;
        ctx.beginPath(); ctx.moveTo(0,1); ctx.quadraticCurveTo(-3,-h*.4,0,-h*.92); ctx.stroke();
        ctx.restore();
    }
    ctx.restore();
}

export function drawHeartBloom(ctx, frame, beat, reduced) {
    if (beat <= 0 || beat >= 1) return;
    const open = reduced ? 1 : ease((beat-.18)/.44);
    const release = reduced ? 0 : ease((beat-.68)/.32);
    if (open <= 0) return;
    ctx.save();
    ctx.translate(frame.x, 325 + frame.lift);
    ctx.globalAlpha *= ease((beat-.1)/.18) * (1 - ease((beat-.74)/.26));
    glow(ctx,0,-28,114,.72*open);
    if (heartLotus?.complete && heartLotus.naturalWidth) {
        // Unfold from the same root, first the tall cup, then the outer petals.
        const cup = reduced ? 1 : ease((beat-.13)/.34);
        const w = 48 + 147*open + 22*release;
        const h = 116*cup - 14*open + 11*release;
        ctx.save();
        ctx.scale(1,.105);
        ctx.strokeStyle = '#9c671d';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0,0,w*.61,0,Math.PI*2); ctx.stroke();
        ctx.restore();
        ctx.drawImage(heartLotus,-w/2,4-h,w,h);
        const outer = reduced ? 1 : ease((beat-.32)/.38);
        if (outer > 0) {
            ctx.globalAlpha *= outer*.84;
            ctx.drawImage(heartLotus,-w*.62,6-h*outer*.52,w*1.24,h*outer*.52);
        }
    } else {
        lotus(ctx,open);
    }
    ctx.restore();
}

export function drawHeartGuard(ctx,frame,dir,beat,reduced) {
    if (beat <= 0 || beat >= 1) return;
    const {pose,x,lift} = frame;
    const [,neck,hip] = pose.points;
    const u = neck[0]*.68+hip[0]*.32, v = neck[1]*.68+hip[1]*.32;
    const c=Math.cos(pose.lean), s=Math.sin(pose.lean);
    const hx=u*c-v*s, hy=u*s+v*c;
    const open=reduced?1:ease((beat-.32)/.35);
    const pulse=Math.sin(Math.PI*ease((beat-.17)/.53));
    ctx.save();
    ctx.translate(x,324+lift); ctx.scale(dir,1);
    ctx.globalAlpha *= ease((beat-.09)/.16)*(1-ease((beat-.74)/.26));
    if (!reduced) {
        for(let i=0;i<18;i++) {
            const a=i*2.4, spread=(1-ease((beat-.08)/.34))*(42+7*(i%7));
            ctx.fillStyle=i%3?'#37332b96':'#b77a21';
            ctx.beginPath();
            const size=(1-open*.76)*(2+i%3);
            ctx.ellipse(hx+Math.cos(a)*spread,hy+Math.sin(a)*spread,size,size*.45,a,0,Math.PI*2);
            ctx.fill();
        }
    }
    ctx.save(); ctx.globalAlpha*=open;
    if(!reduced) for(let i=0;i<18;i++) {
        const t=unit((beat-.28-(i%5)*.045)/.54);
        ctx.fillStyle=i%2?'#bf7923':'#fff5ae';
        ctx.beginPath();
        ctx.ellipse((i%2?1:-1)*(28+(i*7)%41)*Math.sin(t*2.6+.34),-12-t*(88+i%4*15),
            1.6*Math.sin(t*Math.PI),4*Math.sin(t*Math.PI),i*.8,0,Math.PI*2);
        ctx.fill();
    }
    ctx.restore();
    glow(ctx,hx,hy,reduced?23:22+pulse*29,.96);
    ctx.translate(hx,hy); ctx.fillStyle='#fffef0';
    const r=reduced?8:8+11*pulse;
    ctx.beginPath();
    for(let i=0;i<8;i++) {
        const a=i*Math.PI/4, radius=i%2?3:r;
        ctx.lineTo(Math.cos(a)*radius,Math.sin(a)*radius);
    }
    ctx.fill();
    ctx.restore();
}
