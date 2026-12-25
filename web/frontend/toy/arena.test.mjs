import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createArena } from './arena-service.mjs';
import { eloPair, extractTicket, titleFor } from './ladder.ts';
import { fresh, creditArena } from './progress.ts';
import { decode, duel } from './game.ts';

const a='0748131800113403', b='0157571200302409';
const newPlayer={rating:1200,games:0};
const recruit=(s,user,card)=>s.request(user,{op:'publish',card}).lobby.stand.ticket;
const lobby=(s,user)=>s.request(user,{op:'lobby'}).lobby;
const accept=(ticket,card=b,request='join-001')=>({op:'challenge',ticket,card,request});

test('original Elo constants, independent K, expected upset and draw',()=>{
  assert.deepEqual(eloPair(newPlayer,newPlayer,'a'),[1256,1144]);
  assert.deepEqual(eloPair(newPlayer,{...newPlayer,games:3},'b'),[1144,1240]);
  assert.deepEqual(eloPair({rating:1600,games:8},newPlayer,null),[1567.27,1245.82]);
  assert.deepEqual(eloPair(newPlayer,newPlayer,null),[1200,1200]);
  assert.equal(titleFor(1200),'逐鹿江湖');
  assert.equal(titleFor(1500),'独孤求败');
  assert.equal(extractTicket('战报 3 胜，擂台码【123456】'), '123456');
  assert.equal(extractTicket('擂台挑战码 '+a),a);
  assert.equal(extractTicket('1234567'),undefined);
});

test('two-player invites, isolated reports, stable replays, revenge and reward deduplication',t=>{
  const s=createArena(); t.after(()=>s.close());
  const ticket=recruit(s,'A',a);
  assert.match(ticket,/^[0-9]{6}$/);
  assert.equal(recruit(s,'A',a),ticket);
  assert.throws(()=>s.request('A',accept(ticket)),/自己/);
  assert.equal(s.request('B',{op:'lookup',ticket}).target.card,a);
  assert.throws(()=>s.request('B',accept(ticket,'invalid')),/有误/);
  const first=s.request('B',accept(ticket));
  assert.equal(first.match.victor,'a');
  assert.equal(first.match.rules,2);
  assert.equal(first.lobby.rating,1200);
  assert.equal(first.lobby.coins,20);
  assert.equal(first.lobby.xp,15);
  assert.deepEqual(s.request('B',accept(ticket)),first);
  assert.throws(()=>s.request('B',accept(ticket,b,'join-002')),/今日已/);
  const mine=lobby(s,'A'), incoming=mine.recent[0];
  assert.equal(mine.unread,1);
  assert.equal(mine.rating,1200);
  assert.equal(incoming.side,'b');
  assert.equal(incoming.id,first.match.id);
  assert.equal(incoming.rules,2);
  assert.equal(duel(decode(incoming.a),decode(incoming.b),incoming.rules).victor,incoming.victor);
  assert.equal(mine.lists[3][0].value,1);
  assert.equal(s.request('A',{op:'read',through:incoming.id}).lobby.unread,0);
  const counter={op:'revenge',battle:incoming.id,card:a,request:'revenge-01'};
  assert.throws(()=>s.request('C',counter),/过期/);
  recruit(s,'B',a);
  const rematch=s.request('A',counter);
  assert.equal(rematch.match.b,b);
  assert.equal(rematch.match.coins,0);
  assert.equal(lobby(s,'B').unread,1);
  const saved=fresh();
  saved.heroes=[{...decode(b),fights:0,wins:0}];
  creditArena(saved,first.lobby);
  creditArena(saved,lobby(s,'B'));
  creditArena(saved,lobby(s,'B'));
  assert.equal(saved.heroes[0].fights,2);
  assert.equal(saved.heroes[0].wins,2);
  assert.equal(saved.coins,20);
  assert.equal(saved.xp,15);
});

test('rank requires an explicit eligible opponent, one Elo update per pair per day',t=>{
  let now=Date.UTC(2026,11,21,15,59);
  const s=createArena(':memory:',()=>now);t.after(()=>s.close());
  const ticket=recruit(s,'B',b);
  const q={op:'rank',ticket,request:'rank-001'};
  assert.throws(()=>s.request('B',q),/对手/);
  const second=recruit(s,'A',a);
  assert.equal(lobby(s,'B').opponents[0].ticket,second);
  assert.throws(()=>s.request('B',{...q,target:ticket}),/对手/);
  q.target=second;
  const result=s.request('B',q);
  assert.equal(result.match.delta,56);
  assert.equal(result.lobby.rating,1256);
  assert.equal(result.lobby.lists[0][0].mine,true);
  assert.equal(result.lobby.lists[4][0].value,1256);
  assert.equal(lobby(s,'A').rating,1144);
  assert.equal(lobby(s,'A').recent[0].delta,-56);
  assert.equal(lobby(s,'A').remaining,9);
  assert.deepEqual(s.request('B',q),result);
  assert.throws(()=>s.request('A',{...q,target:ticket,ticket:second}),/对手/);
  now+=60000;
  assert.equal(lobby(s,'A').remaining,10);
  const next=s.request('A',{...q,target:ticket,ticket:second,request:'rank-002'});
  assert.ok(next.match.delta<0 && next.match.delta>-56);
  assert.equal(lobby(s,'B').games,2);
  assert.equal(lobby(s,'B').coins,25);
  assert.equal(lobby(s,'B').lists[1][0].value,1);
  assert.equal(lobby(s,'B').lists[2][0].value,1);
});

test('withdrawal, character switch, expiry, mirrors and defending bonuses',t=>{
  let now=Date.UTC(2026,11,20);
  const s=createArena(':memory:',()=>now); t.after(()=>s.close());
  const original=recruit(s,'A',a);
  const ticket=recruit(s,'A',b);
  assert.throws(()=>s.request('B',accept(original)),/失效/);
  const draw=s.request('B',accept(ticket,b));
  assert.equal(draw.match.victor,null);
  assert.equal(draw.match.coins,10);
  for(let i=0;i<22;i++) s.request('p'+i,accept(ticket,a));
  const owner=lobby(s,'A');
  assert.equal(owner.coins,100);
  assert.equal(owner.lists[1][0].value,22);
  assert.equal(owner.lists[3][0].value,23);
  now+=86400000;
  assert.equal(lobby(s,'A').lists[3].length,0);
  s.request('A',{op:'withdraw'});
  assert.throws(()=>s.request('B',accept(ticket,a,'later-002')),/失效/);
  const another=recruit(s,'A',b);
  now+=7*86400000;
  assert.throws(()=>s.request('B',{op:'lookup',ticket:another}),/失效/);
});

test('ten bilateral ranked matches per day, including passive defense',t=>{
  const s=createArena(); t.after(()=>s.close());
  const ticket=recruit(s,'owner',b);
  for (let i=1; i<=10; ++i) {
    const target=recruit(s,'challenger'+i,a);
    const result=s.request('owner',{op:'rank',ticket,target,request:'daily-num-'+i});
    assert.equal(result.lobby.remaining,10-i);
  }
  const other=recruit(s,'more',a);
  assert.throws(()=>s.request('owner',{op:'rank',ticket,request:'after-cap'}),/用完/);
  assert.throws(()=>s.request('more',{op:'rank',ticket:other,target:ticket,request:'more-user'}),/对手/);
  const round=s.request('more',{op:'rank',ticket:other,target:lobby(s,'more').opponents[0].ticket,request:'more-user'});
  assert.equal(round.match.b,a);
  assert.equal(lobby(s,'owner').games,10);
});

test('a withdrawn ranked target is never silently replaced by another candidate',t=>{
  const s=createArena();t.after(()=>s.close());
  const ticket=recruit(s,'A',a);
  const target=recruit(s,'B',b);
  const other=recruit(s,'C',a);
  s.request('B',{op:'withdraw'});
  assert.throws(()=>s.request('A',{op:'rank',ticket,target,request:'no-swap-1'}),/对手/);
  const mine=lobby(s,'A');
  assert.equal(mine.games,0);
  assert.equal(mine.remaining,10);
  assert.deepEqual(mine.opponents.map(o=>o.ticket),[other]);
  assert.equal(lobby(s,'C').unread,0);
});

test('pre-update reports keep their winner while a new duel uses the new rules',()=>{
  const dir=mkdtempSync(join(tmpdir(),'toy-migration-')), path=join(dir,'test.sqlite3');
  try {
    const arena=createArena(path);
    const first='000200226804',second='074800226807';
    const ticket=recruit(arena,'A',second);
    arena.request('B',accept(ticket,first));
    arena.close();
    // Recreate the previous schema with a fixture for which the two rulesets disagree.
    const db=new DatabaseSync(path);
    db.exec("ALTER TABLE battles DROP COLUMN rules; UPDATE battles SET victor='b'");
    db.close();
    const migrated=createArena(path);
    try {
      const old=lobby(migrated,'A').recent[0];
      assert.equal(old.rules,1);
      assert.equal(old.victor,'b');
      assert.equal(duel(decode(old.a),decode(old.b),old.rules).victor,old.victor);
      const next=migrated.request('C',accept(ticket,first)).match;
      assert.equal(next.rules,2);
      assert.equal(next.victor,'a');
      assert.deepEqual(lobby(migrated,'A').recent[1],old);
    } finally { migrated.close(); }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
