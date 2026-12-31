import { inkAsset } from './inkAssets.js';
import { twoBone } from './sampleMotion.js';
import { ease } from './choreography.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const v = clamp(x); return v * v * (3 - 2 * v); };
const mix = (a, b, t) => a + (b - a) * t;
const snap = (t, start, dur, power = 3.0) => 1 - Math.pow(1 - clamp((t - start) / Math.max(1, dur)), power);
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

export const wulunArt = {
    name: '五轮大转',
    type: 'hidden_weapon',
    weapon: 'chakram',
    ink: '#1e1612',
    glow: '#d97706',
    glowBright: '#fbbf24',
    sealColor: '#b45309',
    sash: '#b45309',
    sashHighlight: '#fbbf24',
    moves: [
        m('轮起无常', 'wheel_skip', 0.86, 0.08, 0, 1, true),
        m('日轮坠地', 'wheel_lob', 0.94, -0.35, 16, 1, true),
        m('回旋截脉', 'wheel_boomerang', 0.96, 0.0, 6, 1, true),
        m('双轮剪影', 'wheel_pincer', 0.98, 0.0, 8, 2, true),
        m('逆转乾坤', 'wheel_orbit', 1.04, 0.0, 10, 1, false, true),
        m('金刚碾岳', 'wheel_saw', 1.12, 0.34, 0, 1, true, true),
        m('五轮凌空', 'wheel_pentad', 1.16, -0.18, 58, 5, true, true),
        m('绝技·五轮大转', 'domain_wulun', 1.32, 0.0, 52, 5, true, true),
    ],
};

const wulunAssets = typeof Image === 'undefined' ? {} : Object.fromEntries(
    ['dharma-wheel', 'wheel-saw', 'mandala-burst'].map((name) => {
        const image = inkAsset(name, new URL(`./assets/ink-${name}.png`, import.meta.url));
        return [name, image];
    }),
);

export function waitForWulunAssets() {
    const imgs = Object.values(wulunAssets).filter(Boolean);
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

export const getWulunAsset = (name) => (wulunAssets[name]?.complete && wulunAssets[name].naturalWidth > 0 ? wulunAssets[name] : null);

const SHOW_ULTIMATE_SEALS = false;
const INK_RGB = '30,22,18';
const GOLD_RGB = '217,119,6';
const AMBER_RGB = '251,191,36';
const CRIMSON_RGB = '220,38,38';
const SILVER_RGB = '148,163,184';
const BRONZE_RGB = '180,83,9';
const IRON_RGB = '71,85,105';
const GROUND_Y = 324;

// 金 / 银 / 铜 / 铁 / 铅 — Five-Element Dharma wheel palettes
const ELEMENT_ORDER = ['gold', 'silver', 'bronze', 'iron', 'vermilion'];
const ELEMENT_PALETTE = {
    gold: { rgb: GOLD_RGB, rim: '#fbbf24', edge: '#fef3c7', glow0: 'rgba(254,243,199,', glow1: 'rgba(217,119,6,' },
    silver: { rgb: SILVER_RGB, rim: '#cbd5e1', edge: '#f8fafc', glow0: 'rgba(241,245,249,', glow1: 'rgba(100,116,139,' },
    bronze: { rgb: BRONZE_RGB, rim: '#f59e0b', edge: '#fde68a', glow0: 'rgba(253,230,138,', glow1: 'rgba(146,64,14,' },
    iron: { rgb: IRON_RGB, rim: '#94a3b8', edge: '#e2e8f0', glow0: 'rgba(203,213,225,', glow1: 'rgba(51,65,85,' },
    vermilion: { rgb: CRIMSON_RGB, rim: '#f87171', edge: '#fef08a', glow0: 'rgba(254,240,138,', glow1: 'rgba(220,38,38,' },
    crimson: { rgb: CRIMSON_RGB, rim: '#f87171', edge: '#fef08a', glow0: 'rgba(254,240,138,', glow1: 'rgba(220,38,38,' },
};

const hasImg = (name) => Boolean(wulunAssets[name]?.complete && wulunAssets[name].naturalWidth > 0);
const taperProfile = (u) => Math.pow(clamp(u), 0.78) * Math.sin(Math.PI * Math.pow(clamp(u), 0.55));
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

function drawGroundShadow(ctx, x, y, radius, groundY = GROUND_Y + 4, alpha = 0.28) {
    const height = Math.max(0, groundY - y);
    if (height > 260 || alpha <= 0.01) return;
    const fade = 1 - clamp(height / 260);
    ctx.save();
    ctx.globalAlpha = clamp(alpha * fade);
    ctx.fillStyle = '#1e1612';
    ctx.beginPath();
    ctx.ellipse(x, groundY, Math.max(6, radius * (0.65 + fade * 0.48)), Math.max(2.2, radius * 0.14), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawElementGlow(ctx, cx, cy, r, alpha, tint = 'gold') {
    if (alpha <= 0.01 || r <= 2) return;
    const pal = ELEMENT_PALETTE[tint] || ELEMENT_PALETTE.gold;
    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, `${pal.glow0}${clamp(alpha * 0.36)})`);
    grad.addColorStop(0.45, `${pal.glow1}${clamp(alpha * 0.24)})`);
    grad.addColorStop(1, 'rgba(30,22,18,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawProceduralWheel(ctx, radius, spin, pal) {
    ctx.save();
    ctx.rotate(spin);
    // Heavy forged obsidian rim
    ctx.strokeStyle = '#1e1612';
    ctx.lineWidth = Math.max(2.2, radius * 0.22);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.66, 0, Math.PI * 2);
    ctx.stroke();

    // Burnished inner filigree rim
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = Math.max(1.0, radius * 0.075);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.66, 0, Math.PI * 2);
    ctx.stroke();

    // 8 serrated curved scythe teeth + inner Vajra spokes
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.fillStyle = i % 2 === 0 ? '#475569' : '#27272a';
        ctx.strokeStyle = '#1e1612';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(c * radius * 0.64 - s * radius * 0.14, s * radius * 0.64 + c * radius * 0.14);
        ctx.lineTo(c * radius * 1.06 + s * radius * 0.1, s * radius * 1.06 - c * radius * 0.1);
        ctx.lineTo(c * radius * 0.66 + s * radius * 0.11, s * radius * 0.66 - c * radius * 0.11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = pal.rim;
        ctx.lineWidth = Math.max(1, radius * 0.06);
        ctx.beginPath();
        ctx.moveTo(c * radius * 0.16, s * radius * 0.16);
        ctx.lineTo(c * radius * 0.62, s * radius * 0.62);
        ctx.stroke();
    }
    // Hub lotus
    ctx.fillStyle = pal.rim;
    ctx.strokeStyle = '#1e1612';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

export function drawDharmaWheel(ctx, x, y, radius, spin, alpha = 1, squashY = 1, tilt = 0, tint = 'gold', webEnhanced = false, spinBlur = true) {
    if (alpha <= 0.01 || radius <= 2) return;
    const pal = ELEMENT_PALETTE[tint] || ELEMENT_PALETTE.gold;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(1, Math.max(0.22, squashY));

    if (webEnhanced && alpha > 0.25 && radius >= 14) {
        drawElementGlow(ctx, 0, 0, radius * 1.24, alpha * 0.48, tint);
    }

    // High-speed gyroscopic spin-blur ring + crescent edge arcs
    if (spinBlur && radius >= 16) {
        ctx.save();
        ctx.strokeStyle = pal.rim;
        ctx.lineWidth = Math.max(1.2, radius * 0.065);
        for (let k = 0; k < 2; k++) {
            const a0 = spin * 0.65 + k * Math.PI;
            ctx.globalAlpha = clamp(alpha * 0.48);
            ctx.beginPath();
            ctx.arc(0, 0, radius * 1.02, a0, a0 + 1.15);
            ctx.stroke();
        }
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = Math.max(0.8, radius * 0.032);
        for (let k = 0; k < 2; k++) {
            const a0 = -spin * 0.8 + k * Math.PI + 0.5;
            ctx.globalAlpha = clamp(alpha * 0.36);
            ctx.beginPath();
            ctx.arc(0, 0, radius * 0.88, a0, a0 + 0.85);
            ctx.stroke();
        }
        ctx.restore();
    }

    // Subtle rotational ghost copy for razor motion feel
    if (spinBlur && hasImg('dharma-wheel') && radius >= 20) {
        const d = radius * 2.28;
        ctx.save();
        ctx.rotate(spin - 0.32);
        ctx.globalAlpha = clamp(alpha * 0.22);
        ctx.drawImage(wulunAssets['dharma-wheel'], -d * 0.5, -d * 0.5, d, d);
        ctx.restore();
    }

    // Primary razor-sharp Tibetan Eight-Spoke Vajra War Wheel
    ctx.save();
    ctx.rotate(spin);
    ctx.globalAlpha = clamp(alpha);
    if (hasImg('dharma-wheel')) {
        const d = radius * 2.28;
        ctx.drawImage(wulunAssets['dharma-wheel'], -d * 0.5, -d * 0.5, d, d);
    } else {
        drawProceduralWheel(ctx, radius, 0, pal);
    }
    ctx.restore();

    // Subtle elemental lacquer glint ring separating 金/银/铜/铁/铅
    if (radius >= 12 && tint !== 'gold') {
        ctx.save();
        ctx.globalAlpha = clamp(alpha * 0.56);
        ctx.strokeStyle = pal.rim;
        ctx.lineWidth = Math.max(1.0, radius * 0.055);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }
    ctx.restore();
}

function drawMandalaBurst(ctx, x, y, radius, rot, alpha, webEnhanced = false) {
    if (alpha <= 0.01 || radius <= 3) return;
    ctx.save();
    ctx.translate(x, y);
    if (webEnhanced) {
        drawElementGlow(ctx, 0, 0, radius * 1.15, alpha * 0.68, 'vermilion');
    }
    ctx.rotate(rot);
    if (hasImg('mandala-burst')) {
        const d = radius * 2.12;
        ctx.globalAlpha = clamp(alpha * 0.94);
        ctx.drawImage(wulunAssets['mandala-burst'], -d * 0.5, -d * 0.5, d, d);
        if (webEnhanced) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.rotate(-rot * 1.5);
            ctx.globalAlpha = clamp(alpha * 0.42);
            ctx.drawImage(wulunAssets['mandala-burst'], -d * 0.34, -d * 0.34, d * 0.68, d * 0.68);
        }
    } else {
        for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            const c = Math.cos(a);
            const s = Math.sin(a);
            brushPoly(ctx, [[c * radius * 0.14, s * radius * 0.14], [c * radius * 0.96, s * radius * 0.96]], 13, k % 2 ? CRIMSON_RGB : GOLD_RGB, alpha * 0.8);
        }
    }
    ctx.restore();
}

function drawRazorTrail(ctx, pts, tint = 'gold', alpha = 0.86, wMax = 12) {
    if (pts.length < 2 || alpha <= 0.01) return;
    const pal = ELEMENT_PALETTE[tint] || ELEMENT_PALETTE.gold;
    ctx.save();
    // Outer sumi-e ink brush wake
    brushPoly(ctx, pts, wMax * 1.45, INK_RGB, alpha * 0.36, taperProfile);
    // Offset dry-brush split streak
    const split = pts.map(([px, py], i) => [px, py + Math.sin(i * 1.3) * 3.2]);
    brushPoly(ctx, split, Math.max(1.5, wMax * 0.42), pal.rgb, alpha * 0.48, taperProfile);
    // Primary metallic sweep
    brushPoly(ctx, pts, wMax * 0.82, pal.rgb, alpha * 0.68, taperProfile);
    // Razor-sharp white-hot cutting edge
    brushPoly(ctx, pts, Math.max(1.2, wMax * 0.24), '254,249,195', alpha * 0.92, taperProfile);
    ctx.restore();
}

function drawSlashArc(ctx, x, y, r, angle, span, tint = 'gold', alpha = 0.9, wMax = 10) {
    if (alpha <= 0.01 || r <= 4) return;
    const pal = ELEMENT_PALETTE[tint] || ELEMENT_PALETTE.gold;
    const pts = [];
    for (let i = 0; i <= 14; i++) {
        const a = angle - span * 0.5 + (i / 14) * span;
        pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    drawRazorTrail(ctx, pts, tint, alpha, wMax);
}

function drawGoldSparks(ctx, cx, cy, age, count = 18, speed = 135, seedBase = 1, tint = 'gold') {
    const p = clamp(age / 520);
    if (p <= 0 || p >= 1) return;
    const pal = ELEMENT_PALETTE[tint] || ELEMENT_PALETTE.gold;
    const fade = (1 - p) * smooth(age / 36);
    ctx.save();
    for (let i = 0; i < count; i++) {
        const a = seed(seedBase + i * 7.13) * Math.PI * 2;
        const v = speed * (0.42 + seed(seedBase + i * 13.37) * 0.85);
        const dist = v * Math.pow(p, 0.7);
        const px = cx + Math.cos(a) * dist;
        const py = cy + Math.sin(a) * dist + p * p * 38;
        const len = 5 + seed(seedBase + i * 19.7) * 13;
        ctx.strokeStyle = i % 4 === 0 ? '#1e1612' : i % 3 === 0 ? pal.edge : pal.rim;
        ctx.lineWidth = i % 4 === 0 ? 2.0 : 1.5;
        ctx.globalAlpha = clamp(fade * (i % 4 === 0 ? 0.65 : 0.94));
        ctx.beginPath();
        ctx.moveTo(px - Math.cos(a) * len, py - Math.sin(a) * len);
        ctx.lineTo(px, py);
        ctx.stroke();
    }
    ctx.restore();
}

function drawDustPuff(ctx, x, y, progress, scale = 1) {
    if (progress <= 0 || progress >= 1) return;
    const fade = Math.sin(progress * Math.PI) * (1 - progress * 0.45);
    ctx.save();
    ctx.globalAlpha = clamp(fade * 0.56);
    ctx.strokeStyle = '#1e1612';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(x, y, (14 + progress * 38) * scale, (3.2 + progress * 6.5) * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const px = x + dir * (10 + progress * (28 + i * 6)) * scale;
        const py = y - Math.sin(progress * Math.PI) * (9 + (i % 3) * 8) * scale;
        ctx.fillStyle = i % 3 === 0 ? '#d97706' : '#1e1612';
        ctx.globalAlpha = clamp(fade * 0.72);
        ctx.beginPath();
        ctx.arc(px, py, (1.9 + (i % 2) * 1.4) * scale, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function drawWulunSeal(ctx, cx, cy, chars, color, progress) {
    if (progress <= 0 || progress >= 1) return;
    const slam = progress < 0.18 ? mix(2.1, 1.0, ease(progress / 0.18)) : 1.0;
    const alpha = progress > 0.72 ? (1 - progress) / 0.28 : Math.min(1, progress / 0.12);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(slam, slam);
    ctx.rotate(-0.05);
    ctx.globalAlpha = clamp(alpha * 0.9);
    ctx.strokeStyle = color;
    ctx.fillStyle = 'rgba(217, 119, 6, 0.14)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.rect(-24, -24, 48, 48);
    ctx.fill();
    ctx.stroke();
    ctx.strokeRect(-20, -20, 40, 40);
    ctx.fillStyle = color;
    ctx.font = 'bold 19px "STXingkai", "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.fillText(chars[0] || '五', 0, -3);
    ctx.fillText(chars[1] || '轮', 0, 17);
    ctx.restore();
}

export function wulunMotion(event, time, travel, dodged = false) {
    const move = wulunArt.moves.find((item) => item.name === event?.move);
    if (!move) return undefined;

    const prep = smooth((time - 70) / 340);
    const snapIn = snap(time, 520, 210, 3.0);
    const recover = ease((time - 1220) / 460);

    let progress = 0.22 * smooth((time - 360) / 320) * (1 - recover);
    let lift = 0;
    let opacity = 1;
    let blink = 0;
    let facing = 1;
    let roll = 0;

    let arm = -1.2 * prep + 0.35 * snapIn;
    let sword = -0.5 * prep + 0.2 * snapIn;
    let reach = 52 + 24 * snapIn;
    let height = 78;
    let lean = -8 * prep + 18 * snapIn;
    let rearAngle = -2.35;
    let rearReach = 46;

    switch (move.style) {
        case 'wheel_skip': {
            progress = 0.16 * smooth((time - 360) / 280) * (1 - recover);
            const flick = snap(time, 520, 180, 2.8);
            const crouch = smooth((time - 140) / 260) * (1 - recover);
            height = 78 - 14 * crouch;
            lean = -10 * prep * (1 - flick) + 14 * flick;
            arm = mix(2.1, 0.25, flick);
            sword = mix(0.8, -0.08, flick);
            reach = 48 + 30 * flick;
            rearAngle = mix(-2.6, -2.0, flick);
            rearReach = 50;
            break;
        }
        case 'wheel_lob': {
            progress = 0.12 * smooth((time - 350) / 260) * (1 - recover);
            const toss = snap(time, 470, 180, 2.6);
            const slamDown = snap(time, 700, 180, 2.8);
            lift = -18 * Math.sin(Math.PI * clamp((time - 420) / 320));
            arm = mix(0.4, -1.55, toss) + slamDown * 1.45;
            sword = -1.2 * toss + slamDown * 1.2;
            reach = 56 + 18 * toss;
            lean = -10 * toss + 14 * slamDown;
            rearAngle = -2.5;
            rearReach = 50;
            break;
        }
        case 'wheel_boomerang': {
            progress = 0.2 * smooth((time - 360) / 300) * (1 - recover);
            const sling = snap(time, 480, 190, 2.8);
            const catchP = smooth((time - 1020) / 200);
            arm = mix(-2.45, 0.22, sling) - catchP * 0.5;
            sword = mix(-0.8, 0.05, sling);
            reach = 50 + 28 * sling;
            lean = -10 * prep * (1 - sling) + 12 * sling - 6 * catchP;
            rearAngle = mix(-2.7, -1.8, sling);
            rearReach = 52;
            break;
        }
        case 'wheel_pincer': {
            progress = 0.14 * smooth((time - 380) / 300) * (1 - recover);
            const flare = smooth((time - 220) / 260) * (1 - snap(time, 660, 200, 2.8));
            const snapShut = snap(time, 660, 200, 3.0);
            height = 76 - 10 * flare;
            arm = mix(-1.25, 0.04, snapShut);
            rearAngle = mix(-2.95, 2.85, snapShut * 0.05) + flare * 0.25;
            if (snapShut > 0.01) {
                arm = mix(-1.1, 0.18, snapShut);
                rearAngle = mix(-2.9, -0.35, snapShut);
            }
            reach = 52 + 24 * snapShut;
            rearReach = 54 + 14 * snapShut;
            lean = -8 * flare + 14 * snapShut;
            break;
        }
        case 'wheel_orbit': {
            progress = 0.34 * smooth((time - 360) / 380) * (1 - recover);
            const sink = smooth((time - 120) / 260) * (1 - recover);
            const burst = snap(time, 720, 200, 3.2);
            height = 78 - 12 * sink + 6 * burst;
            const orbitW = Math.sin(clamp((time - 160) / 560) * Math.PI * 2);
            arm = mix(0.25 + orbitW * 0.65, -0.05, burst);
            rearAngle = mix(-2.2 - orbitW * 0.55, -0.18, burst);
            reach = 46 + 32 * burst;
            rearReach = 44 + 26 * burst;
            lean = 5 * sink + 12 * burst;
            break;
        }
        case 'wheel_saw': {
            progress = 0.3 * smooth((time - 360) / 360) * (1 - recover);
            const slam = snap(time, 460, 200, 2.9);
            const push = smooth((time - 620) / 280);
            height = 78 - 14 * slam + 4 * push;
            arm = mix(-1.6, 0.85, slam) - push * 0.35;
            sword = mix(-0.9, 1.35, slam) - push * 0.45;
            reach = 54 + 26 * slam;
            lean = -8 * prep * (1 - slam) + 14 * slam;
            rearAngle = mix(-2.4, -1.65, slam);
            rearReach = 50;
            break;
        }
        case 'wheel_pentad': {
            progress = 0.14 * smooth((time - 320) / 300) * (1 - recover);
            const air = Math.sin(Math.PI * clamp((time - 240) / 860));
            lift = -60 * Math.pow(air, 0.72);
            const point = snap(time, 660, 180, 3.0);
            height = 74 - 8 * air;
            arm = mix(-1.45, -0.08, point);
            sword = mix(-0.6, 0.0, point);
            rearAngle = mix(-2.25, -1.75, point);
            reach = 48 + 28 * point;
            rearReach = 48;
            lean = -6 * air + 16 * point;
            break;
        }
        case 'domain_wulun': {
            progress = 0.18 * smooth((time - 280) / 320) * (1 - recover);
            const rise = smooth((time - 160) / 340) * (1 - ease((time - 1180) / 340));
            const impl = snap(time, 820, 150, 3.5);
            lift = -52 * rise;
            height = 76;
            arm = mix(-1.35, -0.15, impl);
            rearAngle = mix(-1.85, -0.45, impl);
            reach = 46 + 26 * impl;
            rearReach = 46 + 18 * impl;
            lean = -8 * rise + 16 * impl;
            break;
        }
    }

    const hip = [-6, -height + 14];
    const shoulder = [Math.sin((lean * Math.PI) / 180) * 30 + hip[0], hip[1] - 46];
    const head = [shoulder[0] + Math.sin((lean * Math.PI) / 180) * 10, shoulder[1] - 24];
    const frontHand = [
        shoulder[0] + Math.cos(arm) * reach,
        shoulder[1] + Math.sin(arm) * reach,
    ];
    const rearHand = [
        shoulder[0] + Math.cos(rearAngle) * rearReach,
        shoulder[1] + Math.sin(rearAngle) * rearReach,
    ];
    const airborne = lift < -18;
    const frontFoot = airborne ? [20, hip[1] + 44] : [38 + progress * 24, 0];
    const rearFoot = airborne ? [-18, hip[1] + 38] : [-38, 0];
    const points = [
        head,
        shoulder,
        hip,
        twoBone(shoulder, rearHand, 27, 27, -1),
        rearHand,
        twoBone(shoulder, frontHand, 29, 29, -1),
        frontHand,
        twoBone(hip, rearFoot, 36, 36, 1),
        rearFoot,
        twoBone(hip, frontFoot, 36, 36, 1),
        frontFoot,
    ];

    return {
        x: progress * travel * (dodged ? 0.92 : 1),
        lift,
        opacity,
        blink,
        pose: {
            points,
            sword,
            lean: (lean * Math.PI) / 180,
            facing,
            roll,
        },
    };
}

export function drawWulunEffects(ctx, event, time, sampleAt, target, dir, impactAge, hit, width, webEnhanced = false) {
    const move = wulunArt.moves.find((item) => item.name === event?.move);
    if (!move || time < 60 || time > 1700) return;

    const now = sampleAt(time);
    const tx = target[0];
    const ty = target[1];
    const hx = now.hand[0];
    const hy = now.hand[1];
    const rx = now.root[0];
    const ry = now.root[1];

    ctx.save();
    switch (move.style) {
        case 'wheel_skip': {
            const tLaunch = 520;
            const tBounce = 720;
            const tHit = 940;
            const tReturn = 1240;
            if (time >= 340 && time < tLaunch) {
                const charge = smooth((time - 340) / 180);
                drawDharmaWheel(ctx, hx, hy, 25 + charge * 7, time * 0.022 * dir, 0.98, 0.78, -0.1 * dir, 'gold', webEnhanced);
            } else if (time >= tLaunch && time <= tReturn) {
                let wx, wy;
                const bounceX = mix(hx, tx, 0.56);
                const bounceY = GROUND_Y - 12;
                const pts = [];
                if (time <= tBounce) {
                    const u = smooth((time - tLaunch) / (tBounce - tLaunch));
                    wx = mix(hx, bounceX, u);
                    wy = mix(hy, bounceY, u * u);
                    for (let i = 0; i <= 12; i++) {
                        const k = (i / 12) * u;
                        pts.push([mix(hx, bounceX, k), mix(hy, bounceY, k * k)]);
                    }
                } else if (time <= tHit) {
                    const u = clamp((time - tBounce) / (tHit - tBounce));
                    wx = mix(bounceX, tx, u);
                    wy = mix(bounceY, ty, u) - Math.sin(u * Math.PI) * 16;
                    for (let i = 0; i <= 12; i++) {
                        const k = (i / 12) * u;
                        pts.push([mix(bounceX, tx, k), mix(bounceY, ty, k) - Math.sin(k * Math.PI) * 16]);
                    }
                } else {
                    const u = smooth((time - tHit) / (tReturn - tHit));
                    wx = mix(tx, hx, u);
                    wy = mix(ty, hy, u) - Math.sin(u * Math.PI) * 66;
                    for (let i = 0; i <= 12; i++) {
                        const k = (i / 12) * u;
                        pts.push([mix(tx, hx, k), mix(ty, hy, k) - Math.sin(k * Math.PI) * 66]);
                    }
                }
                drawGroundShadow(ctx, wx, wy, 30);
                drawRazorTrail(ctx, pts, 'gold', 0.85, 11);
                drawDharmaWheel(ctx, wx, wy, 31, time * 0.036 * dir, 1.0, 0.48, -0.14 * dir, 'gold', webEnhanced);
                if (time >= tBounce && time < tBounce + 360) {
                    drawDustPuff(ctx, bounceX, GROUND_Y + 4, (time - tBounce) / 360, 1.05);
                }
            }
            if (hit && impactAge >= 0 && impactAge < 420) {
                drawSlashArc(ctx, tx, ty, 38 + impactAge * 0.06, -0.4 * dir, 2.2, 'gold', 1 - impactAge / 420, 9);
                drawGoldSparks(ctx, tx, ty, impactAge, 16, 128, 11, 'gold');
            }
            break;
        }
        case 'wheel_lob': {
            const tLaunch = 470;
            const tPeak = 680;
            const tGround = 830;
            const tHit = 950;
            const tFade = 1220;
            const groundX = mix(tx, hx, 0.22);
            if (time >= 340 && time < tLaunch) {
                drawDharmaWheel(ctx, hx, hy, 28, time * 0.02, 0.98, 1, 0, 'bronze', webEnhanced);
            } else if (time >= tLaunch && time <= tFade) {
                let wx, wy, alpha = 1;
                const trail = [];
                if (time <= tPeak) {
                    const u = ease((time - tLaunch) / (tPeak - tLaunch));
                    const apexX = mix(hx, groundX, 0.45);
                    const apexY = 46;
                    wx = mix(hx, apexX, u);
                    wy = mix(hy, apexY, u);
                    for (let i = 0; i <= 12; i++) {
                        const k = (i / 12) * u;
                        trail.push([mix(hx, apexX, k), mix(hy, apexY, k)]);
                    }
                } else if (time <= tGround) {
                    const u = clamp((time - tPeak) / (tGround - tPeak));
                    const apexX = mix(hx, groundX, 0.45);
                    const apexY = 46;
                    wx = mix(apexX, groundX, u);
                    wy = mix(apexY, GROUND_Y - 14, u * u);
                    for (let i = 0; i <= 12; i++) {
                        const k = (i / 12) * u;
                        trail.push([mix(apexX, groundX, k), mix(apexY, GROUND_Y - 14, k * k)]);
                    }
                } else if (time <= tHit) {
                    const u = clamp((time - tGround) / (tHit - tGround));
                    wx = mix(groundX, tx, u);
                    wy = mix(GROUND_Y - 14, ty, u);
                    for (let i = 0; i <= 10; i++) {
                        const k = (i / 10) * u;
                        trail.push([mix(groundX, tx, k), mix(GROUND_Y - 14, ty, k)]);
                    }
                } else {
                    const u = clamp((time - tHit) / (tFade - tHit));
                    wx = mix(tx, hx, u);
                    wy = mix(ty, hy, u) - Math.sin(u * Math.PI) * 62;
                    alpha = 1 - u * 0.35;
                }
                drawGroundShadow(ctx, wx, wy, 34);
                drawRazorTrail(ctx, trail, 'bronze', 0.88 * alpha, 13);
                drawDharmaWheel(ctx, wx, wy, 34, time * 0.036 * dir, alpha, 0.88, 0, 'bronze', webEnhanced);
                if (time >= tGround && time < tGround + 380) {
                    drawDustPuff(ctx, groundX, GROUND_Y + 4, (time - tGround) / 380, 1.3);
                }
            }
            if (hit && impactAge >= 0 && impactAge < 460) {
                drawSlashArc(ctx, tx, ty, 44 + impactAge * 0.05, 0.55 * dir, 2.4, 'vermilion', 1 - impactAge / 460, 11);
                drawGoldSparks(ctx, tx, ty, impactAge, 20, 145, 23, 'vermilion');
            }
            break;
        }
        case 'wheel_boomerang': {
            const tLaunch = 480;
            const tBehind = 780;
            const tHit = 950;
            const tReturn = 1280;
            const behindX = tx + dir * 144;
            const behindY = ty - 28;
            const sampleBoomerang = (t) => {
                if (t <= tBehind) {
                    const u = smooth((t - tLaunch) / (tBehind - tLaunch));
                    return [
                        mix(hx, behindX, u),
                        mix(hy, behindY, u) - Math.sin(u * Math.PI) * 98,
                    ];
                }
                if (t <= tHit) {
                    const u = clamp((t - tBehind) / (tHit - tBehind));
                    return [
                        mix(behindX, tx, u),
                        mix(behindY, ty, u) + Math.sin(u * Math.PI) * 20,
                    ];
                }
                const u = smooth((t - tHit) / (tReturn - tHit));
                return [
                    mix(tx, hx, u),
                    mix(ty, hy, u) + Math.sin(u * Math.PI) * 58,
                ];
            };
            if (time >= 340 && time < tLaunch) {
                drawDharmaWheel(ctx, hx, hy, 28, time * 0.022, 0.98, 0.65, 0.18 * dir, 'gold', webEnhanced);
            } else if (time >= tLaunch && time <= tReturn) {
                const trail = [];
                const tStart = Math.max(tLaunch, time - 310);
                for (let i = 0; i <= 18; i++) {
                    trail.push(sampleBoomerang(mix(tStart, time, i / 18)));
                }
                const [wx, wy] = trail[trail.length - 1];
                const returning = time > tBehind;
                drawGroundShadow(ctx, wx, wy, 30, GROUND_Y + 4, 0.2);
                drawRazorTrail(ctx, trail, returning ? 'vermilion' : 'gold', 0.92, returning ? 15 : 11);
                drawDharmaWheel(ctx, wx, wy, returning ? 35 : 30, time * 0.044 * -dir, 1.0, 0.56, returning ? 0.16 * -dir : -0.18 * dir, returning ? 'vermilion' : 'gold', webEnhanced);
                // Crisp calligraphic reverse-snap crescent behind target where boomerang pivots
                if (time >= tBehind - 50 && time <= tBehind + 280) {
                    const p = clamp((time - (tBehind - 50)) / 330);
                    drawSlashArc(ctx, behindX, behindY, 26 + p * 28, dir > 0 ? 0.2 : Math.PI - 0.2, 2.7, 'vermilion', Math.sin(p * Math.PI) * 0.92, 10);
                }
            }
            if (hit && impactAge >= 0 && impactAge < 500) {
                const f = 1 - clamp(impactAge / 340);
                drawSlashArc(ctx, tx + dir * 12, ty, 52, Math.PI * (dir > 0 ? 0.95 : 0.05), 2.1, 'vermilion', f, 12);
                drawGoldSparks(ctx, tx + dir * 12, ty, impactAge, 24, 158, 37, 'vermilion');
            }
            break;
        }
        case 'wheel_pincer': {
            const tSplit = 430;
            const tHit = 940;
            const tFade = 1260;
            if (time >= 340 && time < tSplit) {
                drawDharmaWheel(ctx, hx, hy, 26, time * 0.022, 0.98, 0.8, 0, 'gold', webEnhanced);
                drawDharmaWheel(ctx, now.rearHand[0], now.rearHand[1], 26, -time * 0.022, 0.98, 0.8, 0, 'silver', webEnhanced);
            } else if (time >= tSplit && time <= tFade) {
                const drawWing = (sign, tint) => {
                    const trail = [];
                    const wingAt = (t) => {
                        if (t <= tHit) {
                            const u = smooth((t - tSplit) / (tHit - tSplit));
                            const startX = sign > 0 ? hx : now.rearHand[0];
                            const startY = sign > 0 ? hy : now.rearHand[1];
                            return [
                                mix(startX, tx, u) + sign * Math.sin(u * Math.PI) * 112,
                                mix(startY, ty, u) + sign * Math.sin(u * Math.PI) * 58,
                            ];
                        }
                        const u = clamp((t - tHit) / (tFade - tHit));
                        return [tx - sign * u * 82, ty - sign * u * 30];
                    };
                    const t0 = Math.max(tSplit, time - 280);
                    for (let i = 0; i <= 14; i++) trail.push(wingAt(mix(t0, time, i / 14)));
                    const [wx, wy] = trail[trail.length - 1];
                    const a = time > tHit ? 1 - (time - tHit) / (tFade - tHit) : 1;
                    drawRazorTrail(ctx, trail, tint, 0.9 * a, 12);
                    drawDharmaWheel(ctx, wx, wy, 31, time * 0.038 * sign, a, 0.78, 0.1 * sign, tint, webEnhanced);
                };
                drawWing(1, 'gold');
                drawWing(-1, 'silver');
            }
            if (hit && impactAge >= 0 && impactAge < 480) {
                const p = clamp(impactAge / 300);
                const fade = 1 - p;
                drawRazorTrail(ctx, [[tx - 68, ty - 42], [tx, ty], [tx + 68, ty + 42]], 'gold', fade, 11);
                drawRazorTrail(ctx, [[tx - 68, ty + 42], [tx, ty], [tx + 68, ty - 42]], 'silver', fade, 11);
                drawGoldSparks(ctx, tx, ty, impactAge, 24, 156, 53, 'vermilion');
            }
            break;
        }
        case 'wheel_orbit': {
            const tBurst = 760;
            if (time < tBurst) {
                const u = clamp((time - 120) / (tBurst - 120));
                const orbitAngle = u * Math.PI * 4.5;
                const wx = rx + Math.cos(orbitAngle) * 64;
                const wy = ry - 66 + Math.sin(orbitAngle) * 16;
                const behind = Math.sin(orbitAngle) < 0;
                const ringTrail = [];
                for (let i = 0; i <= 18; i++) {
                    const a = orbitAngle - (i / 18) * 1.9;
                    ringTrail.push([rx + Math.cos(a) * 64, ry - 66 + Math.sin(a) * 16]);
                }
                drawRazorTrail(ctx, ringTrail, 'gold', 0.5 + u * 0.4, 9);
                drawDharmaWheel(ctx, wx, wy, 32 + u * 10, time * 0.036, behind ? 0.76 : 0.98, 0.46, 0, 'gold', webEnhanced);
            } else {
                const age = time - tBurst;
                const p = clamp(age / 580);
                const cx = mix(rx, tx, hit ? 0.72 : 0.42);
                const cy = ty;
                if (hit || age < 300) {
                    const rad = hit ? 50 + ease(p) * 148 : 34 + ease(p) * 86;
                    drawMandalaBurst(ctx, cx, cy, rad, age * 0.004 * dir, (1 - p) * (hit ? 0.96 : 0.42), webEnhanced);
                }
                const wX = mix(rx, tx, smooth(age / 230));
                drawDharmaWheel(ctx, wX, cy, 38 * (1 - p * 0.22), age * 0.028, 1 - p, 0.92, 0, 'vermilion', webEnhanced);
            }
            if (hit && impactAge >= 0 && impactAge < 520) {
                drawDustPuff(ctx, tx, GROUND_Y + 4, impactAge / 520, 1.35);
                drawGoldSparks(ctx, tx, ty, impactAge, 26, 178, 67, 'gold');
            }
            break;
        }
        case 'wheel_saw': {
            const tPlunge = 480;
            const tHit = 950;
            const tEnd = 1280;
            const sawR = 49;
            const startX = hx + dir * 24;
            const sawY = GROUND_Y - sawR + 12;
            if (time >= 340 && time < tPlunge) {
                const u = smooth((time - 340) / (tPlunge - 340));
                drawDharmaWheel(ctx, mix(hx, startX, u), mix(hy - 28, sawY, u * u), mix(30, sawR, u), time * 0.028 * dir, 0.98, 1, 0, 'iron', webEnhanced);
            } else if (time >= tPlunge && time <= tEnd) {
                const u = clamp((time - tPlunge) / (tHit - tPlunge));
                const endX = tx + dir * (hit ? 28 : 112);
                const wx = time <= tHit ? mix(startX, endX, ease(u)) : mix(endX, endX + dir * 72, clamp((time - tHit) / (tEnd - tHit)));
                const alpha = time > tHit ? 1 - clamp((time - tHit) / (tEnd - tHit)) : 1;

                // Carved dark earth gouge crack trailing straight beneath the wheel
                ctx.save();
                ctx.globalAlpha = clamp(alpha * 0.78);
                ctx.strokeStyle = '#1e1612';
                ctx.lineWidth = 4.2;
                ctx.beginPath();
                ctx.moveTo(startX - dir * 10, GROUND_Y + 6);
                ctx.lineTo(wx, GROUND_Y + 6);
                ctx.stroke();
                ctx.strokeStyle = '#d97706';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(mix(startX, wx, 0.45), GROUND_Y + 6);
                ctx.lineTo(wx, GROUND_Y + 6);
                ctx.stroke();
                ctx.restore();

                const trailLen = Math.max(46, Math.abs(wx - startX) + 64);
                if (hasImg('wheel-saw')) {
                    ctx.save();
                    ctx.translate(wx - dir * 18, GROUND_Y + 6);
                    ctx.scale(dir, 1);
                    ctx.globalAlpha = clamp(alpha * 0.96);
                    ctx.drawImage(wulunAssets['wheel-saw'], -trailLen, -trailLen * 0.34, trailLen, trailLen * 0.42);
                    ctx.restore();
                } else {
                    drawDustPuff(ctx, wx - dir * 32, GROUND_Y + 2, (time % 320) / 320, 1.35);
                }
                for (let k = 0; k < 8; k++) {
                    const ph = ((time * 0.009 + k * 0.14) % 1);
                    const sx = wx - dir * (ph * 78 + k * 6);
                    const sy = GROUND_Y - Math.sin(ph * Math.PI) * (20 + (k % 3) * 18);
                    ctx.strokeStyle = k % 3 === 0 ? '#fef3c7' : k % 2 ? '#fbbf24' : '#dc2626';
                    ctx.lineWidth = 2.0;
                    ctx.globalAlpha = clamp((1 - ph) * alpha * 0.95);
                    ctx.beginPath();
                    ctx.moveTo(sx + dir * 12, sy + 5);
                    ctx.lineTo(sx, sy);
                    ctx.stroke();
                }
                drawDharmaWheel(ctx, wx, sawY, sawR, time * 0.052 * dir, alpha, 1, 0, 'vermilion', webEnhanced);
            }
            if (hit && impactAge >= 0 && impactAge < 520) {
                drawSlashArc(ctx, tx, ty + 16, 56, 0.2 * dir, 2.2, 'vermilion', 1 - impactAge / 520, 12);
                drawGoldSparks(ctx, tx, ty + 20, impactAge, 26, 178, 83, 'vermilion');
            }
            break;
        }
        case 'wheel_pentad': {
            const tFireBase = 640;
            const stagger = 68;
            const flightDur = 240;
            const count = 5;
            if (time >= 200 && time < 1260) {
                const haloA = smooth((time - 200) / 180) * (1 - smooth((time - 980) / 260));
                if (haloA > 0.02) {
                    drawElementGlow(ctx, rx, ry - 86, 108, haloA * 0.52, 'gold');
                }
            }
            for (let i = 0; i < count; i++) {
                const arcAngle = -Math.PI * 0.92 + (i / (count - 1)) * Math.PI * 0.84;
                const slotX = rx + Math.cos(arcAngle) * 82 * -dir * 0.45 + (i - 2) * 34 * -dir * 0.42;
                const slotY = ry - 126 + Math.sin(arcAngle) * 62;
                const tFire = tFireBase + i * stagger;
                const tArrive = tFire + flightDur;
                const tint = ELEMENT_ORDER[i];

                if (time < tFire) {
                    const appear = smooth((time - (180 + i * 45)) / 180);
                    if (appear > 0.01) {
                        drawDharmaWheel(ctx, slotX, slotY, 21 * appear, time * 0.028 * (i % 2 ? -1 : 1), appear, 0.9, 0, tint, webEnhanced);
                    }
                } else if (time <= tArrive) {
                    const u = smooth((time - tFire) / flightDur);
                    const bend = (i - 2) * 30;
                    const wx = mix(slotX, tx, u);
                    const wy = mix(slotY, ty, u) + Math.sin(u * Math.PI) * bend;
                    const trail = [];
                    for (let k = 0; k <= 10; k++) {
                        const s = (k / 10) * u;
                        trail.push([mix(slotX, tx, s), mix(slotY, ty, s) + Math.sin(s * Math.PI) * bend]);
                    }
                    drawRazorTrail(ctx, trail, tint, 0.88, 9.5);
                    drawDharmaWheel(ctx, wx, wy, 24, time * 0.044 * dir, 1, 0.86, 0, tint, webEnhanced);
                } else if (hit && time < tArrive + 280) {
                    const burstAge = time - tArrive;
                    drawGoldSparks(ctx, tx + (i - 2) * 8, ty + (i - 2) * 6, burstAge, 8, 108, 100 + i * 17, tint);
                }
            }
            if (hit && impactAge >= 0 && impactAge < 500) {
                drawMandalaBurst(ctx, tx, ty, 42 + ease(clamp(impactAge / 380)) * 84, impactAge * 0.005, (1 - clamp(impactAge / 500)) * 0.78, webEnhanced);
            }
            break;
        }
        case 'domain_wulun': {
            const tCage = 320;
            const tLock = 660;
            const tImplode = 950;
            const tEnd = 1580;

            const wash = smooth((time - 160) / 260) * (1 - smooth((time - 1220) / 360));
            if (wash > 0.01) {
                ctx.save();
                ctx.globalAlpha = clamp(wash * (webEnhanced ? 0.34 : 0.22));
                ctx.fillStyle = '#24140d';
                ctx.fillRect(-width / 2, -215, width * 2, 860);
                ctx.restore();
                drawElementGlow(ctx, tx, ty, 200, wash * 0.48, 'vermilion');
            }

            if (time >= tCage && time < tEnd) {
                const form = smooth((time - tCage) / 260);
                const implode = time >= tLock ? snap(time, tLock, tImplode - tLock, 2.8) : 0;
                const radius = time < tImplode
                    ? mix(162 * form, 14, implode)
                    : 14 + ease(clamp((time - tImplode) / 320)) * (hit ? 46 : 95);
                const cageRot = time * 0.0038 + implode * 1.55;
                const cageAlpha = time < tImplode ? form : 1 - clamp((time - tImplode) / 300);

                // Compute 5 elemental pentagram cage vertices surrounding target.
                const pts = [];
                for (let i = 0; i < 5; i++) {
                    const a = cageRot + (i * Math.PI * 2) / 5 - Math.PI / 2;
                    pts.push([tx + Math.cos(a) * radius * 1.1, ty + Math.sin(a) * radius * 0.74]);
                }

                // Calligraphic curved ink-and-gold tethers (replacing stiff straight neon lines!)
                if (cageAlpha > 0.05) {
                    ctx.save();
                    for (let i = 0; i < 5; i++) {
                        const p1 = pts[i];
                        const p2 = pts[(i + 2) % 5];
                        const midX = mix((p1[0] + p2[0]) * 0.5, tx, 0.28 + implode * 0.25);
                        const midY = mix((p1[1] + p2[1]) * 0.5, ty, 0.28 + implode * 0.25);
                        const curvePts = [];
                        for (let k = 0; k <= 8; k++) {
                            const u = k / 8;
                            const omt = 1 - u;
                            curvePts.push([
                                omt * omt * p1[0] + 2 * omt * u * midX + u * u * p2[0],
                                omt * omt * p1[1] + 2 * omt * u * midY + u * u * p2[1],
                            ]);
                        }
                        brushPoly(ctx, curvePts, 4.5 + implode * 3.0, INK_RGB, cageAlpha * 0.34);
                        brushPoly(ctx, curvePts, 2.2 + implode * 1.4, implode > 0.35 ? CRIMSON_RGB : GOLD_RGB, cageAlpha * (0.58 + implode * 0.26));
                        brushPoly(ctx, curvePts, 0.9, '254,249,195', cageAlpha * 0.65);
                    }
                    ctx.restore();
                }

                // Dark ink implosion focal vortex as the 5 wheels contract inward
                if (implode > 0.2 && time < tImplode + 60) {
                    ctx.save();
                    const vR = 18 + (1 - implode) * 44;
                    ctx.globalAlpha = clamp(implode * 0.52);
                    const vGrad = ctx.createRadialGradient(tx, ty, 2, tx, ty, vR);
                    vGrad.addColorStop(0, 'rgba(30,22,18,0.85)');
                    vGrad.addColorStop(0.55, 'rgba(217,119,6,0.35)');
                    vGrad.addColorStop(1, 'rgba(30,22,18,0)');
                    ctx.fillStyle = vGrad;
                    ctx.beginPath();
                    ctx.arc(tx, ty, vR, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }

                // Render the 5 giant spinning Five-Element Dharma wheels (金/银/铜/铁/铅)
                for (let i = 0; i < 5; i++) {
                    const [wx, wy] = pts[i];
                    const sz = mix(27, 38, form) * (hit && time >= tImplode ? 1 - clamp((time - tImplode) / 300) : 1);
                    drawDharmaWheel(ctx, wx, wy, sz, time * 0.042 * (i % 2 ? -1 : 1), cageAlpha * 0.98, 0.88, 0, ELEMENT_ORDER[i], webEnhanced);
                }

                // Hit-only layered detonation: white-hot flash -> gold mandala -> ground dust ripple
                if (hit && impactAge >= 0 && impactAge < 640) {
                    const p = clamp(impactAge / 640);
                    if (impactAge < 110) {
                        const fl = 1 - impactAge / 110;
                        drawElementGlow(ctx, tx, ty, 120 * (1 + (1 - fl) * 0.6), fl * 0.9, 'gold');
                    }
                    const boomR = 56 + ease(p) * 190;
                    drawMandalaBurst(ctx, tx, ty, boomR, impactAge * 0.0045 * dir, (1 - p) * 0.98, webEnhanced);
                    drawGoldSparks(ctx, tx, ty, impactAge, 36, 232, 149, 'vermilion');
                    drawDustPuff(ctx, tx, GROUND_Y + 4, p, 1.5);
                }
            }

            if (SHOW_ULTIMATE_SEALS && time >= 420 && time < 1380) {
                drawWulunSeal(ctx, tx - dir * 130, 120, '五轮', wulunArt.sealColor, (time - 420) / 960);
            }
            break;
        }
    }
    ctx.restore();
}
