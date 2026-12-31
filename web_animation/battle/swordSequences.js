import { sample as sampleCurve } from './threeSchools/math.js';
import { ease } from './choreography.js';
import { twoBone, sampleMotion } from './sampleMotion.js';
const guard = [0, 0, 0, 78, 0, .4, 2.6, 58, -.55];
const end = [1740, 0, 0, 78, 0, .4, 2.6, 58, -.55];
const scores = {
    // Carry the elbow into the thrust. Let the point lead the return while
    // the hips settle; avoid snapping straight from full extension to guard.
    '白云出岫': [
        guard, [300,.12,0,75,-6,.73,2.81,51,-.34],
        [529,.42,-6,77,2,.44,2.94,60,-.90],
        [705,.7,0,75,6,1.02,3.02,49,-.33],
        [827,.86,0,72,12,.48,3.18,58,-.15],
        [950,1,0,73,22,.19,3.18,75,-.03],
        [1042,1.012,0,74,19,.16,3.21,74,-.12],
        [1228,.95,0,76,6,.49,2.85,57,-.31],
        [1454,.46,-29,80,-5,.16,2.83,55,-.68], end,
    ],
    '白虹贯日': [
        guard, [310,.10,0,73,-4,.86,2.77,51,-.22],
        [510,.38,0,69,-7,1.15,2.61,48,-.05],
        [702,.59,0,68,0,.68,2.94,47,-.16],
        [812,.77,-5,74,8,.31,3.04,56,-.15],
        [950,1,0,76,22,.03,3.18,75,-.03],
        [1035,1.016,0,74,21,.09,3.21,76,.01],
        [1230,.91,0,73,4,.56,2.76,52,-.45],
        [1450,.44,-33,78,-7,-.12,2.92,56,-.78], end,
    ],
    '有凤来仪': [
        guard, [330, .08, 0, 73, -8, -1.7, 2.7, 55, -2.1],
        [560, .32, -65, 76, -10, -.7, 2.9, 64, -.4],
        [730, .65, -100, 79, 14, -.45, 3.6, 67, -.15],
        [950, 1, -55, 74, 20, .5, 3.2, 76, .59],
        [1080, 1, 0, 58, 18, .7, 2.6, 69, .6],
        [1200, 1, 0, 76, 4, .4, 2.7, 58, -.2],
        [1450, .48, -42, 80, -9, -.6, 3.4, 60, -1.1], end,
    ],
    '天绅倒悬': [
        guard, [400, .32, 0, 73, -10, .8, 2.8, 55, .55],
        [680, .7, 0, 45, -16, 1.15, 3.5, 62, .5],
        [820, .83, 0, 49, -4, .94, 3.3, 65, -.2],
        [950, 1, 0, 53, 13, .65, 3.6, 77, -.58],
        [1080, 1, -22, 83, 12, -.9, 2.6, 75, -1.03],
        [1200, .96, 0, 80, 3, -.5, 2.7, 61, -.7],
        [1460, .4, -37, 80, -8, -.5, 3, 59, -.8], end,
    ],
    '无边落木': [
        guard, [335, .32, 0, 76, -7, -1.14, 2.77, 56, -1.84],
        [550, .67, 0, 76, 14, -.28, 3.24, 76, -.34],
        [642, .71, 0, 74, 7, .12, 3.02, 55, -.46],
        [735, .81, -3, 75, 16, .04, 3.32, 76, .015],
        [833, .85, 0, 71, 9, .52, 3.07, 57, -.38],
        [950, 1, 0, 68, 22, .47, 3.5, 78, .28],
        [1035, 1.01, 0, 68, 21, .58, 3.45, 76, .45],
        [1230, .92, 0, 76, 2, .14, 2.86, 59, -.44],
        [1460, .42, -40, 81, -9, -.54, 3.1, 60, -.9], end,
    ],
    '行云流水': [
        guard, [310, .24, 0, 73, -7, .85, 2.82, 53, -.11],
        [512, .56, 0, 72, 12, -.12, 3.14, 73, -.65],
        [640, .68, -4, 76, 7, -.82, 2.86, 57, -1.43],
        [764, .8, -3, 74, 17, .12, 3.26, 75, .22],
        [850, .88, 0, 71, 12, .47, 3.04, 59, .04],
        [950, 1, 0, 72, 22, .21, 3.48, 78, -.08],
        [1060, 1.015, 0, 75, 20, -.17, 3.36, 74, -.52],
        [1220, .93, 0, 77, 4, -.51, 2.87, 60, -1.24],
        [1460, .42, -33, 80, -7, .05, 2.75, 55, -.86], end,
    ],
    '金雁横空': [
        guard, [360, .12, 0, 65, -12, 2.5, 3.7, 63, -2.8],
        [590, .43, -64, 76, -8, 2.9, 3.8, 72, -2.9],
        [790, .7, -81, 81, 14, .9, 3, 77, -.15],
        [950, 1, -47, 76, 22, .9, 3.2, 78, 0],
        [1070, 1.04, -15, 76, 12, 1.05, 2.5, 70, 1.1],
        [1200, 1, 0, 70, 0, .6, 2.6, 55, -.3],
        [1460, .43, -38, 80, -9, -.5, 3.2, 61, -.9], end,
    ],
    '回风斩': [
        // Recoil above the hand. Never drive the tip under the floor, cross
        // its normal, or carry a full extra turn into the guard blend.
        guard, [328, .23, 0, 76, -9, -.91, 3.1, 56, -2.19],
        [498, .53, -3, 77, 7, -.65, 2.93, 69, -1.42],
        [620, .72, 0, 76, 17, -.06, 3.29, 77, -.17],
        [688, .76, 0, 74, 14, .02, 3.16, 64, -.36],
        [784, .83, 0, 76, 4, -.79, 2.83, 57, -1.6],
        [869, .91, 0, 76, 12, -.53, 3.07, 66, -1.24],
        [950, 1, 0, 76, 22, 6.4 - 2 * Math.PI, 3.2, 78, 6.48 - 2 * Math.PI],
        [1060, 1.015, 0, 72, 18, .57, 2.94, 74, .59],
        [1240, .91, 0, 77, 1, .35, 2.62, 58, -.38],
        [1460, .42, -40, 80, -9, -.38, 3.17, 60, -.89], end,
    ],
    '青山隐隐': [
        guard, [400, 0, 0, 77, -10, 1.77, 2.3, 45, -2.25],
        [685, .04, 0, 75, -9, 1.58, 2.4, 46, -2.4],
        [788, .2, -10, 77, -3, 1.29, 2.8, 51, -1.72],
        [950, 1, 0, 77, 21, .12, 3.3, 78, -.03],
        [1040, 1.025, 0, 76, 19, .24, 3.21, 74, .08],
        [1210, .93, 0, 78, -2, .6, 2.6, 57, -.5],
        [1460, .42, -40, 80, -9, -.55, 3.2, 60, -.9], end,
    ],
};
function sequenceKeys(event) {
    const id = event?.martialArtId;
    if (id === 'sword_huashan' || (id === 'sword_falling_plum' && event.move === '回风斩') ||
        (id === 'blade_chengyun' && event.move === '行云流水'))
        return scores[event.move || ''];
}
// Keep straight thrusts and the sabre on their original ink brush.
export function swordSequenceFor(event) {
    if (event?.martialArtId === 'blade_chengyun' || event?.move === '白云出岫' || event?.move === '白虹贯日')
        return undefined;
    return sequenceKeys(event);
}
export function swordSequence(event, t, travel, missed = false) {
    const keys = sequenceKeys(event);
    if (!keys)
        return undefined;
    const [progress, lift, height, tilt, frontAngle, rearAngle, extension, angle] = sampleCurve(keys, t);
    const hip = [0, -height], neck = [tilt, -height - Math.sqrt(52 * 52 - tilt * tilt)];
    const shoulders = [[neck[0] - 10, neck[1] + 6], [neck[0] + 10, neck[1] + 6]];
    const target = (root, a, r) => [root[0] + Math.cos(a) * r, root[1] + Math.sin(a) * r];
    const [elbow, hand] = twoBone(shoulders[1], target(shoulders[1], frontAngle, extension), 40, 1);
    const [backElbow, backHand] = twoBone(shoulders[0], target(shoulders[0], rearAngle, 64), 40, -1);
    const base = sampleMotion('sword', t, travel, missed);
    const stance = ease((t - 330) / 170) * (1 - ease((t - 1230) / 160));
    const airborne = ease(-lift / 35);
    const feet = base.pose.points;
    const footTarget = (index, groundX, airX, airY) => [
        feet[index][0] * (1 - stance) + (groundX * (1 - airborne) + airX * airborne) * stance,
        feet[index][1] * (1 - stance) + airY * airborne * stance,
    ];
    const [backKnee, backFoot] = twoBone(hip, footTarget(8, -55, -63, -35), 48, -1);
    const [knee, foot] = twoBone(hip, footTarget(10, 43, 55, -39), 48, -1);
    const correction = Math.sin(angle) > 0 ? Math.asin(Math.sin(angle)) - Math.asin(Math.min(Math.sin(angle), Math.max(0, (-hand[1] - lift - 5) / 99))) : 0;
    const sword = angle + (Math.cos(angle) < 0 ? correction : -correction);
    const pose = { points: [[neck[0], neck[1] - 21], neck, hip, backElbow, backHand, elbow, hand, backKnee, backFoot, knee, foot], shoulders, sword, lean: 0 };
    return { pose, x: Math.max(0, travel - 20) * progress, lift, opacity: 1, blink: 0 };
}
