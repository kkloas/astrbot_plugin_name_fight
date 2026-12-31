import { inkAsset } from './inkAssets.js';
import { twoBone } from './sampleMotion.js';
import { ease } from './choreography.js';
import { drawStripSlicedImage } from './xianglongArts.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const v = clamp(x); return v * v * (3 - 2 * v); };
const mix = (a, b, t) => a + (b - a) * t;
const snap = (t, start, dur, power = 3.2) => 1 - Math.pow(1 - clamp((t - start) / Math.max(1, dur)), power);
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

export const jiuyinArt = {
    name: '九阴白骨爪',
    type: 'unarmed',
    weapon: 'unarmed',
    ink: '#1b1724',
    glow: '#7c3aed',
    glowBright: '#c4b5fd',
    sealColor: '#6d28d9',
    sash: '#5b21b6',
    sashHighlight: '#a78bfa',
    moves: [
        m('阴风探爪', 'claw_probe', 0.90, -0.50),
        m('穿心裂骨', 'claw_pierce', 0.99, 0.0, 4),
        m('鬼爪锁脉', 'claw_snare', 0.94, -0.18, 6),
        m('残月勾魂', 'claw_crescent', 1.02, 0.24, 48),
        m('五指断筋', 'claw_flurry', 1.08, 0.0, 10, 3),
        m('幽冥漫天', 'claw_pounce', 1.18, 0.42, 78, 3, true, true),
        m('摧坚神爪', 'claw_shatter', 1.30, 0.0, 42, 4, true, true),
        m('绝技·九阴噬魂', 'domain_jiuyin', 1.42, Math.PI * 0.5, 56, 1, true, true),
    ],
};

const jiuyinAssets = typeof Image === 'undefined' ? {} : Object.fromEntries(
    ['jiuyin-claw', 'jiuyin-sky-claw', 'claw-rend', 'jiuyin-vortex', 'jiuyin-neigong'].map((name) => {
        const image = inkAsset(name, new URL(`./assets/ink-${name}.png`, import.meta.url));
        return [name, image];
    }),
);

export function waitForJiuyinAssets() {
    const imgs = Object.values(jiuyinAssets).filter(Boolean);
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
const INK_RGB = '28,25,36';
const VIOLET_RGB = '124,58,237';
const LAVENDER_RGB = '196,181,253';
const BONE_RGB = '241,245,249';

const hasImg = (name) => Boolean(jiuyinAssets[name]?.complete && jiuyinAssets[name].naturalWidth > 0);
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

function arcPts(r, a0, a1, n, key) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
        const rr = r + (seed(key + i * 3.7) - 0.5) * 1.6;
        const ang = mix(a0, a1, i / n);
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
    }
    return pts;
}

function drawInkClawArc(ctx, cx, cy, radius, angle, span, thickness, alpha, webEnhanced) {
    if (alpha <= 0.01 || radius <= 2) return;
    const key = Math.round(angle * 10) * 11 + Math.round(span * 10);
    const a0 = -span * 0.5;
    const a1 = span * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    for (let f = -2; f <= 2; f++) {
        const r = radius + f * (thickness * 0.34);
        const w = (f === 0 ? 4.4 : Math.abs(f) === 1 ? 3.5 : 2.5);
        const s0 = a0 + Math.abs(f) * 0.06;
        const s1 = a1 - Math.abs(f) * 0.04;
        const pts = arcPts(r, s0, s1, 14, key + f * 17);
        brushPoly(ctx, pts, w * 1.9, INK_RGB, alpha * 0.58);
        brushPoly(ctx, pts, w * 1.05, VIOLET_RGB, alpha * 0.62);
        if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
        brushPoly(ctx, pts, w * 0.42, BONE_RGB, alpha * (webEnhanced ? 0.72 : 0.55));
        ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
}

function drawJiuyinSeal(ctx, cx, cy, chars, color, progress) {
    if (progress <= 0 || progress >= 1) return;
    const slam = progress < 0.18 ? mix(2.15, 1.0, ease(progress / 0.18)) : 1.0;
    const alpha = progress > 0.72 ? (1 - progress) / 0.28 : Math.min(1, progress / 0.12);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(slam, slam);
    ctx.rotate(-0.07);
    ctx.globalAlpha = clamp(alpha * 0.9);
    ctx.strokeStyle = color;
    ctx.fillStyle = 'rgba(109, 40, 217, 0.16)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.rect(-24, -24, 48, 48);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(-20, -20, 40, 40);
    ctx.fillStyle = color;
    ctx.font = 'bold 19px "STXingkai", "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.fillText(chars[0] || '九', 0, -3);
    ctx.fillText(chars[1] || '阴', 0, 17);
    ctx.restore();
}

// Zero-overlap horizontal strip slicer for vertical sky-descending claws.
// Applies horizontal sine sway on the upper smoke column while keeping the lower skeletal palm and talons rigid.
export function drawVerticalStripImage(ctx, img, cx, bottomY, drawW, drawH, opts = {}) {
    if (!img?.complete || !img.naturalWidth || !img.naturalHeight || drawW <= 1 || drawH <= 1) return;
    const {
        slices = 26,
        ampX = 9,
        freq = 7.2,
        phase = 0,
        flipX = false,
        alpha = 1,
        reveal = 1,
        rigidFromY = 0.46,
        clipTopY = -Infinity,
        clipBottomY = Infinity,
    } = opts;
    if (alpha <= 0.01 || reveal <= 0.01) return;

    const imgW = img.naturalWidth;
    const imgH = img.naturalHeight;
    const count = Math.max(4, Math.min(48, Math.round(slices)));
    const rigidV = clamp(rigidFromY);
    const topY = bottomY - drawH;

    const swayAt = (v) => {
        if (!ampX || v >= rigidV) return 0;
        const t = v / Math.max(0.01, rigidV);
        const envelope = Math.sin(t * Math.PI) * (1 - t * 0.55);
        return Math.sin(v * freq - phase) * ampX * envelope;
    };

    ctx.save();
    ctx.translate(cx, 0);
    if (flipX) ctx.scale(-1, 1);

    const minY = Number.isFinite(clipTopY) ? clipTopY : topY - 40;
    const revealMaxY = topY + drawH * clamp(reveal);
    const maxY = Number.isFinite(clipBottomY) ? Math.min(clipBottomY, revealMaxY) : revealMaxY;
    if (maxY <= minY + 1) {
        ctx.restore();
        return;
    }
    if (Number.isFinite(clipTopY) || Number.isFinite(clipBottomY) || reveal < 0.999) {
        ctx.beginPath();
        ctx.rect(-drawW * 0.85, minY, drawW * 1.7, maxY - minY);
        ctx.clip();
    }

    const smokeSlices = rigidV > 0.02 ? Math.max(4, Math.round(count * rigidV)) : 0;
    for (let i = 0; i < smokeSlices; i++) {
        const v0 = (i / smokeSlices) * rigidV;
        const v1 = ((i + 1) / smokeSlices) * rigidV;
        const vMid = (v0 + v1) * 0.5;
        const sy = v0 * imgH;
        const sh = (v1 - v0) * imgH;
        const dy = topY + v0 * drawH;
        const dh = (v1 - v0) * drawH;
        if (sh <= 0.1 || dh <= 0.1) continue;
        const edgeFade = vMid < 0.14 ? smooth(vMid / 0.14) : 1;
        const dx = -drawW * 0.5 + swayAt(vMid);
        ctx.globalAlpha = clamp(alpha * edgeFade);
        ctx.drawImage(img, 0, sy, imgW, Math.min(sh, imgH - sy), dx, dy, drawW, dh);
    }

    if (rigidV < 0.99) {
        const sy = rigidV * imgH;
        const sh = imgH - sy;
        const dy = topY + rigidV * drawH;
        const dh = (1 - rigidV) * drawH;
        if (sh > 0.5 && dh > 0.5) {
            ctx.globalAlpha = clamp(alpha);
            ctx.drawImage(img, 0, sy, imgW, sh, -drawW * 0.5, dy, drawW, dh);
        }
    }
    ctx.restore();
}

function drawProceduralInkClaw(ctx, startX, startY, endX, endY, time, alpha, webEnhanced, scale = 1) {
    if (alpha <= 0.01) return;
    const dx = endX - startX;
    const dy = endY - startY;
    const len = Math.max(36, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    const pts = [];
    const upperPts = [];
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const sway = Math.sin(u * Math.PI * 2.4 - time * 0.015) * 16 * scale * Math.sin(u * Math.PI);
        pts.push([u * len, sway]);
        upperPts.push([u * len, sway - 5 * scale]);
    }
    ctx.save();
    ctx.translate(startX, startY);
    ctx.rotate(ang);
    const trailProfile = (u) => (0.22 + 0.78 * Math.sin(u * Math.PI * 0.88));
    brushPoly(ctx, pts, 26 * scale, INK_RGB, alpha * 0.34, trailProfile);
    brushPoly(ctx, pts, 13 * scale, INK_RGB, alpha * 0.76, trailProfile);
    brushPoly(ctx, upperPts, 4.5 * scale, VIOLET_RGB, alpha * 0.58, trailProfile);
    if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
    brushPoly(ctx, pts, 2.5 * scale, LAVENDER_RGB, alpha * 0.65, trailProfile);
    ctx.globalCompositeOperation = 'source-over';

    const head = pts[pts.length - 1];
    ctx.translate(head[0], head[1]);
    ctx.scale(scale, scale);
    ctx.fillStyle = `rgb(${INK_RGB})`;
    ctx.strokeStyle = `rgb(${VIOLET_RGB})`;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = clamp(alpha * 0.92);
    ctx.beginPath();
    ctx.ellipse(-6, 0, 18, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const fingerAngles = [-0.88, -0.44, -0.04, 0.36, 0.86];
    for (let i = 0; i < fingerAngles.length; i++) {
        const fa = fingerAngles[i];
        const flen = i === 0 || i === 4 ? 26 : i === 2 ? 36 : 32;
        const bx = Math.cos(fa) * 8;
        const by = Math.sin(fa) * 9;
        const mx = bx + Math.cos(fa - 0.16) * (flen * 0.56);
        const my = by + Math.sin(fa - 0.16) * (flen * 0.56);
        const tx = mx + Math.cos(fa + 0.36) * (flen * 0.5);
        const ty = my + Math.sin(fa + 0.36) * (flen * 0.5);
        brushPoly(ctx, [[bx, by], [mx, my], [tx, ty]], 6.8, INK_RGB, alpha * 0.95, (u) => 1 - u * 0.78);
        brushPoly(ctx, [[bx, by], [mx, my], [tx, ty]], 3.2, BONE_RGB, alpha * 0.88, (u) => 1 - u * 0.8);
        brushPoly(ctx, [[mx, my], [tx, ty]], 1.4, VIOLET_RGB, alpha * 0.8, (u) => 1 - u * 0.75);
    }
    ctx.restore();
}

function drawProceduralSkyClaw(ctx, cx, topY, bottomY, time, alpha, webEnhanced, scale = 1) {
    if (alpha <= 0.01 || bottomY <= topY + 12) return;
    const h = bottomY - topY;
    ctx.save();
    for (let c = -2; c <= 2; c++) {
        const pts = [];
        for (let i = 0; i <= 18; i++) {
            const v = i / 18;
            const sway = Math.sin(v * Math.PI * 2.1 - time * 0.012 + c * 0.9) * 14 * scale * (1 - v * 0.65);
            pts.push([cx + c * 18 * scale * (1.25 - v * 0.55) + sway, mix(topY, bottomY - 38 * scale, v)]);
        }
        const prof = (u) => 0.35 + 0.65 * Math.sin(u * Math.PI * 0.9);
        brushPoly(ctx, pts, (c === 0 ? 38 : 22) * scale, INK_RGB, alpha * (c === 0 ? 0.56 : 0.34), prof);
        brushPoly(ctx, pts, (c === 0 ? 11 : 5) * scale, VIOLET_RGB, alpha * 0.52, prof);
    }

    const palmY = bottomY - 38 * scale;
    const palmR = 30 * scale;
    if (h > 30) {
        ctx.fillStyle = `rgb(${INK_RGB})`;
        ctx.strokeStyle = `rgb(${VIOLET_RGB})`;
        ctx.lineWidth = 2.0;
        ctx.globalAlpha = clamp(alpha * 0.92);
        ctx.beginPath();
        ctx.ellipse(cx, palmY, palmR * 1.15, palmR * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Five descending curved skeletal talons
        const offsets = [-32, -17, -1, 16, 32];
        const curls = [-0.28, -0.14, 0.02, 0.16, 0.30];
        for (let i = 0; i < 5; i++) {
            const bx = cx + offsets[i] * scale;
            const by = palmY + 8 * scale;
            const flen = (i === 2 ? 50 : i === 1 || i === 3 ? 44 : 36) * scale;
            const mx = bx + Math.sin(curls[i]) * flen * 0.62;
            const my = by + flen * 0.52;
            const tx = mx - Math.sin(curls[i] * 0.7) * flen * 0.22;
            const ty = my + flen * 0.48;
            const fPts = [[bx, by], [mx, my], [tx, ty]];
            const taper = (u) => 1 - u * 0.8;
            brushPoly(ctx, fPts, 10.5 * scale, INK_RGB, alpha * 0.96, taper);
            brushPoly(ctx, fPts, 4.8 * scale, BONE_RGB, alpha * 0.90, taper);
            if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
            brushPoly(ctx, [[mx, my], [tx, ty]], 2.1 * scale, LAVENDER_RGB, alpha * 0.85, taper);
            ctx.globalCompositeOperation = 'source-over';
        }
    }
    ctx.restore();
}

export function jiuyinMotion(event, time, travel, dodged = false) {
    const move = jiuyinArt.moves.find((item) => item.name === event?.move);
    if (!move) return undefined;

    const prep = smooth((time - 80) / 380);
    const snapIn = snap(time, 600, 180, 3.2);
    const settle = clamp((time - 780) / 170);
    const follow = clamp((time - 950) / 200);
    const recover = ease((time - 1170) / 480);
    const active = prep * (1 - recover);

    const launch = smooth((time - 410) / 410);
    let progress = launch * (1 - recover);
    let lift = 0;
    let opacity = 1;
    let blink = 0;
    let facing = 1;
    let roll = 0;

    let height = 74;
    let lean = -11 * prep + 24 * snapIn;
    let frontOff = [mix(24, 72, snapIn), mix(16, -6, snapIn)];
    let rearOff = [mix(-18, -38, active), mix(18, 6, active)];

    switch (move.style) {
        case 'claw_probe': {
            // Ultra-low cat-crouch glide -> sudden upward reverse rake.
            const glide = smooth((time - 140) / 430) * (1 - recover);
            const rake = snap(time, 610, 175, 3.0);
            height = mix(74, 46, glide * (1 - rake * 0.25));
            lean = 28 * glide * (1 - rake * 0.15) - 6 * rake * (1 - recover);
            progress = 0.86 * smooth((time - 360) / 420) * (1 - recover);
            frontOff = [mix(12, 74, rake), mix(24, -36, rake)];
            rearOff = [mix(-18, -48, active), mix(20, 18, active)];
            break;
        }
        case 'claw_pierce': {
            // Kneeling coil -> piercing straight thrust (600-790ms) -> violent rip-back yank (860-1030ms).
            const coil = smooth((time - 80) / 360) * (1 - snapIn);
            const pierce = snap(time, 600, 190, 3.1);
            const yank = smooth((time - 860) / 170) * (1 - recover);
            height = mix(74, 48, coil) + 20 * pierce - 6 * yank;
            lean = -16 * coil + 30 * pierce - 40 * yank;
            progress = (0.94 * snap(time, 490, 300, 2.5) - 0.14 * yank) * (1 - recover);
            frontOff = [mix(-10, 82, pierce) - 56 * yank, mix(20, -6, pierce) + 12 * yank];
            rearOff = [mix(-22, -46, active), mix(18, 12, active)];
            break;
        }
        case 'claw_snare': {
            // Ghostly blink-past behind target -> turns around facing=-1 to lock pulses from the rear.
            const cross = snap(time, 495, 220, 2.6);
            const inBlink = time > 480 && time < 680;
            const blinkPulse = inBlink ? Math.sin(((time - 480) / 200) * Math.PI) : 0;
            blink = blinkPulse * 0.85;
            opacity = 1 - 0.65 * blinkPulse;
            if (time >= 640 && time < 1060) facing = -1;
            lift = -18 * blinkPulse;
            height = mix(74, 58, active);
            lean = -12 * prep * (1 - cross) + 26 * cross * (facing === -1 ? 0.85 : 1);
            progress = 1.42 * cross * (1 - recover);
            const lock = snap(time, 660, 170, 2.8);
            frontOff = [mix(-16, 72, lock), mix(12, -10, lock)];
            rearOff = [mix(-22, 60, lock), mix(18, 10, lock)];
            break;
        }
        case 'claw_crescent': {
            // Agile low vault overhead-to-low crescent rake.
            const vaultT = clamp((time - 380) / 560);
            const vaultArc = Math.sin(Math.PI * vaultT);
            const rake = snap(time, 635, 195, 2.8);
            lift = -48 * vaultArc;
            roll = Math.sin(vaultT * Math.PI) * 0.34;
            height = mix(74, 56, active);
            lean = -12 * prep * (1 - rake) + 28 * rake;
            progress = 0.88 * smooth((time - 380) / 470) * (1 - recover);
            frontOff = [mix(16, 76, rake), mix(-44, 18, rake)];
            rearOff = [mix(-20, -48, active), mix(-10, -24, active)];
            break;
        }
        case 'claw_flurry': {
            // 3-beat darting cross-flurry (510ms, 690ms, 860ms) weaving front/back.
            const b1 = snap(time, 510, 145, 2.9);
            const b2 = snap(time, 690, 145, 2.9);
            const b3 = snap(time, 860, 150, 2.9);
            const prog = time < 660 ? 0.78 * snap(time, 380, 210, 2.4)
                : time < 840 ? mix(0.78, 0.96, smooth((time - 660) / 140))
                    : mix(0.96, 0.88, smooth((time - 840) / 140));
            height = mix(74, 58, active);
            lean = -10 * prep * (1 - b1) + 18 * b1 + 8 * b2 - 6 * b3;
            progress = prog * (1 - recover);
            frontOff = [
                mix(8, 76, b1) - 24 * (b2 - b3),
                mix(16, -24, b1) + 38 * (b2 - b3 * 0.5),
            ];
            rearOff = [
                mix(-26, 74, b2) - 18 * b3,
                mix(16, 18, b2) - 26 * b3,
            ];
            break;
        }
        case 'claw_pounce': {
            // Rear-leaning airborne summon hovering back to call down diagonal claw-rain!
            const rise = smooth((time - 240) / 300) * (1 - smooth((time - 1060) / 260));
            const open = snap(time, 490, 220, 2.5);
            lift = -78 * rise;
            height = mix(74, 62, rise);
            lean = -22 * rise + 6 * open * (1 - recover);
            progress = 0.24 * smooth((time - 260) / 340) * (1 - recover);
            frontOff = [mix(18, 50, open), mix(12, -34, open)];
            rearOff = [mix(-18, -50, open), mix(14, -32, open)];
            break;
        }
        case 'claw_shatter': {
            // Multi-blink spectral weave commanding 4 converging claws from all sides!
            const gather = smooth((time - 80) / 320) * (1 - smooth((time - 420) / 130));
            const b1 = time > 400 && time < 600 ? Math.sin(((time - 400) / 200) * Math.PI) : 0;
            const b2 = time > 610 && time < 810 ? Math.sin(((time - 610) / 200) * Math.PI) : 0;
            blink = Math.max(b1, b2) * 0.85;
            opacity = 1 - 0.45 * Math.max(b1, b2);
            const hop = Math.sin(Math.PI * clamp((time - 410) / 510));
            const crossStance = snap(time, 680, 180, 2.8);
            lift = -42 * hop;
            height = mix(74, 54, gather) + 12 * hop * (1 - crossStance);
            lean = -14 * gather + 24 * crossStance;
            progress = mix(0.42 * smooth((time - 360) / 240), 0.78, smooth((time - 580) / 260)) * (1 - recover);
            frontOff = [mix(14, 74, crossStance), mix(-28, -10, crossStance)];
            rearOff = [mix(-26, 58, crossStance), mix(12, 12, crossStance)];
            break;
        }
        case 'domain_jiuyin': {
            // Sky-summon arms raised -> levitating hover -> violent downward crushing press!
            const raise = smooth((time - 60) / 360);
            const hover = smooth((time - 360) / 220) * (1 - smooth((time - 760) / 190));
            const crush = snap(time, 600, 260, 3.0);
            lift = -56 * hover;
            height = mix(74, 60, raise * (1 - crush)) - 10 * crush * (1 - recover);
            lean = -14 * raise * (1 - crush) + 27 * crush;
            progress = 0.22 * smooth((time - 360) / 320) * (1 - recover);
            frontOff = [mix(22, 68, crush), mix(-46, 28, crush)];
            rearOff = [mix(-16, 50, crush), mix(-42, 26, crush)];
            break;
        }
    }

    lean = Math.max(-34, Math.min(34, lean * (1 - recover)));
    height = mix(height, 74, recover);

    const hip = [0, -height];
    const neck = [lean, -height - Math.sqrt(Math.max(100, 52 * 52 - lean * lean))];
    const shoulders = [[neck[0] - 10, neck[1] + 6], [neck[0] + 10, neck[1] + 6]];

    const idleFront = [shoulders[1][0] + 29, shoulders[1][1] + 22];
    const idleRear = [shoulders[0][0] - 18, shoulders[0][1] + 26];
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

    const airborne = lift < -12;
    const stride = airborne ? 26 : 36 + 21 * smooth((time - 360) / 340) * (1 - recover) + 4 * settle * (1 - follow);
    const backFoot = airborne ? [-stride - 8, -24] : [-stride, 0];
    const frontFoot = airborne ? [stride * 0.78, -32] : [stride, 0];
    const [backKnee, backFootPt] = twoBone(hip, backFoot, 48, -1);
    const [knee, footPt] = twoBone(hip, frontFoot, 48, -1);

    const overshoot = dodged && time > 880 && time < 1260 ? 14 * Math.sin(((time - 880) / 380) * Math.PI) : 0;
    const stopOffset = move.ranged ? 0 : 12;

    return {
        x: Math.max(0, travel - stopOffset) * progress + overshoot,
        lift,
        opacity,
        blink,
        pose: {
            points: [[neck[0], neck[1] - 21], neck, hip, backElbow, backHand, elbow, hand, backKnee, backFootPt, knee, footPt],
            shoulders,
            sword: 0,
            lean: 0,
            facing,
            roll,
        },
    };
}

function drawFiveClawFilaments(ctx, ox, oy, dir, len, angle, alpha, webEnhanced) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(dir, 1);
    ctx.rotate(angle);
    for (let f = -2; f <= 2; f++) {
        const pts = [];
        for (let s = 0; s <= 14; s++) {
            const u = s / 14;
            const arcLift = Math.sin(u * Math.PI) * (f * 7 - 12);
            const curl = (u - 0.5) * f * 11;
            pts.push([u * len, arcLift + curl]);
        }
        brushPoly(ctx, pts, 3.2, INK_RGB, alpha * 0.34);
        brushPoly(ctx, pts, 1.7, VIOLET_RGB, alpha * 0.58);
        if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
        brushPoly(ctx, pts, 0.85, BONE_RGB, alpha * (webEnhanced ? 0.62 : 0.45));
        ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
}

function drawClawBackdropGlow(ctx, cx, cy, rx, ry, alpha) {
    if (alpha <= 0.01 || rx <= 2 || ry <= 2) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    grad.addColorStop(0, `rgba(221, 214, 254, ${clamp(alpha * 0.54)})`);
    grad.addColorStop(0.45, `rgba(124, 58, 237, ${clamp(alpha * 0.32)})`);
    grad.addColorStop(1, 'rgba(124, 58, 237, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawCurvedQiRibbon(ctx, x0, y0, x1, y1, local, alpha, width = 4.4) {
    if (alpha <= 0.01) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.max(20, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const pts = [];
    for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const wave = Math.sin(u * 6.5 - local * 0.016) * 10 * Math.sin(u * Math.PI);
        pts.push([x0 + dx * u + nx * wave, y0 + dy * u + ny * wave]);
    }
    ctx.save();
    brushPoly(ctx, pts, width, VIOLET_RGB, alpha * 0.48);
    ctx.globalCompositeOperation = 'lighter';
    brushPoly(ctx, pts, width * 0.42, BONE_RGB, alpha * 0.56);
    ctx.restore();
}

function drawSkyPortal(ctx, cx, cy, rx, ry, rot, alpha, webEnhanced) {
    if (alpha <= 0.01 || rx <= 4) return;
    // Soft amethyst radial glow so portal reads on both bloodmoon and snow/sunset
    drawClawBackdropGlow(ctx, cx, cy, rx * 1.15, ry * 1.7, alpha * 0.72);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.rotate(rot);
    if (webEnhanced && hasImg('jiuyin-neigong')) {
        ctx.globalAlpha = clamp(alpha * 0.94);
        ctx.drawImage(jiuyinAssets['jiuyin-neigong'], -rx, -rx, rx * 2, rx * 2);
        // Inner counter-rotating ring highlight for vortex depth
        ctx.rotate(-rot * 2.15);
        ctx.globalAlpha = clamp(alpha * 0.55);
        ctx.drawImage(jiuyinAssets['jiuyin-neigong'], -rx * 0.64, -rx * 0.64, rx * 1.28, rx * 1.28);
    } else {
        for (let j = 0; j < 2; j++) {
            const pts = [];
            for (let n = 0; n <= 32; n++) {
                const u = n / 32;
                const an = u * Math.PI * 2.1 + j * Math.PI;
                const r = rx * (0.35 + u * 0.65);
                pts.push([Math.cos(an) * r, Math.sin(an) * r]);
            }
            brushPoly(ctx, pts, j ? 4.5 : 8.5, j ? LAVENDER_RGB : VIOLET_RGB, alpha * 0.85);
        }
        ctx.strokeStyle = `rgb(${INK_RGB})`;
        ctx.lineWidth = 4;
        ctx.globalAlpha = clamp(alpha * 0.7);
        ctx.beginPath();
        ctx.arc(0, 0, rx * 0.92, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();
}

export function drawJiuyinEffects(ctx, event, local, sampleAt, target, dir, impactAge, hit, width = 960, webEnhanced = false) {
    const move = jiuyinArt.moves.find((item) => item.name === event?.move);
    if (!move || local < 150 || local > 1620) return;

    const fade = clamp((1580 - local) / 340);
    const current = sampleAt(Math.min(local, 980));
    const clawOrigin = current.hand;
    const rearOrigin = current.rearHand || current.hand;

    // 1. Deep Yin-Violet Contrast Wash for 绝技·九阴噬魂
    if (move.ultimate && local >= 320 && local <= 1420) {
        const domainAlpha = smooth((local - 320) / 180) * (1 - smooth((local - 1080) / 340));
        ctx.save();
        ctx.fillStyle = `rgba(22, 12, 36, ${domainAlpha * (webEnhanced ? 0.28 : 0.14)})`;
        ctx.fillRect(-width / 2, -215, width * 2, 860);
        ctx.restore();
    }

    // 2. Phase 1 Windup Yin Qi Gathering around claws (160~660ms)
    if (local >= 160 && local <= 660) {
        const gatherP = smooth((local - 160) / 380) * (1 - smooth((local - 560) / 100));
        ctx.save();
        const count = move.ultimate ? 14 : 8;
        for (let i = 0; i < count; i++) {
            const ang = i * 2.399 + local * 0.005;
            const r = (1 - clamp((local - 180) / 440)) * 56 + 8;
            const px = clawOrigin[0] + Math.cos(ang) * r;
            const py = clawOrigin[1] + Math.sin(ang) * r * 0.8;
            ctx.globalAlpha = gatherP * 0.72;
            ctx.strokeStyle = i % 3 === 0 ? jiuyinArt.glowBright : i % 2 === 0 ? jiuyinArt.glow : jiuyinArt.ink;
            ctx.lineWidth = i % 3 === 0 ? 1.7 : 1.3;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(mix(px, clawOrigin[0], 0.45), mix(py, clawOrigin[1], 0.45));
            ctx.stroke();
        }
        ctx.globalAlpha = gatherP * 0.4;
        ctx.strokeStyle = jiuyinArt.glow;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(current.root[0], 327, 26 + gatherP * 19, 4.5 + gatherP * 2.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    // 3. Move-Specific Distinct Choreography VFX

    if (move.style === 'claw_probe' && local >= 610 && local <= 1180) {
        // Low cat-crouch upward reverse rake (-0.50 rad)
        const p = clamp((local - 610) / 340);
        const rendFade = (1 - smooth((local - 880) / 300)) * smooth((local - 610) / 55);
        const cx = mix(clawOrigin[0], target[0], 0.56);
        const cy = mix(clawOrigin[1], target[1] - 12, 0.45);
        if (webEnhanced && hasImg('claw-rend')) {
            drawStripSlicedImage(ctx, jiuyinAssets['claw-rend'], cx, cy, 180 + p * 60, 118 + p * 30, {
                slices: 18,
                amp: 4.2 * (1 - p),
                freq: 6.2,
                phase: local * 0.015,
                dir,
                angle: -0.50,
                alpha: rendFade * 0.90,
                reveal: 0.55 + p * 0.45,
                travelOffset: 88 + p * 64,
            });
            drawFiveClawFilaments(ctx, clawOrigin[0], clawOrigin[1], dir, 72 + p * 54, -0.50, rendFade * 0.58, webEnhanced);
        } else {
            drawInkClawArc(ctx, cx + dir * p * 26, cy, 56 + p * 30, dir === 1 ? -0.50 : Math.PI + 0.50, 1.9, 21 * (1 - p * 0.25), rendFade, webEnhanced);
        }
    }

    if (move.style === 'claw_pierce' && local >= 610 && local <= 1180) {
        // Piercing horizontal thrust + violent reverse rip trail (860-1120ms)
        const p = clamp((local - 610) / 320);
        const rendFade = (1 - smooth((local - 890) / 290)) * smooth((local - 610) / 50);
        const cx = mix(clawOrigin[0], target[0], 0.55);
        const cy = target[1] - 4;
        if (webEnhanced && hasImg('claw-rend')) {
            drawStripSlicedImage(ctx, jiuyinAssets['claw-rend'], cx, cy, 186 + p * 62, 108, {
                slices: 18,
                amp: 3.5 * (1 - p),
                freq: 6.4,
                phase: local * 0.016,
                dir,
                angle: 0,
                alpha: rendFade * 0.92,
                reveal: 0.6 + p * 0.4,
                travelOffset: 94 + p * 68,
            });
            drawFiveClawFilaments(ctx, clawOrigin[0], clawOrigin[1], dir, 82 + p * 52, 0, rendFade * 0.6, webEnhanced);
        } else {
            drawInkClawArc(ctx, cx + dir * p * 28, cy, 54 + p * 30, dir === 1 ? 0 : Math.PI, 1.85, 21, rendFade, webEnhanced);
        }
        // Reverse rip-back yank streaks tearing outward from target back toward attacker
        if (local >= 860 && local <= 1140) {
            const rp = (local - 860) / 280;
            const rAlpha = Math.sin(rp * Math.PI) * 0.92;
            const pullX = mix(target[0], target[0] - dir * 135, ease(rp));
            drawCurvedQiRibbon(ctx, target[0] + dir * 12, target[1] - 12, pullX, target[1] - 6, local, rAlpha, 5.2);
            drawCurvedQiRibbon(ctx, target[0] + dir * 12, target[1] + 10, pullX, target[1] + 16, local + 80, rAlpha * 0.85, 4.0);
        }
    }

    if (move.style === 'claw_snare' && local >= 600 && local <= 1220) {
        // Blink-past behind target: twin opposing curved claw sweeps + converging elliptical violet snare rings around target!
        const p = clamp((local - 600) / 420);
        const a = smooth((local - 600) / 80) * (1 - smooth((local - 980) / 240));
        // Snare rings tighten around target
        ctx.save();
        for (let r = 0; r < 3; r++) {
            const rp = clamp((local - (620 + r * 65)) / 420);
            if (rp <= 0) continue;
            const rx = mix(88, 30 + r * 6, ease(rp));
            const ry = mix(54, 15 + r * 4, ease(rp));
            ctx.globalAlpha = a * (0.78 - r * 0.16);
            ctx.strokeStyle = r === 0 ? jiuyinArt.glowBright : jiuyinArt.glow;
            ctx.lineWidth = r === 0 ? 2.4 : 1.7;
            ctx.beginPath();
            ctx.ellipse(target[0], target[1] - 6 + r * 14, rx, ry, (r - 1) * 0.28 * dir, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
        // Twin opposing curved claw sweeps wrapping around target (one from front, one from behind)
        if (webEnhanced && hasImg('claw-rend')) {
            drawStripSlicedImage(ctx, jiuyinAssets['claw-rend'], target[0], target[1] - 18, 152, 92, {
                slices: 16,
                amp: 4,
                freq: 6.2,
                phase: local * 0.015,
                dir: -dir,
                angle: -0.28,
                alpha: a * 0.72,
                reveal: 0.65 + p * 0.35,
                travelOffset: 76 + p * 22,
            });
            drawStripSlicedImage(ctx, jiuyinAssets['claw-rend'], target[0], target[1] + 16, 148, 90, {
                slices: 16,
                amp: 4,
                freq: 6.2,
                phase: local * 0.015 + 1.8,
                dir,
                angle: 0.30,
                alpha: a * 0.68,
                reveal: 0.65 + p * 0.35,
                travelOffset: 72 + p * 22,
            });
        } else {
            drawInkClawArc(ctx, target[0], target[1] - 6, 54 + (1 - p) * 20, dir === 1 ? -0.24 : Math.PI + 0.24, 2.2, 19, a * 0.9, webEnhanced);
            drawInkClawArc(ctx, target[0], target[1] + 8, 52 + (1 - p) * 20, dir === 1 ? Math.PI - 0.26 : 0.26, 2.2, 19, a * 0.84, webEnhanced);
        }
    }

    if (move.style === 'claw_crescent' && local >= 620 && local <= 1190) {
        // Overhead-to-low vaulting crescent rake
        const p = clamp((local - 620) / 360);
        const arcFade = (1 - smooth((local - 900) / 290)) * smooth((local - 620) / 60);
        const cx = mix(current.root[0], target[0], 0.56);
        const cy = target[1] + 2;
        drawInkClawArc(ctx, cx, cy, 68 + p * 28, dir === 1 ? 0.52 : Math.PI - 0.52, 2.45, 24 * (1 - p * 0.28), arcFade * 0.92, webEnhanced);
        if (webEnhanced && hasImg('claw-rend')) {
            drawStripSlicedImage(ctx, jiuyinAssets['claw-rend'], cx, cy, 192 + p * 46, 126, {
                slices: 18,
                amp: 5,
                freq: 6.5,
                phase: local * 0.016,
                dir,
                angle: 0.42,
                alpha: arcFade * 0.82,
                reveal: 0.6 + p * 0.4,
                travelOffset: 94 + p * 54,
            });
        }
    }

    if (move.style === 'claw_flurry' && local >= 500 && local <= 1280) {
        // 3 staggered crossing slashes (510ms -0.50, 690ms +0.44, 860ms -0.05)
        const beats = [
            [510, -0.50, clawOrigin, -26],
            [690, 0.44, rearOrigin, 22],
            [860, -0.05, clawOrigin, -2],
        ];
        for (let k = 0; k < beats.length; k++) {
            const [startT, ang, origin, yOff] = beats[k];
            const age = local - startT;
            if (age < 0 || age > 400) continue;
            const q = age / 400;
            const a = (1 - smooth((age - 190) / 210)) * smooth(age / 45);
            const cx = mix(origin[0], target[0], 0.58);
            const cy = target[1] + yOff;
            if (webEnhanced && hasImg('claw-rend')) {
                drawStripSlicedImage(ctx, jiuyinAssets['claw-rend'], cx, cy, 166 + q * 42, 100, {
                    slices: 16,
                    amp: 4,
                    freq: 6.4,
                    phase: local * 0.015 + k * 2.1,
                    dir,
                    angle: ang,
                    alpha: a * 0.76,
                    reveal: 0.58 + q * 0.42,
                    travelOffset: 84 + q * 48,
                });
            } else {
                drawInkClawArc(ctx, cx, cy, 50 + q * 32, dir === 1 ? ang : Math.PI - ang, 1.95, 19 * (1 - q * 0.25), a, webEnhanced);
            }
        }
    }

    if (move.style === 'claw_pounce' && local >= 580 && local <= 1340) {
        // Rear-leaning airborne summon -> 3 staggered diagonal claw-rain waves onto target + ground vortex directly beneath target!
        const vortexFade = smooth((local - 660) / 140) * (1 - smooth((local - 1020) / 300));
        const vortexP = clamp((local - 660) / 340);

        if (webEnhanced && hasImg('jiuyin-vortex')) {
            const halfW = 88 + ease(vortexP) * 116;
            // Symmetrical twin mirrored vortex plumes directly under target
            drawStripSlicedImage(ctx, jiuyinAssets['jiuyin-vortex'], target[0], 282, halfW, 108, {
                slices: 14,
                amp: 0,
                dir,
                alpha: vortexFade * 0.88,
                reveal: 1,
                travelOffset: halfW - 10,
                rigidFrom: 1,
                featherRight: 0.22,
            });
            drawStripSlicedImage(ctx, jiuyinAssets['jiuyin-vortex'], target[0], 282, halfW, 108, {
                slices: 14,
                amp: 0,
                dir: -dir,
                alpha: vortexFade * 0.88,
                reveal: 1,
                travelOffset: halfW - 10,
                rigidFrom: 1,
                featherRight: 0.22,
            });
        }

        // Ground fissures radiating beneath target
        const spanHalf = 65 + ease(vortexP) * 115;
        const fissure = [];
        for (let i = 0; i <= 18; i++) {
            const u = i / 18;
            fissure.push([mix(target[0] - spanHalf, target[0] + spanHalf, u), 328 + (seed(i * 7 + 9) - 0.5) * 6]);
        }
        ctx.save();
        brushPoly(ctx, fissure, 4.2, INK_RGB, vortexFade * 0.58);
        if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
        brushPoly(ctx, fissure, 1.8, VIOLET_RGB, vortexFade * 0.65);
        ctx.restore();

        // 3 staggered diagonal claw-rain waves spread distinctly across upper sky onto target
        const waves = [
            [600, -76, -92, 0.44],
            [710, -4, -108, 0.58],
            [820, 64, -78, 0.72],
        ];
        for (let k = 0; k < waves.length; k++) {
            const [startT, xOff, yStart, ang] = waves[k];
            const age = local - startT;
            if (age < 0 || age > 480) continue;
            const qp = clamp(age / 270);
            const wa = smooth(age / 55) * (1 - smooth((age - 280) / 200));
            const sx = target[0] + dir * (xOff - 76);
            const sy = target[1] + yStart - 44;
            const cx = mix(sx, target[0] + dir * xOff * 0.58, ease(qp));
            const cy = mix(sy, target[1] - 12 + (k === 1 ? 10 : k === 2 ? 22 : -14), ease(qp));
            drawClawBackdropGlow(ctx, cx, cy, 54, 38, wa * 0.42);
            if (webEnhanced && hasImg('claw-rend')) {
                drawStripSlicedImage(ctx, jiuyinAssets['claw-rend'], cx, cy, 144 + qp * 28, 92, {
                    slices: 16,
                    amp: 4.5,
                    freq: 6.4,
                    phase: local * 0.016 + k * 1.9,
                    dir,
                    angle: ang,
                    alpha: wa * 0.74,
                    reveal: 0.55 + qp * 0.45,
                    travelOffset: 72 + qp * 24,
                });
            } else {
                drawInkClawArc(ctx, cx, cy, 46 + qp * 20, dir === 1 ? ang : Math.PI - ang, 1.9, 18, wa * 0.88, webEnhanced);
            }
            drawCurvedQiRibbon(ctx, sx, sy, cx + dir * 18, cy + 10, local + k * 55, wa * 0.54, 3.2);
        }
    }

    if (move.style === 'claw_shatter' && local >= 550 && local <= 1420) {
        // 摧坚神爪: 4 separate claws converging symmetrically around target from 4 distinct directions!
        // Offset endpoints keep every skeletal hand crisply readable rather than piling on one pixel.
        const claws = [
            { kind: 'horiz', start: 550, dur: 660, dirSign: dir, angle: 0.52, aimX: -32, aimY: -32, w: 238, h: 110, from: -135, to: -10 },
            { kind: 'sky', start: 640, dur: 640, aimX: 8, endY: target[1] - 4, w: 152, h: 198 },
            { kind: 'horiz', start: 730, dur: 620, dirSign: -dir, angle: 0.14, aimX: 38, aimY: -8, w: 234, h: 108, from: -135, to: -12 },
            { kind: 'horiz', start: 820, dur: 600, dirSign: dir, angle: -0.44, aimX: -28, aimY: 40, w: 228, h: 105, from: -130, to: -10 },
        ];

        for (let k = 0; k < claws.length; k++) {
            const c = claws[k];
            const age = local - c.start;
            if (age < 0 || age > c.dur) continue;
            const travelP = clamp(age / 290);
            const alpha = smooth(age / 55) * (1 - smooth((age - c.dur * 0.60) / (c.dur * 0.40)));

            if (c.kind === 'sky') {
                const cx = target[0] + dir * c.aimX;
                const bottomY = mix(42, c.endY, ease(travelP));
                drawClawBackdropGlow(ctx, cx, bottomY - 58, 66, 68, alpha * 0.58);
                if (webEnhanced && hasImg('jiuyin-sky-claw')) {
                    drawVerticalStripImage(ctx, jiuyinAssets['jiuyin-sky-claw'], cx, bottomY, c.w, c.h, {
                        slices: 20,
                        ampX: 6.5,
                        freq: 7.4,
                        phase: local * 0.017 + 1.1,
                        alpha: alpha * 0.96,
                        reveal: 1,
                        rigidFromY: 0.46,
                        clipTopY: 14,
                    });
                } else {
                    drawProceduralSkyClaw(ctx, cx, 30, bottomY, local, alpha, webEnhanced, 0.68);
                }
            } else {
                const ox = target[0] + dir * c.aimX;
                const oy = target[1] + c.aimY;
                const offset = mix(c.from, c.to, ease(travelP));
                const cosA = Math.cos(c.angle);
                const sinA = Math.sin(c.angle);
                const headX = ox + c.dirSign * cosA * offset;
                const headY = oy + sinA * offset;
                const tailX = ox + c.dirSign * cosA * (offset - c.w * 0.68);
                const tailY = oy + sinA * (offset - c.w * 0.68);

                drawClawBackdropGlow(ctx, headX - c.dirSign * cosA * 18, headY - sinA * 18, 64, 44, alpha * 0.56);
                drawCurvedQiRibbon(ctx, tailX, tailY, headX, headY, local + k * 70, alpha * 0.64, 3.8);

                if (webEnhanced && hasImg('jiuyin-claw')) {
                    drawStripSlicedImage(ctx, jiuyinAssets['jiuyin-claw'], ox, oy, c.w, c.h, {
                        slices: 22,
                        amp: 7.5,
                        freq: 7.2,
                        phase: local * 0.016 + k * 1.7,
                        dir: c.dirSign,
                        angle: c.angle,
                        alpha: alpha * 0.96,
                        reveal: 0.48 + travelP * 0.52,
                        travelOffset: offset,
                        rigidFrom: 0.60,
                    });
                } else {
                    drawProceduralInkClaw(ctx, tailX, tailY, headX, headY, local + k * 40, alpha, webEnhanced, 0.85);
                }
            }
        }
    }

    if (move.style === 'domain_jiuyin' && local >= 440 && local <= 1460) {
        // 绝技·九阴噬魂: sky portal above target -> colossal vertical bone claw plunging straight down -> symmetrical twin vortex eruptions!
        const portalAlpha = smooth((local - 440) / 170) * (1 - smooth((local - 1090) / 230));
        const portalScale = 0.42 + 0.58 * ease(clamp((local - 440) / 260));
        const portalRx = 148 * portalScale;
        const portalRy = portalRx * 0.34;
        const portalY = 54;

        // Rotating perspective-flattened Yin-Yang sky portal above target
        if (local <= 1320) {
            drawSkyPortal(ctx, target[0], portalY, portalRx, portalRy, local * 0.0022, portalAlpha, webEnhanced);
        }

        // Colossal sky-descending skeletal claw emerging out of the portal
        if (local >= 560 && local <= 1460) {
            const dropP = clamp((local - 560) / 390);
            const crush = ease(clamp((local - 950) / 180)) * 12;
            const clawFade = smooth((local - 560) / 65) * (1 - smooth((local - 1100) / 360));
            const clawW = 255;
            const clawH = 330;
            const bottomY = mix(60, 344, ease(dropP)) + crush;

            drawClawBackdropGlow(ctx, target[0], Math.max(90, bottomY - 96), 126, 114, clawFade * 0.66);

            if (webEnhanced && hasImg('jiuyin-sky-claw')) {
                drawVerticalStripImage(ctx, jiuyinAssets['jiuyin-sky-claw'], target[0], bottomY, clawW, clawH, {
                    slices: 26,
                    ampX: 9,
                    freq: 7.2,
                    phase: local * 0.014,
                    alpha: clawFade * 0.98,
                    reveal: 1,
                    rigidFromY: 0.46,
                    clipTopY: 46,
                });
            } else {
                drawProceduralSkyClaw(ctx, target[0], 46, bottomY, local, clawFade, webEnhanced, 1.18);
            }

            // Organic short curved qi wisps crackling near the portal rim & wrist (no rigid vertical wires)
            if (dropP > 0.14) {
                for (let s = -1; s <= 1; s += 2) {
                    const pts = [];
                    const yTop = 58;
                    const yBot = Math.min(250, bottomY - 92);
                    for (let i = 0; i <= 10; i++) {
                        const u = i / 10;
                        const arc = s * (64 + Math.sin(u * Math.PI) * 28 - u * 18);
                        const jag = Math.sin(u * 11 - local * 0.018 + s) * 9 * Math.sin(u * Math.PI);
                        pts.push([target[0] + arc + jag, mix(yTop, yBot, u)]);
                    }
                    ctx.save();
                    brushPoly(ctx, pts, 3.6, VIOLET_RGB, clawFade * 0.44);
                    if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
                    brushPoly(ctx, pts, 1.5, LAVENDER_RGB, clawFade * 0.54);
                    ctx.restore();
                }
            }
        }

        // Symmetrical twin mirrored ground vortex eruptions radiating outward from target impact point (870-1400ms)
        if (local >= 870 && local <= 1400) {
            const vP = clamp((local - 870) / 280);
            const vFade = smooth((local - 870) / 70) * (1 - smooth((local - 1120) / 280));
            const halfW = 92 + ease(vP) * 145;

            if (webEnhanced && hasImg('jiuyin-vortex')) {
                drawStripSlicedImage(ctx, jiuyinAssets['jiuyin-vortex'], target[0], 280, halfW, 118, {
                    slices: 16,
                    amp: 0,
                    dir,
                    alpha: vFade * 0.92,
                    reveal: 1,
                    travelOffset: halfW - 12,
                    rigidFrom: 1,
                    featherRight: 0.22,
                });
                drawStripSlicedImage(ctx, jiuyinAssets['jiuyin-vortex'], target[0], 280, halfW, 118, {
                    slices: 16,
                    amp: 0,
                    dir: -dir,
                    alpha: vFade * 0.92,
                    reveal: 1,
                    travelOffset: halfW - 12,
                    rigidFrom: 1,
                    featherRight: 0.22,
                });
            }

            // Symmetrical procedural fissures & ground shock ellipse
            const fSpan = 55 + ease(vP) * 175;
            const fissure = [];
            for (let i = 0; i <= 22; i++) {
                const u = i / 22;
                fissure.push([mix(target[0] - fSpan, target[0] + fSpan, u), 328 + (seed(i * 11 + 3) - 0.5) * 6]);
            }
            ctx.save();
            brushPoly(ctx, fissure, 5.4, INK_RGB, vFade * 0.68);
            if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
            brushPoly(ctx, fissure, 2.2, VIOLET_RGB, vFade * 0.72);
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = vFade * 0.52;
            ctx.strokeStyle = jiuyinArt.glowBright;
            ctx.lineWidth = 1.9;
            ctx.beginPath();
            ctx.ellipse(target[0], 328, 42 + ease(vP) * 124, 6 + ease(vP) * 9, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    // 4. Hit-Confirmed Impact Burst (STRICTLY omitted on dodge!)
    if (hit && impactAge >= 0 && impactAge < 640) {
        const p = impactAge / 640;
        const ringAlpha = (1 - p) * 0.92 * fade;
        ctx.save();

        if (move.ultimate) {
            // 5 vertical/crushing sky-claw rend marks slamming straight down across target
            const markSpan = 104;
            for (let k = 0; k < 5; k++) {
                const offX = (k - 2) * 14;
                const sLen = markSpan * (0.55 + 0.45 * ease(Math.min(1, p * 2.4)));
                const topMarkY = target[1] - sLen * 0.58;
                const botMarkY = target[1] + sLen * 0.46;
                const curve = (k - 2) * 3.5;
                const pts = [[target[0] + offX, topMarkY], [target[0] + offX + curve, target[1]], [target[0] + offX - curve * 0.5, botMarkY]];
                brushPoly(ctx, pts, 5.8 * (1 - p * 0.35), VIOLET_RGB, ringAlpha * 0.78);
                brushPoly(ctx, pts, 2.4 * (1 - p * 0.35), BONE_RGB, ringAlpha * 0.96);
            }
        } else {
            const markCount = move.signature ? 4 : 3;
            const markSpan = move.signature ? 52 : 44;
            for (let k = 0; k < markCount; k++) {
                const offY = (k - (markCount - 1) / 2) * 11;
                const slope = dir * (0.42 + (k % 2 ? -0.18 : 0.10));
                const sLen = markSpan * (0.6 + 0.4 * ease(Math.min(1, p * 2.2)));
                const sx = target[0] - dir * sLen * 0.55;
                const sy = target[1] + offY - sLen * 0.25 * slope;
                const ex = target[0] + dir * sLen * 0.55;
                const ey = target[1] + offY + sLen * 0.25 * slope;
                const pts = [[sx, sy], [(sx + ex) * 0.5, (sy + ey) * 0.5 - 4], [ex, ey]];
                brushPoly(ctx, pts, 5.2 * (1 - p * 0.4), VIOLET_RGB, ringAlpha * 0.75);
                brushPoly(ctx, pts, 2.2 * (1 - p * 0.4), BONE_RGB, ringAlpha * 0.95);
            }
        }

        const dropCount = move.ultimate ? 28 : move.signature ? 18 : 11;
        for (let i = 0; i < dropCount; i++) {
            const ang = i * 2.39996 + (event.action || 0);
            const speed = (36 + seed(i * 13) * (move.ultimate ? 142 : 84)) * ease(p * 1.25);
            const dx = target[0] + Math.cos(ang) * speed;
            const dy = target[1] + Math.sin(ang) * speed * (move.ultimate ? 0.65 : 0.78) + p * p * 28;
            const r = (1.8 + seed(i * 23) * 3.4) * (1 - p * 0.55);
            ctx.globalAlpha = ringAlpha * 0.88;
            ctx.fillStyle = i % 3 === 0 ? jiuyinArt.glowBright : i % 2 === 0 ? jiuyinArt.glow : jiuyinArt.ink;
            ctx.beginPath();
            ctx.ellipse(dx, dy, r * 1.7, r * 0.9, ang, 0, Math.PI * 2);
            ctx.fill();
        }

        if (webEnhanced) ctx.globalCompositeOperation = 'lighter';
        const rings = move.ultimate ? 3 : 2;
        for (let rIdx = 0; rIdx < rings; rIdx++) {
            const rad = 14 + p * (62 + rIdx * 30);
            ctx.globalAlpha = ringAlpha * (0.48 - rIdx * 0.12);
            ctx.strokeStyle = rIdx % 2 === 0 ? jiuyinArt.glow : jiuyinArt.glowBright;
            ctx.lineWidth = (move.ultimate ? 2.2 : 1.3) * (1 - p);
            ctx.beginPath();
            if (move.ultimate) {
                ctx.ellipse(target[0], target[1] + 22, rad * 1.15, rad * 0.42, 0, 0, Math.PI * 2);
            } else {
                ctx.ellipse(target[0], target[1], rad * 0.75, rad, 0.16 * dir, 0, Math.PI * 2);
            }
            ctx.stroke();
        }
        ctx.restore();

        if (move.ultimate && SHOW_ULTIMATE_SEALS) {
            drawJiuyinSeal(ctx, target[0] + dir * 56, target[1] - 24, '九阴', jiuyinArt.sealColor, p);
        }
    }
}
