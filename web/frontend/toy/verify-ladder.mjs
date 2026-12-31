// Blind tests on the actual client snapshot. Never feed these games back to the ratings.
import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import {join} from 'node:path';
import { skyBoard,fillOpponents } from './bots.ts';
import { duel,draw,rollStars,battleVersion,rankedOpponent } from './game.ts';
import {seedAt} from './ladder-league.mjs';
import season from './rank-season.json' with {type:'json'};
const out=process.argv[2];
if(out)assert.deepEqual(JSON.parse(readFileSync(join(out,'rank-season.json'),'utf8')),season);
const board=skyBoard([]);
const heroes=board.map(b=>rankedOpponent(b.card));
assert.equal(heroes.length,1628);
let index=0x40000000;
function versus(a,b,rounds){
  let wins=0,draws=0,played=0;
  assert.equal(rounds%2,0);
  for (const left of a)for(const right of b)for(let k=0;k<rounds;k++){
    const {victor}=duel(k%2?right:left,k%2?left:right,battleVersion,seedAt(index++));
    wins+=+(victor===(k%2?'b':'a'));
    draws+=+(victor===null);
    played++;
  }
  return {wins,draws,losses:played-wins-draws,played,winRate:+(wins*100/played).toFixed(2),
    pointsRate:+((wins+draws/2)*100/played).toFixed(2)};
}
const band=rank=>heroes.slice(rank-21,rank+20);
const pairs=[[500,800],[1200,1500]].map(([from,to])=>({from,to,...versus(band(from),band(to),12)}));
console.log('名次前后各20位',pairs);
const adjacent=Array.from({length:15},(_,i)=>({from:i*100+1,to:i*100+101,
  ...versus(heroes.slice(100*i,100*i+100),heroes.slice(100*i+100,100*i+200),2)}));
console.log('相邻百人组胜率',adjacent.map(r=>r.winRate));
let serial=0xc0000000;
const roll=()=>seedAt(serial++)/2**32;
const pools={
  regular:Array.from({length:64},()=>draw(rollStars(roll),roll)),
  five:Array.from({length:64},()=>draw(5,roll)),
  six:Array.from({length:64},()=>({...draw(5,roll),rating:6,ascended:true}))
};
const corridor=[1500,1200,1000,800,500,300,100,21].map(rank=>{
  const result={rank};
  for(const [key,pool] of Object.entries(pools))result[key]=versus(pool,band(rank),4);
  return result;
});
console.table(corridor.map(r=>[r.rank,r.regular.winRate,r.five.winRate,r.six.winRate]));
const queue=[1000,1100,1200,1300,1400,1500,1600,1700,1800,1900,2000,2100,2200].map(rating=>{
  const played=[],targets=[];
  for(let i=0;i<10;i++){
    const candidate=fillOpponents([],rating,played)[0];
    if(!candidate)break;
    assert.ok(!played.includes(candidate.ticket)&&candidate.bot&&Math.abs(candidate.rating-rating)<=100);
    played.push(candidate.ticket);
    targets.push(rankedOpponent(candidate.card));
  }
  return {rating,opponents:targets.length,...versus(pools.five,targets,6)};
});
console.log('同一批五星打实际排位推荐',queue.map(r=>r.rating+'='+r.winRate+'%').join(' '));
assert.ok(index<0x80000000);
const summary={played:index-0x40000000,pairs,adjacent,corridor,queue};
if(out)writeFileSync(join(out,'验证.json'),JSON.stringify(summary,null,2)+'\n');
console.log('独立验证',summary.played);
assert.ok(pairs.every(p=>p.winRate>60));
assert.ok(adjacent.every(p=>p.winRate>50));
for(const k of Object.keys(pools)){
  assert.ok(corridor[0][k].winRate-corridor.at(-1)[k].winRate>40);
  for(let i=1;i<corridor.length;i++)assert.ok(corridor[i][k].pointsRate<corridor[i-1][k].pointsRate);
}
assert.ok(queue.every(r=>r.opponents>0));
assert.ok(queue[2].winRate-queue.at(-1).winRate>40);
