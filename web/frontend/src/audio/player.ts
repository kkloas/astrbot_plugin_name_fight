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
type Bank = keyof typeof tracks | 'lobby';

function effectBank(id:Cue): keyof typeof tracks {
  return id in needles ? id as keyof typeof needles : id in arsenal ? 'arsenal' : id in arts ? 'arts' : id in schools ? 'schools' : 'effects';
}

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
  private buffers = new Map<Bank, Promise<AudioBuffer>>();
  private lobby?: {url:URL; offset:number; bytes?:Promise<ArrayBuffer>};
  private epoch = 0;
  private paused = false;
  private away = false;
  private retry?: number;
  private loading?: Promise<AudioBuffer>;
  private lastClock?: number;

  private get inactive() {
    return this.paused || this.away || document.hidden || this.mix.muted;
  }

  private async fetchBytes(url:URL) {
    // A WebView can abandon the request on backgrounding without rejecting it.
    // Don't leave that unresolved promise in the bank cache forever.
    const controller = new AbortController();
    const timer = window.setTimeout(()=>controller.abort(),15000);
    try {
      const response=await fetch(url,{signal:controller.signal});
      if (!response.ok) throw Error('Missing audio');
      return await response.arrayBuffer();
    } finally { clearTimeout(timer); }
  }

  // Only the Toy has a stream-copied excerpt of effects.mp3. Fetch the small
  // file early, but create/resume the audio context inside a real gesture.
  prepareLobby(url:URL, offset:number) {
    const lobby:NonNullable<Player['lobby']>={url,offset};
    this.lobby=lobby;
    if(!this.mix.muted && this.mix.effects) {
      lobby.bytes=this.fetchBytes(url);
      lobby.bytes.catch(()=>{lobby.bytes=undefined;});
    }
  }

  async prepareBattle(ids:Cue[]) {
    if(!this.ctx || this.mix.muted || !this.mix.effects) return;
    const banks=new Set(ids.map(effectBank));
    // A broken audio request must never block the replay.
    await Promise.race([Promise.allSettled([...banks].map(bank=>this.load(bank))),
      new Promise(resolve=>setTimeout(resolve,1600))]);
  }

  private load(name:Bank) {
    let pending = this.buffers.get(name);
    if (!pending) {
      const ctx = this.ctx!;
      const bytes=name==='lobby' ? this.lobby!.bytes ?? this.fetchBytes(this.lobby!.url) : this.fetchBytes(tracks[name]);
      if(name==='lobby') this.lobby!.bytes=undefined;
      pending = bytes.then(bytes => ctx.decodeAudioData(bytes));
      this.buffers.set(name,pending);
      pending.catch(() => {
        if (this.buffers.get(name) === pending) this.buffers.delete(name);
      });
    }
    return pending;
  }

  // Reuse decoded buffers, but never try to route new voices through a closed
  // context. The next interaction can create a new graph under mobile policy.
  private release(ctx:AudioContext) {
    ctx.onstatechange=null;
    this.clear();
    if (this.source && !this.source.node.loop) this.score=undefined;
    this.source=undefined;
    this.loading=undefined;
    this.ctx=undefined;
    this.music=this.effects=this.duck=undefined;
    this.lastClock=undefined;
    if (ctx.state!=='closed') void ctx.close().catch(()=>{});
  }

  // First creation stays in the gesture path. Some hosts also require a
  // fresh gesture after an interruption even if the tab never went hidden.
  unlock = () => {
    if (this.inactive) return;
    if (this.ctx?.state==='closed') this.release(this.ctx);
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
        ctx.onstatechange=()=>{
          if (ctx!==this.ctx || ctx.state==='closed') return;
          if (ctx.state==='running' || !this.inactive) this.sync();
        };
        this.levels();
        if (this.mix.effects) {
          if(this.lobby) void this.load('lobby').catch(()=>{});
          else for (const bank of ['effects','schools','arts','arsenal','flight0','flight1','steel'] as const) void this.load(bank).catch(()=>{});
        }
      } catch { return; }
    }
    this.sync();
  };

  private sync = () => {
    const ctx=this.ctx;
    if (!ctx || ctx.state==='closed') return;
    if (this.inactive || ctx.state!=='running') this.lastClock=undefined;
    if (this.inactive) {
      if (ctx.state==='running') void ctx.suspend().catch(()=>{});
      return;
    }
    if (ctx.state!=='running') void ctx.resume().catch(()=>{});
    void this.start();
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
    if (this.inactive) this.sync();
    else this.unlock();
  }

  private async start(retry=true) {
    const ctx = this.ctx, name = this.score;
    if (!ctx || !name || this.source || this.inactive || !this.mix.music || this.loading) return;
    clearTimeout(this.retry);
    const pending=this.loading=this.load(name);
    try {
      const buffer = await pending;
      if (ctx!==this.ctx || ctx.state==='closed' || name!==this.score || this.source || this.inactive || !this.mix.music) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = name !== 'win' && name !== 'loss';
      const envelope = ctx.createGain();
      envelope.gain.value = source.loop ? 0 : 1;
      envelope.gain.setTargetAtTime(1,ctx.currentTime,.08);
      source.connect(envelope).connect(this.music!);
      if (source.loop) source.onended=()=>{
        if (source!==this.source?.node) return;
        this.source=undefined;
        this.sync();
      };
      source.start();
      this.source = {node:source,envelope};
    } catch {
      // One retry for a lost loop. Never replay a victory sting or a late hit.
      if (retry && ctx===this.ctx && name===this.score && name!=='win' && name!=='loss')
        this.retry=window.setTimeout(()=>void this.start(false),1200);
    } finally {
      if (this.loading===pending) this.loading=undefined;
    }
  }

  scene(name?:Music) {
    if (name === this.score) { this.sync(); return; }
    clearTimeout(this.retry);
    this.loading=undefined;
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
    this.sync();
  }

  pause(paused:boolean) {
    this.paused = paused;
    this.sync();
  }

  listen() {
    const hide=()=>{ this.away=true; this.sync(); };
    const show=()=>{ this.away=false; this.sync(); };
    const visibility=()=>{ if (document.hidden) hide(); else show(); };
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',hide);
    window.addEventListener('pageshow',show);
    window.addEventListener('focus',this.sync);
    window.addEventListener('online',this.sync);
    // Some mobile hosts still report "running" when their output clock has
    // stopped. Only discard a graph if a whole foreground interval was lost.
    const watchdog=window.setInterval(()=>{
      const ctx=this.ctx;
      if (!ctx || this.inactive || ctx.state!=='running') { this.lastClock=undefined; return; }
      if (ctx.currentTime===this.lastClock) this.release(ctx);
      else this.lastClock=ctx.currentTime;
    },1800);
    const gestures = ['pointerdown','touchend','keydown','click'];
    for (const e of gestures) document.addEventListener(e,this.unlock,true);
    return () => {
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('pageshow',show);
      window.removeEventListener('focus',this.sync);
      window.removeEventListener('online',this.sync);
      clearInterval(watchdog);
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
    if (!ctx || ctx.state==='closed' || this.inactive || !this.mix.effects) return;
    try {
      const start = ctx.currentTime + delayMs/1000;
      const needle = id in needles;
      const bank=effectBank(id);
      const [offset,length]=needle ? [0,0] : cues[id as keyof typeof cues];
      let from=offset, buffer:AudioBuffer;
      if(this.lobby && bank==='effects' && offset>=effectsCues.tap[0] && offset<=effectsCues.stamp[0]) {
        try { buffer=await this.load('lobby'); from-=this.lobby.offset; }
        catch { buffer=await this.load('effects'); }
      } else buffer=await this.load(bank);
      const deadline=this.lobby && id==='pack' ? 850 : 200;
      if (ctx!==this.ctx || epoch!==this.epoch || this.inactive || ctx.state!=='running' || performance.now()-requested > deadline) return;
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
      v.start(when,from+trim,(needle ? buffer.duration : length)-trim);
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
