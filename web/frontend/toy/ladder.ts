import type { Card } from './game.ts';
import rules from './rules.json' with { type: 'json' };

export type Rating = { rating: number; games: number };
export const initialRating = rules.ELO_INITIAL_RATING;
export const rankedLimit = 10;
export const rankRange = 100;
export const preferredRange = 50;
export function inRankRange(score:number,other:number,range=rankRange) {
  return Math.abs(Math.round(score*100)-Math.round(other*100))<=range*100;
}
export const defenseLimit = 5;
export function defendedRating(before:number, after:number, used:number) {
  if (used>=defenseLimit) return before;
  return after<before ? roundElo((before+after)/2) : after;
}
export const placements = 3;
export const tierNames=['江湖新人','初窥门径','登堂入室','融会贯通','炉火纯青','一代宗师','武林泰斗'];
export const expectedScore=(score:number,other:number)=>1/(1+10**((other-score)/400));
export function eloPair(a: Rating, b: Rating, victor: 'a'|'b'|null) {
  const next = (x: Rating, y: Rating, actual: number) => {
    const k = x.games < placements ? 64 : 40;
    const expected = expectedScore(x.rating,y.rating);
    return Number((x.rating + k * (actual - expected)).toFixed(2));
  };
  const score = victor === null ? .5 : Number(victor === 'a');
  return [next(a,b,score),next(b,a,1-score)];
}

export function tier(score:number) {
  const index=Math.max(0,Math.min(6,Math.floor((score-1000)/100)));
  const floor=1000+index*100, progress=Math.max(0,Math.min(100,score-floor));
  const part=Math.min(2,Math.floor(progress*3/100));
  return {index,progress:index===6?100:progress,next:index===6?undefined:floor+100,
    title:tierNames[index]+(index===6?'':' '+['III','II','I'][part])};
}
export function titleFor(score:number, place=0) {
  if (score>=1600 && place>0 && place<=10) return place===1?'天下第一':'天下十绝';
  return tier(score).title;
}
export function rivalry(n:number) {
  return n>=20?'旷世之争':n>=10?'一生宿敌':n>=5?'棋逢对手':n>=3?'不打不相识':n===2?'再度交锋':'初次交锋';
}
export const tasks=[
  ['rank','首场排位','侠客包 ×1'],['win','排位首胜','侠客包 ×1'],['three','排位三场','积分 +30'],
  ['defend','守擂首胜','积分 +20'],['friend','首次约战','侠客包 ×1']
] as const;
export const milestones=[
  [1200,'侠客包 ×3'],[1300,'定向召唤令 ×1'],[1400,'侠客包 ×3'],[1500,'特殊召唤令 ×1'],[1600,'天命包 ×1']
] as const;
export const dateIndex=(time:number)=>Math.floor((time+8*3600000)/86400000);
export const seasonStart=(d:number)=>d-((d+3)%28+28)%28;
export const roundElo=(score:number)=>Number(score.toFixed(2));
export const seasonRating=(score:number,elapsed:number)=>roundElo(initialRating+(score-initialRating)*.5**(elapsed/28));
export function prizeFor(key:number|string) {
  const [,name,prize]=typeof key==='number'?[key,titleFor(key),milestones.find(([n])=>n===key)![1]]:tasks.find(([kind])=>kind===key)!;
  const packs=key===1200||key===1400?3:Number(key==='rank'||key==='win'||key==='friend');
  return {label:name+' · '+prize,packs,focus:+(key===1300),special:+(key===1500),fate:+(key===1600),
    coins:key==='three'?30:key==='defend'?20:0};
}
export function promotion(u:Rating,score:number) {
  return u.games+1>=placements && (u.games+1===placements ||
    (score>u.rating && titleFor(score)!==titleFor(u.rating)))?titleFor(score):undefined;
}
export const battleReward=(winner:'a'|'b'|null)=>winner==='a'?[20,15]:winner==='b'?[8,8]:[10,10];
export const boards = ['天榜','守擂','豪杰','人气','巅峰','战力'] as const;
export type Awards = {packs:number; focus:number; special:number; fate:number};
export type Rival = { games:number; wins:number; losses:number };
export type Stand = Rating & { bot?:boolean; wins?:number; draws?:number; ticket: string; card: string; expires: number; eligible:boolean; drafted:boolean; rival?:Rival;
  trial?:{wins:number;draws:number;games:number};
};
export type Entry = Stand & { value: number; place: number; mine: boolean };
export type RecordLine = {
  id: number; rules: number; seed?:number; at: number; a: string; b: string; side: 'a'|'b'; victor: 'a'|'b'|null;
  ranked: boolean; delta: number; coins: number; xp: number; revenge: boolean;
  bot?:boolean; draft?:boolean; offline?:boolean; practice?:boolean; protectedDefense?:boolean; localHero?:Card; gifts?:string[]; promotion?:string; rival?:Rival;
};
export type Lobby = {
  uid: number; rating: number; games: number; wins: number; remaining: number;
  coins: number; xp: number; unread: number; stand?: Stand; opponents: Stand[];
  fighters: {card: string; heroId?:string; fights: number; wins: number}[];
  sky:Entry[]; playedBots:string[];
  recent: RecordLine[]; lists: Entry[][]; place: number[];
  awards:Awards; completed:string[]; daysLeft:number; peak:number;
  weekly?:{earned:number; played:boolean; projected:number};
  pool:string[]; pick?:string; defense:{games:number; wins:number};
  summary?:{losses:number; longest:number; points:number; xp:number; rated:number; rivals:number; delta:number};
  archivedUnread?:number; nearby?:Stand[];
};
export type Action =
  | { op: 'lobby'|'withdraw' }
  | { op: 'read'; through: number }
  | { op: 'history'; before:number }
  | { op: 'publish'|'pick'; card: string }
  | { op: 'lookup'; ticket: string }
  | { op: 'rank'; ticket: string; card: string; target: string; request: string }
  | { op: 'draft'; ticket: string; request: string }
  | { op: 'challenge'; ticket: string; card: string; request: string }
  | { op: 'revenge'|'rematch'; battle: number; card: string; request: string };

export function extractTicket(s: string) {
  return s.trim().match(/(?:擂台挑战码|擂台码|挑战码|^)\s*[【[「]?\s*(\d{6}|\d{9,26})(?!\d)/)?.[1];
}
