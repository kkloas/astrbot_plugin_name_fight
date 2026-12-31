// Only Toy opts into deferred requests. Standalone renderers, Web and Bot
// keep their existing eager decode and no-argument waitForBattleAssets().
export const selectiveInk = typeof __TOY_SELECTIVE_INK__ !== 'undefined' && __TOY_SELECTIVE_INK__;
const sprites = new Map();
const sheets = {
    short_panguanbi: ['judge-flourish'],
    hidden_baoyulihua: ['blossom'],
    whip_baimang: ['python-wash', 'whip-sweep'],
    sword_xuanmo: ['fissure'],
    blade_chixiao: ['crescent', 'fissure'],
    palm_xianglong: ['dragon-surge', 'palm-burst', 'ground-quake'],
    claw_jiuyin: ['jiuyin-claw', 'jiuyin-sky-claw', 'claw-rend', 'jiuyin-vortex', 'jiuyin-neigong'],
    flute_yuxiao: ['bihai-wave', 'yuxiao-sonic', 'taohua-petals'],
    wheel_wulun: ['dharma-wheel', 'wheel-saw', 'mandala-burst', 'orbit'],
    fist_zuixian: ['wine'],
    umbrella_yanyu: ['rain'],
    hammer_duanyue: ['stone'],
    jiuyin_zhenjing: ['jiuyin-neigong'],
    bihai_xinjing: ['bihai-neigong'],
    longxiang_banruo: ['longxiang-phantom'],
    swan_shadow: ['swan-wing'],
    luoxuan_jiuying: ['luoxuan-step'],
    qimen_bagua_bu: ['qimen-step'],
    jialuoluo_shenfa: ['jialuoluo-wing'],
};

export function inkAsset(name, url) {
    if (typeof Image === 'undefined') return null;
    if (!sprites.has(name)) {
        const image = new Image();
        if (selectiveInk && name === 'heart-lotus') image.fetchPriority = 'low';
        if (!selectiveInk) image.src = url.href;
        sprites.set(name, {image, url});
    }
    return sprites.get(name).image;
}

function decode(sprite) {
    if (!sprite || sprite.ready) return sprite?.ready;
    const {image, url} = sprite;
    if (!image.src) image.src = url.href;
    const decoded = image.decode ? image.decode() : new Promise((resolve, reject) => {
        if (image.complete) return image.naturalWidth ? resolve() : reject();
        image.onload = resolve;
        image.onerror = reject;
    });
    sprite.ready = decoded.catch(() => {
        // A network miss must not stall the controls. Retry on the next replay.
        sprite.ready = undefined;
        image.removeAttribute('src');
    });
    return sprite.ready;
}

export function prepareInkAsset(name) {
    return decode(sprites.get(name));
}

export function prepareInk(battle) {
    if (!battle) return Promise.all(Array.from(sprites.values(), decode));
    const ids = new Set();
    for (const side of [battle.attacker, battle.defender]) {
        ids.add(side?.martialArt?.id);
        ids.add(side?.neigong?.id);
        ids.add(side?.qinggong?.id);
    }
    const names = new Set();
    for (const event of battle.events ?? []) {
        ids.add(event.martialArtId);
        ids.add(event.sourceSkill?.id);
        if (event.cause === 'mark_detonate') ids.add('wheel_wulun');
        // Only these two sword forms draw the large kun/peng paintings.
        // For older reports without a move index, keep both available.
        if (event.type === 'attack' && event.martialArtId === 'sword_xiaoyaowuxiang') {
            const index = event.moveIndex;
            if (index === 0 || index === 7 || index == null) names.add('xiaoyao-kun');
            if (index === 7 || index == null) names.add('xiaoyao-peng');
        }
        if (event.type === 'heal' && event.cause === 'fatal_block' && event.sourceSkill?.id !== 'bihai_xinjing') {
            names.add('heart-lotus');
        }
    }
    for (const id of ids) for (const name of sheets[id] ?? []) names.add(name);
    return Promise.all(Array.from(names, name => decode(sprites.get(name))));
}
