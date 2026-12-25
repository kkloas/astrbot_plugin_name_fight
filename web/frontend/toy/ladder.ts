import rules from './rules.json' with { type: 'json' };

// Same scale and per-side K as database.FighterRepository._calculate_elo_pair.
type Rating = { rating: number; games: number };
export const initialRating = rules.ELO_INITIAL_RATING;
export const rankedLimit = 10;
export function eloPair(a: Rating, b: Rating, victor: 'a'|'b'|null) {
  const next = (x: Rating, y: Rating, actual: number) => {
    const k = x.games < rules.ELO_NEWCOMER_BATTLES ? rules.ELO_NEWCOMER_K : rules.ELO_STABLE_K;
    const expected = 1 / (1 + 10 ** ((y.rating - x.rating) / 400));
    return Number((x.rating + k * (actual - expected)).toFixed(2));
  };
  const score = victor === null ? .5 : Number(victor === 'a');
  return [next(a,b,score),next(b,a,1-score)];
}

export function titleFor(score: number) {
  const limits = [1000,1100,1200,1250,1300,1350,1400,1450,1500];
  return ['虎落平阳','铩羽而归','逆水行舟','逐鹿江湖','锋芒毕露','技高一筹','势如破竹','力压群雄','冠绝当世','独孤求败']
    [limits.filter(n => score >= n).length];
}

export const boards = ['论剑','守擂','豪杰','人气','巅峰'] as const;
export type Stand = { ticket: string; card: string; rating: number; expires: number };
export type Entry = Stand & { value: number; place: number; mine: boolean };
export type RecordLine = {
  id: number; rules: number; at: number; a: string; b: string; side: 'a'|'b'; victor: 'a'|'b'|null;
  ranked: boolean; delta: number; coins: number; xp: number; revenge: boolean;
};
export type Lobby = {
  uid: number; rating: number; games: number; wins: number; remaining: number;
  coins: number; xp: number; unread: number; stand?: Stand; opponents: Stand[];
  fighters: {card: string; fights: number; wins: number}[];
  recent: RecordLine[]; lists: Entry[][]; place: number[];
};
export type Action =
  | { op: 'lobby'|'withdraw' }
  | { op: 'read'; through: number }
  | { op: 'publish'; card: string }
  | { op: 'lookup'; ticket: string }
  | { op: 'rank'; ticket: string; target: string; request: string }
  | { op: 'challenge'; ticket: string; card: string; request: string }
  | { op: 'revenge'; battle: number; card: string; request: string };

export function extractTicket(s: string) {
  return s.trim().match(/(?:擂台挑战码|擂台码|挑战码|^)\s*[【[「]?\s*(\d{6}|\d{9,26})(?!\d)/)?.[1];
}
