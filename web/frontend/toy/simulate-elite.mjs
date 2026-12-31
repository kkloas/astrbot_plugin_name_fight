// Finalize the entire field together. No per-group normalization or rating overrides.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { battleVersion, duel, fighter, oldFriends, rankedOpponent } from './game.ts';
import { initialRating, roundElo } from './ladder.ts';
import { entrants, seedAt, stride, full, repeatCount } from './ladder-league.mjs';

const out=process.argv[2];
assert.ok(out,'Specify the directory produced by simulate-ladder.mjs');
const report=JSON.parse(readFileSync(join(out,'season.json'),'utf8'));
const outcomes=gunzipSync(readFileSync(join(out,'outcomes.bin.gz')));
const {standings,played,version}=report, n=standings.length;
assert.equal(version,battleVersion);
assert.deepEqual(standings.map(r=>r.key),entrants());
assert.equal(outcomes.length,n*n*stride);
assert.ok(report.residual<.00001);
const cards=standings.map(r=>rankedOpponent(r.key));
const check=standings.map(()=>[0,0,0]);
let replays=0;
for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  const a=standings[i].initialRank-1,b=standings[j].initialRank-1;
  const games=repeatCount(Math.abs(a-b),Math.max(a,b));
  const slot=(i*n+j)*stride;
  for(let k=0;k<games;k++){
    const result=outcomes[slot+k];
    assert.ok(result<=2);
    check[i][2-result]++; check[j][result]++;
    // Replay both sides on a distributed sample without using the worker.
    if((i*n+j)%1021===0){
      const l=k%2?j:i, r=k%2?i:j;
      const result2=duel(cards[l],cards[r],battleVersion,seedAt(slot+k)).victor;
      assert.equal(result,result2===null?1:result2===(k%2?'b':'a')?2:0);
      replays++;
    }
  }
  assert.equal(outcomes[slot+games],255);
}
assert.equal(standings.reduce((a,r)=>a+r.games,0),2*played);
// One continuous conversion for everyone. Add a common lower baseline in
// strength space. Raw zero stays at 1200. This avoids negative newcomer
// scores and unmatchable gaps in the bottom tail, without clipping anyone.
const toRating=raw=>roundElo(initialRating-400+400*Math.log10(1+9*10**(raw/400)));
const rows=Array(n);
const rank=[...standings].sort((a,b)=>b.raw-a.raw||a.i-b.i);
const lines=['名次,编号,角色,武学,内功,轻功,星级,来源,排位分,胜,平,负,总场次,全循环胜,全循环平,全循环负,加赛胜,加赛平,加赛负'];
for(const [place,r] of rank.entries()){
  const {i,key,wins,draws,losses,games,qualifying:q}=r, card=cards[i], f=fighter(card);
  const ticket=oldFriends.has(key)?key:'AI'+String(i+1).padStart(4,'0');
  assert.deepEqual(check[i],[wins,draws,losses]);
  assert.equal(q.games,(n-1)*full);
  const rating=toRating(r.raw);
  rows[i]=[key,rating,wins,draws,games,place+1];
  lines.push([place+1,ticket,f.name,f.martialArt.name,f.neigong.name,f.qinggong.name,f.stars,
    oldFriends.has(key)?'旧友':'人机',rating.toFixed(2),wins,draws,losses,games,q.wins,q.draws,q.losses,
    wins-q.wins,draws-q.draws,losses-q.losses].join(','));
}
const csv=(file,data)=>writeFileSync(join(out,file),'\uFEFF'+data.join('\r\n')+'\r\n');
csv('天榜全榜.csv',lines);
csv('天榜前十.csv',lines.slice(0,11));
const snapshot={version,played,base:report.base};
const json=JSON.stringify(snapshot).slice(0,-1)+',"rows":[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]}\n';
writeFileSync(join(out,'rank-season.json'),json);
console.log('复核比赛',replays,'场，生成统一天榜',rows.length,'位');
console.log(lines.slice(0,11).join('\n'));
