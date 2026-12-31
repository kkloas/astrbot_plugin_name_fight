import test from 'node:test';
import assert from 'node:assert/strict';
import rows from './old-friends.json' with {type:'json'};
import league from './rank-season.json' with {type:'json'};
import { bots, fixedOpponents, skyBoard } from './bots.ts';
import { decode, duel, fighter, oldFriends, rankedOpponent, replayDuel, validCard } from './game.ts';
import { blocked } from './names.ts';
import { manual } from './manual.ts';
import { readLetter } from './letters.ts';
import { fresh, parseSave } from './progress.ts';
import { playSolo, soloLobby } from './soloRank.ts';
import { createArena } from './arena-service.mjs';

const own='0748131800113403';
const now=Date.UTC(2026,11,21,15,59);
const command=(target,ticket='')=>({op:'rank',ticket,target,card:own,request:'friend-'+target});

test('the sky board adds the 28 approved characters, preserving their final builds and records',()=>{
  assert.equal(oldFriends.size,28);
  assert.equal(rows.length,28);
  const scores=new Map(league.rows.filter(([key])=>key.startsWith('OG1-')).map(([key,...result])=>[key,result]));
  assert.deepEqual([...scores.keys()].sort(),[...oldFriends.keys()].sort());
  const board=skyBoard([]);
  assert.equal(board.length,1628);
  assert.equal(new Set(fixedOpponents.map(r=>r.id)).size,board.length);
  assert.equal(new Set(board.map(r=>r.ticket)).size,board.length);
  assert.ok(board.every((r,i)=>r.place===i+1 && (!i || r.value<=board[i-1].value)));
  assert.deepEqual(board.filter(r=>r.bot).map(r=>r.card),bots.map(r=>r.card));
  assert.deepEqual(rows.reduce(([w,g],r)=>[w+r.wins,g+r.games],[0,0]),[340,568]);
  for(const r of rows) {
    const key='OG1-'+r.id, row=board.find(v=>v.ticket===key);
    assert.ok(row && !row.bot && !row.mine && !row.eligible && Number.isFinite(row.rating));
    assert.deepEqual([row.rating,row.trial.wins,row.trial.draws,row.trial.games,row.place],scores.get(key));
    assert.ok(row.trial.games>=3254);
    assert.deepEqual([row.card,row.games,row.wins],[key,r.games,r.wins]);
    const card=rankedOpponent(row.card), f=fighter(card);
    assert.ok(!blocked(f.name) && /[a-z\p{Script=Han}]/iu.test(f.name));
    assert.deepEqual([f.name,f.stars,card.ascended,f.stats],[r.name,r.stars,r.stars>r.initial,r.stats]);
    assert.deepEqual([f.martialArt.name,f.neigong.name,f.qinggong.name],[r.art,r.inner,r.step]);
    assert.ok(manual(card,'art').changes.every(c=>c.from==='—'));
    assert.equal(validCard(card),false);
    assert.equal(decode(key),null);
    assert.equal(readLetter(key),'');
  }
  assert.equal(rankedOpponent('OG1-143'),null);
  assert.deepEqual([97,118,27].map(id=>fighter(rankedOpponent('OG1-'+id)).name),
    ['Johnny Joestar.','哈亚库','欧马吉利']);
  const tied={...board[0],ticket:'',mine:true,card:own,bot:false};
  assert.equal(skyBoard([tied])[0].mine,true);
});

test('all old friends retain their original moves and archived replays but cannot settle new ranked matches',t=>{
  const arena=createArena(':memory:',()=>now,()=>77);
  t.after(()=>arena.close());
  const save=fresh();
  save.heroes=[{...decode(own),wins:0,fights:0}];
  playSolo(save,{op:'publish',card:own},now);
  const request=q=>arena.request('tester',q);
  const initial=request({op:'publish',card:own}).lobby;
  const before=structuredClone(save);
  for(const [key,guest] of oldFriends) {
    const action=command(key,initial.stand.ticket);
    assert.throws(()=>playSolo(save,action,now),/仅可在英雄榜/);
    assert.throws(()=>request(action),/仅可在英雄榜/);
    assert.throws(()=>request({op:'publish',card:key}),/有误/);
    assert.throws(()=>request({op:'lookup',ticket:key}),/六位/);
    const match={a:own,b:key,ranked:true,rules:3,seed:77};
    const result=duel(decode(own),rankedOpponent(key),3,77);
    assert.deepEqual(result,duel(decode(own),guest.card,3,77));
    assert.deepEqual(replayDuel(match),result);
    assert.throws(()=>replayDuel({...match,ranked:false}),/不完整/);
    assert.throws(()=>replayDuel({...match,a:key,b:own}),/不完整/);
  }
  assert.deepEqual(save,before);
  assert.equal(soloLobby(parseSave(JSON.stringify(save)).soloRank,save.soloRank.day).remaining,10);
  assert.deepEqual(request({op:'lobby'}).lobby,initial);
});
