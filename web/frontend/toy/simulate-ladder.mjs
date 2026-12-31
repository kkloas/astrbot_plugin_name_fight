// node toy/simulate-ladder.mjs <audit directory>. Never modifies live saves or the installed board.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { entrants, phase, fit, stride, full, local, final, neighbors, finalists } from './ladder-league.mjs';
import { battleVersion, fighter, rankedOpponent } from './game.ts';

const out=process.argv[2];
assert.ok(out&&!out.startsWith('-'),'Supply an audit directory, then run simulate-elite.mjs to verify the complete field.');
mkdirSync(out,{recursive:true});
const keys=entrants(), n=keys.length;
const buffer=new SharedArrayBuffer(n*n*stride);
new Uint8Array(buffer).fill(255);
console.log('参赛',n,'全员循环开始',new Date().toISOString());
const base=await phase(keys,buffer);
assert.equal(base.played,n*(n-1));
const order=new Array(n);
[...base.table].sort((a,b)=>b.points-a.points||a.i-b.i).forEach((r,i)=>order[r.i]=i);
console.log('全员循环',base.played,'近邻与强者加赛开始',new Date().toISOString());
const league=await phase(keys,buffer,order);
const {ratings,pass,residual}=fit(league);
const standings=league.table.map((r,i)=>({...r,qualifying:base.table[i],initialRank:order[i]+1,raw:ratings[i]}));
const report={version:battleVersion,full,local,final,neighbors,finalists,stride,
  base:base.played,played:league.played,pass,residual,standings};
writeFileSync(join(out,'season.json'),JSON.stringify(report)+'\n');
writeFileSync(join(out,'outcomes.bin.gz'),gzipSync(new Uint8Array(buffer),{level:2}));
console.log('总计',league.played,'拟合迭代',pass,'最大预期得分误差',residual);
const sorted=standings.sort((a,b)=>b.raw-a.raw);
for(const place of [1,2,3,4,5,6,7,8,9,10,20,50,100,150,250,400,500,600,800,900,1000,1200,1300,1400,1500,1550,1600,n]){
  const r=sorted[place-1], f=fighter(rankedOpponent(r.key));
  console.log(place,f.name,f.stars,f.martialArt.name,r.raw.toFixed(2),r.wins,r.draws,r.losses,r.games);
}
