import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReplayBattle } from '../src/battle/replay';

export const ShowBattleFps = createContext(false);
const key = 'namefight.toy.fps.v1';

export function useFpsPreference() {
  const [enabled,setEnabled] = useState(() => {
    try { return localStorage.getItem(key) === '1'; }
    catch { return false; }
  });
  function change(value:boolean) {
    setEnabled(value);
    try { localStorage.setItem(key, value ? '1' : '0'); }
    catch { /* Storage unavailable. Keep the choice for this session. */ }
  }
  return [enabled,change] as const;
}

// Count completed canvas draws at distinct replay times. No second animation
// loop, and no sampling or visibility listener when the setting is off.
export function useBattleFps(battle:ReplayBattle, playing:boolean) {
  const enabled = useContext(ShowBattleFps);
  const label = useRef<HTMLSpanElement>(null);
  const meter = useMemo(() => {
    if (!enabled || !playing) return;
    let start = 0, count = 0, previous = -1;
    function reset() {
      previous = -1;
      if (label.current) label.current.textContent = '– FPS';
    }
    function painted(time:number) {
      if (document.hidden || time === previous) return;
      const now = performance.now();
      // Playback advances at most 80 ms per tick at up to 4x. Ignore seeks.
      if (previous < 0 || time < previous || time - previous > 321) {
        reset();
        start = now;
        count = 0;
      } else {
        count++;
        const elapsed = now - start;
        if (elapsed >= 1000) {
          if (label.current) label.current.textContent = Math.round(count * 1000 / elapsed) + ' FPS';
          start = now;
          count = 0;
        }
      }
      previous = time;
    }
    return { painted, reset };
  }, [enabled, playing, battle]);
  useEffect(() => {
    if (!meter) return;
    document.addEventListener('visibilitychange', meter.reset);
    return () => document.removeEventListener('visibilitychange', meter.reset);
  }, [meter]);
  return { enabled, painted: meter?.painted, label };
}
