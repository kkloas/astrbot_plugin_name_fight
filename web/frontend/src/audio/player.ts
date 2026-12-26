import effectsCues from './cues.json';
import schools from './schools.json';
import arts from './arts.json';
import arsenal from './arsenal.json';
const cues = {...effectsCues,...schools,...arts,...arsenal};
const needles = {
  flight0: new URL('./flight0.wav', import.meta.url),
  flight1: new URL('./flight1.wav', import.meta.url),
  steel: new URL('./steel.wav', import.meta.url),
};

const tracks = {
  home: new URL('./home.mp3', import.meta.url),
  duel: new URL('./duel.mp3', import.meta.url),
  rank: new URL('./rank.mp3', import.meta.url),
  boss: new URL('./boss.mp3', import.meta.url),
  win: new URL('./win.mp3', import.meta.url),
  loss: new URL('./loss.mp3', import.meta.url),
  ...needles,
  arsenal: new URL('./arsenal.mp3', import.meta.url),
  arts: new URL('./arts.mp3', import.meta.url),
  schools: new URL('./schools.mp3', import.meta.url),
  effects: new URL('./effects.mp3', import.meta.url),
};
export type Cue = keyof typeof cues | keyof typeof needles;
export type Music = Exclude<keyof typeof tracks, 'effects' | 'schools' | 'arts' | 'arsenal' | keyof typeof needles>;
export type Mix = {music:number; effects:number; muted:boolean};

export function preferences(): Mix {
  const fallback = {music:35, effects:70, muted:false};
  try {
    const data = JSON.parse(localStorage.getItem('namefight.audio.v1') || '{}');
    for (const key of ['music','effects'] as const)
      if (Number.isFinite(data[key])) fallback[key] = Math.max(0, Math.min(100, data[key]));
    fallback.muted = data.muted === true;
  } catch { /* Storage can be disabled in embedded browsers. */ }
  return fallback;
}

class Player {
  private ctx?: AudioContext;
  private music?: GainNode;
  private effects?: GainNode;
  private duck?: GainNode;
  private mix = preferences();
  private score?: Music;
  private source?: { node:AudioBufferSourceNode; envelope:GainNode };
  private voices = new Set<AudioBufferSourceNode>();
  private buffers = new Map<keyof typeof tracks, Promise<AudioBuffer>>();
  private epoch = 0;
  private paused = false;

  private load(name:keyof typeof tracks) {
    let pending = this.buffers.get(name);
    if (!pending) {
      const ctx = this.ctx!;
      pending = fetch(tracks[name]).then(response => {
        if (!response.ok) throw Error('Missing audio: ' + name);
        return response.arrayBuffer();
      }).then(bytes => ctx.decodeAudioData(bytes));
      this.buffers.set(name,pending);
      pending.catch(() => {
        if (this.buffers.get(name) === pending) this.buffers.delete(name);
      });
    }
    return pending;
  }

  // AudioContext creation and resume must occur inside a user gesture on mobile.
  unlock = () => {
    if (this.mix.muted || document.hidden) return;
    if (!this.ctx) {
      try {
        const ctx = new AudioContext({latencyHint:'interactive'});
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -7;
        limiter.knee.value = 6;
        limiter.ratio.value = 8;
        limiter.connect(ctx.destination);
        this.ctx = ctx;
        this.music = ctx.createGain();
        this.effects = ctx.createGain();
        this.duck = ctx.createGain();
        this.music.connect(this.duck).connect(limiter);
        this.effects.connect(limiter);
        this.levels();
        if (this.mix.effects) for (const bank of ['effects','schools','arts','arsenal','flight0','flight1','steel'] as const) void this.load(bank).catch(()=>{});
        this.start();
      } catch { return; }
    }
    if (!this.paused && this.ctx.state !== 'running') void this.ctx.resume().catch(()=>{});
  };

  private levels() {
    if (!this.ctx) return;
    const {music,effects,muted} = this.mix;
    this.music!.gain.setTargetAtTime(muted ? 0 : music / 100, this.ctx.currentTime,.015);
    this.effects!.gain.setTargetAtTime(muted ? 0 : effects / 100, this.ctx.currentTime,.015);
  }

  configure(mix:Mix) {
    this.mix = mix;
    try { localStorage.setItem('namefight.audio.v1',JSON.stringify(mix)); } catch { /* session only */ }
    this.levels();
    if (mix.muted || !mix.effects) this.clear();
    this.unlock();
    this.start();
  }

  private async start() {
    const ctx = this.ctx, name = this.score;
    if (!ctx || !name || this.source || this.mix.muted || !this.mix.music) return;
    try {
      const buffer = await this.load(name);
      if (name !== this.score || this.source || this.mix.muted || !this.mix.music) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = name !== 'win' && name !== 'loss';
      const envelope = ctx.createGain();
      envelope.gain.value = source.loop ? 0 : 1;
      envelope.gain.setTargetAtTime(1,ctx.currentTime,.08);
      source.connect(envelope).connect(this.music!);
      source.start();
      this.source = {node:source,envelope};
    } catch { /* Missing tracks should not interrupt a match. */ }
  }

  scene(name?:Music) {
    if (name === this.score) return;
    this.clear();
    if (this.source && this.ctx) {
      const now = this.ctx.currentTime;
      this.source.envelope.gain.setTargetAtTime(0,now,.025);
      this.source.node.stop(now+.15);
    }
    this.source = undefined;
    // Retain only one full-length loop on memory-constrained devices.
    if (this.score) this.buffers.delete(this.score);
    this.score = name;
    this.start();
  }

  pause(paused:boolean) {
    this.paused = paused;
    const ctx = this.ctx;
    if (!ctx) return;
    if (paused || document.hidden) void ctx.suspend().catch(()=>{});
    else void ctx.resume().catch(()=>{});
  }

  listen() {
    const visibility = () => this.pause(this.paused);
    document.addEventListener('visibilitychange',visibility);
    const gestures = ['pointerdown','touchend','keydown','click'];
    for (const e of gestures) document.addEventListener(e,this.unlock,true);
    return () => {
      document.removeEventListener('visibilitychange',visibility);
      for (const e of gestures) document.removeEventListener(e,this.unlock,true);
      this.scene();
    };
  }

  clear() {
    this.epoch++;
    this.voices.forEach(v => v.stop());
    this.voices.clear();
    if (this.duck && this.ctx) {
      this.duck.gain.cancelScheduledValues(this.ctx.currentTime);
      this.duck.gain.setTargetAtTime(1,this.ctx.currentTime,.04);
    }
  }

  async play(id:Cue, volume=1, rate=1, accent=false, delayMs=0, fade=0, trim=0) {
    const ctx = this.ctx, epoch = this.epoch, requested = performance.now();
    if (!ctx || this.mix.muted || !this.mix.effects || this.paused || document.hidden) return;
    try {
      const start = ctx.currentTime + delayMs/1000;
      const needle = id in needles;
      const buffer = await this.load(needle ? id as keyof typeof needles : id in arsenal ? 'arsenal' : id in arts ? 'arts' : id in schools ?'schools':'effects');
      if (epoch !== this.epoch || this.paused || document.hidden || performance.now()-requested > 200) return;
      // A 31-needle burst may overlap queued releases even at normal speed.
      if (this.voices.size >= 72) {
        const oldest = this.voices.values().next().value!;
        oldest.stop();
        this.voices.delete(oldest);
      }
      const v = ctx.createBufferSource(), gain = ctx.createGain();
      gain.gain.value = volume;
      v.buffer = buffer;
      v.playbackRate.value = rate;
      v.connect(gain).connect(this.effects!);
      this.voices.add(v);
      v.onended = () => this.voices.delete(v);
      const when = Math.max(ctx.currentTime,start);
      if (fade) {
        gain.gain.setValueAtTime(volume,when+.02);
        gain.gain.exponentialRampToValueAtTime(.0001,when+fade);
      }
      const [offset,length] = needle ? [0,buffer.duration] : cues[id as keyof typeof cues];
      v.start(when,offset+trim,length-trim);
      if (accent) {
        const t = ctx.currentTime, duck = this.duck!.gain;
        duck.cancelScheduledValues(t);
        duck.setTargetAtTime(.42,t,.018);
        duck.setTargetAtTime(1,t+.38,.16);
      }
    } catch { /* Audio is optional on unsupported hosts. */ }
  }
}

export const audio = new Player();
