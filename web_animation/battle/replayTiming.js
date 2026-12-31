// A presentation clock, never a combat rule. Only remove time from a
// recorded inactive turn with a known successor. A replay may contain
// multiple skips, simultaneous status effects or no following attack.
const displayed = new WeakMap();
const source = new WeakMap();
const originalTime = new WeakMap();

export function sourceRecording(battle) {
    return source.get(battle.events[0]) || battle;
}
export function recordedTime(event) {
    return originalTime.get(event) ?? event.time;
}
export function playbackBattle(battle) {
    if (!battle) return battle;
    const cached = displayed.get(battle);
    if (cached?.events === battle.events) return cached.result;
    const events = battle.events, turns = [];
    for (const e of events) {
        if (e.type === 'turn_start') turns.push({ start: e, last: e.time });
        const turn = turns.at(-1);
        if (!turn || e.action !== turn.start.action) continue;
        if (e.type === 'attack') turn.attack = e;
        if (e.type === 'turn_skip') turn.skip = e;
        if (e.type === 'turn_end') turn.end = e;
        if (!turn.end) turn.last = e.time;
    }
    const cuts = [];
    for (const [i, turn] of turns.entries()) {
        const { start, skip, end, last } = turn, next = turns[i + 1];
        if (!next || !end || !skip || turn.attack || skip.actor !== start.actor ||
            !['stunned', 'disarmed'].includes(skip.reason)) continue;
        const span = next.start.time - start.time;
        // Retain passive damage, heals, speed triggers and snapshot order.
        // A quick fighter needs to close the grip before their own first
        // attack frame. An incoming attack can overlap the rising guard.
        const own = next.start.actor === start.actor;
        const keep = Math.max(last - start.time + 190,
            !next.attack ? 800 : own ? skip.reason === 'disarmed' ? 740 : 540 : 300);
        if (span <= keep || end.time <= last || end.time >= next.start.time) continue;
        cuts.push({ from: last, end: end.time, to: next.start.time,
            saved: span - keep, close: start.time + keep - 160 });
    }
    if (!cuts.length) {
        displayed.set(battle, { events, result: battle });
        return battle;
    }
    function project(t) {
        let elapsed = 0;
        for (const c of cuts) {
            if (t <= c.from) break;
            if (t < c.to) {
                const [a, b, x, y] = t <= c.end
                    ? [c.from, c.end, c.from, c.close]
                    : [c.end, c.to, c.close, c.to - c.saved];
                return Math.round(x + (t - a) * (y - x) / (b - a)) - elapsed;
            }
            elapsed += c.saved;
        }
        return t - elapsed;
    }
    const result = { ...battle, events: events.map(e => {
        const v = { ...e, time: project(e.time) };
        if (e.endTime != null) v.endTime = project(e.endTime);
        originalTime.set(v, e.time);
        return v;
    }) };
    // visualBattle may substitute just the move label on a copy. Both
    // streams retain the first event and share the same clock.
    source.set(result.events[0], battle);
    displayed.set(battle, { events, result });
    displayed.set(result, { events: result.events, result });
    return result;
}
