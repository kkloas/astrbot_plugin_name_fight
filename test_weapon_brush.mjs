import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawWeaponBrush, hasWeaponBrush } from './web_animation/battle/weaponBrush.js';
import { profileFor } from './web_animation/battle/moveProfiles.js';
import { drawArtFootwork } from './web_animation/battle/innerLightEffects.js';

const weapons = { sword_ittoryu:'katana', sword_xiaoyaowuxiang:'sword', staff_yuejiaqiang:'spear' };
function record(draw) {
    const calls = [];
    let depth = 0;
    const ctx = new Proxy({}, {
        get: (_, name) => (...args) => {
            if (name==='save') depth++;
            if (name==='restore') assert.ok(--depth>=0);
            assert.ok(args.every(x=>typeof x!=='number' || Number.isFinite(x)));
            calls.push([name,...args]);
        },
    });
    draw(ctx);
    assert.equal(depth,0);
    return calls;
}

const arts = JSON.parse(readFileSync(new URL('./configs/martial_arts.json',import.meta.url)));
let moves=0;
for (const art of arts) for (const {name} of art.moves) {
    const attack = { martialArtId:art.id,move:name };
    assert.equal(hasWeaponBrush(attack),art.id in weapons);
    if (!hasWeaponBrush(attack)) continue;
    moves++;
    for (const dir of [1,-1]) {
        const sample = t => ({
            x:300+dir*t*.25, lift:0, armed:true, opacity:1, weapon:weapons[art.id],
            pose:{ lean:.1, roll:.05, points:{2:[0,-78],6:[55,-104]}, sword:t*.005 },
        });
        const paint = (age,hit) => record(c=>drawWeaponBrush(c,attack,profileFor(attack),sample,
            [300+dir*155,230],dir,age,{hit,force:hit ? .3 : 0},false));
        const before=paint(-83,true);
        assert.ok(before.some(([f])=>f==='fill'));
        assert.ok(paint(245,true).some(([f])=>f==='fill'),name);
        assert.ok(!paint(245,false).some(([f])=>f==='fill'),name);
        assert.deepEqual(paint(-83,true),before);
    }
}
assert.equal(moves,24);
for (const id of ['cloud_step','shadow_drift','lightning_flash']) for(const dir of [1,-1]) {
    const trail = dx => record(c=>drawArtFootwork(c,id,240,dir,.85,709,
        [0,1,2,3].map(j=>({x:240-dx*j,y:324}))));
    for (const dx of [dir*30,-dir*30]) {
        const calls=trail(dx);
        assert.deepEqual(calls.find(([f])=>f==='scale'),['scale',Math.sign(dx),1]);
        assert.deepEqual(calls,trail(dx));
    }
}
console.log('24 moves, contact vs dodge, replay seeks and 3 mirrored foot trails passed.');
