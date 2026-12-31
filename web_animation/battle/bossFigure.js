// The body stays attached to the combat rig, even in a fall, roll or afterimage.
// All geometry is in the fighter's local (right-facing) space.
const ink = '#141d20', midnight = '#0b171a', steel = '#34484a', gold = '#c19851';
const bone = '#fff1c4', red = '#a72c20', jade = '#217365';

function wash(ctx, color, start, ...segments) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...start);
    for (const s of segments) {
        if (s.length === 2) ctx.lineTo(...s);
        else if (s.length === 4) ctx.quadraticCurveTo(...s);
        else ctx.bezierCurveTo(...s);
    }
    ctx.fill();
}

function stroke(ctx, color, w, start, ...segments) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(...start);
    for (const s of segments) {
        if (s.length === 2) ctx.lineTo(...s);
        else ctx.quadraticCurveTo(...s);
    }
    ctx.stroke();
}

function ribbon(ctx, color, x, y, length, height, wave, width) {
    const m = x - length * .48, tip = x - length, t = y + height;
    wash(ctx, color, [x, y], [m, y + wave, m, t - wave, tip, t],
        [m - 5, t - wave + width, m, y + wave + width, x, y + width]);
}

function guardian(ctx, wave) {
    ribbon(ctx, red, -8, -17, 63, -5, wave - 8, 5);
    ribbon(ctx, '#76251d', -10, -17, 42, -14, wave + 6, 3);
    wash(ctx, ink, [-9, -9], [-26, -22, -8, -33, -2, -22], [0, -16], [-5, -10]);
    stroke(ctx, gold, 2.7, [-16, -15], [-5, -19]);
    wash(ctx, midnight, [-18, 12], [-20, -17, -2, -21, 14, -11], [16, -4],
        [13, -5], [17, 3], [14, 4], [12, 12], [5, 15], [0, 21], [-11, 17], [-11, 7],
        [-18, 15, -24, 16], [-18, 9, -17, 4], [-23, 10, -30, 9], [-21, 3, -18, -6]);
    wash(ctx, steel, [-14, -6], [-6, -20, 11, -11], [0, -12, -14, -6]);
    wash(ctx, gold, [0, -5], [13, -8], [9, -2], [6, 8], [5, -1]);
    wash(ctx, bone, [4, -2], [13, -5], [11, -1]);
    stroke(ctx, gold, 1.2, [14, 5], [9, 9], [2, 6]);
    wash(ctx, ink, [-5, -13], [5, -14, 3, 8, 0, 13], [1, -4, -9, -8]);
}

function dragonHelm(ctx, wave) {
    // Asymmetrical tines: keep the fork readable against both the sky and the mane.
    for (const far of [true, false]) {
        ctx.save();
        if (far) { ctx.translate(10, -4); ctx.rotate(.36); ctx.scale(.85, .85); }
        wash(ctx, far ? '#74552f' : '#ad7935', [4, -6], [-7, -19, -24, -19, -23, -42],
            [-19, -29, -14, -27], [-15, -37, -11, -44], [-13, -24, -5, -22],
            [-2, -27, -4, -34], [3, -30, 0, -21], [8, -15], [8, -9]);
        stroke(ctx, far ? gold : bone, 1.35, [-20, -33], [-17, -25, -8, -21], [4, -13]);
        ctx.restore();
    }
    ribbon(ctx, midnight, -5, -13, 52, 10, wave - 12, 17);
    ribbon(ctx, steel, -12, -6, 48, 18, wave + 8, 7);
    wash(ctx, midnight, [-23, -12], [-12, -9, -9, -19], [2, -14], [16, -16], [12, -12],
        [20, -14], [16, -6], [22, -1], [28, -3], [31, 3], [28, 8], [15, 7],
        [22, 13], [27, 10], [23, 17], [13, 16], [10, 25], [6, 19], [-7, 23],
        [-3, 16], [-29, 27], [-22, 12], [-38, 15], [-21, 2], [-33, -1], [-15, -4]);
    wash(ctx, steel, [-31, -13], [-9, -14, 6, -5], [-7, 4], [-27, 9], [-14, 0]);
    wash(ctx, gold, [-16, -13], [1, -12, 9, -7], [18, -13], [14, -5], [4, -3], [-6, -8]);
    wash(ctx, '#86ffcf', [-3, -5], [13, -3], [6, 1], [3, 1]);
    wash(ctx, bone, [12, 6], [18, 7], [17, 13]);
    wash(ctx, bone, [23, 7], [26, 7], [24, 11]);
    stroke(ctx, gold, 1.5, [-13, 8], [4, 4], [8, 10], [7, 15]);
    stroke(ctx, gold, 1.4, [16, -6], [21, 0], [28, -2], [29, 2]);
    stroke(ctx, gold, 1.3, [23, 3], [17, 6, 23, 17], [28 + wave, 26, 17, 32]);
    stroke(ctx, '#638176', 1.2, [-6, 6], [-22, 8, -33, 23 + wave]);
}

function blade(ctx, chief) {
    const r = chief ? 9 : 4.5;
    stroke(ctx, midnight, 5.5, [-21, 0], [9, 0]);
    stroke(ctx, gold, 6, [-20, 0], [-19, 0]);
    wash(ctx, ink, [8, -r], [77, -r], [99, 0], [80, r], [8, r]);
    wash(ctx, chief ? '#425b59' : '#8a9695', [10, 0], [12, -r + 1], [76, -r + 1], [97, 0]);
    wash(ctx, '#e8ede2', [9, r - 2], [76, r - 3], [99, 0], [79, r + .4], [9, r + .4]);
    stroke(ctx, chief ? gold : '#ffedc5', 1.25, [14, 0], [85, 0]);
    wash(ctx, gold, [9, -r - 7], [18, -8], [12, 0], [18, 8], [9, r + 7], [6, 0]);
    if (chief) {
        wash(ctx, jade, [9, 0], [13, -4], [28, 0], [13, 4]);
        stroke(ctx, bone, 2, [13, 0], [16, 0]);
    }
}

function arm(ctx, shoulder, elbow, hand, chief, far) {
    const r = chief ? 11 : 8;
    const color = far ? '#344143' : midnight;
    stroke(ctx, color, r * 2, shoulder, elbow);
    stroke(ctx, color, r * 1.55, elbow, hand);
    ctx.save();
    ctx.translate(...elbow);
    ctx.rotate(Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]));
    const length = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]);
    wash(ctx, far ? ink : steel, [-6, -r], [length - 4, -6], [length - 7, 5], [-2, r]);
    for (const u of [.28, .72]) {
        const at = u * length;
        stroke(ctx, far ? '#857554' : gold, 1.6, [at - 1, -7], [at + 3, -2, at, 6]);
    }
    ctx.restore();
    stroke(ctx, color, 11, hand, [hand[0] + 1, hand[1]]);
}

function robe(ctx, neck, hip, wave, gust, chief) {
    // Local y follows the spine, so the skirt does not hang below a fallen body.
    ctx.save();
    ctx.translate(...neck);
    ctx.rotate(Math.atan2(neck[0] - hip[0], hip[1] - neck[1]));
    const h = Math.hypot(hip[0] - neck[0], hip[1] - neck[1]);
    const r = chief ? 25 : 18, fold = -r - 9 - gust * .5;
    wash(ctx, ink, [-r, -2], [-r, h + 12, fold - 17, h + 38 + wave],
        [fold, h + 36], [-7, h + 27], [2, h + 6], [17, h + 27], [r + 12, h + 26],
        [12, h + 6, r, 4], [9, -8], [-r, -2]);
    wash(ctx, steel, [-7, 8], [r, 0], [13, h - 7], [1, h], [-16, h - 8]);
    for (let i = 0; i < 3; i++) {
        const y = h * (.22 + .17 * i);
        stroke(ctx, '#998056', 1.4, [-r * .48, y], [5, y + 9], [r * .8 - i, y]);
    }
    stroke(ctx, '#695337', 8, [-16, h - 5], [16, h - 7]);
    stroke(ctx, gold, 2, [-17, h - 8], [16, h - 10]);
    stroke(ctx, gold, 1.4, [0, h - 1], [-8, h + 25, fold - 8, h + 34 + wave]);
    wash(ctx, chief ? jade : red, [0, h - 13], [11, h - 7], [3, h], [-6, h - 5]);
    stroke(ctx, bone, 2, [3, h - 8], [5, h - 7]);
    ctx.restore();
}

function drawChief(chief, ctx, x, side, pose, time, weapon, alpha = 1, lift = 0, sheathed = false, art, history) {
    const [head, neck, hip, rearElbow, rearHand, elbow, hand, knee, foot, leadKnee, leadFoot] = pose.points;
    const [back, front] = pose.shoulders ?? [neck, neck];
    const dir = (side === 'a' ? 1 : -1) * (pose.facing || 1);
    const wave = Math.sin(time / 285) * 4;
    const gust = Math.min(42, Math.max(-14, (x - (history?.[0]?.x ?? x)) * dir * .42));
    const cloth = chief ? '#163b39' : '#85281f';
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.translate(x, 324 + lift);
    ctx.scale(dir, 1);
    ctx.rotate(pose.lean || 0);
    if (pose.roll) {
        ctx.translate(...hip);
        ctx.rotate(pose.roll);
        ctx.translate(-hip[0], -hip[1]);
    }

    // The cloak is pinned at the collar. A delayed sample only affects its hem.
    ctx.save();
    ctx.translate(...neck);
    ctx.rotate(Math.atan2(head[0] - neck[0], neck[1] - head[1]) * .76);
    const end = (chief ? -94 : -73) - gust, drop = (chief ? 101 : 69) - gust * .86;
    wash(ctx, chief ? midnight : cloth, [7, 0], [-39, -22, -38, drop - 20, end, drop + wave],
        [end + 28, drop - 5], [end + 15, drop + 6], [-28, drop, -12, 53, 1, 26]);
    ribbon(ctx, chief ? steel : '#b9432b', -9, 0, -end + 4, drop * .65, 6 + wave, 10);
    ribbon(ctx, gold, -17, 6, -end - 9, drop * .64, 7 + wave, 1.6);
    ribbon(ctx, cloth, -15, 6, -end - 3, drop * .43, wave - 10, 5);
    ctx.restore();

    for (const [joint, ankle, color] of [[knee, foot, steel], [leadKnee, leadFoot, ink]]) {
        stroke(ctx, color, chief ? 21 : 16, hip, joint);
        stroke(ctx, color, chief ? 15 : 12, joint, [ankle[0], ankle[1] - 5]);
        stroke(ctx, midnight, 9, [ankle[0] - 3, ankle[1] - 4], [ankle[0] + 10, ankle[1] - 3]);
        stroke(ctx, gold, 2, [joint[0] - 6, joint[1]], [joint[0] + 5, joint[1] + 3]);
    }
    arm(ctx, back, rearElbow, rearHand, chief, true);
    robe(ctx, neck, hip, wave, gust, chief);
    stroke(ctx, ink, 17, head, neck);
    ctx.save();
    ctx.translate(...head);
    ctx.rotate(Math.atan2(head[0] - neck[0], neck[1] - head[1]));
    if (chief) dragonHelm(ctx, wave);
    else guardian(ctx, wave);
    ctx.restore();

    arm(ctx, front, elbow, hand, chief, false);
    ctx.save();
    ctx.translate(...front);
    ctx.rotate(pose.lean || 0);
    const r = chief ? 27 : 18;
    wash(ctx, chief ? steel : cloth, [-r, -10], [0, -4, 12, -9], [r, 6],
        [12, 8], [17, 14], [-15, 16], [-r - 4, 4], [-14, 5]);
    stroke(ctx, gold, 1.9, [-r, -9], [-3, 2, 11, -8], [r, 5]);
    stroke(ctx, chief ? '#bdaa7e' : '#d47249', 1.6, [-17, 4], [-3, 12, 12, 4]);
    ctx.restore();
    if (weapon !== 'unarmed' && !sheathed) {
        ctx.save();
        ctx.translate(...hand);
        ctx.rotate(pose.sword);
        blade(ctx, chief);
        stroke(ctx, midnight, 11, [0, -2], [0, 3]);
        stroke(ctx, '#736342', 1.6, [-3, -3], [3, -2]);
        ctx.restore();
    }
    ctx.restore();
}

const guardianFigure = drawChief.bind(null, false);
const sovereignFigure = drawChief.bind(null, true);
export function bossFigure(key) {
    if (key === 'dragon_chief_phase1') return guardianFigure;
    if (key === 'dragon_chief_phase2') return sovereignFigure;
}

// Keep the hand, sword and feet on the same targets at both ends of a move.
export function bossGuard(key, time, reducedMotion) {
    const chief = key === 'dragon_chief_phase2';
    const breath = reducedMotion ? 0 : Math.sin(time / 530) * 1.7;
    const h = (chief ? -158 : -150) + breath;
    return {
        points: [[1,h],[-2,h+22],[-9,chief ? -79 : -73],[-37,h+49],[-52,h+82],
            [27,h+56],[chief ? 54 : 59,h+(chief ? 81 : 57)],[-34,-41],[-51,0],[27,-40],[chief ? 43 : 49,0]],
        lean: 0, sword: (chief ? .46 : -.036) + breath * .009,
    };
}
