import roster from './rank-bots.json' with {type:'json'};
import type { Entry, Stand } from './ladder.ts';

// Virtual identities are outside both SQLite player ids and six-digit friend codes.
export const bots=roster.rows.map(([card,rating,wins],index)=>({
  id:-(index+1),ticket:'AI'+String(index+1).padStart(4,'0'),card:String(card),
  rating:Number(rating),wins:Number(wins),games:roster.rounds,expires:0,
  bot:true,eligible:true,drafted:false
}));
export const botByTicket=new Map(bots.map(b=>[b.ticket,b]));

export function fillOpponents(humans:Stand[],score:number,played:string[],batch=0):Stand[] {
  if (humans.length>=3) {
    const offset=(batch*3)%humans.length;
    return [0,1,2].map(i=>humans[(offset+i)%humans.length]);
  }
  const remaining=bots.filter(b=>!played.includes(b.ticket))
    .sort((a,b)=>Math.abs(score-a.rating)-Math.abs(score-b.rating));
  const count=3-humans.length;
  const offset=(batch%Math.max(1,Math.floor(remaining.length/count)))*count;
  return [...humans,...remaining.slice(offset,offset+count)];
}

// Only the human rows and today's exclusions cross the wire. Both clients use
// exactly the same sorted bot snapshot. A human wins ties with a bot.
export function skyBoard(humans:Entry[],canRank:boolean,played:string[]) {
  const entries:Entry[]=humans.slice();
  for (const bot of bots) entries.push({...bot,place:0,mine:false,value:bot.rating,
    eligible:canRank && !played.includes(bot.ticket)});
  entries.sort((a,b)=>b.value-a.value);
  return entries.map((row,i)=>({...row,place:i+1}));
}
