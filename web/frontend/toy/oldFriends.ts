import rows from './old-friends.json' with { type: 'json' };
import type { Card, Stats, catalogs } from './game.ts';

// Only the bundled opponent can carry a final stat line. JSON from a save,
// challenge or platform profile cannot grant a player's card these stats.
const recorded = new WeakMap<Card, Stats>();
export const recordedStats = (card: Card) => recorded.get(card);

export function loadOldFriends(skills: typeof catalogs, portraitCount: number) {
  const slot = (list: {name: string}[], name: string) => {
    const index = list.findIndex(s => s.name === name);
    if (index < 0) throw Error('Unknown historical skill: ' + name);
    return index;
  };
  return new Map(rows.map((r, i) => {
    // Keep v1 keys stable across sorting, paging, and future seasons.
    const key = 'OG1-' + r.id;
    const card: Card = {
      seed: -r.id, alias: 0, hp: 0, atk: 0, spd: 0, portraitId: 1 + i * 17 % portraitCount,
      title: {final_name: r.name, hasUserId: false}, rating: r.stars, ascended: r.initial < r.stars,
      art: slot(skills.art, r.art), inner: slot(skills.inner, r.inner), step: slot(skills.step, r.step)
    };
    recorded.set(card, r.stats);
    return [key, {id: r.id, card, games: r.games, wins: r.wins}];
  }));
}
