import { schoolIndex, schoolSounds } from './battle/threeSchools/timeline.js';

// The browser receives only the packaged effects bank. No network requests,
// music or user audio are involved in rendering the bot replay.
export async function battlePcm(events, milliseconds, encoded, bank) {
    const rate = 24000;
    const ctx = new OfflineAudioContext(1, milliseconds * rate / 1000, rate);
    const data = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
    const buffer = await ctx.decodeAudioData(data.buffer);
    const turns = new Map(), impacts = new Map();
    for (const event of events) {
        if (event.type === 'turn_start') turns.set(event.action, event.time);
        if (event.type === 'dodge' || (event.type === 'damage' && event.cause === 'strike'))
            impacts.set(event.action, event);
    }
    for (const event of events) {
        if (event.type !== 'attack') continue;
        const index = schoolIndex(event), outcome = impacts.get(event.action);
        if (!outcome) continue;
        const turn = turns.get(event.action) ?? Math.max(0, event.time - 550);
        const list = index >= 0 ? schoolSounds(index, turn, outcome) : [
            {id: 'swing', time: outcome.time - 150, volume: .38, rate: 1},
            {id: outcome.type === 'dodge' ? 'dodge' : 'punch', time: outcome.time,
                volume: outcome.type === 'dodge' || outcome.amount > 0 ? .45 : 0, rate: 1}
        ];
        for (const {id, time, volume, rate: speed, trim = 0} of list) {
            const [offset, length] = bank[id];
            const voice = ctx.createBufferSource(), gain = ctx.createGain();
            voice.buffer = buffer;
            voice.playbackRate.value = speed;
            gain.gain.value = volume;
            voice.connect(gain).connect(ctx.destination);
            voice.start(Math.max(0, time / 1000), offset + trim, length - trim);
        }
    }
    const track = (await ctx.startRendering()).getChannelData(0);
    const pcm = new Uint8Array(Int16Array.from(track, x => Math.tanh(x) * 32000).buffer);
    let raw = '';
    for (let start = 0; start < pcm.length; start += 8192)
        raw += String.fromCharCode(...pcm.subarray(start, start + 8192));
    return btoa(raw);
}
