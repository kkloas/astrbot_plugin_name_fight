import { dryStroke, flick } from './dryBrush.js';
import { bossFigure } from './bossFigure.js';
import { inkAsset, prepareInkAsset, selectiveInk } from './inkAssets.js';

// Presentation metadata never changes combat events or their displayed names.
const visualCache = new WeakMap();
export function visualBattle(battle) {
    if (visualCache.has(battle)) return visualCache.get(battle);
    if (!battle.events.some(event => event.visualMove)) {
        visualCache.set(battle, battle);
        return battle;
    }
    const visual = { ...battle, events: battle.events.map(event => event.visualMove ? { ...event, move: event.visualMove } : event) };
    visualCache.set(battle, visual);
    visualCache.set(visual, visual);
    return visual;
}

// Keep the sheet out of ordinary Web battles. Headless Bot capture also waits
// here without a battle argument, before the first frame is requested.
let dragon;
// Raw Bot/Spectator modules resolve against their own directory. Only the Web
// entry registers a bundled URL, so the Toy build carries no boss sheet.
const nativeSheet = './assets/boss-dragon-wake.png';
let dragonUrl;
export function setBossDragonUrl(url) {
    dragonUrl = url;
}
export function waitForBossAssets(battle) {
    if (selectiveInk || (battle && ![battle.attacker, battle.defender].some(f => f?.bossKey === 'dragon_chief_phase2'))) return;
    dragon = inkAsset('dragon-chief', dragonUrl ?? new URL(nativeSheet, import.meta.url));
    return prepareInkAsset('dragon-chief');
}

function weaponTip(frame, dir) {
    const {pose, x, lift} = frame;
    const [u,v] = pose.points[6];
    const lean = pose.lean || 0;
    const sword = pose.sword + lean;
    return [x + dir * (pose.facing || 1) * (u * Math.cos(lean) - v * Math.sin(lean) + Math.cos(sword) * 99),
        324 + lift + v * Math.cos(lean) + u * Math.sin(lean) + Math.sin(sword) * 99];
}

function dragonWash(ctx, x, y, dir, width, alpha, slope) {
    if (!dragon?.complete || !dragon.naturalWidth || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.rotate(slope);
    const height = width * dragon.naturalHeight / dragon.naturalWidth;
    ctx.drawImage(dragon, -.91 * width, -.53 * height, width, height);
    ctx.restore();
}

export function drawBossPresence(ctx, battle, side, frame, time, state, attack, outcome, frameAt, reducedMotion) {
    const actor = side === 'a' ? battle.attacker : battle.defender;
    if (!bossFigure(actor.bossKey) || state.hp[side] <= 0) return;
    const chief = actor.bossKey === 'dragon_chief_phase2';
    const color = chief ? '#146855' : '#a03020';
    const dir = side === 'a' ? 1 : -1;
    const {x, lift} = frame;
    ctx.save();
    ctx.globalAlpha *= frame.opacity;
    if (!reducedMotion && battle.boss?.intro && time < 1300) {
        const f = time / 1300;
        const a = Math.sin(f * Math.PI);
        if (chief) dragonWash(ctx, x + dir * (12 + 108 * f), 230 - 58 * f, dir, 252, a * .42, -.13);
        for (const d of [-1,1]) {
            dryStroke(ctx, [[x,322],[x + d * 47,319],[x + d * (60 + f * 75),315 - f * 13]], 6, color, a * .48);
        }
    }
    if (frame.armed && !frame.sheathed && attack?.actor === side && outcome) {
        // Anchor the wake to the blade in replay time. A miss never produces
        // an impact at the dodging player's position.
        const age = time - outcome.time;
        if (age >= -420 && age < 320) {
            const end = Math.min(time, outcome.time + 90);
            const sample = at => weaponTip(frameAt(side, Math.max(at, state.turn.time), state.turn), dir);
            const tip = sample(end);
            const fade = Math.max(0, Math.min(1, (age + 420) / 300, (320 - age) / 260));
            if (age < 0 && !reducedMotion) {
                const p = -age / 420;
                for (let i = 0; i < 5; i++) {
                    const t = i * 2.4 - p;
                    flick(ctx, [tip[0] + dir * Math.cos(t) * p * 37, tip[1] + Math.sin(t) * p * 32], tip,
                        fade * 3, i % 2 ? color : '#c69c4c');
                }
            }
            if (age > -290) {
                const tail = Array.from({length:7}, (_, i) => sample(end - (6 - i) * 21));
                dryStroke(ctx, tail, chief ? 18 : 11, color, fade * .64);
                dryStroke(ctx, tail, 4, '#d3ab59', fade * .9);
                if (chief && !reducedMotion) {
                    const pitch = Math.max(-.38, Math.min(.38, (tip[1] - tail[0][1]) / 210));
                    // Raise the snout just clear of the blade; keep the crest below the title.
                    const y = Math.max(119, tip[1] - 39);
                    dragonWash(ctx, tip[0] + dir * 13, y, dir, attack.moveIndex === 7 ? 346 : 289,
                        fade * Math.min(1, (age + 290) / 136) * .91, pitch * .55);
                }
            }
            if (age >= 0 && outcome.type === 'damage' && outcome.amount > 0) {
                const target = frameAt(attack.target, outcome.time, state.turn);
                const root = [target.x, 324 + target.lift + target.pose.points[1][1] + 25];
                const f = age / 320;
                ctx.globalAlpha *= (1-f) * (reducedMotion ? .42 : .94);
                for (let i = 0; i < (reducedMotion ? 3 : 10); i++) {
                    const t = i * 2.4 + (attack.moveIndex || 0);
                    const r = (20 + f * (chief ? 69 : 42)) * (1 - i * .045);
                    flick(ctx, root, [root[0]+dir*(Math.cos(t)+.28)*r, root[1]+Math.sin(t)*r],
                        (1-f)*(i%2 ? 4 : 6), i%2 ? color : '#dcac51');
                }
            }
        }
    }
    const heal = battle.events.find(e => e.type === 'heal' && e.target === side && time >= e.time && time - e.time < 900);
    if (heal) {
        const f = (time - heal.time) / 900;
        ctx.globalAlpha = (1-f)*frame.opacity*.77;
        for (let i = 0; i < 7; i++) {
            const u = x + Math.sin(i * 2.4) * 36, v = 310 + lift - f * 95 - i * 3;
            flick(ctx, [u,v], [u+5, v-14], 4, '#198566');
        }
    }
    ctx.restore();
}

export function drawBossBackdrop(ctx, battle, width) {
    if (!battle.boss) return;
    const chief = battle.boss.phase === 2;
    const side = battle.attacker?.bossKey ? -1 : 1;
    const x = width * (.5 + side * .25);
    ctx.save();
    ctx.globalAlpha *= .15;
    if (chief) {
        // Echo the dragon in the hillside, leaving the foreground blade crisp.
        dragonWash(ctx, x - side * 128, 192, -side, 360, .65, -.18);
    } else {
        ctx.translate(x, 0);
        for (const d of [-1, 1]) {
            ctx.save();
            ctx.scale(d, 1);
            ctx.fillStyle = '#513124';
            ctx.beginPath();
            ctx.moveTo(-1,111);
            ctx.bezierCurveTo(33,116,96,156,137,119);
            ctx.quadraticCurveTo(123,149,95,152);
            ctx.lineTo(89,326);
            ctx.lineTo(80,326);
            ctx.lineTo(75,162);
            ctx.lineTo(-1,162);
            ctx.fill();
            flick(ctx, [0,175], [108,171], 6, '#513124');
            ctx.restore();
        }
    }
    ctx.restore();
}
