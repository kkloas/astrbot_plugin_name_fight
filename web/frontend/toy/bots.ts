import season from './rank-season.json' with {type:'json'};
import { oldFriends } from './game.ts';
import { inRankRange, preferredRange, tier, type Entry, type Stand } from './ladder.ts';

// File order keeps the original AI ticket/database ids. Compute placement before
// rounding ratings so a display tie cannot shuffle players from the same field.
export const fixedOpponents=season.rows.map(([key,score,wins,draws,games,rank],index)=>{
  const card=String(key), friend=oldFriends.get(card);
  const record={wins:Number(wins),draws:Number(draws),games:Number(games)};
  return {
    id:friend?-10000-friend.id:-(index+1),
    ticket:friend?card:'AI'+String(index+1).padStart(4,'0'),card,
    rating:Number(score),fixedRank:Number(rank),expires:0,bot:!friend,eligible:!friend,drafted:false,
    ...(friend?{wins:friend.wins,games:friend.games,trial:record}:record)
  };
}).sort((a,b)=>a.fixedRank-b.fixedRank);
export const bots=fixedOpponents.filter(row=>row.bot);
export const fixedByTicket=new Map(fixedOpponents.map(row=>[row.ticket,row]));

export function nearbyHumans(humans:Stand[],score:number):Stand[] {
  const ownTier=tier(score).index;
  const priority=(r:Stand)=>(inRankRange(score,r.rating,preferredRange)?0:2)+Number(tier(r.rating).index!==ownTier);
  return humans.filter(r=>r.eligible && !r.bot && !oldFriends.has(r.card) && inRankRange(score,r.rating))
    .sort((a,b)=>priority(a)-priority(b) || Number(!!a.rival)-Number(!!b.rival) ||
      Math.abs(score-a.rating)-Math.abs(score-b.rating));
}

function rotate(pool:Stand[],count:number,batch:number) {
  if (pool.length<=count) return pool;
  return Array.from({length:count},(_,i)=>pool[(batch*count+i)%pool.length]);
}
export function fillOpponents(humans:Stand[],score:number,played:string[],batch=0):Stand[] {
  const people=nearbyHumans(humans,score).filter(r=>!played.includes(r.ticket));
  if (people.length>=3) return rotate(people,3,batch);
  const remaining=bots.filter(b=>inRankRange(score,b.rating) && !played.includes(b.ticket))
    .sort((a,b)=>Math.abs(score-a.rating)-Math.abs(score-b.rating));
  return [...people,...rotate(remaining,3-people.length,batch)];
}

// Stable sort puts real players first on ties. No board row is a ranked invitation.
export function skyBoard(humans:Entry[]) {
  const sorted=humans.length>1 ? humans.slice().sort((a,b)=>b.value-a.value) : humans;
  const entries:Entry[]=new Array(sorted.length+fixedOpponents.length);
  let i=0, j=0, k=0;
  while (i<sorted.length && j<fixedOpponents.length) {
    if (sorted[i].value>=fixedOpponents[j].rating) {
      entries[k]={...sorted[i++],place:k+1,eligible:false};
    } else {
      const row=fixedOpponents[j++];
      entries[k]={...row,place:k+1,mine:false,value:row.rating,eligible:false};
    }
    k++;
  }
  while (i<sorted.length) {
    entries[k]={...sorted[i++],place:k+1,eligible:false};
    k++;
  }
  while (j<fixedOpponents.length) {
    const row=fixedOpponents[j++];
    entries[k]={...row,place:k+1,mine:false,value:row.rating,eligible:false};
    k++;
  }
  return entries;
}
