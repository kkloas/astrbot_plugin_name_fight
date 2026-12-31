export const statusLabels = {
    bleeding: '流血', poisoned: '中毒', stunned: '眩晕', slowed: '迟缓',
    weakened: '虚弱', disarmed: '缴械', armor_broken: '破甲', crisis_defense: '护体',
    deferred_damage: '蓄积暗劲', stacking_defense: '紫霞护体',
    wine: '醉意', canopy: '伞势', riposte: '回锋', momentum: '锤势',
    stacking_offense: '龙象般若', wheel_mark: '梵轮印',
    next_attack_bonus: '蓄势', action_spd_stack: '身法提速',
};
export const victoryLabels = { quick: '速战速决', dominant: '从容取胜', standard: '胜负已分', clutch: '险中取胜', judged: '略胜半筹', draw: '不分胜负' };
export function stateAt(battle, time) {
    const hp = {
        a: battle.attacker.currentHp ?? battle.attacker.stats.hp,
        b: battle.defender.currentHp ?? battle.defender.stats.hp,
    };
    const states = { a: [], b: [] };
    const weaponsReady = { a: true, b: true };
    const stacks = { a: 0, b: 0 };
    const markStacks = { a: 0, b: 0 };
    const offenseStacks = { a: 0, b: 0 };
    const gauge = { a: 0, b: 0 };
    const speeds = { a: battle.attacker.stats.spd || 0, b: battle.defender.stats.spd || 0 };
    let hasGauge = false;
    const logs = [];
    let turn;
    let ended = false;
    for (const event of battle.events) {
        if (event.time > time)
            break;
        if (event.target && event.hpAfter !== undefined)
            hp[event.target] = event.hpAfter;
        if (event.type === 'damage' && event.cause === 'mark_detonate' && event.target) {
            markStacks[event.target] = 0;
            states[event.target] = states[event.target].filter(s => s !== 'wheel_mark');
        }
        if (event.type === 'turn_start')
            turn = event;
        if (event.gauge) {
            hasGauge = true;
            if (event.type === 'gauge_charge' && event.gaugeFrom && event.endTime !== undefined) {
                const phase = Math.max(0, Math.min(1, (time - event.time) / Math.max(1, event.endTime - event.time)));
                for (const side of ['a', 'b'])
                    gauge[side] = event.gaugeFrom[side] + (event.gauge[side] - event.gaugeFrom[side]) * phase;
            }
            else
                Object.assign(gauge, event.gauge);
        }
        if (event.speeds)
            Object.assign(speeds, event.speeds);
        if (event.target && event.gaugeValue !== undefined)
            gauge[event.target] = event.gaugeValue;
        if (event.target && event.speedAfter !== undefined)
            speeds[event.target] = event.speedAfter;
        if (['status_apply', 'passive_trigger'].includes(event.type) && event.target && event.status) {
            if (event.status === 'stacking_defense')
                stacks[event.target] = event.stacks || 1;
            if (event.status === 'stacking_offense')
                offenseStacks[event.target] = event.stacks || 1;
            if (event.status === 'wheel_mark')
                markStacks[event.target] = event.stacks || 1;
            if (event.duration === 0)
                states[event.target] = states[event.target].filter(k => k !== event.status);
            else if (!states[event.target].includes(event.status))
                states[event.target].push(event.status);
            if (event.status === 'disarmed')
                weaponsReady[event.target] = false;
        }
        if (event.weaponsReady)
            Object.assign(weaponsReady, event.weaponsReady);
        if (event.states) {
            states.a = event.states.a.filter(s => s.duration > 0).map(s => s.type);
            states.b = event.states.b.filter(s => s.duration > 0).map(s => s.type);
        }
        if (event.type === 'battle_end') {
            ended = true;
            if (event.final) {
                hp.a = event.final.a.hp;
                hp.b = event.final.b.hp;
            }
        }
        logs.push(...(event.logs || []));
    }
    return { hp, states, weaponsReady, stacks, markStacks, offenseStacks, gauge, speeds, hasGauge, logs, turn, ended };
}
const replayCache = new WeakMap();
function sameEvents(cached, events) {
    if (!cached || cached.events !== events || cached.refs.length !== events.length)
        return false;
    for (let i = 0; i < events.length; i++)
        if (cached.refs[i] !== events[i])
            return false;
    return true;
}
function replayIndex(battle) {
    const cached = replayCache.get(battle);
    if (sameEvents(cached, battle.events))
        return cached;
    const charges = [];
    const turns = [];
    const gaugeResets = { a: [], b: [] };
    const speedChanges = { a: [], b: [] };
    for (const event of battle.events) {
        if (event.type === 'turn_start')
            turns.push(event);
        if (event.type === 'gauge_charge' && event.endTime !== undefined)
            charges.push(event);
        if (event.target && event.gaugeValue !== undefined)
            gaugeResets[event.target].push(event.time);
        for (const side of ['a', 'b']) {
            const next = event.speeds?.[side] ?? (event.target === side ? event.speedAfter : undefined);
            if (next !== undefined)
                speedChanges[side].push({ time: event.time, speed: next });
        }
    }
    const index = { events: battle.events, refs: battle.events.slice(), charges, turns, gaugeResets, speedChanges };
    replayCache.set(battle, index);
    return index;
}
export function turnAt(battle, time) {
    const { turns } = replayIndex(battle);
    let lo = 0, hi = turns.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (turns[mid].time <= time)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo > 0 ? turns[lo - 1] : undefined;
}
export function initiativeAt(battle, time, state = stateAt(battle, time)) {
    const gauge = { ...state.gauge };
    const { charges, gaugeResets, speedChanges } = replayIndex(battle);
    let lo = 0, hi = charges.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (charges[mid].endTime <= time)
            lo = mid + 1;
        else
            hi = mid;
    }
    const index = lo;
    const charge = charges[index];
    if (!charge?.gauge || !charge.gaugeFrom)
        return gauge;
    const start = index > 0 ? charges[index - 1].endTime : charge.time;
    // Spread the next recorded tick accumulation across the preceding animation,
    // rather than squeezing it into the short gap between two turns. Resource
    // boosts and actual speed changes rebase the interpolation immediately.
    const rawProgress = time < charge.time ? 0 : Math.max(0, Math.min(1, (time - charge.time) / Math.max(1, charge.endTime - charge.time)));
    const cutoff = Math.min(time, charge.time);
    for (const side of ['a', 'b']) {
        let origin = start;
        for (const t of gaugeResets[side]) {
            if (t > cutoff)
                break;
            if (t > origin)
                origin = t;
        }
        const changes = speedChanges[side];
        const baseSpeed = (side === 'a' ? battle.attacker : battle.defender).stats.spd || 1;
        const integral = (end) => {
            if (end <= origin)
                return 0;
            let speed = baseSpeed;
            let cursor = origin, total = 0;
            for (const item of changes) {
                if (item.time > end)
                    break;
                if (item.time > origin) {
                    total += (item.time - cursor) * speed;
                    cursor = item.time;
                }
                speed = item.speed;
            }
            return total + (end - cursor) * speed;
        };
        const progress = Math.max(0, Math.min(1, integral(time) / Math.max(1, integral(charge.endTime))));
        gauge[side] += (charge.gauge[side] - charge.gaugeFrom[side]) * (progress - rawProgress);
    }
    return gauge;
}
