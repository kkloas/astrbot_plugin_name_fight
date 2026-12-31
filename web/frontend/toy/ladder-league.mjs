// Offline only. Both phases and all entrants share the same battle rules and rating fit.
import assert from 'node:assert/strict';
import { Worker, workerData, isMainThread } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { battleVersion, catalogs, code, decode, draw, duel, fighter, oldFriends, rankedOpponent, validCard } from './game.ts';
import { blocked, validTiles } from './names.ts';
import original from './rank-bots.json' with {type:'json'};

export const neighbors=32, finalists=160, full=2, local=8, final=24;
export const stride=64;
export const repeatCount=(distance,last)=>full+(distance<=neighbors?local:0)+(last<finalists?final:0);

// A permutation of uint32 ordinals. Reversing sides consumes the next ordinal,
// never a second copy of the same duel. Validation uses a disjoint range.
export function seedAt(index) {
  let x=(index+0x9e3779b9)>>>0;
  x=Math.imul(x^(x>>>16),0x85ebca6b);
  x=Math.imul(x^(x>>>13),0xc2b2ae35);
  return (x^(x>>>16))>>>0;
}

export function entrants(){
  assert.equal(original.rows.length,1000);
  // Ticket identity is the original row number, independent of future standings.
  const keys=original.rows.map(([key])=>key);
  const taken=new Set([...keys.map(k=>fighter(decode(k)).name),...[...oldFriends.values()].map(v=>fighter(v.card).name)]);
  const names=[];
  for (const family of '李顾沈叶苏陆秦徐温钟宋夏柳韩江唐许陈莫林白谢萧周段杜罗方姜楚季齐易尹颜贺黎程傅张王凌') {
    for (const given of '听雨 明月 落星 玄霜 长风 凝雪 如歌 轻寒 远山 初晴 子墨 清音 逍遥 知秋 流云 孤影 朝阳 逐鹿 寒江 千山 之恒 问剑 星河 飞雪 无尘 暮云 乘风 清河 望舒 云起 秋水 清羽 沐风 雪夜 知微 北辰 霜华 梦竹 天行 逸尘 玄武 一鸣 若水 云天 不凡 天泽'.split(' ')) {
      const n=family+given;
      if(!taken.has(n)&&validTiles([...n])&&!blocked(n)) names.push(n);
    }
  }
  let serial=0x80000000;
  const roll=()=>seedAt(serial++)/2**32;
  for(let i=names.length-1;i>0;i--){
    const j=Math.floor(roll()*(i+1));
    [names[i],names[j]]=[names[j],names[i]];
  }
  // Ten per tier for each school, five more for each previously absent school.
  // Same three-candidate focus and five-to-six breakthrough as the player's cards.
  const existing=new Set(keys.map(k=>decode(k).art));
  const focus=['hp','atk','def','spd','crt','eva'];
  for (const stars of [5,6]) for(let art=0;art<catalogs.art.length;art++){
    for(let j=0;j<(existing.has(art)?10:15);j++){
      const c=draw(5,roll),stat=focus[(art+j+stars)%focus.length];
      c.art=art;
      for(let k=0;k<2;k++){
        const seed=Math.floor(roll()*10000);
        if(fighter({...c,seed}).stats[stat]>fighter(c).stats[stat]) c.seed=seed;
      }
      if(stars===6){c.rating=6;c.ascended=true;}
      c.title={final_name:names.pop(),hasUserId:false};
      assert.ok(c.title.final_name&&validCard(c));
      const key=code(c);
      assert.deepEqual(fighter(decode(key)),fighter(c));
      keys.push(key);
    }
  }
  keys.push(...oldFriends.keys());
  assert.equal(new Set(keys).size,keys.length);
  assert.ok(keys.length**2*stride<0x40000000);
  return keys;
}

// In a pair's fixed slot, outcome 2/1/0 means the smaller row index won/drew/lost.
// A worker exclusively owns its rows. Completion order cannot affect results.
function play({keys,order,buffer,worker,count}){
  const cards=keys.map(k=>rankedOpponent(k)), n=cards.length, results=new Uint8Array(buffer);
  for(let i=worker;i<n;i+=count) for(let j=i+1;j<n;j++){
    const start=order?full:0;
    const stop=order?repeatCount(Math.abs(order[i]-order[j]),Math.max(order[i],order[j])):full;
    const slot=(i*n+j)*stride;
    for(let k=start;k<stop;k++){
      const swap=k%2===1;
      const {victor}=duel(cards[swap?j:i],cards[swap?i:j],battleVersion,seedAt(slot+k));
      results[slot+k]=victor===null?1:(victor==='a')!==swap?2:0;
    }
  }
}
if(!isMainThread && workerData?.ladder) play(workerData);

export async function phase(keys,buffer,order){
  const count=Math.min(8,Math.max(1,availableParallelism()-2));
  await Promise.all(Array.from({length:count},(_,worker)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{ladder:true,worker,count,keys,order,buffer}});
    w.on('error',reject);
    w.on('exit',code=>code?reject(Error('Worker exit '+code)):resolve());
  })));
  const n=keys.length, outcomes=new Uint8Array(buffer), meetings=new Uint8Array(n*n);
  const table=keys.map((key,i)=>({key,i,wins:0,draws:0,losses:0,games:0,points:0}));
  let played=0;
  for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){
    const games=order?repeatCount(Math.abs(order[i]-order[j]),Math.max(order[i],order[j])):full;
    const slot=(i*n+j)*stride;
    let wins=0,draws=0;
    for(let k=0;k<games;k++){
      const outcome=outcomes[slot+k];
      assert.ok(outcome<=2);
      wins+=+(outcome===2);
      draws+=+(outcome===1);
    }
    const losses=games-wins-draws;
    meetings[i*n+j]=games;
    played+=games;
    const a=table[i], b=table[j];
    a.games+=games;b.games+=games;
    a.wins+=wins;b.losses+=wins;
    a.losses+=losses;b.wins+=losses;
    a.draws+=draws;b.draws+=draws;
  }
  for(const r of table){
    r.points=r.wins+r.draws/2;
    assert.equal(r.games,r.wins+r.draws+r.losses);
  }
  assert.equal(table.reduce((u,r)=>u+r.points,0),played);
  return {table,meetings,played};
}

// Bradley–Terry with the same 400-point base-10 scale used by the live ladder.
// Solve sum(expected points against actual opponents) = actual score for each
// entrant. A half-point correction prevents infinite ratings on a perfect run.
export function fit({table,meetings}){
  const n=table.length, score=table.map(r=>Math.log((r.points+.5)/(r.games-r.points+.5)));
  const strength=new Float64Array(n), diff=new Float64Array(n), slope=new Float64Array(n);
  for(let pass=0;pass<400;pass++){
    for(let i=0;i<n;i++){
      strength[i]=Math.exp(score[i]);
      diff[i]=Math.min(table[i].games-.5,Math.max(.5,table[i].points));
      slope[i]=0;
    }
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      const games=meetings[i*n+j], p=strength[i]/(strength[i]+strength[j]);
      const weight=games*p*(1-p);
      diff[i]-=games*p; diff[j]-=games*(1-p);
      slope[i]+=weight; slope[j]+=weight;
    }
    const residual=Math.max(...diff.map(Math.abs));
    if(residual<.00001)return {ratings:score.map(r=>r*400/Math.LN10),pass,residual};
    const mean=score.reduce((a,b)=>a+b,0)/n;
    for(let i=0;i<n;i++)score[i]+=.8*diff[i]/slope[i]-mean;
  }
  throw Error('Rating fit did not converge');
}
