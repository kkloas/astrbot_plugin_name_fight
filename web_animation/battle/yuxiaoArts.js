import { inkAsset } from './inkAssets.js';
import { twoBone } from './sampleMotion.js';
import { ease } from './choreography.js';
import { drawStripSlicedImage } from './xianglongArts.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const v = clamp(x); return v * v * (3 - 2 * v); };
const mix = (a, b, t) => a + (b - a) * t;
// Lead into the quick release with a short wrist pickup. Keep the authored
// endpoint and the spacing between the three separate thrusts.
const snap = (t, start, dur, power = 3.0) => {
    const u = clamp((t - start + 35) / (dur + 35));
    return 1 - Math.pow(1 - smooth(u), power);
};
const seed = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
};

const m = (name, style, power, angle, lift = 0, strokes = 1, ranged = false, signature = false) => ({
    name,
    style,
    power,
    angle,
    lift,
    strokes,
    ranged,
    signature,
    ultimate: name.startsWith('绝技'),
});

export const yuxiaoArt = {
    name: '玉箫剑法',
    type: 'short_weapon',
    weapon: 'flute',
    ink: '#142622',
    glow: '#0d9488',
    glowBright: '#5eead4',
    sealColor: '#0f766e',
    sash: '#0f766e',
    sashHighlight: '#5eead4',
    moves: [
        m('箫史乘龙', 'flute_thrust', 0.90, 0.0),
        m('山外清音', 'flute_sweep', 0.97, -0.18),
        m('兰花点穴', 'flute_acupoint', 0.94, 0.0, 4, 3),
        m('响隔楼台', 'flute_sonic', 1.03, 0.0, 0, 3, true),
        m('落英缤纷', 'flute_petals', 1.09, 0.22, 44, 2, false, true),
        m('凤曲长鸣', 'flute_phoenix', 1.18, -0.58, 32, 1, true, true),
        m('碧波逐浪', 'flute_tide', 1.28, 0.24, 0, 3, true, true),
        m('绝技·碧海潮生曲', 'domain_bihai', 1.44, 0.0, 68, 1, true, true),
    ],
};

const yuxiaoAssets = typeof Image === 'undefined' ? {} : Object.fromEntries(
    ['bihai-wave', 'yuxiao-sonic', 'taohua-petals'].map((name) => {
        const image = inkAsset(name, new URL(`./assets/ink-${name}.png`, import.meta.url));
        return [name, image];
    }),
);

export function waitForYuxiaoAssets() {
    const imgs = Object.values(yuxiaoAssets).filter(Boolean);
    if (!imgs.length) return Promise.resolve();
    return Promise.all(
        imgs.map((img) => {
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            if (typeof img.decode === 'function') {
                return img.decode().catch(() => {});
            }
            return new Promise((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
            });
        }),
    ).then(() => {});
}

const SHOW_ULTIMATE_SEALS = false;
const INK_RGB = '20,38,34';
const JADE_RGB = '13,148,136';
const MINT_RGB = '94,234,212';
const PETAL_RGB = '244,63,94';
const BLUSH_RGB = '253,164,175';

const hasImg = (name) => Boolean(yuxiaoAssets[name]?.complete && yuxiaoAssets[name].naturalWidth > 0);
const brushProfile = (u) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(u), 0.72)), 0.8);

function brushPoly(ctx, pts, wMax, rgb, alpha, profile = brushProfile) {
    const n = pts.length;
    if (n < 2 || alpha <= 0.008 || wMax <= 0.05) return;
    const left = [];
    const right = [];
    for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(n - 1, i + 1)];
        let dx = b[0] - a[0];
        let dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const w = wMax * profile(i / (n - 1)) * 0.5;
        left.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
        right.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
    }
    ctx.globalAlpha = clamp(alpha);
    ctx.fillStyle = `rgb(${rgb})`;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fill();
}

function drawJadeBackdropGlow(ctx, cx, cy, rx, ry, alpha) {
    if (alpha <= 0.01 || rx <= 2 || ry <= 2) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    grad.addColorStop(0, `rgba(153, 246, 228, ${clamp(alpha * 0.44)})`);
    grad.addColorStop(0.48, `rgba(13, 148, 136, ${clamp(alpha * 0.24)})`);
    grad.addColorStop(1, 'rgba(13, 148, 136, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawPetal(ctx, x, y, size, angle, color, alpha) {
    if (alpha <= 0.01 || size <= 0.4) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = clamp(alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.quadraticCurveTo(-size * 0.15, -size * 0.62, size, 0);
    ctx.quadraticCurveTo(-size * 0.15, size * 0.62, -size, 0);
    ctx.fill();
    ctx.restore();
}

function drawPeachPetals(ctx, cx, cy, count, spreadX, spreadY, time, alpha, seedBase = 1) {
    if (alpha <= 0.01) return;
    for (let i = 0; i < count; i++) {
        const s1 = seed(seedBase + i * 7.3);
        const s2 = seed(seedBase + i * 13.7 + 5);
        const drift = (time * 0.0007 + s1) % 1;
        const px = cx + (s1 - 0.5) * spreadX + Math.sin(time * 0.004 + i * 1.9) * 26;
        const py = cy + (s2 - 0.5) * spreadY + (drift - 0.5) * 44;
        const sz = 4.2 + seed(seedBase + i * 19.1) * 4.5;
        const col = i % 3 === 0 ? '#f43f5e' : i % 3 === 1 ? '#fda4af' : '#5eead4';
        drawPetal(ctx, px, py, sz, s1 * Math.PI * 2 + time * 0.003 * (i % 2 ? 1 : -1), col, alpha * (0.62 + 0.35 * Math.sin(drift * Math.PI)));
    }
}

function drawYuxiaoSeal(ctx, cx, cy, chars, color, progress) {
    if (progress <= 0 || progress >= 1) return;
    const slam = progress < 0.18 ? mix(2.1, 1.0, ease(progress / 0.18)) : 1.0;
    const alpha = progress > 0.72 ? (1 - progress) / 0.28 : Math.min(1, progress / 0.12);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(slam, slam);
    ctx.rotate(-0.06);
    ctx.globalAlpha = clamp(alpha * 0.9);
    ctx.strokeStyle = color;
    ctx.fillStyle = 'rgba(13, 148, 136, 0.16)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.rect(-24, -24, 48, 48);
    ctx.fill();
    ctx.stroke();
    ctx.strokeRect(-20, -20, 40, 40);
    ctx.fillStyle = color;
    ctx.font = 'bold 19px "STXingkai", "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.fillText(chars[0] || '碧', 0, -3);
    ctx.fillText(chars[1] || '潮', 0, 17);
    ctx.restore();
}

function drawProceduralSonicRing(ctx, cx, cy, rx, ry, rot, alpha, webEnhanced) {
    if (alpha <= 0.01 || ry <= 2) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(Math.max(0.1, rx / Math.max(1, ry)), 1);
    ctx.rotate(rot);
    for (let k = 0; k < 3; k++) {
        const r = ry * (0.64 + k * 0.18);
        ctx.globalAlpha = clamp(alpha * (0.85 - k * 0.22));
        ctx.strokeStyle = k === 0 ? `rgb(${MINT_RGB})` : k === 1 ? `rgb(${JADE_RGB})` : `rgb(${INK_RGB})`;
        ctx.lineWidth = k === 1 ? 3.2 : 1.8;
        if (webEnhanced && k === 0) ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
}

function drawProceduralWave(ctx, originX, baseY, width, height, dir, time, alpha, webEnhanced) {
    if (alpha <= 0.01 || width <= 8 || height <= 8) return;
    ctx.save();
    ctx.translate(originX, baseY);
    ctx.scale(dir, 1);
    const pts = [];
    for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const crest = Math.pow(u, 1.35) * height * (0.9 + 0.12 * Math.sin(u * 8 - time * 0.014));
        const curl = u > 0.78 ? (u - 0.78) * 32 : 0;
        pts.push([u * width - curl, -crest]);
    }
    brushPoly(ctx, pts, 32, INK_RGB, alpha * 0.56);
    brushPoly(ctx, pts, 18, JADE_RGB, alpha * 0.66);
    if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
    brushPoly(ctx, pts, 5.5, MINT_RGB, alpha * 0.72);
    ctx.restore();
}

function drawProceduralPetalSwirl(ctx, x0, y0, x1, y1, time, alpha, webEnhanced) {
    if (alpha <= 0.01) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const pts = [];
    for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        const sway = Math.sin(u * Math.PI * 2.2 - time * 0.012) * 26 * Math.sin(u * Math.PI);
        pts.push([x0 + dx * u, y0 + dy * u + sway]);
    }
    ctx.save();
    brushPoly(ctx, pts, 14, INK_RGB, alpha * 0.42);
    brushPoly(ctx, pts, 7, JADE_RGB, alpha * 0.55);
    if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
    brushPoly(ctx, pts, 2.8, BLUSH_RGB, alpha * 0.68);
    ctx.restore();
    drawPeachPetals(ctx, (x0 + x1) * 0.5, (y0 + y1) * 0.5, 10, Math.abs(dx) * 0.9 + 40, Math.abs(dy) + 46, time, alpha, 41);
}

export function yuxiaoMotion(event, time, travel, dodged = false) {
    const move = yuxiaoArt.moves.find((item) => item.name === event?.move);
    if (!move) return undefined;

    const prep = smooth((time - 80) / 360);
    const snapIn = snap(time, 590, 190, 3.0);
    const settle = clamp((time - 780) / 180);
    const follow = clamp((time - 960) / 200);
    const recover = ease((time - 1180) / 470);
    const active = prep * (1 - recover);

    const launch = smooth((time - 390) / 410);
    let progress = launch * (1 - recover);
    let lift = 0;
    let opacity = 1;
    let blink = 0;
    let facing = 1;
    let roll = 0;

    let height = 75;
    let lean = -9 * prep + 20 * snapIn;
    let sword = 0;
    let frontOff = [mix(22, 72, snapIn), mix(14, -4, snapIn)];
    let rearOff = [mix(-18, -36, active), mix(18, 8, active)];

    switch (move.style) {
        case 'flute_thrust': {
            // Poised fencer lunge with horizontal jade flute thrust.
            height = mix(75, 68, active);
            lean = -10 * prep * (1 - snapIn) + 22 * snapIn;
            progress = 0.90 * smooth((time - 410) / 380) * (1 - recover);
            frontOff = [mix(12, 78, snapIn), mix(12, -4, snapIn)];
            rearOff = [mix(-18, -42, active), mix(18, -10, active)];
            sword = mix(-0.18, 0.0, snapIn);
            break;
        }
        case 'flute_sweep': {
            // Back-leaning graceful sweep ringing out a jade acoustic arc.
            const sw = snap(time, 580, 220, 2.8);
            lean = -14 * prep * (1 - sw) + 18 * sw;
            progress = 0.78 * launch * (1 - recover);
            frontOff = [mix(8, 66, sw), mix(24, -22, sw)];
            rearOff = [mix(-16, -42, active), mix(18, 12, active)];
            sword = mix(0.95, -1.08, sw);
            break;
        }
        case 'flute_acupoint': {
            // Rapid 3-tap Orchid Acupoint flurry (520 / 700 / 870ms).
            const b1 = snap(time, 520, 140, 2.9);
            const b2 = snap(time, 700, 140, 2.9);
            const b3 = snap(time, 870, 145, 2.9);
            const prog = time < 660 ? 0.84 * snap(time, 380, 210, 2.4)
                : time < 840 ? mix(0.84, 0.94, smooth((time - 660) / 140))
                    : mix(0.94, 0.88, smooth((time - 840) / 140));
            height = mix(75, 66, active);
            lean = -8 * prep * (1 - b1) + 16 * b1 + 6 * b2 - 4 * b3;
            progress = prog * (1 - recover);
            frontOff = [
                mix(12, 76, b1) - 18 * (b2 - b3),
                mix(16, -24, b1) + 34 * (b2 - b3 * 0.6),
            ];
            rearOff = [mix(-20, -44, active), mix(16, -12, active)];
            sword = mix(-0.18, 0.14, b2) - 0.18 * b3;
            break;
        }
        case 'flute_sonic': {
            // Stops mid-range and raises jade flute horizontally to lips, playing acoustic shockwave rings!
            const raise = smooth((time - 160) / 300) * (1 - recover);
            progress = 0.24 * smooth((time - 240) / 320) * (1 - recover);
            height = mix(75, 76, raise);
            lean = -4 * raise;
            frontOff = [mix(20, 10, raise), mix(14, -24, raise)];
            rearOff = [mix(-16, 42, raise), mix(16, -22, raise)];
            sword = mix(-0.35, 0.04, raise);
            break;
        }
        case 'flute_petals': {
            // Graceful wuxia swallow-leap: low coiled gather -> soaring rising flourish -> mid-air diagonal blossom cleave!
            const crouch = smooth((time - 90) / 280) * (1 - smooth((time - 380) / 140));
            const airT = clamp((time - 380) / 680);
            const s1 = snap(time, 450, 230, 2.4);
            const s2 = snap(time, 730, 195, 3.0);
            lift = -72 * Math.sin(Math.PI * airT);
            roll = 0.16 * Math.sin(Math.PI * airT);
            height = mix(75, 58, crouch) + 12 * Math.sin(Math.PI * airT);
            lean = -10 * crouch + 12 * s1 + 12 * s2;
            progress = 0.90 * ease(clamp((time - 360) / 480)) * (1 - recover);
            frontOff = [mix(10, 50, s1) + 18 * s2, mix(24, -34, s1) + 52 * s2];
            rearOff = [mix(12, -32, s1) - 6 * s2, mix(10, 14, s1) + 4 * s2];
            sword = mix(0.85, -1.12, s1) + 1.68 * s2;
            break;
        }
        case 'flute_phoenix': {
            // Low dip -> soaring upward sky-sweep launching a curved petal & jade phoenix arc.
            const dip = smooth((time - 100) / 320) * (1 - snapIn);
            const soar = snap(time, 580, 240, 2.8);
            height = mix(75, 50, dip) + 24 * soar;
            lift = -32 * Math.sin(Math.PI * clamp((time - 520) / 560));
            lean = -10 * dip + 20 * soar;
            progress = 0.76 * smooth((time - 420) / 400) * (1 - recover);
            frontOff = [mix(12, 58, soar), mix(26, -38, soar)];
            rearOff = [mix(-18, -44, active), mix(18, 12, active)];
            sword = mix(1.1, -1.35, soar);
            break;
        }
        case 'flute_tide': {
            // Stops mid-range and slams jade flute sharply downward, summoning 3 surging tidal waves!
            const rise = smooth((time - 110) / 290) * (1 - snapIn);
            const slam = snap(time, 520, 190, 3.0);
            progress = 0.34 * smooth((time - 240) / 300) * (1 - recover);
            height = mix(75, 66, slam * (1 - recover));
            lean = -12 * rise + 22 * slam;
            frontOff = [mix(12, 60, slam), mix(-32, 26, slam)];
            rearOff = [mix(-18, -46, active), mix(12, -20, active)];
            sword = mix(-1.25, 1.35, slam);
            break;
        }
        case 'domain_bihai': {
            // Ultimate: levitates gracefully upward on emerald ripples, playing jade flute horizontally at lips!
            const floatUp = smooth((time - 120) / 380) * (1 - smooth((time - 1220) / 380));
            const raise = smooth((time - 140) / 300) * (1 - recover);
            lift = -68 * floatUp;
            height = mix(75, 76, raise);
            lean = -3 * floatUp;
            progress = 0.16 * floatUp;
            frontOff = [mix(20, 10, raise), mix(14, -24, raise)];
            rearOff = [mix(-16, 42, raise), mix(16, -22, raise)];
            sword = mix(-0.35, 0.04, raise);
            break;
        }
    }

    lean = Math.max(-32, Math.min(32, lean * (1 - recover)));
    height = mix(height, 75, recover);

    const hip = [0, -height];
    const neck = [lean, -height - Math.sqrt(Math.max(100, 52 * 52 - lean * lean))];
    const shoulders = [[neck[0] - 10, neck[1] + 6], [neck[0] + 10, neck[1] + 6]];

    const idleFront = [shoulders[1][0] + 28, shoulders[1][1] + 20];
    const idleRear = [shoulders[0][0] - 18, shoulders[0][1] + 24];
    const frontTarget = [
        mix(idleFront[0], shoulders[1][0] + frontOff[0], 1 - recover),
        mix(idleFront[1], shoulders[1][1] + frontOff[1], 1 - recover),
    ];
    const rearTarget = [
        mix(idleRear[0], shoulders[0][0] + rearOff[0], 1 - recover),
        mix(idleRear[1], shoulders[0][1] + rearOff[1], 1 - recover),
    ];

    const [elbow, hand] = twoBone(shoulders[1], frontTarget, 40, 1);
    const [backElbow, backHand] = twoBone(shoulders[0], rearTarget, 40, -1);

    const tuck = smooth(-lift / 32);
    const stride = 34 + 19 * smooth((time - 360) / 340) * (1 - recover) + 4 * settle * (1 - follow);
    const petals = move.style === 'flute_petals';
    const backFoot = [mix(-stride, petals ? -42 : -30, tuck), (petals ? -16 : -24) * tuck];
    const frontFoot = [mix(stride, petals ? 32 : 17.28, tuck), (petals ? -26 : -30) * tuck];
    const [backKnee, backFootPt] = twoBone(hip, backFoot, 48, -1);
    const [knee, footPt] = twoBone(hip, frontFoot, 48, -1);

    const overshoot = dodged && time > 880 && time < 1260 ? 12 * Math.sin(((time - 880) / 380) * Math.PI) : 0;
    const stopOffset = move.ranged ? 0 : 10;

    return {
        x: Math.max(0, travel - stopOffset) * progress + overshoot,
        lift,
        opacity,
        blink,
        pose: {
            points: [[neck[0], neck[1] - 21], neck, hip, backElbow, backHand, elbow, hand, backKnee, backFootPt, knee, footPt],
            shoulders,
            sword: sword * (1 - recover) + (-0.35) * recover,
            lean: 0,
            facing,
            roll,
        },
    };
}

export function drawYuxiaoEffects(ctx, event, local, sampleAt, target, dir, impactAge, hit, width = 960, webEnhanced = false) {
    const move = yuxiaoArt.moves.find((item) => item.name === event?.move);
    if (!move || local < 150 || local > 1620) return;

    const fade = clamp((1580 - local) / 340);
    const current = sampleAt(Math.min(local, 980));
    const hand = current.hand;
    const tip = current.tip || hand;

    // 1. Deep Jade Twilight Wash for 绝技·碧海潮生曲
    if (move.ultimate && local >= 320 && local <= 1440) {
        const domainAlpha = smooth((local - 320) / 180) * (1 - smooth((local - 1080) / 360));
        ctx.save();
        ctx.fillStyle = `rgba(10, 32, 30, ${domainAlpha * (webEnhanced ? 0.24 : 0.12)})`;
        ctx.fillRect(-width / 2, -215, width * 2, 860);
        ctx.restore();
    }

    // 2. Windup Jade Ripple Cushion / Qi Gathering
    if (local >= 160 && local <= 660) {
        const gP = smooth((local - 160) / 340) * (1 - smooth((local - 560) / 100));
        ctx.save();
        ctx.globalAlpha = gP * 0.56;
        ctx.strokeStyle = yuxiaoArt.glowBright;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(current.root[0], 327, 28 + gP * 24, 4.5 + gP * 2.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        if (move.ultimate) {
            drawJadeBackdropGlow(ctx, hand[0] + dir * 24, hand[1], 48, 34, gP * 0.65);
            drawPeachPetals(ctx, current.root[0], current.root[1] - 78, 8, 86, 76, local, gP * 0.8, 12);
        }
    }

    // 3. Move-Specific Peach Blossom & Ocean Wave VFX

    if (move.style === 'flute_thrust' && local >= 590 && local <= 1160) {
        const p = clamp((local - 590) / 340);
        const a = smooth((local - 590) / 50) * (1 - smooth((local - 880) / 280));
        const endX = mix(tip[0], target[0] + dir * 24, ease(p));
        const pts = [[hand[0], hand[1]], [mix(hand[0], endX, 0.5), hand[1] - 3], [endX, target[1]]];
        ctx.save();
        brushPoly(ctx, pts, 10, INK_RGB, a * 0.52);
        brushPoly(ctx, pts, 5, JADE_RGB, a * 0.72);
        if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
        brushPoly(ctx, pts, 2.2, MINT_RGB, a * 0.90);
        ctx.restore();
        drawPeachPetals(ctx, endX - dir * 18, target[1], 6, 84, 52, local, a * 0.88, 3);
    }

    if (move.style === 'flute_sweep' && local >= 560 && local <= 1220) {
        const p = clamp((local - 560) / 420);
        const a = smooth((local - 560) / 60) * (1 - smooth((local - 920) / 300));
        const cx = mix(hand[0], target[0], 0.52);
        const cy = target[1] - 8;
        drawJadeBackdropGlow(ctx, cx, cy, 88, 88, a * 0.54);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(local * 0.002 * dir);
        if (webEnhanced && hasImg('yuxiao-sonic')) {
            const d = 128 + ease(p) * 86;
            ctx.globalAlpha = clamp(a * 0.88);
            ctx.drawImage(yuxiaoAssets['yuxiao-sonic'], -d * 0.5, -d * 0.5, d, d);
        } else {
            drawProceduralSonicRing(ctx, 0, 0, 62 + p * 40, 62 + p * 40, 0, a, webEnhanced);
        }
        ctx.restore();
        drawPeachPetals(ctx, cx, cy, 7, 110, 74, local, a * 0.82, 17);
    }

    if (move.style === 'flute_acupoint' && local >= 500 && local <= 1260) {
        const nodes = [
            [520, -14, -28],
            [700, 12, -2],
            [870, -6, 22],
        ];
        for (let k = 0; k < nodes.length; k++) {
            const [st, ox, oy] = nodes[k];
            const age = local - st;
            if (age < 0 || age > 420) continue;
            const q = age / 420;
            const a = smooth(age / 40) * (1 - smooth((age - 220) / 200));
            const nx = target[0] + dir * ox;
            const ny = target[1] + oy;
            const r = 10 + ease(q) * 28;
            drawJadeBackdropGlow(ctx, nx, ny, r * 1.4, r * 1.4, a * 0.65);
            ctx.save();
            ctx.translate(nx, ny);
            ctx.rotate(q * 1.2 + k);
            ctx.globalAlpha = clamp(a * 0.92);
            ctx.strokeStyle = yuxiaoArt.glowBright;
            ctx.lineWidth = 2.0 * (1 - q * 0.4);
            ctx.beginPath();
            for (let s = 0; s < 4; s++) {
                const ang = (s * Math.PI) / 2;
                ctx.moveTo(Math.cos(ang) * r * 0.25, Math.sin(ang) * r * 0.25);
                ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
            }
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
            ctx.strokeStyle = yuxiaoArt.glow;
            ctx.stroke();
            ctx.restore();
            drawPeachPetals(ctx, nx, ny, 4, 48, 44, local + k * 40, a * 0.85, 29 + k * 11);
        }
    }

    if (move.style === 'flute_sonic' && local >= 440 && local <= 1360) {
        // 3 staggered perspective-squashed concentric soundwave rings firing straight from the flute!
        const startX = sampleAt(520).tip[0] + dir * 8;
        const startY = sampleAt(520).tip[1];
        const span = Math.max(220, Math.abs(target[0] - startX) + 54);
        const beats = [460, 620, 780];
        for (let k = 0; k < beats.length; k++) {
            const age = local - beats[k];
            if (age < 0 || age > 560) continue;
            const p = age / 560;
            const a = smooth(age / 65) * (1 - smooth((age - 360) / 200));
            const rx = startX + dir * ease(p) * span;
            const ry = mix(startY, target[1], ease(p));
            const diam = 56 + ease(p) * 114;
            drawJadeBackdropGlow(ctx, rx, ry, diam * 0.42, diam * 0.62, a * 0.58);
            ctx.save();
            ctx.translate(rx, ry);
            ctx.scale(0.38, 1);
            ctx.rotate(local * 0.004 * (k % 2 ? -1 : 1));
            if (webEnhanced && hasImg('yuxiao-sonic')) {
                ctx.globalAlpha = clamp(a * 0.94);
                ctx.drawImage(yuxiaoAssets['yuxiao-sonic'], -diam * 0.5, -diam * 0.5, diam, diam);
            } else {
                drawProceduralSonicRing(ctx, 0, 0, diam * 0.5, diam * 0.5, 0, a, webEnhanced);
            }
            ctx.restore();
        }
        drawPeachPetals(ctx, mix(startX, target[0], 0.5), target[1], 8, span * 0.85, 92, local, fade * 0.72, 53);
    }

    if (move.style === 'flute_petals' && local >= 480 && local <= 1340) {
        // Aerial swallow-leap blade arc + two airy diagonal blossom streams (no clumped horizontal overlap)
        const pRise = clamp((local - 480) / 360);
        const aRise = smooth((local - 480) / 70) * (1 - smooth((local - 840) / 280));
        const pMain = clamp((local - 580) / 420);
        const aMain = smooth((local - 580) / 70) * (1 - smooth((local - 980) / 360));
        drawJadeBackdropGlow(ctx, target[0], target[1] - 6, 118, 82, Math.max(aRise * 0.35, aMain * 0.54));

        // Sweeping calligraphic jade/mint flute-tip slash arc
        if (local >= 640 && local <= 1120) {
            const arcPts = [];
            for (let k = 28; k >= 0; k--) {
                const t = Math.max(580, local - k * 8);
                arcPts.push(sampleAt(t).tip);
            }
            const arcA = smooth((local - 640) / 60) * (1 - smooth((local - 900) / 220));
            ctx.save();
            brushPoly(ctx, arcPts, 9.5, JADE_RGB, arcA * 0.56);
            brushPoly(ctx, arcPts, 3.8, MINT_RGB, arcA * 0.88);
            brushPoly(ctx, arcPts, 1.8, INK_RGB, arcA * 0.42);
            ctx.restore();
        }

        if (webEnhanced && hasImg('taohua-petals')) {
            if (local <= 1120 && aRise > 0.01) {
                const riseX = mix(sampleAt(560).tip[0], target[0], 0.32);
                drawStripSlicedImage(ctx, yuxiaoAssets['taohua-petals'], riseX, target[1] - 38, 220, 90, {
                    slices: 18,
                    amp: 7,
                    freq: 6.4,
                    phase: local * 0.014,
                    dir,
                    angle: -0.26,
                    alpha: aRise * 0.48,
                    reveal: 0.48 + pRise * 0.52,
                    travelOffset: 98 + pRise * 18,
                });
            }
            if (local >= 580 && aMain > 0.01) {
                const mainX = mix(sampleAt(700).tip[0], target[0], 0.58);
                drawStripSlicedImage(ctx, yuxiaoAssets['taohua-petals'], mainX, target[1] - 4, 286, 116, {
                    slices: 22,
                    amp: 8.5,
                    freq: 6.8,
                    phase: local * 0.016 + 1.4,
                    dir,
                    angle: 0.30,
                    alpha: aMain * 0.84,
                    reveal: 0.46 + pMain * 0.54,
                    travelOffset: 112 + pMain * 20,
                });
            }
        } else {
            drawProceduralPetalSwirl(ctx, target[0] - dir * 130, target[1] - 36, target[0] + dir * 120, target[1] + 24, local, Math.max(aRise, aMain), webEnhanced);
        }
        drawPeachPetals(ctx, target[0], target[1] - 8, 22, 240, 148, local, Math.max(aRise * 0.65, aMain * 0.95), 71);
    }

    if (move.style === 'flute_phoenix' && local >= 540 && local <= 1320) {
        // Rising curved emerald & blossom crest arcing up then sweeping down onto target
        const p = clamp((local - 540) / 420);
        const a = smooth((local - 540) / 65) * (1 - smooth((local - 980) / 340));
        const originX = sampleAt(580).hand[0];
        const originY = sampleAt(580).hand[1];
        const midX = mix(originX, target[0], 0.48);
        const midY = Math.min(originY, target[1]) - 92;
        const headX = mix(originX, target[0] + dir * 24, ease(p));
        const headY = (1 - ease(p)) * (1 - ease(p)) * originY + 2 * (1 - ease(p)) * ease(p) * midY + ease(p) * ease(p) * target[1];
        const arcAng = p < 0.48 ? -0.62 : 0.44;
        drawJadeBackdropGlow(ctx, headX, headY, 84, 56, a * 0.56);
        if (webEnhanced && hasImg('taohua-petals')) {
            drawStripSlicedImage(ctx, yuxiaoAssets['taohua-petals'], headX, headY, 260, 128, {
                slices: 22,
                amp: 8,
                freq: 7.0,
                phase: local * 0.016,
                dir,
                angle: arcAng,
                alpha: a * 0.92,
                reveal: 0.5 + p * 0.5,
                travelOffset: 24,
            });
        } else {
            drawProceduralPetalSwirl(ctx, originX, originY, headX, headY, local, a, webEnhanced);
        }
        drawPeachPetals(ctx, midX, midY + 46, 12, 180, 110, local, a * 0.88, 89);
    }

    if (move.style === 'flute_tide' && local >= 500 && local <= 1440) {
        // 3 staggered surging ocean waves rolling across floor & rising UPWARD to engulf opponent!
        const waves = [
            { start: 520, dur: 740, w: 206, h: 132, endOff: -146, rise: 10 },
            { start: 650, dur: 720, w: 248, h: 162, endOff: -24, rise: 24 },
            { start: 780, dur: 660, w: 286, h: 188, endOff: 78, rise: 36 },
        ];
        const launchX = sampleAt(540).root[0] + dir * 24;
        for (let k = 0; k < waves.length; k++) {
            const wv = waves[k];
            const age = local - wv.start;
            if (age < 0 || age > wv.dur) continue;
            const p = clamp(age / 340);
            const a = smooth(age / 70) * (1 - smooth((age - wv.dur * 0.58) / (wv.dur * 0.42)));
            const baseX = mix(launchX, target[0] + dir * wv.endOff, ease(p));
            const curH = wv.h * (0.42 + 0.58 * ease(p));
            const centerY = 330 - curH * 0.44 - wv.rise * ease(p) * 0.45;
            drawJadeBackdropGlow(ctx, baseX, centerY, wv.w * 0.48, curH * 0.62, a * 0.64);
            if (webEnhanced && hasImg('bihai-wave')) {
                drawStripSlicedImage(ctx, yuxiaoAssets['bihai-wave'], baseX, centerY, wv.w, curH, {
                    slices: 22,
                    amp: 7.5,
                    freq: 7.0,
                    phase: local * 0.015 + k * 1.4,
                    dir,
                    alpha: a * (0.86 + k * 0.04),
                    reveal: 0.45 + p * 0.55,
                    travelOffset: 90 + p * 44,
                    rigidFrom: 0.72,
                });
            } else {
                drawProceduralWave(ctx, baseX - dir * wv.w * 0.4, 330, wv.w * 0.85, curH * 0.85, dir, local + k * 40, a, webEnhanced);
            }
        }
        drawPeachPetals(ctx, target[0], 246, 12, 230, 130, local, fade * 0.82, 107);
    }

    if (move.style === 'domain_bihai' && local >= 420 && local <= 1460) {
        // 绝技·碧海潮生曲: floating flute sonic rings -> colossal rising tidal wave curling over target -> petal tempest!
        const flutePt = sampleAt(560).tip;
        const sonicStartX = flutePt[0] + dir * 10;
        const sonicStartY = flutePt[1];
        const distSpan = Math.max(260, Math.abs(target[0] - sonicStartX) + 48);

        // Water ripple halo beneath floating flutist + soft jade backlight for dark-theme readability
        const cushionA = smooth((local - 420) / 140) * (1 - smooth((local - 1180) / 260));
        drawJadeBackdropGlow(ctx, current.root[0], current.root[1] - 78, 88, 92, cushionA * 0.42);
        ctx.save();
        ctx.globalAlpha = cushionA * 0.65;
        ctx.strokeStyle = yuxiaoArt.glowBright;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(current.root[0], 328, 54 + Math.sin(local * 0.008) * 10, 8.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Concentric acoustic resonance rings pulsing outward from flute toward target
        for (let k = 0; k < 3; k++) {
            const st = 420 + k * 145;
            const age = local - st;
            if (age < 0 || age > 680) continue;
            const p = age / 680;
            const a = smooth(age / 70) * (1 - smooth((age - 420) / 260));
            const rx = sonicStartX + dir * ease(p) * distSpan;
            const ry = mix(sonicStartY, target[1] - 12, ease(p));
            const diam = 64 + ease(p) * 148;
            drawJadeBackdropGlow(ctx, rx, ry, diam * 0.48, diam * 0.72, a * 0.66);
            ctx.save();
            ctx.translate(rx, ry);
            ctx.scale(0.55, 1);
            ctx.rotate(local * 0.003 * (k % 2 ? -1 : 1));
            if (webEnhanced && hasImg('yuxiao-sonic')) {
                ctx.globalAlpha = clamp(a * 0.88);
                ctx.drawImage(yuxiaoAssets['yuxiao-sonic'], -diam * 0.5, -diam * 0.5, diam, diam);
            } else {
                drawProceduralSonicRing(ctx, 0, 0, diam * 0.5, diam * 0.5, 0, a, webEnhanced);
            }
            ctx.restore();
        }

        // Colossal surging ocean tidal wave curling upward over the opponent (540-1440ms)
        if (local >= 540 && local <= 1440) {
            const wP = clamp((local - 540) / 410);
            const wFade = smooth((local - 540) / 80) * (1 - smooth((local - 1080) / 360));
            const waveW = 430;
            const waveH = 268;
            const centerY = mix(342, 214, ease(wP));
            const travelX = mix(sonicStartX + dir * 20, target[0] + dir * 68, ease(wP));

            drawJadeBackdropGlow(ctx, target[0] - dir * 18, centerY + 14, 215, 148, wFade * 0.90);

            if (webEnhanced && hasImg('bihai-wave')) {
                drawStripSlicedImage(ctx, yuxiaoAssets['bihai-wave'], travelX, centerY, waveW, waveH, {
                    slices: 28,
                    amp: 9,
                    freq: 7.4,
                    phase: local * 0.015,
                    dir,
                    alpha: wFade * 0.90,
                    reveal: 0.42 + wP * 0.58,
                    travelOffset: 90,
                    rigidFrom: 0.72,
                });
                // Mirrored lower counter-spray foam crest beneath target
                drawStripSlicedImage(ctx, yuxiaoAssets['bihai-wave'], target[0], 294, 210 + ease(wP) * 90, 96, {
                    slices: 16,
                    amp: 4,
                    freq: 6.5,
                    phase: local * 0.018 + 2.0,
                    dir: -dir,
                    alpha: wFade * 0.64,
                    reveal: 0.5 + wP * 0.5,
                    travelOffset: 84,
                    rigidFrom: 0.78,
                });
            } else {
                drawProceduralWave(ctx, sonicStartX, 330, distSpan + 110, mix(70, 225, ease(wP)), dir, local, wFade, webEnhanced);
            }
        }

        // Sweeping peach-blossom storm arcing across the wave crest (640-1420ms)
        if (local >= 640 && local <= 1420) {
            const pP = clamp((local - 640) / 380);
            const pFade = smooth((local - 640) / 80) * (1 - smooth((local - 1090) / 330));
            if (webEnhanced && hasImg('taohua-petals')) {
                drawStripSlicedImage(ctx, yuxiaoAssets['taohua-petals'], target[0] - dir * 24, 168, 360 + pP * 54, 152, {
                    slices: 24,
                    amp: 8.5,
                    freq: 6.8,
                    phase: local * 0.016,
                    dir,
                    angle: -0.08,
                    alpha: pFade * 0.90,
                    reveal: 0.46 + pP * 0.54,
                    travelOffset: 185,
                });
            } else {
                drawProceduralPetalSwirl(ctx, sonicStartX, 175, target[0] + dir * 95, 165, local, pFade, webEnhanced);
            }
            drawPeachPetals(ctx, target[0], 208, 18, 300, 190, local, pFade * 0.94, 131);
        }
    }

    // 4. Hit-Confirmed Impact Burst (STRICTLY omitted on dodge!)
    if (hit && impactAge >= 0 && impactAge < 640) {
        const p = impactAge / 640;
        const ringAlpha = (1 - p) * 0.92 * fade;
        ctx.save();

        // Concentric shattered-jade acoustic ripple rings
        const rings = move.ultimate ? 3 : 2;
        if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
        for (let rIdx = 0; rIdx < rings; rIdx++) {
            const rad = 16 + p * (move.ultimate ? 86 : 56) + rIdx * 22;
            ctx.globalAlpha = ringAlpha * (0.64 - rIdx * 0.16);
            ctx.strokeStyle = rIdx % 2 === 0 ? yuxiaoArt.glowBright : yuxiaoArt.glow;
            ctx.lineWidth = (move.ultimate ? 2.6 : 1.8) * (1 - p * 0.45);
            ctx.beginPath();
            ctx.ellipse(target[0], target[1], rad * (move.ultimate ? 1.1 : 0.85), rad * (move.ultimate ? 0.52 : 0.92), 0.12 * dir, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';

        // Swirling coral peach petals & emerald-jade spray droplets
        const dropCount = move.ultimate ? 24 : move.signature ? 16 : 10;
        for (let i = 0; i < dropCount; i++) {
            const ang = i * 2.39996 + (event.action || 0);
            const speed = (34 + seed(i * 17) * (move.ultimate ? 132 : 82)) * ease(p * 1.25);
            const dx = target[0] + Math.cos(ang) * speed;
            const dy = target[1] + Math.sin(ang) * speed * 0.78 + p * p * 24;
            const r = (2.0 + seed(i * 29) * 3.8) * (1 - p * 0.45);
            if (i % 3 === 0) {
                drawPetal(ctx, dx, dy, r * 2.1, ang + p * 3.2, i % 6 === 0 ? '#f43f5e' : '#fda4af', ringAlpha * 0.92);
            } else {
                ctx.globalAlpha = ringAlpha * 0.86;
                ctx.fillStyle = i % 2 === 0 ? yuxiaoArt.glowBright : yuxiaoArt.glow;
                ctx.beginPath();
                ctx.ellipse(dx, dy, r * 1.5, r * 0.85, ang, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();

        if (move.ultimate && SHOW_ULTIMATE_SEALS) {
            drawYuxiaoSeal(ctx, target[0] + dir * 56, target[1] - 24, '碧潮', yuxiaoArt.sealColor, p);
        }
    }
}
