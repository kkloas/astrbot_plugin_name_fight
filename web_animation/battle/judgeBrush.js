import { ease, unit } from './choreography.js';
import { sampleMotion } from './sampleMotion.js';
import { drawStripSlicedImage } from './xianglongArts.js';
import { flourish } from './inkSprites.js';

// Wrist scores in local rig space. Time, wrist x/y, brush angle, shoulder lead,
// hip compression. Keep the point on the recorded body part at contact (950).
const ink = '#262422', red = '#a12216';
const scores = {
    '铁画银钩': { color: ink, width: 10, angle: .15, lead: 25, keys: [
        [580, 48,-124,-1.12, 10, 3], [785, 63,-157,-.52, 2, 1],
        [875, 79,-129,-.13, 14, 3], [1015, 84,-63,.67, 30, 10],
        [1080, 59,-79,-.15, 22, 6], [1180, 39,-126,-1.42, 5, 0]] },
    '朱笔勾魂': { color: red, width: 7, angle: -.24, lead: 24, keys: [
        [550, 53,-79,.32, 19, 8], [805, 17,-80,-.16,-12, 10],
        [910, 72,-80,-.1, 15, 7], [1035, 73,-110,-.7, 17, 3],
        [1130, 35,-148,-1.66,-9, 0]] },
    '画地为牢': { color: ink, width: 9, angle: .46, lead: 33, keys: [
        [575, 11,-66,1.08,-9, 14], [785, 54,-43,.73, 20, 24],
        [875, 89,-42,.91, 34, 25], [1020, 81,-66,.89, 32, 18],
        [1120, 24,-58,1.57, 10, 12], [1190, 0,-83,1.14,-12, 5]] },
    '笔走龙蛇': { color: red, width: 7, angle: -.03, lead: 26, keys: [
        [520, 62,-80,.49, 21, 6], [680, 38,-139,-1.16, 4, 1],
        [755, 81,-125,-.26, 21, 3], [825, 46,-75,.38, 10, 10],
        [885, 77,-132,-.24, 17, 4], [1025, 57,-68,.54, 15, 12],
        [1100, 89,-110,-.38, 25, 3], [1190, 33,-121,-1.27, 2, 0]] },
    '生死立判': { color: ink, width: 12, angle: .29, lead: 28, keys: [
        [570, 45,-141,-1.33, 0, 0], [740, 55,-176,-1.73,-8,-3],
        [840, 67,-169,-1.12, 8, 1], [1020, 80,-52,.95, 34, 19],
        [1140, 78,-51,1.24, 28, 15]] },
    '阎罗点卯': { color: red, width: 6, angle: -.09, lead: 19, keys: [
        [555, 46,-92,-.16, 7, 5], [690, 87,-130,-.03, 23, 0],
        [745, 45,-109,-.48, 5, 5], [807, 80,-78,.16, 23, 8],
        [874, 39,-98,-.17, 1, 5], [1004, 62,-101,-.04, 14, 4],
        [1100, 30,-102,-1.06,-4, 2]] },
    '铁案如山': { color: ink, width: 14, angle: .17, lead: 32, keys: [
        [560, 47,-144,-1.12, 3, 1], [770, 20,-181,-2.16,-15,-4],
        [864, 69,-158,-.85, 11, 2], [1034, 94,-69,.46, 34, 17],
        [1150, 86,-75,.42, 30, 18]] },
    '一笔勾销': { color: red, width: 12, angle: -.12, lead: 31, keys: [
        [550, 47,-74,.54, 23, 12], [740, 11,-76,.28, 5, 17],
        [836, 45,-84,-.07, 18, 15], [907, 87,-90,-.06, 26, 10],
        [1010, 100,-77,.14, 33, 11], [1080, 82,-128,-.98, 19, 2],
        [1180, 33,-153,-1.98,-4, 0]] },
};

export function judgeScore(event) {
    return event?.martialArtId === 'short_panguanbi' && scores[event.move];
}

const levels = { head: -134, chest: -94, arm: -84, abdomen: -65, leg: -33 };
const guard = [260, 46,-105,-.82, 11, 4];
const recover = [1330, 48,-116,-1.05, 4, 1];

// Interpolate with continuous wrist velocity even between the quick dots.
function sample(keys, t) {
    const i = keys.findIndex(k => k[0] >= t);
    if (i <= 0) return i < 0 ? keys.at(-1) : keys[0];
    const a = keys[i-1], b = keys[i], p = keys[i-2] || a, q = keys[i+1] || b;
    const span = b[0]-a[0], u = (t-a[0])/span, k = u*(1-u)*span;
    return a.map((v,j) => v+(b[j]-v)*ease(u) + k*((1-u)*(b[j]-p[j])/(b[0]-p[0])-u*(q[j]-v)/(q[0]-a[0])));
}

export function judgeMotion(score, time, contact, travel, outcome) {
    // Guards and passive events can shift the actual hit by a few frames.
    const t = time <= contact ? time * 950/contact : 950+(time-contact)*790/(1740-contact);
    const frame = sampleMotion('sword', t, travel, outcome?.type === 'dodge');
    const { pose } = frame, p = pose.points;
    const y = levels[outcome?.bodyPartKey] ?? levels.chest;
    const low = ease((y+65)/32);
    const angle = score.angle + (y+94)*.006 + .18*low;
    const hit = [950, 141-45*Math.cos(angle), y-45*Math.sin(angle), angle, score.lead+(34-score.lead)*low, 5+(y+94)*.17+4*low];
    const keys = [guard, ...score.keys];
    keys.splice(keys.findIndex(k=>k[0]>950),0,hit);
    keys.push(recover);
    const [,gx,gy,rot,lead,drop] = sample(keys,t);
    const tilt = lead - 9*ease((t-1260)/140);
    const hip = p[2] = [p[2][0],p[2][1]+drop];
    const neck = p[1] = [hip[0]+tilt,hip[1]-Math.sqrt(52**2-tilt**2)];
    p[0] = [neck[0]+5,neck[1]-20];
    p[6] = [gx,gy];
    pose.sword = rot;
    // Counterbalance the writing hand; turn the shoulders with the cut.
    const sweep = ease((t-590)/300)*(1-ease((t-1080)/240));
    const coil = score === scores['画地为牢'] ? Math.sin(2*Math.PI*ease((t-505)/690)) : 0;
    p[4] = [neck[0]-40-35*sweep+52*coil,neck[1]+45-44*sweep+14*Math.sin(t/87)-23*coil];
    return frame;
}

// A tapered ink stroke with two dry strands and a slit of paper showing.
function stroke(ctx, points, weight, color) {
    // Pausing at impact creates duplicate tip samples. Space the pressure
    // along the path, so the stop doesn't leave a hard corner or a blob.
    const path = [];
    let total = 0;
    for (const [x,y] of points) {
        const prev = path.at(-1);
        const d = prev ? Math.hypot(x-prev.x,y-prev.y) : 0;
        if (prev && d < .35) continue;
        total += d;
        path.push({x,y,distance:total});
    }
    if (total < 1) return;
    const edge = offset => path.map(({x,y,distance},i)=>{
        const prev = path[i-1] || path[i], next = path[i+1] || path[i];
        const dx = next.x-prev.x, dy = next.y-prev.y;
        const u = distance/total;
        const width = weight*(.12+.88*Math.sin(Math.PI*u**.85)**.8);
        const r = width*offset/Math.max(.1,Math.hypot(dx,dy));
        return [x+dy*r,y-dx*r];
    });
    const curve = pts => {
        ctx.lineTo(...pts[0]);
        for (let i=1;i<pts.length-1;i++) {
            const [x,y] = pts[i], [u,v] = pts[i+1];
            ctx.quadraticCurveTo(x,y,(x+u)/2,(y+v)/2);
        }
        ctx.lineTo(...pts.at(-1));
    };
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.beginPath();
    curve(edge(.39));
    curve(edge(-.36).reverse());
    ctx.closePath(); ctx.fill();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.15;
    ctx.beginPath(); curve(edge(.54)); ctx.stroke();
    ctx.lineWidth = .75;
    ctx.beginPath(); curve(edge(-.53).slice(0,Math.max(2,Math.ceil(path.length*.73)))); ctx.stroke();
}

function stamp(ctx, x, y, age) {
    const land = ease(age/86);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(-.18);
    ctx.scale(1.75-.75*land,1.75-.75*land);
    ctx.globalAlpha *= land;
    ctx.fillStyle = '#a3291e';
    ctx.fillRect(-23,-23,46,46);
    ctx.strokeStyle = '#ffebbe';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(-20,-20,40,40);
    ctx.font = 'bold 35px STXingkai, KaiTi, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff2d3';
    ctx.fillText('判',0,1);
    ctx.restore();
}

// Press, release and follow-through around the actual contact point. Each
// mark has its own axis in the writer's local space, including the low sweep.
function finishStroke(ctx, move, x, y, dir, age, reduced, alpha) {
    if (!flourish?.complete || !flourish.naturalWidth) return;
    const verdict = move === '一笔勾销';
    const sweep = move === '画地为牢';
    const dot = move === '阎罗点卯';
    const angle = {
        '生死立判': 1.43, '铁画银钩': 1.12, '铁案如山': .91, '笔走龙蛇': -.34,
        '朱笔勾魂': -.53, '一笔勾销': -.13, '画地为牢': .18, '阎罗点卯': .05,
    }[move];
    const spread = reduced ? 1 : 1 - (1 - unit(age / 155)) ** 3;
    const drift = reduced ? 0 : ease(age / 485);
    const w = (verdict ? 288 : dot ? 88 : sweep ? 196 : 172) * (.55 + .45 * spread);
    const h = w * (sweep ? .17 : .35) * (1 - drift * .52);
    const options = {
        dir, angle, travelOffset: w * (.22 + .21 * spread + .09 * drift),
        alpha: alpha * (verdict ? 1 : .86), slices: 24, rigidFrom: .67,
        amp: reduced ? 0 : h * .095, phase: age / 95, freq: 5,
    };
    drawStripSlicedImage(ctx, flourish, x, sweep ? 316 : y, w, h, options);
    if (verdict && (reduced || age >= 85)) {
        // The final turn of the wrist carries the lifted nib back across
        // the wet line. This is a second pigment pass, never a second hit.
        const lift = reduced ? 1 : ease((age-85)/116);
        drawStripSlicedImage(ctx, flourish, x, y, 132*lift, 29*lift, {
            ...options, angle:-1.08, travelOffset:86*lift, alpha:alpha*.84*lift,
        });
    }
}

export function drawJudgeInk(ctx, attack, score, local, contact, frameAt, dir, hit, reduced) {
    const age = local-contact;
    if (age < -340 || age > 560) return;
    const move = attack.move;
    const tipAt = t => {
        const {pose,x,lift} = frameAt(t);
        const [u,v] = pose.points[6], a = pose.sword+pose.lean;
        const c = Math.cos(pose.lean), s = Math.sin(pose.lean);
        return [x+dir*(u*c-v*s+45*Math.cos(a)),324+lift+u*s+v*c+45*Math.sin(a)];
    };
    ctx.save();
    if (!reduced && age < 370) {
        const dots = move === '阎罗点卯';
        const start = Math.max(contact-310,local-(dots ? 74 : 295));
        const end = Math.min(local,contact+(dots ? 60 : 252));
        ctx.globalAlpha *= .95*(1-ease((age-185)/185));
        if (end > start) {
            const points = Array.from({length:17},(_,i)=>tipAt(start+(end-start)*i/16));
            stroke(ctx,points,score.width,score.color);
        }
        if (dots) for(const t of [690,807]) {
            const at = contact*t/950;
            if (local < at || local > at+245) continue;
            const [x,y] = tipAt(at);
            ctx.fillStyle=red;
            ctx.beginPath();ctx.ellipse(x,y,6,4,-dir*.58,0,Math.PI*2);ctx.fill();
        }
    }
    ctx.restore();
    if (!hit || age < 0) return;
    const [x,y] = tipAt(contact);
    const fade = 1-ease((age-290)/270);
    finishStroke(ctx,move,x,y,dir,age,reduced,fade);
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.fillStyle = score.color;
    const speed = reduced ? 0 : ease(age/290);
    for (let i=0;i<13;i++) {
        const a = 2.4*i, r = 7+speed*(17+(i*29)%42);
        const size = (1+(i*7)%5)*(1-speed*.76);
        ctx.beginPath();
        ctx.ellipse(x+dir*r*Math.cos(a), y+r*Math.sin(a),size*1.8,size*.65,a*dir,0,Math.PI*2);
        ctx.fill();
    }
    if (move === '一笔勾销') stamp(ctx,x-dir*66,97, reduced ? 100 : age-65);
    if (move === '画地为牢' || move === '铁案如山') {
        const prison = move === '画地为牢';
        const arc = prison ? 2.28*Math.PI : Math.PI;
        const open = reduced ? 1 : ease(age/250);
        const points = Array.from({length:44},(_,i)=>{
            const a = i/43*arc*open;
            return [x-dir*Math.cos(a)*(prison?79:54),324+Math.sin(a)*(prison?17:7)];
        });
        stroke(ctx,points,prison?8:5,ink);
    }
    ctx.restore();
}
