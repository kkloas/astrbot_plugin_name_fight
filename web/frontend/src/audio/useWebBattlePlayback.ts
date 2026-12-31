import { playbackBattle } from '../../../../web_animation/battle/replayTiming.js';
import { useState } from 'react';
import { useBattlePlayback, type ReplayBattle } from '../battle/replay';
import { battleCues } from './battleCues';
import { audio, preferences } from './player';
import { useDuelSound } from './useDuelSound';

function prepareSounds(battle: ReplayBattle) {
  return audio.prepareBattle(battleCues(battle).map(cue => cue.id));
}

// One owner per replay, including seeks and restarts initiated outside BattleView.
// Use the same cues and lookahead as Toy, without selecting a music track.
export function useWebBattlePlayback(battle: ReplayBattle | null, loop = false) {
  const [soundOn, setSoundOn] = useState(() => {
    const mix = preferences();
    return !mix.muted && mix.effects > 0;
  });
  battle = playbackBattle(battle);
  const clock = useBattlePlayback(battle, loop, prepareSounds);
  const playback = useDuelSound(battle, clock, null, soundOn);
  function toggleSound() {
    const mix = preferences();
    audio.configure({ ...mix, muted: soundOn, effects: mix.effects || 70 });
    setSoundOn(!soundOn);
  }
  return { ...playback, soundOn, toggleSound };
}

export type WebBattlePlayback = ReturnType<typeof useWebBattlePlayback>;
