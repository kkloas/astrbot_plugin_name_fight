import { isNewArt } from './newMartialMotion.js';
import { isExpandedArt } from './expandedArts.js';
import { isMasterArt } from './wuxiaMasterArts.js';
import { sourceRecording, recordedTime } from './replayTiming.js';
const seeds = new WeakMap();
// Keep the authored grip throughout a sword or sabre exchange. Older replays
// may only carry the art id. The jade flute uses its own short sword forms.
const bladeForms = new Set([
    'sword_falling_plum', 'sword_huashan', 'blade_chengyun', 'sword_danyu', 'blade_jingchao',
    'sword_ittoryu', 'sword_xiaoyaowuxiang', 'sword_xuantie', 'sword_xuanmo', 'blade_chixiao', 'flute_yuxiao',
]);
export const usesBladeMotion = event => bladeForms.has(event?.martialArtId);
function hash(text, seed = 2166136261) {
    let n = seed;
    for (let i = 0; i < text.length; i++)
        n = Math.imul(n ^ text.charCodeAt(i), 16777619);
    n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
    n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
    return (n ^ (n >>> 16)) >>> 0;
}
// Recorded combat already contains randomness. A cosmetic hash gives each action
// a 50/50 choice without combat RNG calls or frame-dependent random selection.
// Equal recordings retain their choices even after JSON round trips.
export function motionVariantFor(battle, event, mode = 'mixed') {
    if (isNewArt(event?.martialArtId) || isExpandedArt(event?.martialArtId) || isMasterArt(event?.martialArtId))
        return 'current';
    if (mode === 'mixed' && (usesBladeMotion(event) ||
        ['hidden_baoyulihua','hammer_duanyue','staff_yuejiaqiang'].includes(event?.martialArtId)))
        return 'current';
    if (mode !== 'mixed')
        return mode;
    if (!event)
        return 'current';
    battle = sourceRecording(battle);
    let seed = seeds.get(battle);
    if (seed === undefined) {
        seed = hash(JSON.stringify([battle.attacker, battle.defender, battle.events]));
        seeds.set(battle, seed);
    }
    const key = JSON.stringify([event.action, event.actor, recordedTime(event), event.martialArtId, event.move]);
    return hash(key, seed) < 0x80000000 ? 'legacy' : 'current';
}
