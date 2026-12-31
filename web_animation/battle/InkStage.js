import { spearReady } from './threeSchools/gear.js';
import { impactShot, applyShot, vignette } from './impactShot.js';
import { pursuitFor } from './pursuit.js';
import { dryStroke } from './dryBrush.js';
export { setBossDragonUrl } from './bossVisuals.js';
import { bossFigure, bossGuard } from './bossFigure.js';
import { visualBattle, drawBossPresence, drawBossBackdrop, waitForBossAssets } from './bossVisuals.js';
import {drawArtTrigger,drawArtFootwork,drawArtAura,waitForInnerLightAssets} from './innerLightEffects.js';
import { qishangTime, qishangReplayTime, qishangEffects, qishangBody } from './qishangMotion.js';
import { serpentTime, serpentReplayTime, serpentMotion, inkWhipPath, waitForSerpentAssets } from './serpentMotion.js';
import { phoenixTime, phoenixReplayTime } from './phoenixMotion.js';
import { stateAt, statusLabels } from './replay.js';
import { techniqueFor, legacyTechniqueFor, weaponFor } from './martialVisuals.js';
import { recoveryGear, paintRecovery, followEdge } from './recovery.js';
import { sourceRecording } from './replayTiming.js';
import { drawWeapon } from './inkWeapons.js';
import { drawTechnique, drawImpact, drawPreparation, drawSampleAccent } from './inkStrikes.js';
import { contactTime, impactFor, plantedFoot } from './choreography.js';
import { sampleMove } from './sampleMotion.js';
import { moveMotion } from './moveMotion.js';
import { profileFor, themeColors } from './moveProfiles.js';
import { hasWeaponBrush, drawWeaponBrush } from './weaponBrush.js';
import { drawMoveTheme } from './moveEffects.js';
import { judgeMotion, judgeScore, drawJudgeInk } from './judgeBrush.js';
import { heartBeat, guardPose, plantKnee, drawHeartGuard, drawHeartBloom } from './heartGuard.js';
import { waitForInkSprites } from './inkSprites.js';
import { constrainRig } from './rig.js';
import { swordSequenceFor } from './swordSequences.js';
import { drawSwordSequenceEffects } from './swordEffects.js';
import { motionVariantFor, usesBladeMotion } from './motionVariants.js';
import { isNewMove, newMoveFor } from './newMartialMotion.js';
import { inkFighter } from './curvedFigure.js';
import { drawNewMartialEffects } from './newMartialEffects.js';
import { expandedMoveFor, drawExpandedEffects } from './expandedArts.js';
import { names as qinNames, qinPose, qinFX, qinTime } from './qinMotion.js';
import { holyTime, holyReplayTime, holySample } from './holyMotion.js';
import { heavyTime, heavyReplayTime, heavyHold, heavyShake } from './heavyMotion.js';
import { isMasterArt, masterMoveFor, drawMasterEffects, drawWebSceneBackdrop, drawWebBattleStains, drawWebSceneForeground, waitForMasterAssets } from './wuxiaMasterArts.js';
import { waitForXianglongAssets } from './xianglongArts.js';
import { waitForJiuyinAssets } from './jiuyinArts.js';
import { waitForYuxiaoAssets } from './yuxiaoArts.js';
import { waitForWulunAssets, getWulunAsset, drawDharmaWheel } from './wulunArts.js';
import { schoolIndex } from './threeSchools/timeline.js';
import { schoolFrame, schoolReaction, fitSchool } from './threeSchools/replay.js';
import { drawSchoolLayer, waitForSchoolAssets } from './threeSchools/paint.js';
import { arsenalIndex } from './arsenalScores.js';
import { arsenalFrame, fitArsenal, drawArsenalLayer, waitForArsenalAssets } from './arsenalArts.js';
import { fitRiver, riverFrame, drawRiverLayer, drawRiverRest, waitForRiverAssets } from './riverArts.js';
import { selectiveInk, prepareInk } from './inkAssets.js';
export async function waitForBattleAssets(battle) {
    if (selectiveInk) {
        await prepareInk(battle);
        return;
    }
    await Promise.all([waitForBossAssets(battle), waitForMasterAssets(), waitForXianglongAssets(), waitForJiuyinAssets(), waitForYuxiaoAssets(), waitForWulunAssets(), waitForRiverAssets(), waitForArsenalAssets(), waitForSchoolAssets(), waitForInnerLightAssets(), waitForSerpentAssets(), waitForInkSprites()]);
}
// Head, neck, waist, rear elbow/hand, sword elbow/hand, rear knee/foot, front knee/foot.
const poses = {
    idle: { points: [[0, -137], [0, -116], [-7, -65], [-28, -95], [-19, -71], [24, -101], [39, -89], [-24, -34], [-39, 0], [20, -34], [39, 0]], sword: -.45, lean: 0 },
    gather: { points: [[-12, -129], [-10, -108], [-4, -59], [-34, -98], [-53, -113], [14, -102], [5, -128], [-28, -29], [-49, 0], [24, -29], [50, 0]], sword: -1.85, lean: -.06 },
    dash: { points: [[20, -119], [12, -99], [-10, -59], [-34, -85], [-61, -75], [31, -83], [51, -78], [-44, -21], [-70, -1], [27, -33], [51, 0]], sword: -.2, lean: .06 },
    strike: { points: [[30, -114], [21, -94], [-11, -53], [-35, -76], [-65, -95], [49, -91], [79, -102], [-43, -26], [-75, 0], [39, -41], [58, 0]], sword: -.12, lean: 0 },
    hit: { points: [[-27, -126], [-21, -105], [1, -62], [-40, -85], [-48, -63], [4, -83], [24, -55], [-25, -29], [-39, 0], [23, -32], [43, 0]], sword: .8, lean: -.13 },
    dodge: { points: [[-37, -92], [-25, -77], [3, -45], [-46, -62], [-70, -70], [-3, -65], [24, -82], [-26, -20], [-50, 0], [35, -24], [60, 0]], sword: -.5, lean: -.12 },
    fallen: { points: [[-84, -17], [-63, -17], [-15, -14], [-54, -7], [-78, -2], [-33, -6], [-14, -2], [15, -5], [46, 0], [16, -21], [49, 0]], sword: .03, lean: 0 },
    salute: { points: [[0, -143], [0, -122], [0, -68], [-22, -106], [7, -100], [25, -103], [11, -100], [-15, -36], [-23, 0], [13, -36], [22, 0]], sword: 1.45, lean: 0 },
    slash: { points: [[22, -120], [16, -100], [-8, -57], [-35, -82], [-49, -57], [40, -74], [74, -69], [-42, -26], [-70, 0], [32, -35], [55, 0]], sword: .3, lean: .04 },
    rise: { points: [[15, -131], [10, -110], [-6, -62], [-31, -97], [-46, -72], [41, -129], [62, -153], [-39, -26], [-68, 0], [28, -38], [45, 0]], sword: -.85, lean: .05 },
    overhead: { points: [[-6, -131], [-6, -110], [-5, -60], [-18, -130], [2, -158], [15, -138], [11, -168], [-27, -29], [-43, 0], [21, -32], [45, 0]], sword: -2.4, lean: -.08 },
    low: { points: [[17, -92], [7, -74], [-16, -40], [-27, -67], [-54, -48], [39, -53], [74, -38], [-39, -18], [-66, 0], [39, -18], [73, 0]], sword: .02, lean: 0 },
    palmIdle: { points: [[-3, -137], [-2, -116], [-6, -65], [-17, -91], [5, -85], [23, -105], [39, -121], [-24, -34], [-39, 0], [20, -34], [39, 0]], sword: 0, lean: 0 },
    palm: { points: [[18, -121], [12, -102], [-8, -61], [-18, -85], [4, -92], [46, -95], [82, -100], [-33, -27], [-62, 0], [24, -35], [49, 0]], sword: 0, lean: .03 },
    kickGather: { points: [[-7, -139], [-6, -118], [-3, -66], [-32, -94], [-19, -72], [19, -96], [36, -119], [-21, -30], [-30, 0], [32, -73], [29, -43]], sword: 0, lean: -.1 },
    kick: { points: [[-26, -138], [-21, -118], [-8, -70], [-42, -92], [-56, -106], [2, -107], [19, -126], [-24, -29], [-35, 0], [50, -89], [105, -111]], sword: 0, lean: -.04 },
    lowKick: { points: [[-22, -92], [-12, -73], [-9, -39], [-31, -59], [-45, -29], [11, -65], [36, -76], [-31, -18], [-43, 0], [43, -19], [106, -12]], sword: 0, lean: 0 },
    throwGather: { points: [[-6, -136], [-5, -115], [-4, -67], [-24, -96], [-13, -76], [-18, -117], [-35, -130], [-23, -34], [-39, 0], [20, -34], [39, 0]], sword: 0, lean: -.08 },
    throw: { points: [[12, -135], [8, -114], [-2, -66], [-19, -96], [-34, -82], [37, -106], [69, -104], [-28, -32], [-43, 0], [20, -35], [40, 0]], sword: -.1, lean: .04 },
    pluckIdle: { points: [[0, -140], [0, -119], [-3, -67], [-23, -96], [-29, -89], [23, -99], [34, -88], [-20, -34], [-36, 0], [20, -34], [36, 0]], sword: 0, lean: 0 },
    pluck: { points: [[4, -133], [4, -112], [-3, -67], [-21, -96], [-42, -83], [19, -91], [58, -81], [-20, -34], [-36, 0], [20, -34], [36, 0]], sword: 0, lean: .04 },
    pickup: { points: [[35, -75], [21, -59], [-11, -41], [-27, -27], [-29, -6], [42, -32], [48, -5], [-39, -22], [-50, 0], [26, -24], [47, 0]], sword: 0, lean: 0 },
    recoil: { points: [[-34, -109], [-23, -91], [4, -55], [-40, -78], [-57, -45], [0, -68], [28, -43], [-31, -24], [-50, 0], [31, -24], [61, 0]], sword: .95, lean: -.12 },
    bound: { points: [[9, -146], [4, -126], [-6, -77], [-30, -111], [-49, -123], [29, -115], [44, -134], [-35, -67], [-51, -40], [23, -52], [9, -25]], sword: -1.1, lean: .03 },
    reverse: { points: [[-9, -127], [-6, -108], [1, -62], [17, -93], [40, -102], [-35, -99], [-62, -122], [-27, -32], [-45, 0], [30, -29], [51, 0]], sword: -2.5, lean: -.02 },
    finish: { points: [[30, -103], [20, -85], [-6, -48], [-40, -76], [-58, -93], [49, -60], [78, -26], [-39, -25], [-74, 0], [37, -25], [63, 0]], sword: .78, lean: .03 },
    fan: { points: [[0, -137], [0, -115], [-4, -65], [-34, -111], [-65, -123], [38, -107], [70, -113], [-22, -32], [-42, 0], [21, -34], [41, 0]], sword: -.15, lean: 0 },
    strum: { points: [[12, -123], [8, -105], [-3, -64], [-29, -101], [-63, -113], [39, -84], [67, -65], [-27, -30], [-44, 0], [24, -32], [46, 0]], sword: 0, lean: .04 },
    victorySheath: { points: [[0, -146], [0, -124], [-1, -70], [-16, -88], [-1, -77], [18, -99], [5, -74], [-15, -36], [-25, 0], [14, -36], [23, 0]], sword: 2.95, lean: 0 },
    victoryRaise: { points: [[0, -146], [0, -124], [-1, -70], [-22, -104], [-29, -78], [28, -147], [32, -179], [-18, -35], [-30, 0], [17, -37], [31, 0]], sword: -1.45, lean: 0 },
    victoryBow: { points: [[24, -123], [16, -105], [-3, -64], [-13, -89], [13, -82], [32, -87], [17, -81], [-17, -32], [-29, 0], [17, -34], [30, 0]], sword: 1.5, lean: .02 },
    victoryRest: { points: [[-9, -138], [-6, -117], [0, -66], [-22, -90], [-11, -61], [16, -91], [28, -54], [-16, -32], [-28, 0], [18, -32], [31, 0]], sword: 1.12, lean: 0 },
    victoryKneel: { points: [[8, -109], [4, -89], [-10, -44], [-20, -73], [-9, -43], [23, -67], [35, -30], [-27, -19], [-41, -1], [31, -36], [51, 0]], sword: 1.35, lean: .02 },
    victoryWipe: { points: [[0, -141], [0, -119], [-3, -68], [-20, -109], [10, -146], [20, -92], [33, -61], [-18, -34], [-29, 0], [15, -34], [28, 0]], sword: .95, lean: 0 },
    victoryBack: { points: [[-3, -145], [-2, -123], [0, -69], [-23, -94], [-15, -69], [-15, -94], [-24, -65], [-17, -33], [-28, 0], [16, -35], [28, 0]], sword: 1.1, lean: -.02 },
};
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const v = clamp(x); return v * v * (3 - 2 * v); };
// These blade tracks carry through contact instead of stacking a hold
// and a catch-up on the authored follow-through. Pin the tip to the recorded hit.
const cutTime = (local, contact) => local - (contact - 950) *
    smooth((local - 250) / Math.max(1, contact - 250)) * (1 - smooth((local - contact - 80) / 500));
function blend(a, b, t) {
    const f = clamp(t);
    const shoulders = a.shoulders || b.shoulders ? [0, 1].map(i => {
        const start = a.shoulders?.[i] || a.points[1], end = b.shoulders?.[i] || b.points[1];
        return [start[0] + (end[0] - start[0]) * f, start[1] + (end[1] - start[1]) * f];
    }) : undefined;
    return { points: a.points.map((p, i) => [p[0] + (b.points[i][0] - p[0]) * f, p[1] + (b.points[i][1] - p[1]) * f]),
        sword: a.sword + (b.sword - a.sword) * f, lean: a.lean + (b.lean - a.lean) * f, shoulders };
}
function stepping(pose, progress, distance, backwards = false) {
    const result = { ...pose, points: pose.points.map(p => [...p]), lean: 0 };
    const sign = backwards ? -1 : 1;
    const bob = Math.abs(Math.sin(progress * Math.PI * 3)) * 4;
    for (let i = 0; i <= 6; i++)
        result.points[i][1] -= bob;
    for (const [knee, foot, offset] of [[7, 8, 0], [9, 10, .5]]) {
        const [x, y] = plantedFoot(progress, 0, distance, offset);
        const footX = sign * x + (offset === 0 ? -20 : 20);
        result.points[foot] = [footX, y];
        const hip = result.points[2];
        const dx = footX - hip[0], dy = y - hip[1];
        const length = Math.max(1, Math.hypot(dx, dy));
        const bend = Math.sqrt(Math.max(0, 48 * 48 - length * length / 4));
        result.points[knee] = [(hip[0] + footX) / 2 + dy / length * bend, (hip[1] + y) / 2 - dx / length * bend];
    }
    return result;
}
function sequence(entries, time) {
    for (let i = 1; i < entries.length; i++)
        if (time < entries[i][0]) {
            return blend(entries[i - 1][1], entries[i][1], smooth((time - entries[i - 1][0]) / (entries[i][0] - entries[i - 1][0])));
        }
    return entries[entries.length - 1][1];
}
function stroke(ctx, points, width, color) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.moveTo(...points[0]);
    points.slice(1).forEach(p => ctx.lineTo(...p));
    ctx.stroke();
}
function motionPoses(technique, weapon, type) {
    const resting = weapon === 'zither' ? poses.pluckIdle : weapon === 'unarmed' ? poses.palmIdle : poses.idle;
    const idle = { ...resting, points: resting.points.map((p, i) => [p[0], p[1] - (i <= 6 ? 17 : 0)]) };
    let gather = poses.gather;
    let strike = poses.strike;
    switch (technique.motion) {
        case 'slash':
        case 'flurry':
            strike = poses.slash;
            break;
        case 'rise':
            gather = poses.low;
            strike = poses.rise;
            break;
        case 'cleave':
            gather = poses.overhead;
            strike = weapon === 'unarmed' ? poses.palm : poses.finish;
            break;
        case 'sweep':
            gather = poses.gather;
            strike = type === 'leg' ? poses.lowKick : poses.low;
            break;
        case 'leap':
            gather = poses.low;
            strike = poses.slash;
            break;
        case 'draw':
            gather = poses.low;
            strike = poses.strike;
            break;
        case 'palm':
            gather = poses.palmIdle;
            strike = poses.palm;
            break;
        case 'kick':
            gather = poses.kickGather;
            strike = poses.kick;
            break;
        case 'throw':
            gather = poses.throwGather;
            strike = poses.throw;
            break;
        case 'pluck':
            gather = poses.pluckIdle;
            strike = poses.pluck;
            break;
    }
    if (technique.pattern === 'fan' || technique.pattern === 'rain')
        gather = poses.fan;
    if (technique.pattern === 'crescendo') {
        gather = poses.fan;
        strike = poses.strum;
    }
    if (weapon === 'spear') {
        // The rear hand holds the same shaft as the leading hand.
        strike = { ...strike, points: strike.points.map(p => [...p]) };
        strike.points[4] = [strike.points[6][0] - 65 * Math.cos(strike.sword), strike.points[6][1] - 65 * Math.sin(strike.sword)];
    }
    if (weapon === 'katana' && technique.motion === 'draw') {
        gather = { ...poses.low, points: poses.low.points.map(p => [...p]) };
        gather.points[5] = [15, -65];
        gather.points[6] = [3, -42];
        strike = poses.slash;
    }
    return { idle, gather, strike };
}
const dodgeDistance = { earth_root: 22, lightning_flash: 80, jialuoluo_shenfa: 78,
    luoxuan_jiuying: 74, qimen_bagua_bu: 74, taxue_wuhen: 72 };
const dodgeHeight = { swan_shadow: 48, phantom_lotus: 32, taxue_wuhen: 36,
    luoxuan_jiuying: 38, qimen_bagua_bu: 40, jialuoluo_shenfa: 48, zongyun_ti: 56 };
function homeX(side, width, extraDistance) {
    return side === 'a' ? width * .235 - extraDistance / 2 : width * .765 + extraDistance / 2;
}
const swanOpening = event => event.type === 'passive_trigger' &&
    event.sourceSkill?.id === 'swan_shadow' && event.effect === 'battle_start_first_strike';
const indexCache = new WeakMap();
function sameEvents(cached, events) {
    if (!cached || cached.events !== events || cached.refs.length !== events.length) return false;
    for (let i = 0; i < events.length; i++) if (cached.refs[i] !== events[i]) return false;
    return true;
}
function battleIndex(battle) {
    const cached = indexCache.get(battle);
    if (sameEvents(cached, battle.events)) return cached;
    const byAction = new Map();
    const hp = { a: [{ time: -Infinity, value: battle.attacker.currentHp ?? battle.attacker.stats.hp }], b: [{ time: -Infinity, value: battle.defender.currentHp ?? battle.defender.stats.hp }] };
    const weapons = { a: [{ time: -Infinity, value: true }], b: [{ time: -Infinity, value: true }] };
    const deaths = { a: [], b: [] };
    const dodges = { a: [], b: [] };
    const disarms = { a: [], b: [] };
    const speedStacks = { a: [], b: [] };
    const swanOpenings = { a: [], b: [] };
    let victory;
    for (const event of battle.events) {
        if (!victory && event.type === 'victory_start') victory = event;
        if (event.action !== undefined) {
            let entry = byAction.get(event.action);
            if (!entry) {
                entry = { turn: undefined, attack: undefined, outcome: undefined, events: [], skips: [], fatalBlocks: [] };
                byAction.set(event.action, entry);
            }
            entry.events.push(event);
            if (event.type === 'turn_start' && !entry.turn) entry.turn = event;
            if (event.type === 'attack' && !entry.attack) entry.attack = event;
            if (!entry.outcome && (event.type === 'dodge' || (event.type === 'damage' && event.cause === 'strike'))) entry.outcome = event;
            if (event.type === 'turn_skip') entry.skips.push(event);
            if (event.type === 'heal' && event.cause === 'fatal_block') entry.fatalBlocks.push(event);
        }
        if (event.target && event.hpAfter !== undefined) {
            hp[event.target].push({ time: event.time, value: event.hpAfter });
            if (event.hpAfter === 0) deaths[event.target].push(event);
        }
        if (event.type === 'battle_end' && event.final) {
            hp.a.push({ time: event.time, value: event.final.a.hp });
            hp.b.push({ time: event.time, value: event.final.b.hp });
        }
        if (['status_apply', 'passive_trigger'].includes(event.type) && event.target && event.status === 'disarmed') {
            weapons[event.target].push({ time: event.time, value: false });
        }
        if (event.weaponsReady) {
            weapons.a.push({ time: event.time, value: event.weaponsReady.a });
            weapons.b.push({ time: event.time, value: event.weaponsReady.b });
        }
        if (event.type === 'dodge' && event.target) dodges[event.target].push(event);
        if (event.type === 'status_apply' && event.status === 'disarmed' && event.target) disarms[event.target].push(event);
        if (event.type === 'passive_trigger' && event.effect === 'action_spd_stack') {
            const owner = event.target || event.actor;
            if (owner) speedStacks[owner].push(event.time);
        }
        if (swanOpening(event)) {
            const owner = event.target || event.actor;
            if (owner) swanOpenings[owner].push(event);
        }
    }
    const built = { events: battle.events, refs: battle.events.slice(), byAction, hp, weapons, deaths, dodges, disarms, speedStacks, swanOpenings, victory };
    indexCache.set(battle, built);
    return built;
}
function latestValue(list, time) {
    let lo = 0, hi = list.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (list[mid].time <= time) lo = mid + 1;
        else hi = mid;
    }
    return list[lo - 1].value;
}
function countAtMost(times, time) {
    let lo = 0, hi = times.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (times[mid] <= time) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}
const labelWidthCache = new Map();
function measureLabelWidth(ctx, text, bold, size) {
    const key = (bold ? 'b:' : 'n:') + text;
    let unit = labelWidthCache.get(key);
    if (unit === undefined) {
        const prev = ctx.font;
        ctx.font = `${bold ? 'bold ' : ''}24px "STKaiti", "KaiTi", serif`;
        unit = ctx.measureText(text).width / 24;
        ctx.font = prev;
        if (labelWidthCache.size >= 256) labelWidthCache.clear();
        labelWidthCache.set(key, unit);
    }
    return unit * size;
}
export function poseAt(battle, side, time, width, turn, mode = 'mixed', webEnhanced = false, refinePose, stance, reducedMotion = false, extraDistance = 0, defense) {
    battle = visualBattle(battle);
    const index = battleIndex(battle);
    const dir = side === 'a' ? 1 : -1;
    const actor = side === 'a' ? battle.attacker : battle.defender;
    const weapon = weaponFor(actor);
    const home = homeX(side, width, extraDistance);
    const ranged = weapon === 'needles' || weapon === 'zither';
    const reach = weapon === 'spear' ? 210 : weapon === 'flute' ? 132 : weapon === 'chakram' ? 140 : weapon === 'brush' ? 113 : weapon === 'unarmed' ? 94 : 165;
    // Melee closes the whole extra gap. The ink whip can uncoil across it
    // from a much shorter step because its tip follows the target below.
    const approach = webEnhanced && weapon === 'whip' ? extraDistance * .22 : extraDistance;
    const travel = ranged ? 0 : width * .53 - reach + approach;
    let x = home;
    let lift = 0;
    let opacity = 1, blink = 0;
    const hp = latestValue(index.hp[side], time);
    const weaponReady = latestValue(index.weapons[side], time);
    const victory = index.victory && index.victory.time <= time ? index.victory : undefined;
    let victorySheathed = false;
    const local = turn ? time - turn.time : -1;
    const actionInfo = turn ? index.byAction.get(turn.action) : undefined;
    const attack = actionInfo?.attack;
    const brush = (webEnhanced || stance) && mode !== 'legacy' && judgeScore(attack);
    const variant = brush ? 'current' : motionVariantFor(battle, attack, mode);
    const technique = (variant === 'legacy' ? legacyTechniqueFor : techniqueFor)(attack, actor);
    const motion = motionPoses(technique, weapon, actor.martialArt.type);
    // Author the resting targets before blending, so attacks and reactions
    // can use the same entry/exit pose without moving the strike keyframes.
    if (bossFigure(actor.bossKey) && weaponReady) motion.idle = bossGuard(actor.bossKey, time, reducedMotion);
    else if (stance) motion.idle = stance(motion.idle, { side, time, weapon: weaponReady ? weapon : 'unarmed',
        victory: hp > 0 ? victory : undefined, reducedMotion });
    let pose = stance ? motion.idle : blend(motion.idle, motion.gather, .05 + Math.sin(time / 530) * .025);
    const outcome = actionInfo?.outcome;
    const victim = turn?.actor === 'a' ? battle.defender : battle.attacker;
    const impact = impactFor(outcome, victim.stats.hp, technique);
    if (attack?.martialArtId === 'sword_xuantie' && impact.hit) impact.hold = heavyHold(attack.move);
    if (attack?.martialArtId === 'palm_xianglong' && impact.hit) impact.hold = Math.max(impact.hold, masterMoveFor(attack)?.ultimate ? 88 : 56);
    if (attack?.martialArtId === 'claw_jiuyin' && impact.hit) impact.hold = Math.max(impact.hold, masterMoveFor(attack)?.ultimate ? 86 : 54);
    if (attack?.martialArtId === 'flute_yuxiao' && impact.hit) impact.hold = Math.max(impact.hold, masterMoveFor(attack)?.ultimate ? 86 : 52);
    if (attack?.martialArtId === 'wheel_wulun' && impact.hit) impact.hold = Math.max(impact.hold, masterMoveFor(attack)?.ultimate ? 88 : 54);
    if (attack?.martialArtId === 'whip_baimang' && impact.hit) impact.hold = Math.max(impact.hold, attack.move === '绝技·白蟒索命' ? 82 : 48);
    const contact = outcome && turn ? outcome.time - turn.time : 950;
    const actionTime = contactTime(local, contact, impact.hold);
    const score = mode !== 'legacy' && attack?.actor === side && weaponReady ? arsenalIndex(attack) : -1;
    const form = mode !== 'legacy' && outcome && attack && turn && local >= 0 && local < contact + 830
        && latestValue(index.weapons[attack.actor], time) ? schoolIndex(attack) : -1;
    const striking = form >= 0 && attack.actor === side && hp > 0 && !victory;
    const thrown = score >= 0 && score < 16 && hp > 0 && !victory;
    if (!striking && !thrown && turn && attack && local >= 0 && local < (['fist_qishang', 'whip_baimang'].includes(attack.martialArtId) ? contact + 730 : attack.martialArtId === 'staff_bainiaochaofeng' && attack.move === '绝技·百鸟朝凤' ? contact + 760 : 1740)) {
        if (turn.actor === side) {
            // The heavy sword has a single weighted stop and its own clock.
            // The independent school rigs use schoolFrame below.
            const t = variant === 'current' && usesBladeMotion(attack) && attack.martialArtId !== 'sword_xuantie'
                ? cutTime(local, contact) : actionTime;
            const stepProgress = clamp((t - 380) / 460);
            const p = actor.qinggong?.id === 'lightning_flash' ? smooth(stepProgress ** 1.5) :
                actor.qinggong?.id === 'shadow_drift' || actor.qinggong?.id === 'taxue_wuhen' || actor.qinggong?.id === 'luoxuan_jiuying' || actor.qinggong?.id === 'qimen_bagua_bu' || actor.qinggong?.id === 'jialuoluo_shenfa' ? smooth(stepProgress) : stepProgress;
            const aerial = technique.motion === 'leap' || technique.motion === 'kick';
            const draw = technique.motion === 'draw';
            const advance = draw ? smooth((t - 745) / 205) : p * .76 + smooth((t - 840) / 110) * .24;
            x += dir * travel * advance;
            pose = sequence([[0, motion.idle], [240, blend(motion.idle, motion.gather, .4)], [420, motion.gather],
                [790, motion.gather], [950, motion.strike], [1040, motion.strike], [1190, blend(motion.strike, motion.idle, .32)]], t);
            if (!ranged && !draw && t > 380 && t < 840) {
                if (aerial) {
                    pose = sequence([[380, motion.gather], [570, poses.bound], [780, motion.gather], [950, motion.strike]], t);
                    lift = -70 * Math.sin(Math.PI * clamp((t - 380) / 610));
                }
                else {
                    const gait = stepping(blend(poses.dash, motion.gather, p * .65), p, travel * .76);
                    pose = blend(motion.gather, gait, smooth((t - 380) / 60) * (1 - smooth((t - 780) / 60)));
                }
            }
            if (aerial && t >= 840 && t < 990)
                lift = -70 * Math.sin(Math.PI * clamp((t - 380) / 610));
            if (technique.motion === 'flurry' && t >= 770 && t < 1190) {
                const cut = technique.pattern === 'fall' ? poses.overhead : poses.reverse;
                pose = sequence([[770, cut], [840, poses.slash], [890, poses.rise], [950, motion.strike], [1060, cut], [1140, poses.finish], [1190, motion.strike]], t);
            }
            if (technique.pattern === 'wheel' && t > 700 && t < 950) {
                pose = sequence([[700, motion.gather], [805, poses.reverse], [870, poses.overhead], [950, motion.strike]], t);
            }
            if (technique.motion === 'pluck' && t > 600 && t < 1160) {
                pose = sequence([[600, motion.gather], [720, poses.pluck], [805, motion.gather], [950, motion.strike], [1060, poses.strum], [1160, motion.strike]], t);
            }
            if (technique.motion === 'throw' && technique.pattern === 'rain' && t > 630 && t < 1100) {
                pose = sequence([[630, poses.fan], [780, poses.overhead], [950, poses.throw], [1100, poses.fan]], t);
            }
            if (technique.feint) {
                if (t < 745) {
                    x -= dir * 38 * Math.sin(Math.PI * clamp(t / 745));
                    pose = sequence([[0, motion.idle], [300, poses.reverse], [620, poses.low], [745, motion.gather]], t);
                }
                else if (t < 950)
                    pose = blend(poses.reverse, motion.strike, smooth((t - 745) / 205));
            }
            if (t >= 1190) {
                const retreat = smooth((t - 1190) / 490);
                x = home + dir * travel * (1 - retreat);
                if ((weapon === 'spear' || weapon === 'brush') && travel > 0) {
                    pose = stepping(blend(motion.strike, motion.idle, retreat), retreat, travel, true);
                    pose = blend(pose, motion.idle, smooth((t - 1570) / 110));
                }
                else if (!ranged && travel > 0) {
                    // Backward bound: fold the legs in flight, then absorb the landing.
                    lift = -46 * Math.sin(Math.PI * retreat);
                    pose = sequence([[1190, motion.strike], [1290, poses.bound], [1500, poses.low], [1630, motion.idle]], t);
                }
                else
                    pose = blend(motion.strike, motion.idle, retreat);
            }
            // The preceding choreography is the retained f39413d animation path.
            const authoredTime = attack.martialArtId === 'short_shenghuoling' ? holyTime(t, contact) :
                attack.martialArtId === 'sword_xuantie' ? heavyTime(t, contact) : attack.martialArtId === 'staff_bainiaochaofeng' ? phoenixTime(t, contact, attack.move) : attack.martialArtId === 'whip_baimang' ? serpentTime(t, contact) : attack.martialArtId === 'fist_qishang' ? qishangTime(t, contact) : t;
            const moveFrame = brush ? judgeMotion(brush, t, contact, travel, outcome) :
                variant === 'current' && attack && (webEnhanced && attack.martialArtId === 'whip_baimang'
                ? serpentMotion(attack, authoredTime, travel, true)
                : moveMotion(attack, authoredTime, travel, weapon, outcome?.type === 'dodge', Boolean(refinePose)));
            if (moveFrame) {
                const frame = moveFrame;
                const transition = ['fist_qishang', 'staff_bainiaochaofeng', 'whip_baimang'].includes(attack.martialArtId) ? smooth(authoredTime / 140) : smooth(t / 140) * (1 - smooth((t - 1620) / 120));
                x = home + dir * frame.x;
                pose = blend(motion.idle, frame.pose, transition);
                // Let the waist initiate the step before the hands leave a
                // weapon-specific guard. Recover the guard during the bound
                // without changing the feet, strike frames or contact time.
                if (stance && (t < 300 || t > 1440) && ['sword', 'blade', 'katana', 'brush', 'needles'].includes(weapon)) {
                    const follow = smooth(t / 300) * (1 - smooth((t - 1440) / 300));
                    const arms = blend(motion.idle, frame.pose, follow);
                    pose.points[4] = arms.points[4];
                    pose.points[6] = arms.points[6];
                    pose.sword = arms.sword;
                }
                if (attack.martialArtId === 'whip_baimang') {
                    const other = side === 'a' ? 'b' : 'a';
                    const origin = homeX(other, width, extraDistance);
                    const target = stance && outcome?.type === 'dodge' ? origin :
                        poseAt(battle, other, time, width, turn, mode, webEnhanced, refinePose, stance, reducedMotion, extraDistance, defense).x;
                    if (webEnhanced) {
                        pose.whip = inkWhipPath(attack.move, authoredTime, stance ? pose.points[6] : frame.pose.points[6], [(target - x) * dir, -95 - frame.lift]);
                    } else pose.whip = frame.pose.whip.map((p, j, arr) => [p[0] + (target - origin) * dir * smooth(j / (arr.length - 1)), p[1]]);
                }
                if (attack.martialArtId === 'short_shenghuoling' || attack.martialArtId === 'fist_qishang' || isMasterArt(attack.martialArtId)) {
                    pose.facing = frame.pose.facing;
                    pose.roll = frame.pose.roll;
                }
                lift = frame.lift;
                opacity = frame.opacity;
                blink = frame.blink;
            }
        }
        else if (outcome) {
            const age = time - outcome.time;
            const dodge = outcome.type === 'dodge' && age > -120 && age < 630;
            const hit = outcome.type === 'damage' && age >= 0 && age < 720;
            const footwork = actor.qinggong?.id;
            const distance = dodge ? dodgeDistance[footwork] ?? 62 : 16 + impact.force * 52;
            const held = hit ? contactTime(age, 35, impact.hold) : age;
            if (defense && !reducedMotion && (dodge || hit)) {
                const frame = defense(motion.idle, { age: held, outcome, distance, footwork,
                    height: dodgeHeight[footwork] ?? 0, heavy: impact.heavy, force: impact.force,
                    weapon: weaponReady ? weapon : 'unarmed' });
                pose = frame.pose;
                x -= dir * frame.retreat;
                lift = frame.lift;
            }
            else if (dodge) {
                const f = age < 80 ? smooth((age + 120) / 200) : 1 - smooth((age - 130) / 500);
                const avoid = footwork === 'earth_root' ? poses.low : footwork === 'swan_shadow' || footwork === 'phantom_lotus' || footwork === 'zongyun_ti' || footwork === 'luoxuan_jiuying' || footwork === 'qimen_bagua_bu' || footwork === 'jialuoluo_shenfa' ? poses.bound :
                    footwork === 'lightning_flash' ? poses.dash : poses.dodge;
                pose = blend(motion.idle, avoid, f);
                x -= dir * distance * f;
                if (dodgeHeight[footwork])
                    lift = -dodgeHeight[footwork] * f;
            }
            else if (hit) {
                const f = held < 85 ? smooth(held / 85) : 1 - smooth((held - 170) / 480);
                const reaction = outcome.bodyPartKey === 'leg' ? poses.low : outcome.bodyPartKey === 'abdomen' ? poses.recoil : poses.hit;
                pose = blend(motion.idle, reaction, f);
                x -= dir * distance * f;
                if (impact.heavy)
                    lift = -12 * Math.sin(Math.PI * clamp(held / 380));
                if (held > 200 && impact.heavy)
                    pose = blend(pose, stepping(motion.idle, clamp((held - 200) / 430), 32, true), .35 * (1 - f));
            }
        }
    }
    if (actor.martialArt.id === 'zither_duanzhi' && weaponReady && turn?.actor === side && attack && local >= 0 && local < 1740) {
        const index = qinNames.indexOf(attack.move);
        if (index >= 0) pose = qinPose(pose, index, qinTime(actionTime, contact));
    }
    // Preserve the regular dodge, guard, rescue and knockout branches. Only
    // a landed blow gets an authored reaction, including Kun's pull.
    if (form >= 0 && attack.target === side && !victory && hp > 0 && impact.hit) {
        const age = local - contact;
        const reaction = schoolReaction(form, local, contact, home, dir);
        const lead = form === 23 ? smooth(local / (contact * .32)) :
            smooth(1 + age / (form === 5 ? 300 : 90));
        const weight = lead
            * (1 - smooth((age - 410) / 340));
        x += (reaction.x - x) * weight;
        lift += (reaction.lift - lift) * weight;
        pose = blend(pose, reaction.pose, weight);
    }
    const skip = actionInfo ? actionInfo.skips.find(e => e.actor === side && e.time <= time) : undefined;
    const skipAge = skip ? time - skip.time : -1;
    if (skip && skipAge >= 0 && skipAge < 1520 && hp > 0 &&
        sourceRecording(battle) === battle) {
        pose = blend(motion.idle, skip.reason === 'disarmed' ? poses.pickup : poses.hit, Math.sin(Math.PI * clamp(skipAge / 1520)) * .85);
    }
    let death;
    if (hp <= 0) {
        const list = index.deaths[side];
        for (let i = list.length - 1; i >= 0; i--) {
            if (list[i].time <= time) { death = list[i]; break; }
        }
    }
    // A fatal block and its damage are two events in the same action.
    const deathInfo = death ? index.byAction.get(death.action) : undefined;
    const saved = (refinePose || webEnhanced) && death && deathInfo?.fatalBlocks.some(e =>
        e.target === side && e.time >= death.time && e.hpAfter > 0);
    if (hp <= 0 && !saved) {
        opacity = 1;
        blink = 0;
        const reaction = pose, reactionX = x;
        pose = blend(poses.hit, poses.fallen, smooth((time - (death?.time || time)) / 560));
        const deathTurn = deathInfo?.turn;
        const deathAttack = deathInfo?.attack;
        const deathLocal = death && deathTurn ? death.time - deathTurn.time : 0;
        x = home;
        if (deathTurn?.actor === side && deathAttack && deathLocal >= 550) {
            x += dir * travel * (deathLocal < 950 ? smooth((deathLocal - 550) / 370) : deathLocal < 1100 ? 1 : 1 - smooth((deathLocal - 1100) / 550));
        }
        if (death?.cause === 'strike')
            x -= dir * (18 + impact.force * 40) * smooth((time - death.time) / 240);
        if (refinePose && death && time - death.time < 145) {
            const fall = smooth((time - death.time) / 145);
            pose = blend(reaction, pose, fall);
            x = reactionX + (x - reactionX) * fall;
        }
    }
    else if (victory && stance) {
        pose = motion.idle;
        x = home;
        lift = blink = 0;
        opacity = 1;
    }
    else if (victory) {
        opacity = 1;
        blink = 0;
        const variant = (victory.victoryVariant || 0) % 3;
        const kind = victory.victoryKind || 'standard';
        const won = victory.actor === side;
        const options = {
            quick: [poses.victorySheath, poses.victoryBack, poses.victoryRest],
            dominant: [poses.victoryRaise, poses.victoryBack, poses.salute],
            standard: [poses.salute, poses.victoryBow, poses.victoryWipe],
            clutch: [poses.victoryKneel, poses.victoryRest, poses.victoryWipe],
            judged: [poses.victoryBow, poses.victoryWipe, poses.salute],
            draw: [poses.salute, poses.victoryBow, motion.idle],
        };
        let finish = won || kind === 'draw' ? options[kind][variant] : poses.victoryRest;
        if (weapon === 'zither')
            finish = variant === 0 ? poses.pluckIdle : variant === 1 ? poses.victoryBow : poses.victoryRest;
        const age = time - victory.time;
        const preparation = kind === 'clutch' ? poses.recoil : kind === 'quick' && variant === 2 ? poses.slash : motion.gather;
        pose = sequence([[0, motion.idle], [260, preparation], [950, finish], [1800, finish]], age);
        x = home;
        lift = 0;
        if (kind === 'clutch' && won && age > 950)
            pose = blend(finish, poses.victoryRest, .06 + .04 * Math.sin(age / 190));
        const length = { sword: 99, katana: 140, blade: 107, spear: actor.martialArt.id === 'staff_yuejiaqiang' ? spearReady : 140, flute: 86, brush: 45, chakram: 36 }[weapon];
        if (length && pose.sword > 0 && pose.sword < Math.PI / 2) {
            pose = { ...pose, sword: Math.min(pose.sword, Math.asin(clamp((-pose.points[6][1] - 5) / length))) };
        }
        victorySheathed = won && kind === 'quick' && variant === 0 && age > 740 && ['sword', 'katana', 'blade'].includes(weapon);
    }
    else if (time >= (battle.events[battle.events.length - 1]?.time || Infinity)) {
        pose = weapon === 'zither' ? poses.pluckIdle : poses.salute;
        x = home;
    }
    const masterIai = attack?.martialArtId === 'sword_xuanmo' && attack?.move === '绝技·一剑霜寒' && attack?.actor === side && local >= 60 && local < 600;
    const sheathed = victorySheathed || masterIai || (weapon === 'katana' && technique.motion === 'draw' && attack?.actor === side && local >= 0 && local < 830);
    if (pose.whip && attack?.martialArtId === 'whip_baimang' && turn?.actor === side) {
        const recovery = smooth((local - contact - 470) / 260);
        if (recovery > 0) {
            const whip = pose.whip;
            const restingPose = stance ? motion.idle : blend(motion.idle, motion.gather, .05 + Math.sin(time / 530) * .025);
            pose = blend(pose, restingPose, recovery);
            pose.whip = whip;
            x += (home - x) * recovery;
            lift *= 1 - recovery;
        }
    }
    // A real knockout always wins
    // over a previous save, including a second damage event in this turn.
    const rescue = (webEnhanced || stance) && !reducedMotion && !victory && hp > 0 && actionInfo?.fatalBlocks.find(e =>
        e.sourceSkill?.id !== 'bihai_xinjing' && e.target === side && time >= e.time && time-e.time < 830);
    const guard = rescue && guardPose(motion.idle, weapon, heartBeat(rescue, attack, turn, time));
    if (guard?.weight) {
        pose = blend(pose, guard.pose, guard.weight);
        // Anchor both feet through the weight-bearing part of the kneel.
        // A reflected blow can save the attacker at the far end of a lunge.
        // Sample the instant before the guard so the retreat cannot drag it.
        let ground = home;
        if (turn.actor !== side && outcome?.type === 'damage')
            ground -= dir*(12+impact.force*20);
        else if (attack && attack.time < rescue.time)
            ground = poseAt(battle, side, rescue.time-1, width, turn, mode, webEnhanced, refinePose, stance, reducedMotion, extraDistance, defense).x;
        x += (ground-x)*guard.weight;
        lift *= 1-guard.weight;
        blink *= 1-guard.weight;
        opacity += (1-opacity)*guard.weight;
    }
    if (attack?.actor === side && hp > 0 && !victory && !guard?.weight && weaponReady) {
        if (striking) {
            const f = schoolFrame(form, local, contact, impact.hit, home, dir, width * .53 + extraDistance);
            return { ...f, blink: 0, weapon, technique, armed: true, sheathed: false, variant };
        }
        const frame = thrown
            ? arsenalFrame(score, local, contact, impact.hit, home, dir, width * .53 + extraDistance)
            : riverFrame(attack, local, contact, impact.hit, home, dir, width * .53 + extraDistance);
        if (frame) return { ...frame, lift: 0, opacity: 1, blink: 0, weapon: 'unarmed', technique, armed: true, sheathed, variant };
    }
    pose = constrainRig(pose);
    if (refinePose)
        pose = refinePose(pose, { time, lift, art: attack?.actor === side && variant === 'current' ? attack.martialArtId : undefined });
    if (guard?.weight) plantKnee(pose,guard.weight);
    if (pose.whip && attack?.martialArtId === 'whip_baimang' && turn?.actor === side) {
        const rest = Math.max(stance ? 1 - smooth(local / 240) : 0, smooth((local - contact - 470) / 260));
        if (rest > 0) {
            const hand = pose.points[6], angle = pose.sword;
            const cos = Math.cos(angle), sin = Math.sin(angle);
            pose.whip = pose.whip.map((point, index, all) => {
                const u = index / (all.length - 1), rx = 8 + 171 * u;
                const ry = Math.sin(u * 8.1 - time / 100) * Math.sin(u * Math.PI) * 19;
                const resting = [hand[0] + rx * cos - ry * sin, hand[1] + rx * sin + ry * cos];
                return [point[0] + (resting[0] - point[0]) * rest, point[1] + (resting[1] - point[1]) * rest];
            });
        }
    }
    if (actor.martialArt.id === 'staff_yuejiaqiang') pose = { ...pose, spearLength: spearReady };
    return { x, pose, lift, opacity, blink, weapon: weaponReady ? weapon : 'unarmed', technique, armed: weaponReady, sheathed, variant };
}

export function draw(ctx, battle, time, width, reducedMotion, effects, mode, options = {}) {
    battle = visualBattle(battle);
    const index = battleIndex(battle);
    ctx.clearRect(0, 0, width, 430);
    const webEnhanced = Boolean(options?.webEnhanced);
    const sceneTheme = options?.sceneTheme || (webEnhanced ? 'sunset' : 'classic');
    const showStains = options?.battleStains ?? (webEnhanced && sceneTheme !== 'classic');
    const state = stateAt(battle, time);
    const extraDistance = options.extraDistance ?? 0;
    const original = (side, at, turn) => poseAt(battle, side, at, width, turn, mode, webEnhanced, options.refinePose, options.stance, reducedMotion, extraDistance, options.defense);
    // Toy, Web and capture.js use the enhanced presentation. The bare rig
    // view must stay in poseAt coordinates for motion authoring and comparison.
    const pursuit = webEnhanced && !reducedMotion && mode !== 'legacy' && pursuitFor(battle, width, mode, options, original);
    const sample = pursuit?.frameAt || original;
    const frameCache = new Map();
    const frameAt = (side, at, turn) => {
        const id = side + ':' + at + ':' + turn?.action;
        if (!frameCache.has(id)) frameCache.set(id, sample(side, at, turn));
        return frameCache.get(id);
    };
    const frames = { a: frameAt('a', time, state.turn), b: frameAt('b', time, state.turn) };
    const turn = state.turn;
    const turnInfo = turn ? index.byAction.get(turn.action) : undefined;
    const attack = turnInfo?.attack;
    const striker = attack?.actor === 'a' ? battle.attacker : battle.defender;
    const brush = (webEnhanced || options.stance) && mode !== 'legacy' && judgeScore(attack);
    const variant = brush ? 'current' : motionVariantFor(battle, attack, mode);
    const technique = (variant === 'legacy' ? legacyTechniqueFor : techniqueFor)(attack, striker);
    const outcome = attack ? turnInfo?.outcome : undefined;
    const victim = attack?.actor === 'a' ? battle.defender : battle.attacker;
    const force = impactFor(outcome, victim.stats.hp, technique);
    if (attack?.martialArtId === 'sword_xuantie' && force.hit) force.hold = heavyHold(attack.move);
    if (attack?.martialArtId === 'palm_xianglong' && force.hit) force.hold = Math.max(force.hold, masterMoveFor(attack)?.ultimate ? 88 : 56);
    if (attack?.martialArtId === 'claw_jiuyin' && force.hit) force.hold = Math.max(force.hold, masterMoveFor(attack)?.ultimate ? 86 : 54);
    if (attack?.martialArtId === 'flute_yuxiao' && force.hit) force.hold = Math.max(force.hold, masterMoveFor(attack)?.ultimate ? 86 : 52);
    if (attack?.martialArtId === 'wheel_wulun' && force.hit) force.hold = Math.max(force.hold, masterMoveFor(attack)?.ultimate ? 88 : 54);
    if (attack?.martialArtId === 'whip_baimang' && force.hit) force.hold = Math.max(force.hold, attack.move === '绝技·白蟒索命' ? 82 : 48);
    const impactAge = outcome ? time - outcome.time : -1;
    const shot = effects && pursuit && impactShot(attack, outcome, victim.stats.hp, time, battle.events);
    const school = attack && frames[attack.actor]?.school;
    const edgeProfile = !school && effects && mode !== 'legacy' && outcome && hasWeaponBrush(attack) ? profileFor(attack) : undefined;
    const turnLocal = turn ? time - turn.time : -1;
    const windImpulse = effects && !reducedMotion && attack && turnLocal > 560 && turnLocal < 1260
        ? (attack.actor === 'a' ? 1 : -1) * Math.sin(((turnLocal - 560) / 700) * Math.PI) * (0.6 + force.force)
        : 0;
    ctx.save();
    if (webEnhanced && effects) {
        drawWebSceneBackdrop(ctx, width, time, sceneTheme, windImpulse);
        if (showStains && !pursuit) drawWebBattleStains(ctx, battle, time, frameAt);
    }
    if (effects) drawBossBackdrop(ctx, battle, width);
    if (effects && !shot?.replace && force.cinematic && impactAge > -160 && impactAge < 480) {
        const focus = impactAge < 0 ? smooth((impactAge + 160) / 160) : 1 - smooth((impactAge - 80) / 400);
        ctx.fillStyle = `rgba(32,39,35,${focus * .17})`;
        ctx.fillRect(0, 0, width, 430);
    }
    // A single tracking shot replaces the per-client framing on full replays.
    // The original framing remains available for reduced motion and previews.
    if (pursuit) {
        if (shot) applyShot(ctx, width, shot);
        const { cx, z, floor } = pursuit.camera(time);
        ctx.translate(width / 2 - cx * z, floor - 324 * z);
        ctx.scale(z, z);
    } else options.frameScene?.(ctx, frames, width, reducedMotion);
    const river = attack && frames[attack.actor]?.river;
    const arsenal = attack && frames[attack.actor]?.arsenal;
    if (school) fitSchool(ctx, school, width, reducedMotion);
    if (river) fitRiver(ctx, river, width, reducedMotion);
    if (arsenal) fitArsenal(ctx, arsenal, width, reducedMotion, pursuit ? frames[attack.actor].x : undefined);
    if (effects && !shot?.replace && !reducedMotion && attack?.martialArtId === 'sword_xuantie' && force.hit)
        ctx.translate(...heavyShake(attack.move, impactAge));
    if (effects && !shot?.replace && !reducedMotion && attack?.martialArtId !== 'sword_xuantie' && force.heavy && impactAge >= 0 && impactAge < 220) {
        const shake = (1 - impactAge / 220) * force.force * (masterMoveFor(attack)?.ultimate ? 7.5 : 5);
        ctx.translate(Math.sin(impactAge * .09) * shake, Math.cos(impactAge * .13) * shake * .4);
    }
    ctx.lineCap = 'round';
    if (effects && pursuit) pursuit.ground(ctx, time);
    stroke(ctx, [[width * .065, 329], [width * .4, 329], [width * .72, 330], [width * .94, 329]], 1, 'rgba(44,49,40,.25)');
    stroke(ctx, [[width * .159, 333], [width * .396, 333]], .6, 'rgba(44,49,40,.15)');
    // The lotus roots at the feet behind the silhouette. The pulse follows
    // the chest above it. Neither layer is driven by a guessed HP threshold.
    const saved = effects && (webEnhanced || options.stance) && turn && !state.ended &&
        turnInfo?.fatalBlocks.find(e =>
            e.sourceSkill?.id !== 'bihai_xinjing' && e.time <= time && time - e.time < 830 &&
            state.hp[e.target] > 0);
    const beat = saved && heartBeat(saved, attack, turn, time);
    if (beat) drawHeartBloom(ctx, frames[saved.target], beat, reducedMotion);
    if (school) drawSchoolLayer(ctx, school, false, effects, reducedMotion);
    if (arsenal) drawArsenalLayer(ctx, arsenal, false, effects, reducedMotion);
    if (effects && river) drawRiverLayer(ctx, river, true, effects, reducedMotion);
    // Deposit the ink on the paper before painting either silhouette.
    if (effects && brush && turn && frames[attack.actor].armed) {
        const dir = attack.actor === 'a' ? 1 : -1;
        drawJudgeInk(ctx, attack, brush, turnLocal, (outcome?.time ?? turn.time+950)-turn.time,
            t => frameAt(attack.actor,turn.time+t,turn), dir, force.hit, reducedMotion);
    }
    if (effects && battle.boss) {
        for (const side of ['a', 'b']) drawBossPresence(ctx, battle, side, frames[side], time, state, attack, outcome, frameAt, reducedMotion);
    }
    for (const side of ['a', 'b']) {
        const frame = frames[side];
        const actor = side === 'a' ? battle.attacker : battle.defender;
        const figure = bossFigure(actor.bossKey);
        const fighter = figure || options.figure || inkFighter;
        const { x, pose, weapon, lift } = frame;
        const dir = side === 'a' ? 1 : -1;
        ctx.fillStyle = `rgba(30,35,29,${.13 * frame.opacity})`;
        ctx.beginPath();
        ctx.ellipse(x, 330, Math.max(3, 52 + lift * .3), 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.globalAlpha = frame.opacity;
        if (effects && state.hp[side] > 0)
            drawArtAura(ctx, frame, dir, state.states[side], time, state.stacks[side], state.offenseStacks?.[side] || 0);
        const local = turn ? time - turn.time : -1;
        if (effects && !edgeProfile && !frame.school && !frame.river && !frame.arsenal && !brush && actor.martialArt.id !== 'zither_duanzhi' && attack?.actor === side && !isNewMove(attack) && !expandedMoveFor(attack) && !masterMoveFor(attack))
            drawPreparation(ctx, technique, x, dir, local, ['needles', 'zither'].includes(weapon));
        ctx.restore();
        const dodging = index.dodges[side].find(e => time >= e.time - 100 && time < e.time + 550);
        const moving = !['short_shenghuoling', 'sword_xuantie'].includes(attack?.martialArtId) && attack?.actor === side && ((local > 430 && local < 960) || (local > 1210 && local < 1660)) && !['needles', 'zither'].includes(weapon);
        const multiPoseGhosts = webEnhanced && effects && !reducedMotion && attack?.actor === side &&
            ((attack.martialArtId === 'sword_xuanmo' && attack.move === '泼墨回风') ||
             (attack.martialArtId === 'blade_chixiao' && attack.move === '狂煞乱舞') ||
             (attack.martialArtId === 'palm_xianglong' && attack.move === '双龙取水') ||
             (attack.martialArtId === 'claw_jiuyin' && (attack.move === '五指断筋' || attack.move === '摧坚神爪')));
        if (multiPoseGhosts && local >= 590 && local <= 1345) {
            const ghostPoses = attack.move === '狂煞乱舞'
                ? [poses.overhead, poses.low, poses.rise, poses.slash]
                : attack.move === '双龙取水'
                    ? [poses.low, poses.palm, poses.rise]
                    : attack.move === '摧坚神爪'
                        ? [poses.dash, poses.bound, poses.slash, poses.reverse]
                        : [poses.low, poses.rise, poses.slash];
            for (let i = 0; i < ghostPoses.length; i++) {
                const age = local - (590 + i * 85);
                if (age < 0 || age > 500) continue;
                const fade = smooth(age / 65) * (1 - smooth((age - 300) / 200));
                let ghostPose = constrainRig(ghostPoses[i]);
                if (attack.move === '狂煞乱舞') {
                    const hand = ghostPose.points[6], angle = ghostPose.sword;
                    const points = ghostPose.points.map(point => [...point]);
                    points[4] = [hand[0] - 15 * Math.cos(angle), hand[1] - 15 * Math.sin(angle)];
                    ghostPose = constrainRig({ ...ghostPose, points });
                }
                const offset = (i - (ghostPoses.length - 1) / 2) * 30;
                if (options.refinePose)
                    ghostPose = options.refinePose(ghostPose, { time, lift, art: actor.martialArt.id });
                fighter(ctx, x + dir * offset, side, ghostPose, time, weapon, fade * 0.22 * frame.opacity, lift, frame.sheathed, actor.martialArt.id);
            }
        }
        if (effects && (moving || dodging)) {
            const qinggong = actor.qinggong?.id;
            const shadows = multiPoseGhosts || frame.school ? 0 : qinggong === 'earth_root' ? 0 : qinggong === 'shadow_drift' || qinggong === 'shadow_fragrance' || qinggong === 'taxue_wuhen' || qinggong === 'luoxuan_jiuying' || qinggong === 'qimen_bagua_bu' || qinggong === 'jialuoluo_shenfa' ? 4 : qinggong === 'zongyun_ti' ? 3 : 2;
            for (let i = shadows; i > 0; i--) {
                const past = frameAt(side, Math.max(0, time - i * 35), turn);
                fighter(ctx, past.x, side, past.pose, time - i * 35, past.weapon, .18 / i * past.opacity, past.lift, past.sheathed, actor.martialArt.id);
            }
            const trace = Array.from({ length: 4 }, (_, i) => {
                const past = frameAt(side, Math.max(turn?.time || 0, time - i * 60), turn);
                return { x: past.x, y: 324 + past.lift };
            });
            if (frame.opacity > .1)
                drawArtFootwork(ctx, qinggong, x, dir, .85 * frame.opacity, time, trace, Math.max(1, Math.min(5, countAtMost(index.speedStacks[side], time))));
        }
        if (effects && !reducedMotion && frame.blink > .01) {
            ctx.save();
            ctx.globalAlpha = frame.blink * .45;
            for (let i = 0; i < 9; i++) {
                const spread = 12 + (1 - frame.opacity) * 26;
                const px = x + Math.sin(i * 2.4) * spread, py = 247 + lift + Math.cos(i * 2.4) * spread * .8;
                stroke(ctx, [[px - dir * 12, py + 8], [px + dir * 8, py - 10]], 1 + i % 3, '#495750');
            }
            ctx.restore();
        }
        const sashSamples = !effects || reducedMotion ? undefined : [frameAt(side, Math.max(turn?.time || 0, time - 105), turn)];
        // A recorded opening belongs behind its owner, even in older replays.
        if (effects && (!actor.qinggong?.id || actor.qinggong.id === 'swan_shadow')) {
            const opening = index.swanOpenings[side].find(e => e.time <= time && time - e.time < 1150);
            if (opening) drawArtTrigger(ctx, opening, frame, dir, frames[side === 'a' ? 'b' : 'a'], time - opening.time, reducedMotion);
        }
        const wheelThrown = attack?.martialArtId === 'wheel_wulun' && attack?.actor === side && local >= 340 && local <= 1280;
        const heldWeapon = frame.groundGear || wheelThrown || frame.school ? 'unarmed' : weapon;
        // Flex the painted shaft between the hands and socket, never the rig.
        const spear = edgeProfile && attack.actor === side && attack.martialArtId === 'staff_yuejiaqiang';
        const flex = spear && !reducedMotion ? 4.5 * Math.sin(impactAge * .037) *
            smooth((impactAge + 240) / 190) * (1 - smooth(impactAge / 280)) : 0;
        fighter(ctx, x, side, spear ? { ...pose, spearFlex: flex } : pose, figure && reducedMotion ? 0 : time, heldWeapon, frame.opacity, lift, frame.sheathed, actor.martialArt.id, sashSamples);
        if (frame.school) drawSchoolLayer(ctx, frame.school, true, effects, reducedMotion);
        else if (frame.arsenal) drawArsenalLayer(ctx, frame.arsenal, true, effects, reducedMotion);
        else if (frame.river) drawRiverLayer(ctx, frame.river, false, effects, reducedMotion);
        else if (frame.groundGear) paintRecovery(ctx, frame, dir, time);
        else drawRiverRest(ctx, actor.martialArt.id, frame, dir, time);
        if (effects && state.hp[side] > 0 && (state.markStacks?.[side] || 0) > 0) {
            const marks = Math.min(3, state.markStacks[side]);
            for (let mk = 0; mk < marks; mk++) {
                const ang = time * 0.0042 + (mk * Math.PI * 2) / marks;
                const mx = x + Math.cos(ang) * 36;
                const my = 246 + lift + Math.sin(ang) * 14;
                drawDharmaWheel(ctx, mx, my, 12, time * 0.026 + mk, 0.94, 0.88, 0, marks >= 2 ? 'vermilion' : 'gold', webEnhanced);
            }
        }
        if (!frame.groundGear && !frame.armed && weaponFor(actor) !== 'unarmed') {
            let disarm;
            const list = index.disarms[side];
            for (let i = list.length - 1; i >= 0; i--) {
                if (list[i].time <= time) { disarm = list[i]; break; }
            }
            const age = time - (disarm?.time || 0);
            const f = clamp(age / 430);
            ctx.save();
            ctx.translate(x - dir * (30 + f * 14), 230 + 94 * f - 40 * Math.sin(f * Math.PI));
            ctx.scale(dir, 1);
            ctx.rotate(f * 3.2);
            drawWeapon(ctx, weaponFor(actor), '#52574c', time, undefined, actor.martialArt.id === 'staff_yuejiaqiang' ? spearReady : undefined);
            ctx.restore();
        }
    }
    if (effects && attack?.actor && !brush && !river && !arsenal && !school) {
        const side = attack.actor;
        const actor = side === 'a' ? battle.attacker : battle.defender;
        const dir = side === 'a' ? 1 : -1;
        const frame = frames[side];
        const outcome = battle.events.find(e => e.action === attack.action && (e.cause === 'strike' || e.type === 'dodge'));
        const heights = { head: 190, chest: 230, abdomen: 259, arm: 240, leg: 291 };
        const y = heights[outcome?.bodyPartKey || 'chest'] || 230;
        const targetSide = side === 'a' ? 'b' : 'a';
        // A missed attack passes through the original position instead of tracking
        // the dodging fighter and looking like a successful hit.
        const targetX = outcome?.type === 'dodge' ? homeX(targetSide, width, extraDistance) + (pursuit ? pursuit.missOffset(time, turn) : 0) : frames[targetSide].x;
        const age = contactTime(time - attack.time, (outcome?.time || attack.time + 400) - attack.time, force.hold);
        const emission = outcome && time > outcome.time ? frameAt(side, outcome.time, turn) : frame;
        const sample = variant === 'current' ? sampleMove(attack) : undefined;
        const profile = variant === 'current' ? profileFor(attack) : undefined, weapon = weaponFor(actor);
        const ranged = weapon === 'needles' || weapon === 'zither';
        const foot = attack.weaponType === 'leg';
        const tipReach = ({ sword: 99, katana: 140, blade: 107, spear: actor.martialArt.id === 'staff_yuejiaqiang' ? spearReady : 140, flute: 86, brush: 45, chakram: 28, unarmed: 0, needles: 0, zither: 0, heavy_sword: 110, tokens: 43, whip: 184 })[weapon] || 0;
        const tipAt = (source) => {
            const joint = source.pose.points[foot ? 10 : 6];
            return [source.x + dir * (joint[0] + Math.cos(source.pose.sword) * tipReach), 324 + source.lift + joint[1] + Math.sin(source.pose.sword) * tipReach];
        };
        if (variant === 'current' && turn && swordSequenceFor(attack)) {
            const dt = (outcome?.time || turn.time + 950) - turn.time;
            const local = cutTime(time - turn.time, dt);
            drawSwordSequenceEffects(ctx, attack, local, t => tipAt(frameAt(side, time + t - local, turn)), dir, force);
        }
        if (attack.martialArtId === 'zither_duanzhi' && turn) {
            const index = qinNames.indexOf(attack.move);
            const contact = (outcome?.time || turn.time + 950) - turn.time;
            const destination = outcome?.type === 'dodge' ? targetX : frameAt(targetSide, outcome?.time || time, turn).x;
            if (index >= 0 && frame.armed)
                qinFX(ctx, index, qinTime(time - turn.time, contact), frame.x + dir * 40, destination, force.hit);
        }
        else if (attack.martialArtId === 'fist_qishang' && turn) {
            const contact = (outcome?.time ?? turn.time + 950) - turn.time;
            const receiver = frameAt(targetSide, time, turn);
            const sampleAt = t => ({ frame: frameAt(side, turn.time + qishangReplayTime(t, contact), turn) });
            if (frame.armed)
                qishangEffects(ctx, attack, qishangTime(time - turn.time, contact), sampleAt,
                    qishangBody(receiver, -dir).center, dir, Math.max(-1, impactAge / .68), force.hit, receiver);
        }
        else if (masterMoveFor(attack) && turn) {
            const sampleAt = (t) => {
                const pose = frameAt(side, turn.time + t, turn);
                const facingDir = dir * (pose.pose.facing || 1);
                const hand = pose.pose.points[6];
                const angle = pose.pose.sword;
                const world = (p) => [pose.x + facingDir * p[0], 324 + pose.lift + p[1]];
                const tipLocal = weapon === 'blade' ? [105, -24] : weapon === 'flute' ? [86, 0] : weapon === 'chakram' ? [28, 0] : weapon === 'unarmed' ? [12, 0] : [100, 0];
                return {
                    hand: world(hand),
                    rearHand: world(pose.pose.points[4]),
                    tip: world([hand[0] + Math.cos(angle) * tipLocal[0] - Math.sin(angle) * tipLocal[1], hand[1] + Math.sin(angle) * tipLocal[0] + Math.cos(angle) * tipLocal[1]]),
                    root: [pose.x, 324 + pose.lift],
                    frame: pose,
                };
            };
            const contactTarget = [outcome?.type === 'dodge' ? targetX : frameAt(targetSide, outcome?.time || time, turn).x, y];
            if (frame.armed || weapon === 'unarmed')
                drawMasterEffects(ctx, attack, time - turn.time, sampleAt, contactTarget, dir, impactAge, force.hit, width, webEnhanced);
        }
        else if (expandedMoveFor(attack) && turn) {
            const holy = attack.martialArtId === 'short_shenghuoling';
            const heavy = attack.martialArtId === 'sword_xuantie';
            const phoenix = attack.martialArtId === 'staff_bainiaochaofeng';
            const serpent = attack.martialArtId === 'whip_baimang';
            const contact = (outcome?.time ?? turn.time + 950) - turn.time;
            const sampleAt = t => {
                const pose = frameAt(side, turn.time + (holy ? holyReplayTime(t, contact) : heavy ? heavyReplayTime(t, contact) : phoenix ? phoenixReplayTime(t, contact, attack.move) : serpent ? serpentReplayTime(t, contact) : t), turn);
                if (holy) return holySample(pose, dir);
                if (heavy) return { tip: tipAt(pose), hand: [pose.x + dir * pose.pose.points[6][0], 324 + pose.lift + pose.pose.points[6][1]],
                    root: [pose.x, 324 + pose.lift], frame: pose };
                return { tip: tipAt(pose), root: [pose.x, 324 + pose.lift], frame: pose };
            };
            if ((!holy && !heavy && !phoenix && !serpent) || frame.armed)
                drawExpandedEffects(ctx, attack, holy ? holyTime(time - turn.time, contact) : heavy ? heavyTime(time - turn.time, contact) : phoenix ? phoenixTime(time - turn.time, contact, attack.move) : serpent ? serpentTime(time - turn.time, contact) : time - turn.time, sampleAt,
                    [(holy || heavy || phoenix || serpent) && outcome?.type === 'dodge' ? targetX : frameAt(targetSide, outcome?.time || time, turn).x, y], dir, impactAge, force.hit, webEnhanced);
        }
        else if (isNewMove(attack) && turn) {
            const sampleAt = (t) => {
                const pose = frameAt(side, turn.time + t, turn), hand = pose.pose.points[6], angle = pose.pose.sword;
                const world = (p) => [pose.x + dir * p[0], 324 + pose.lift + p[1]];
                const tip = weapon === 'blade' ? [104, -23] : [99, 0];
                return { hand: world(hand), tip: world([hand[0] + Math.cos(angle) * tip[0] - Math.sin(angle) * tip[1], hand[1] + Math.sin(angle) * tip[0] + Math.cos(angle) * tip[1]]), root: world([0, 0]) };
            };
            const contactTarget = [frameAt(targetSide, outcome?.time || time, turn).x, y];
            drawNewMartialEffects(ctx, attack.martialArtId === 'sword_danyu', time - turn.time, sampleAt, dir, impactAge, force.hit, force.force, contactTarget, newMoveFor(attack));
        }
        else if (edgeProfile && turn) {
            if (frame.armed && impactAge >= -335 && impactAge <= 403) {
                const sample = offset => frameAt(side, Math.max(turn.time, outcome.time + offset), turn);
                const contact = [force.hit ? frameAt(targetSide, outcome.time, turn).x : targetX, y];
                drawWeaponBrush(ctx, attack, edgeProfile, sample, contact, dir, impactAge, force, reducedMotion);
            }
        }
        else if (profile && turn && time - turn.time > 650 && impactAge < 570) {
            // Sample the same poses as the figure, so trails follow the actual tip.
            const trace = [];
            for (let i = 12; i >= 0; i--) {
                const past = frameAt(side, Math.max(turn.time + 650, time - i * 14), turn);
                // Don't bridge a hidden pose with ink during a disappearing step.
                if (past.opacity > 0) trace.push(tipAt(past));
                else trace.length = 0;
            }
            const thickness = weapon === 'spear' ? 16 : ranged ? 5 : foot ? 17 : 13;
            const fade = 1 - clamp((impactAge - 80) / 280);
            dryStroke(ctx, trace, thickness, themeColors[profile.theme], .72 * fade * frame.opacity);
            // Leave the burst at contact while the figure recovers, rather than
            // dragging the snow cloud back to the attacker's home position.
            const source = impactAge > 0 ? emission : frame;
            const tip = tipAt(source);
            const contactTarget = [outcome?.type === 'dodge' ? targetX : frameAt(targetSide, outcome?.time || time, turn).x, y];
            if (sample)
                drawSampleAccent(ctx, sample, tip, contactTarget, dir, impactAge, force);
            else
                drawMoveTheme(ctx, profile, tip, contactTarget, dir, impactAge, force);
            if (ranged)
                drawTechnique(ctx, techniqueFor(attack, actor), weapon, tip, contactTarget, dir, age, force.force);
        }
        else if (!profile && frame.followEdge && outcome) {
            followEdge(ctx, at => frameAt(side, at, turn), time, outcome, side);
        }
        else if (!profile) {
            drawTechnique(ctx, technique, weaponFor(actor), [emission.x + dir * 60, 236 + emission.lift], [targetX, y], dir, age, force.force);
        }
        if (!pursuit && !edgeProfile && attack.martialArtId !== 'zither_duanzhi' && !isNewMove(attack) && !expandedMoveFor(attack) && !masterMoveFor(attack) && (!profile || sample === 'kick' || sample === 'spear'))
            drawImpact(ctx, targetX, y, dir, impactAge, force, attack.action || 0);
    }
    if (beat) drawHeartGuard(ctx, frames[saved.target], saved.target === 'a' ? 1 : -1, beat, reducedMotion);
    if (effects && pursuit) pursuit.paint(ctx, time);
    for (const event of battle.events) {
        const age = time - event.time;
        if (age < 0 || age > (event.sourceSkill?.id === 'biyun_xinfa' ? 2600 : 1400))
            continue;
        const side = event.target || event.actor;
        if (!side)
            continue;
        const eventInfo = event.action !== undefined ? index.byAction.get(event.action) : undefined;
        const eventTurn = eventInfo?.turn;
        if (options.stance && event.type === 'guard' && event.sourceSkill?.id === 'shenzhao_jing' &&
            eventInfo?.fatalBlocks.some(e => e.target === side && e.time <= time))
            continue;
        if (options.stance && event.type === 'heal' && event.cause === 'fatal_block' && eventTurn) {
            // Toy already labels this event above the canvas.
            continue;
        }
        const x = frameAt(side, event.time, eventTurn).x;
        const otherSide = event.fromSide || (event.actor !== side ? event.actor : side === 'a' ? 'b' : 'a');
        // Reflection originates at the defender, while the HP event targets the attacker.
        const reflected = ['thorns', 'part_counter'].includes(event.cause);
        const covered = pursuit && force.hit && event.action === attack?.action && (reflected || event.type === 'guard');
        if (effects && !covered && event !== saved && !swanOpening(event)) {
            const owner = reflected ? otherSide : side;
            const visualEvent = event.effect === 'action_spd_stack' ? {...event, stacks: Math.min(5, countAtMost(index.speedStacks[owner], event.time))} : event;
            drawArtTrigger(ctx, visualEvent, frames[owner], owner === 'a' ? 1 : -1, frames[reflected ? side : otherSide] || frames[owner], age);
        }
        // The mobile HUD already shows these statuses beside the arena.
        if (options.stance && event.type === 'status_apply' && state.states[side].slice(-3).includes(event.status))
            continue;
        if (age > 850)
            continue;
        if (!['damage', 'heal', 'dodge', 'status_apply', 'turn_skip', 'passive_trigger', 'guard'].includes(event.type))
            continue;
        if (event.type === 'turn_skip' && (event.reason === 'fallen' ||
            (turn && turn.action !== event.action && sourceRecording(battle) !== battle && age > 410)))
            continue;
        const phase = age / 850;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (850 - age) / 200);
        if (effects && event.type === 'damage' && event.cause === 'mark_detonate' && age < 480) {
            const p = age / 480;
            const img = getWulunAsset('mandala-burst');
            if (img) {
                const sz = 110 + Math.sin(p * Math.PI * 0.5) * 120;
                ctx.save();
                ctx.translate(x, 232);
                ctx.rotate(age * 0.005);
                ctx.globalAlpha = Math.max(0, (1 - p) * 0.92);
                ctx.drawImage(img, -sz * 0.5, -sz * 0.5, sz, sz);
                ctx.restore();
            }
        }
        if (effects && !covered && event.type === 'damage' && event.cause !== 'strike' && age < 360) {
            ctx.fillStyle = event.cause === 'mark_detonate' ? '#d97706' : event.crit ? '#863b2d' : '#353c32';
            for (let i = 0; i < 9; i++) {
                const angle = i * 2.399 + (event.action || 0);
                const r = (13 + (age / 360) * 57) * (i % 3 + 1) / 3;
                ctx.beginPath();
                ctx.ellipse(x + Math.cos(angle) * r, 230 + Math.sin(angle) * r, 1.5 + i % 3, 1 + i % 2, angle, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        const text = event.type === 'damage' ? `${event.cause === 'mark_detonate' ? '梵轮炸裂 ' : event.crit ? '暴击 ' : ['thorns', 'part_counter'].includes(event.cause) ? '反震 ' : event.cause === 'deferred_damage' ? '暗劲 ' : event.cause === 'bleeding' ? '流血 ' : event.cause === 'poisoned' ? '毒伤 ' : ''}-${event.amount}` :
            event.type === 'heal' ? (event.cause === 'fatal_block' ? (event.sourceSkill?.id === 'bihai_xinjing' ? '碧波护心' : '神照护心') : `+${event.amount}`) : event.type === 'dodge' ? '闪' :
                event.type === 'guard' ? ((event.multiplier || 1) > 1 ? '罩门受创' : `${event.sourceSkill?.name || '真气'}护体`) :
                event.type === 'passive_trigger' ? (event.sourceSkill?.name || '身法触发') :
                event.status === 'stacking_offense' ? `龙象般若 ${event.stacks || 1}层` :
                event.duration === 0 ? (statusLabels[event.status] || '蓄势') + '释放' :
                ['wine','momentum'].includes(event.status) ? `${statusLabels[event.status]} ${event.stacks}层` :
                event.type === 'turn_skip' ? (event.reason === 'disarmed' ? (recoveryGear(side === 'a' ? battle.attacker : battle.defender) === 'unarmed' ? '重整架势' : '拾回兵刃') : '气机受阻') :
                    event.status === 'stacking_defense' ? `紫霞护体 ${event.stacks || 1}层` :
                    event.status === 'wheel_mark' ? `梵轮印 ${event.stacks || 1}层` : statusLabels[event.status || ''] || '运功';
        const bottomTypes = ['status_apply', 'turn_skip', 'passive_trigger', 'guard'];
        const bottomLabel = bottomTypes.includes(event.type);
        const actionEvents = eventInfo ? eventInfo.events : battle.events;
        const lane = actionEvents.filter(e => e.action === event.action && e.time < event.time && (bottomLabel
            ? bottomTypes.includes(e.type) && (e.target || e.actor) === side && event.time - e.time < 850 && !(e.type === 'turn_skip' && e.reason === 'fallen')
            : e.type === event.type && e.target === event.target)).length;
        const labelY = bottomLabel ? 340 + Math.min(lane, 3) * 25 : 145 - (event.type === 'heal' ? 25 : 0) - (event.cause === 'mark_detonate' ? 38 : Math.min(lane, 1) * 26);
        const major = event === outcome && force.heavy;
        const fontSize = pursuit && reflected ? 19 : major ? 34 : event.crit ? 29 : 24;
        const transform = pursuit && ctx.canvas?.width ? ctx.getTransform() : null;
        const ratio = transform ? ctx.canvas.width / width : 1;
        const scale = transform ? transform.a / ratio : 1;
        const size = pursuit ? fontSize * Math.max(.92, Math.min(1.22, scale)) / scale : fontSize;
        ctx.font = `${major || event.crit ? 'bold ' : ''}${size}px "STKaiti", "KaiTi", serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = event.type === 'heal' ? '#405b45' : event.type === 'damage' ? '#892f27' : '#353b32';
        ctx.strokeStyle = 'rgba(250,249,237,.88)';
        ctx.lineWidth = 3;
        let labelX = x;
        if (extraDistance || transform) {
            // The camera follows the attacker, but long status labels must
            // remain readable even when their owner dodges to the margin.
            const { a, e } = transform || ctx.getTransform();
            const pad = measureLabelWidth(ctx, text, major || event.crit, size) / 2 + 6;
            if (pursuit && reflected && outcome?.target && outcome.action === event.action) {
                const main = frameAt(outcome.target, outcome.time, eventTurn).x;
                const gap = pad + (outcome.crit ? 83 : 53);
                labelX = side === 'a' ? Math.min(x, main - gap) : Math.max(x, main + gap);
            }
            labelX = Math.max(pad - e / a, Math.min(labelX, (ctx.canvas.width - e) / a - pad));
        }
        let baseline = labelY - phase * 22;
        if (transform?.d) {
            // Keep the HTML move title clear as the lens closes in. Work in
            // paper units here, independent of the canvas backing resolution.
            const minY = (width <= 600 ? 74 : 59) + size * scale;
            baseline = Math.max((minY * ratio - transform.f) / transform.d,
                Math.min(baseline, (407 * ratio - transform.f) / transform.d));
        }
        ctx.strokeText(text, labelX, baseline);
        ctx.fillText(text, labelX, baseline);
        ctx.restore();
    }
    if (webEnhanced && effects && !reducedMotion) {
        drawWebSceneForeground(ctx, width, time, sceneTheme, windImpulse);
    }
    ctx.restore();
    if (shot?.veil) vignette(ctx, width, shot);
}
