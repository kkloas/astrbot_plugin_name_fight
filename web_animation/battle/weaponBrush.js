import { spearReady } from './threeSchools/gear.js';
import { dryStroke, flick } from './dryBrush.js';
import { ease } from './choreography.js';

const silver = '#486578', jade = '#38716d', red = '#923e30', paper = '#fffdf1';
const colors = { sword_ittoryu:silver, sword_xiaoyaowuxiang:jade, staff_yuejiaqiang:red };
export const hasWeaponBrush = attack => Boolean(colors[attack?.martialArtId]);
const add = ([x,y], [u,v]) => [x+u,y+v];
const along = ([x,y],[u,v],t) => [x+(u-x)*t,y+(v-y)*t];
const polar = (length,angle) => [length*Math.cos(angle),length*Math.sin(angle)];

// Match the hip, lean, handedness and blade geometry of drawHeldWeapon.
// A sheathed blade or a disappearing step must break the ink trail.
function edge(frame, dir) {
    const {pose:p, weapon} = frame;
    if (!frame.armed || frame.sheathed || frame.opacity < .05) return;
    const facing = dir*(p.facing || 1), roll = p.roll || 0;
    const rotate = ([x,y],a) => [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
    const [hx,hy] = p.points[2], [x,y] = p.points[6];
    const hand = rotate(add([hx,hy],rotate([x-hx,y-hy],roll)),p.lean);
    const tip = rotate(weapon==='spear' ? [p.spearLength??spearReady,0] : weapon==='katana' ? [140,-16] : [99,0],p.sword+roll+p.lean);
    const root = [frame.x+facing*hand[0],324+frame.lift+hand[1]];
    return {root,tip:add(root,[facing*tip[0],tip[1]])};
}

function phantom(c,root,tip,alpha,ink) {
    const angle = Math.atan2(tip[1]-root[1],tip[0]-root[0]);
    const n = polar(1,angle+Math.PI/2);
    c.save();
    c.globalAlpha = alpha;
    flick(c,root,tip,6.5,ink);
    flick(c,add(root,n),tip,2.6,paper);
    const guard = along(root,tip,.12);
    flick(c,add(guard,polar(-6,angle+Math.PI/2)),add(guard,polar(7,angle+Math.PI/2)),2.6,ink);
    c.restore();
}

function echoSwords(c,move,style,blade,dir,age,strength,low) {
    const six = move==='天山六阳', free = move==='绝技·逍遥游';
    const count = low ? 1 : six ? 5 : free || style==='flurry' ? 4 : 2;
    const spread = (free ? 51 : six ? 39 : style==='thrust' ? 15 : 28)
        * (.23+.77*(1-ease((age+118)/135)));
    const ink = six ? '#977542' : jade;
    const {root,tip} = blade;
    const axis = Math.atan2(tip[1]-root[1],dir*(tip[0]-root[0]));
    const shift = (back,d) => [dir*(-back*Math.cos(axis)-d*Math.sin(axis)),d*Math.cos(axis)-back*Math.sin(axis)];
    for (let j=0;j<count;j++) {
        const side = j%2 ? 1 : -1, depth = 1+Math.floor(j/2);
        const d = side*depth*spread;
        const lag = depth*(style==='spin' ? 26 : 13);
        const start = add(along(root,tip,.18),shift(lag*.55,d*.31));
        const end = add(tip,shift(lag-9,d));
        const opacity = strength*(.62-.11*depth);
        phantom(c,start,end,opacity,ink);
        if (!low) dryStroke(c,[add(start,shift(24,side*13)),start,along(start,end,.37),end],
            8,ink,opacity*.59,'tide');
    }
}

// A brief hairline remains in the paper after the steel has already passed.
function cut(c,move,p,dir,age,power) {
    const draw = move==='绝技·一之太刀';
    const delay = draw ? 58 : 29;
    if (age<delay) return;
    const a = ease((age-delay)/65), fade = 1-ease((age-delay-64)/212);
    const slant = ({'切落':1.19,'袈裟斩':.74,'逆袈裟':-.82,'小手击':-.5,'燕飞':.62,'刺突':.03})[move] ?? -.15;
    const r = (draw ? 119 : move==='小手击' ? 43 : 71)*power;
    const point = (u,v) => add(p,[dir*(r*u*Math.cos(slant)-v*Math.sin(slant)),r*u*Math.sin(slant)+v*Math.cos(slant)]);
    const left = point(-.88*a,0), right = point(a,0);
    dryStroke(c,[left,point(-.48*a,1),p,point(.28*a,-2),right],draw?16:10,'#263b48',fade);
    c.globalAlpha = fade;
    flick(c,left,right,2.7,paper);
    flick(c,point(.23*a,3),point(.93*a,4),1.8,'#9d553b');
}

// Sample the score at absolute replay times. Marks of contact never follow a
// recoiling defender or a returning weapon.
export function drawWeaponBrush(c,attack,profile,sample,target,dir,age,impact,low) {
    if (age < -335 || age > 403) return;
    const ink = colors[attack.martialArtId], move = attack.move;
    const style = profile.style, power = .86+.29*impact.force;
    const sword = attack.martialArtId==='sword_xiaoyaowuxiang', spear = attack.martialArtId==='staff_yuejiaqiang', draw = style==='draw';
    const weight = ease((age+335)/148)*(1-ease((age-25)/175));
    c.save();
    const blade = weight>0 && edge(sample(Math.min(0,age)),dir);
    if (blade) {
        const {root,tip} = blade;
        // A spear winding up behind the shoulder carries only a hint of ink.
        const pressure = spear ? weight*(.28+.72*ease(.47+dir*(tip[0]-root[0])/185)) : weight;
        const trace = [], inner = [];
        const steps = low ? 5 : 11;
        for (let j=steps;j>=0;j--) {
            const e = j ? edge(sample(Math.min(age,0)-j*(draw?104:148)/steps),dir) : blade;
            if (!e) { trace.length=inner.length=0; continue; }
            const last = trace[trace.length-1];
            if (last && Math.hypot(e.tip[0]-last[0],e.tip[1]-last[1])>112)
                trace.length=inner.length=0;
            trace.push(e.tip);
            inner.push(along(e.root,e.tip,spear ? .735 : .79));
        }
        dryStroke(c,trace,(draw?19:13)*power,ink,pressure*.84,sword?'tide':'');
        if (!low) dryStroke(c,inner,spear?12:6,ink,pressure*(spear ? .72 : .39),spear?'feather':'');
        if (sword) {
            echoSwords(c,move,style,blade,dir,age,weight,low);
        } else if (spear) {
            const socket = along(root,tip,.71);
            const angle = Math.atan2(tip[1]-root[1],dir*(tip[0]-root[0]));
            const offset = (x,y) => [dir*(x*Math.cos(angle)-y*Math.sin(angle)),y*Math.cos(angle)+x*Math.sin(angle)];
            const count = low ? 1 : style==='flurry' ? 6 : style==='spin' ? 4 : 2;
            for (let j=0;j<count;j++) {
                const sign = j%2 ? 1 : -1;
                const spread = (10+9*Math.floor(j/2))*(1-ease((age+95)/145));
                const flicker = sign*(spread+5*Math.sin(age*.03+j));
                const point = add(tip,offset(6+11*Math.cos(j+age*.02),flicker));
                dryStroke(c,[along(root,socket,.55),add(socket,offset(-12,flicker*1.2)),point],
                    6,ink,.68*pressure,'feather');
            }
        } else {
            const flash = ease((age+149)/81)*(1-ease((age+14)/78));
            c.globalAlpha = flash;
            flick(c,along(root,tip,.24),along(root,tip,1.14),draw?6:3.3,paper);
            flick(c,add(tip,[-dir*3,-12]),add(tip,[dir*3,13]),2.4,silver);
        }
    }
    if (impact.hit && age>=0) {
        if (spear && !low && (style==='flurry' || style==='spin' || draw)) {
            // Brush petals open from the contact point and disperse along the thrust.
            const travel = ease(age/290);
            for (let j=0;j<(draw?5:9);j++){
                const angle = j*2.4+.7*travel;
                const step = polar((22+7*(j%4))*travel,angle);
                const p = add(target,[dir*(step[0]+travel*29),step[1]+24*travel*travel]);
                c.globalAlpha = (1-travel)*.92;
                flick(c,p,add(p,[dir*11*Math.cos(angle),15*Math.sin(angle)]),6,j%2?red:'#bc7956');
            }
        }
        if (!sword && !spear) cut(c,move,target,dir,age,power);
        const fade = 1-ease(age/315), n = low ? 3 : draw || style==='flurry' ? 13 : 8;
        for (let j=0;j<n;j++) {
            const a = j*2.4+.23, t = ease(age/(175+23*(j%5)));
            const r = power*(18+((j*19)%42));
            const at = u => add(target,[dir*(Math.cos(a)+(spear ? .65 : .24))*r*u,Math.sin(a)*r*u+14*u*u]);
            c.globalAlpha = fade*(.92-.12*(j%4));
            flick(c,at(t*.68),at(t),j%3===0?5:2.7,j%3===1?'#aa8851':ink);
        }
    }
    c.restore();
}
