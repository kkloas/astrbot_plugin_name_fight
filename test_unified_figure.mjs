import assert from 'node:assert/strict';
import { draw } from './web_animation/battle/InkStage.js';
import { inkFighter } from './web_animation/battle/curvedFigure.js';
import { drawMasterFigure } from './web_animation/battle/wuxiaMasterArts.js';

// Compare actual paint operations, including colors and historical sash samples.
function trace(battle, t, options) {
    const ops = [];
    const ctx = new Proxy({ globalAlpha: 1 }, {
        get(obj, key) {
            if (key in obj) return obj[key];
            return (...args) => {
                ops.push([key, ...args]);
                if (key === 'measureText') return { width: 30 };
                if (key.startsWith('create')) return { addColorStop: (...stop) => ops.push(['stop', ...stop]) };
            };
        },
        set(obj, key, value) {
            if (typeof value !== 'object') ops.push([key, value]);
            obj[key] = value;
            return true;
        },
    });
    draw(ctx, battle, t, 1000, false, true, 'mixed', options);
    return ops;
}

const martialArt = { id: 'short_shenghuoling', name: '圣火令', type: 'short' };
const actor = name => ({ name, martialArt, stats: { hp: 1000, spd: 60 }, qinggong: { id: 'shadow_drift' } });
for (const side of ['a', 'b']) {
    const action = { action: 1, actor: side, target: side === 'a' ? 'b' : 'a' };
    const battle = {
        attacker: actor('甲'), defender: actor('乙'),
        events: [
            { type: 'battle_start', time: 0 },
            { type: 'turn_start', time: 0, ...action },
            { type: 'attack', time: 550, ...action, martialArtId: martialArt.id, moveIndex: 7, weaponType: 'short' },
            { type: 'dodge', time: 950, ...action },
            { type: 'turn_end', time: 1600, action: 1 },
            { type: 'battle_end', time: 2000 },
        ],
    };
    for (const webEnhanced of [false, true]) {
        for (const t of [0, 640, 855, 968, 1170, 1675]) {
            const expected = trace(battle, t, { webEnhanced, figure: inkFighter });
            for (const color of ['#aa3221', '#236965'])
                assert.ok(expected.some(op => op.includes(color)), 'missing side-specific ribbon');
            assert.deepEqual(trace(battle, t, { webEnhanced }), expected);
            assert.deepEqual(trace(battle, t, { webEnhanced, figure: drawMasterFigure }), expected);
        }
    }
}
console.log('Shared fighter, both sides and replay modes passed.');
