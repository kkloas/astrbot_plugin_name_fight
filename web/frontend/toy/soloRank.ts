// A standalone Toy can play the same ladder without access to a public arena.
// These results stay in the game save and never enter the server's standings.
import { code, decode, duel, battleVersion, newBattleSeed, rankedOpponent } from './game.ts';
import { fixedByTicket, fillOpponents, skyBoard } from './bots.ts';
import { dateIndex, seasonStart, seasonRating, eloPair, inRankRange, rankedLimit, initialRating, placements,
  milestones, prizeFor, promotion, roundElo, battleReward, boards, type RecordLine, type Lobby, type Action } from './ladder.ts';
import { gain, type Save } from './progress.ts';

export type SoloRank = {
  day:number; guard?:string; rating:number; games:number; wins:number; peak:number;
  recent:(RecordLine & { request:string })[]; played:string[]; completed:string[];
};

function today(previous:SoloRank|undefined,d:number):SoloRank {
  if (!previous) return {day:d,rating:initialRating,games:0,wins:0,peak:initialRating,recent:[],played:[],completed:[]};
  if (previous.day>=d) return previous;
  const elapsed=seasonStart(d)-seasonStart(previous.day);
  const next={...previous,day:d,played:[],completed:previous.completed.filter(k=>Number(k)>0)};
  if (elapsed>0) return {...next,rating:seasonRating(previous.rating,elapsed),wins:0,games:0};
  return next;
}

export function soloLobby(previous?:SoloRank,d=dateIndex(Date.now())):Lobby {
  const r=today(previous,d);
  const {rating,games,wins,peak,recent,played,completed}=r;
  const remaining=rankedLimit-played.length;
  const stand=r.guard && decode(r.guard) ? {rating,games,card:r.guard,ticket:'',expires:0,drafted:false,eligible:false}:undefined;
  const sky=stand && games>=placements ? [{...stand,place:1,value:rating,mine:true}] : [];
  const combined=skyBoard(sky);
  const lists=boards.map((_,i)=>i===0?combined.slice(0,30):[]);
  const place=boards.map((_,i)=>i===0?combined.findIndex(row=>row.mine)+1:0);
  const opponents=stand && remaining>0?fillOpponents([],rating,played):[];
  return {uid:-1,rating,games,wins,peak,stand,remaining,playedBots:played,opponents,sky,lists,place,
    recent,completed,daysLeft:seasonStart(r.day)+28-r.day,coins:0,xp:0,unread:0,
    awards:{packs:0,focus:0,special:0,fate:0},pool:[],fighters:[],defense:{games:0,wins:0}};
}

export function playSolo(s:Save,q:Action,now=Date.now(),seed=newBattleSeed):RecordLine|undefined {
  const r=today(s.soloRank,dateIndex(now));
  const owns=(card:string)=>s.heroes.find(h=>code(h)===card);
  if (q.op==='publish') {
    if (!owns(q.card)) throw Error('请选择已有的守擂侠客');
    r.guard=q.card;
  } else if (q.op==='withdraw') delete r.guard;
  else if (q.op==='rank') {
    const previous=r.recent.find(x=>x.request===q.request);
    if (previous) return previous;
    const target=fixedByTicket.get(q.target), hero=owns(q.card);
    if (!r.guard || !hero || !target) throw Error('请重新选择守将和对手');
    if (r.played.length>=rankedLimit) throw Error('今日排位次数已用完');
    if (r.played.includes(q.target)) throw Error('今日已挑战过这位对手');
    if (!target.bot) throw Error('江湖旧友仅可在英雄榜模拟挑战');
    if (!inRankRange(r.rating,target.rating)) throw Error('对手已超出排位分范围，请刷新对手列表');
    const roll=seed();
    const {victor}=duel(decode(q.card)!,rankedOpponent(target.card)!,battleVersion,roll);
    const [rating]=eloPair(r,target,victor), [coins,xp]=battleReward(victor);
    const gifts:string[]=[];
    const report={id:now,request:q.request,at:now,seed:roll,rules:battleVersion,a:q.card,b:target.card,
      side:'a' as const,victor,ranked:true,delta:roundElo(rating-r.rating),coins,xp,revenge:false,
      bot:target.bot,promotion:promotion(r,rating),gifts};
    r.games++;
    r.wins+=+(victor==='a');
    r.rating=rating;
    r.peak=Math.max(r.peak,rating);
    r.played.push(q.target);
    hero.fights++;
    hero.wins+=+(victor==='a');
    s.coins+=coins;
    gain(s,xp);
    const grant=(key:string|number)=>{
      if (r.completed.includes(String(key))) return;
      const prize=prizeFor(key);
      r.completed.push(String(key));
      gifts.push(prize.label);
      s.coins+=prize.coins;
      s.packs+=prize.packs;
      s.fatePacks+=prize.fate;
      s.bag.focus_token+=prize.focus;
      s.bag.special_summon_token+=prize.special;
    };
    if (r.games>=placements) for(const [n] of milestones) if(rating>=n) grant(n);
    grant('rank');
    if(victor==='a') grant('win');
    if(r.played.length>=3) grant('three');
    r.recent=[report,...r.recent].slice(0,40);
    s.soloRank=r;
    return report;
  } else throw Error('请连接双人擂台后再试');
  s.soloRank=r;
}
