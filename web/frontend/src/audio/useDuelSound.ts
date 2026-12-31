import { useEffect, useMemo, useRef } from 'react';
import type { ReplayBattle, Playback } from '../battle/replay';
import { battleCues, type StrikeSound } from './battleCues';
import { audio, type Music } from './player';

// Queue a small window on the audio clock. Several darts can leave the hand
// between two consecutive frames. Cancel future starts on seek or speed change.
export function useWeaponAudio(sounds:StrikeSound[], play:Playback, enabled=true) {
  const cues=useMemo(()=>sounds.filter(c=>c.arsenal),[sounds]);
  const cursor=useRef(0);
  const last=useRef(0);
  function reset(time:number) {
    if (!cues.length) return;
    audio.clear();
    last.current=time;
    cursor.current=0;
    while(cursor.current<cues.length && cues[cursor.current].time<time) cursor.current++;
  }
  useEffect(()=>{
    reset(play.assetsReady ? play.time : 0);
    return ()=>{ if(cues.length) audio.clear(); };
  },[cues,enabled,play.playing,play.speed,play.assetsReady]);
  useEffect(()=>{
    if(!enabled || !play.playing || !play.assetsReady || !cues.length) return;
    if(play.time<last.current) reset(play.time);
    last.current=play.time;
    const through=play.time+65*play.speed;
    while(cursor.current<cues.length && cues[cursor.current].time<=through) {
      const c=cues[cursor.current++];
      const delay=(c.time-play.time)/play.speed;
      if(delay>=-80) void audio.play(c.id,c.volume,c.rate,c.accent,Math.max(0,delay),c.fade,c.trim);
    }
  },[cues,enabled,play.time,play.speed,play.playing,play.assetsReady]);
  return reset;
}

// Follow the replay clock, never a second wall-clock timer. A seek moves the
// cursor explicitly so even short scrubs cannot trigger skipped impacts.
export function useDuelSound(match:ReplayBattle | null, play:Playback, track:Music | null='duel', enabled=true) {
  const cues = useMemo(()=>match ? battleCues(match) : [],[match]);
  const cursor = useRef(0);
  const lastTime = useRef(0);
  function reset(time:number) {
    audio.clear();
    lastTime.current = time;
    cursor.current = 0;
    while (cursor.current<cues.length && cues[cursor.current].time<time) cursor.current++;
  }
  useEffect(()=>{
    if (track) audio.scene(track);
    reset(0);
    return ()=>{ audio.clear(); audio.pause(false); };
  },[track,cues]);
  // A new match starts with playing=false while assets load. Suspending then can swallow its opening gong.
  useEffect(()=>audio.pause(Boolean(match) && play.assetsReady && !play.playing),[play.playing,play.assetsReady,match]);
  // Clear the previous weapon queue before scheduling the new opening gong.
  const resetWeapon=useWeaponAudio(cues,play,enabled);
  useEffect(()=>{
    // Switching the exhibition resets its playback clock on the next render.
    if (play.time < lastTime.current) reset(play.time);
    lastTime.current = play.time;
    // The opening gong is at t=0. Keep it queued while the first frame loads.
    if (!play.playing || !play.assetsReady) return;
    while (cursor.current<cues.length && cues[cursor.current].time<=play.time) {
      const c = cues[cursor.current++];
      if (!enabled || c.arsenal || play.time-c.time > 350) continue;
      if (play.speed>=4 && c.volume<.4 && !c.accent) continue;
      void audio.play(c.id,c.volume,c.id==='critical' ? 1 : c.rate*Math.min(1.14,1+.05*(play.speed-1)),c.accent);
    }
  },[cues,enabled,play.time,play.playing,play.speed,play.assetsReady]);
  return {...play,
    seek(time:number) { reset(time); resetWeapon(time); play.seek(time); },
    replay() { reset(0); resetWeapon(0); play.replay(); },
  };
}
