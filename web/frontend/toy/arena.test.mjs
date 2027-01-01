import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bots, fixedOpponents, skyBoard, fillOpponents } from './bots.ts';
import roster from './rank-bots.json' with {type:'json'};
import league from './rank-season.json' with {type:'json'};
import { entrants, seedAt, stride } from './ladder-league.mjs';
import { soloLobby, playSolo } from './soloRank.ts';
import {createServer} from 'node:http';
import {once} from 'node:events';
import { createArena, verifiedArena, verifiedHandler } from './arena-service.mjs';
import { eloPair, extractTicket, titleFor } from './ladder.ts';
import { fresh, creditArena, identifyRoster, reroll, needsCredit } from './progress.ts';
import { battleVersion, catalogs, decode, duel, fighter, rankedOpponent, replayDuel, oldFriends } from './game.ts';

const a='0748131800113403', b='0157571200302409';
const newPlayer={rating:1200,games:0};
const recruit=(s,user,card)=>s.request(user,{op:'publish',card}).lobby.stand.ticket;
const lobby=(s,user)=>s.request(user,{op:'lobby'}).lobby;
const accept=(ticket,card=b,request='join-001')=>({op:'challenge',ticket,card,request});

test('Toy placement and stable ratings, independent K, expected upset and draw',()=>{
  assert.deepEqual(eloPair(newPlayer,newPlayer,'a'),[1232,1168]);
  assert.deepEqual(eloPair(newPlayer,{...newPlayer,games:3},'b'),[1168,1220]);
  assert.deepEqual(eloPair({rating:1600,games:8},newPlayer,null),[1583.64,1226.18]);
  assert.deepEqual(eloPair(newPlayer,newPlayer,null),[1200,1200]);
  assert.equal(titleFor(1200),'登堂入室 III');
  assert.equal(titleFor(1500),'一代宗师 III');
  assert.equal(extractTicket('战报 3 胜，擂台码【123456】'), '123456');
  assert.equal(extractTicket('擂台挑战码 '+a),a);
  assert.equal(extractTicket('1234567'),undefined);
});

test('two-player invites, isolated reports, stable replays, revenge and reward deduplication',t=>{
  const s=createArena(':memory:',Date.now,()=>0); t.after(()=>s.close());
  const ticket=recruit(s,'A',a);
  assert.match(ticket,/^[0-9]{6}$/);
  assert.equal(recruit(s,'A',a),ticket);
  assert.throws(()=>s.request('A',accept(ticket)),/自己/);
  assert.equal(s.request('B',{op:'lookup',ticket}).target.card,a);
  assert.throws(()=>s.request('B',accept(ticket,'invalid')),/有误/);
  const first=s.request('B',accept(ticket));
  assert.equal(first.match.victor,'a');
  assert.equal(first.match.rules,3);
  assert.equal(first.lobby.rating,1200);
  assert.equal(first.lobby.coins,20);
  assert.equal(first.lobby.xp,15);
  assert.deepEqual(s.request('B',accept(ticket)),first);
  assert.equal(first.lobby.awards.packs,1);
  const mine=lobby(s,'A'), incoming=mine.recent[0];
  assert.equal(mine.unread,1);
  assert.equal(mine.rating,1200);
  assert.equal(incoming.side,'b');
  assert.equal(incoming.id,first.match.id);
  assert.equal(incoming.rules,3);
  assert.equal(replayDuel(incoming).victor,incoming.victor);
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
  assert.equal(saved.packs,11);
  assert.equal(saved.coins,40);
  assert.equal(saved.xp,15);
});

test('ticket lookup matches the lobby for just this pair, in both directions and excluding drafts',t=>{
  const s=createArena(':memory:',()=>Date.UTC(2026,11,21),()=>0); t.after(()=>s.close());
  const left=recruit(s,'A',a), right=recruit(s,'B',b), third=recruit(s,'C',b);
  const rival=(user,ticket)=>s.request(user,{op:'lookup',ticket}).target.rival;
  s.request('A',accept(third,a,'other-01'));
  assert.equal(rival('A',right),undefined);
  const pool=lobby(s,'A').pool;
  s.request('A',{op:'pick',card:pool[0]});
  s.request('B',{op:'pick',card:pool[1]});
  s.request('B',{op:'draft',ticket:left,request:'draft-01'});
  assert.equal(rival('A',right),undefined);
  s.request('B',accept(left,b,'first-01'));
  s.request('A',accept(right,a,'second-01'));
  for (const [user,ticket] of [['A',right],['B',left]]) {
    const peer=lobby(s,user).nearby.find(row=>row.ticket===ticket);
    assert.equal(peer.rival.games,2);
    assert.deepEqual(rival(user,ticket),peer.rival);
  }
});

test('Web previews ranked rivals before enlistment, keeps human boards and grants one daily bonus',t=>{
  let now=Date.UTC(2026,11,21,15,59);
  const s=createArena(':memory:',()=>now,()=>0,{web:true});t.after(()=>s.close());
  const target=recruit(s,'guard',a);
  const ready=lobby(s,'web');
  assert.equal(ready.stand,undefined);
  assert.equal(ready.opponents[0].ticket,target);
  assert.equal(ready.nearby[0].ticket,target);
  assert.ok(ready.opponents.slice(1).every(o=>o.bot));
  assert.equal(ready.lists[5][0].eligible,true);
  const q={op:'rank',card:b,target,request:'web-rank-01'};
  assert.throws(()=>s.request('web',q),/守擂/);
  q.ticket=recruit(s,'web',b);
  const first=s.request('web',q);
  assert.equal(first.match.victor,'a');
  assert.equal(first.lobby.coins,40);
  assert.equal(first.lobby.awards.packs,2);
  assert.ok(first.match.gifts.some(g=>g.includes('首胜') && g.includes('积分 +20')));
  assert.deepEqual(s.request('web',q),first);
  assert.equal(first.lobby.lists[5].find(r=>r.ticket===target).eligible,false);
  assert.equal(first.lobby.sky.length,0);
  assert.equal(s.totals('web').lastHumanWinAt,now);
  assert.equal(s.totals('guard').lastRankAt,0);
  for (let i=2;i<=3;i++) {
    const next=recruit(s,'other'+i,a);
    const win=s.request('web',{...q,target:next,request:'web-rank-0'+i});
    assert.equal(win.lobby.coins,i===2?60:110);
    assert.ok(!win.match.gifts.some(g=>g.includes('首胜')));
  }
  const sky=lobby(s,'viewer').sky;
  assert.equal(sky.length,1);
  assert.equal(sky[0].place,1);
  assert.equal(sky[0].ticket,q.ticket);
  assert.equal(sky[0].eligible,true);
  now+=60000;
  const freshTarget=recruit(s,'other4',a);
  const tomorrow=s.request('web',{...q,target:freshTarget,request:'web-rank-04'});
  assert.equal(tomorrow.lobby.coins,150);
  assert.equal(s.totals('web').activeRanks,4);
  assert.equal(s.totals('web').lastRankAt,now);
});

test('Web weekly awards use Beijing Monday and the closing score, persist once, and require active play',t=>{
  const dir=mkdtempSync(join(tmpdir(),'web-week-')), path=join(dir,'arena.sqlite');
  let now=Date.UTC(2027,0,10,15,59);
  const clock=()=>now, start=()=>createArena(path,clock,()=>0,{web:true});
  let s=createArena(path,clock,()=>0);
  t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true})});
  const ticket=recruit(s,'active',b), target=recruit(s,'defense',a);
  const db=new DatabaseSync(path);
  db.exec('UPDATE players SET rating=1390,peak=1390');
  db.close();
  const legacy=s.request('active',{op:'rank',ticket,target,card:b,request:'legacy-1'}).lobby;
  assert.equal(legacy.coins,20);
  assert.equal(legacy.rating,1422);
  s.close();
  s=start();
  assert.equal(lobby(s,'active').coins,20);
  assert.deepEqual(lobby(s,'active').weekly,{earned:0,projected:60,played:true});
  now+=60000;
  assert.equal(s.totals('active').coins,80);
  const next=lobby(s,'active');
  assert.equal(next.games,0);
  assert.equal(next.coins,80);
  assert.deepEqual(next.weekly,{earned:60,projected:50,played:false});
  assert.equal(lobby(s,'defense').weekly.earned,0);
  s.close();
  s=start();
  assert.equal(s.totals('active').coins,80);
  assert.equal(s.totals('active').activeRanks,1);
  now+=7*86400000;
  assert.equal(lobby(s,'active').weekly.earned,0);
  assert.equal(s.totals('active').coins,80);
});

test('Web defensive rating updates affect weekly prizes, and friendly revenge only counts for honors',t=>{
  let now=Date.UTC(2026,11,27,15,59);
  const s=createArena(':memory:',()=>now,()=>0,{web:true});t.after(()=>s.close());
  const mine=recruit(s,'me',a), target=recruit(s,'other',b), third=recruit(s,'third',a);
  const first=s.request('me',{op:'rank',ticket:mine,target,request:'web-loss-1'});
  assert.equal(first.lobby.weekly.projected,30);
  const next=s.request('third',{op:'rank',ticket:third,target:mine,request:'web-play-2'});
  assert.equal(next.match.victor,'b');
  assert.equal(lobby(s,'me').weekly.projected,40);
  assert.equal(s.totals('me').lastHumanWinAt,0);
  const rematch=s.request('me',{op:'revenge',battle:next.match.id,card:b,request:'web-payback'});
  assert.equal(rematch.match.victor,'a');
  assert.equal(s.totals('me').wonRevenge,true);
  assert.equal(s.totals('me').activeRanks,1);
  now+=60000;
  const paid=lobby(s,'me');
  assert.equal(paid.weekly.earned,40);
  assert.equal(paid.coins,rematch.lobby.coins+40);
});

test('rank requires an explicit eligible opponent, one Elo update per pair per day',t=>{
  let now=Date.UTC(2026,11,21,15,59);
  const s=createArena(':memory:',()=>now,()=>0);t.after(()=>s.close());
  const ticket=recruit(s,'B',b);
  const q={op:'rank',ticket,request:'rank-001'};
  assert.throws(()=>s.request('B',q),/对手/);
  const second=recruit(s,'A',a);
  assert.equal(lobby(s,'B').opponents[0].ticket,second);
  assert.throws(()=>s.request('B',{...q,target:ticket}),/对手/);
  q.target=second;
  const result=s.request('B',q);
  assert.equal(result.match.delta,32);
  assert.equal(result.lobby.rating,1232);
  assert.equal(result.lobby.place[0],0);
  assert.equal(result.lobby.sky.length,0);
  assert.equal(result.lobby.lists[0].length,30);
  assert.ok(result.lobby.lists[0].every(row=>row.bot || oldFriends.has(row.card)));
  assert.equal(result.lobby.lists[4][0].mine,true);
  assert.equal(result.lobby.lists[4][0].value,1232);
  assert.equal(lobby(s,'A').rating,1184);
  assert.equal(lobby(s,'A').recent[0].delta,-16);
  assert.equal(lobby(s,'A').remaining,10);
  assert.deepEqual(s.request('B',q),result);
  assert.throws(()=>s.request('A',{...q,target:ticket,ticket:second}),/对手/);
  now+=60000;
  assert.equal(lobby(s,'A').remaining,10);
  const next=s.request('A',{...q,target:ticket,ticket:second,request:'rank-002'});
  assert.ok(next.match.delta<0 && next.match.delta>-32);
  assert.equal(lobby(s,'B').games,1);
  assert.equal(lobby(s,'B').coins,45);
  assert.equal(lobby(s,'B').lists[1][0].value,1);
  assert.equal(lobby(s,'B').lists[2][0].value,1);
});

test('withdrawal, character switch, expiry, mirrors and defending bonuses',t=>{
  let now=Date.UTC(2026,11,20);
  const s=createArena(':memory:',()=>now,()=>0); t.after(()=>s.close());
  const original=recruit(s,'A',a);
  const ticket=recruit(s,'A',b);
  assert.throws(()=>s.request('B',accept(original)),/失效/);
  const mirror=s.request('B',accept(ticket,b));
  assert.equal(mirror.match.victor,'a');
  assert.equal(mirror.match.coins,20);
  for(let i=0;i<22;i++) s.request('p'+i,accept(ticket,a));
  const owner=lobby(s,'A');
  assert.equal(owner.coins,120);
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

test('ten active ranked matches per day, defense remains open',t=>{
  const s=createArena(':memory:',Date.now,()=>0); t.after(()=>s.close());
  const ticket=recruit(s,'owner',b);
  for (let i=1; i<=10; ++i) {
    const target=recruit(s,'challenger'+i,i%2?a:b);
    const result=s.request('owner',{op:'rank',ticket,target,card:i%2?b:a,request:'daily-num-'+i});
    assert.equal(result.lobby.remaining,10-i);
  }
  const other=recruit(s,'more',a);
  assert.throws(()=>s.request('owner',{op:'rank',ticket,request:'after-cap'}),/用完/);
  const round=s.request('more',{op:'rank',ticket:other,target:ticket,request:'more-user'});
  assert.equal(round.match.b,b);
  assert.equal(lobby(s,'owner').games,10);
  assert.equal(lobby(s,'owner').remaining,0);
  const done=lobby(s,'owner');
  assert.equal(done.sky[0].mine,true);
  assert.equal(done.place[0],1+fixedOpponents.filter(row=>row.rating>done.rating).length);
  assert.ok(lobby(s,'owner').completed.includes('three'));
});

test('even 41 different challengers cannot force placement, daily limit resets, older reports are readable', t=>{
  let now=Date.UTC(2026,11,21,0,1);
  const s=createArena(':memory:',()=>now,()=>0);t.after(()=>s.close());
  const target=recruit(s,'guard',a);
  let floor;
  for(let i=0;i<41;i++){
    const user='away'+i, ticket=recruit(s,user,b);
    const q={op:'rank',ticket,target,card:b,request:'passive-'+i};
    const r=s.request(user,q);
    assert.equal(r.lobby.remaining,9);
    assert.equal(r.lobby.rating>1200,true);
    const mine=lobby(s,'guard');
    assert.equal(mine.games,0);
    assert.equal(mine.remaining,10);
    assert.equal(mine.place[0],0);
    if(!i) assert.equal(mine.rating,1184);
    if(i===4) floor=mine.rating;
    if(i>=5){
      assert.equal(mine.rating,floor);
      assert.equal(mine.recent[0].delta,0);
      assert.equal(mine.recent[0].protectedDefense,true);
    }
  }
  const l=lobby(s,'guard');
  assert.equal(l.summary.rated,5);
  assert.equal(l.summary.losses,41);
  assert.equal(l.unread,41);
  assert.equal(l.archivedUnread,1);
  const extra=s.request('guard',{op:'history',before:l.recent.at(-1).id}).history;
  assert.equal(extra.length,1);
  assert.equal(replayDuel(extra[0]).victor,extra[0].victor);
  assert.deepEqual(s.request('unrelated',{op:'history',before:l.recent.at(-1).id}).history,[]);
  now+=86400000;
  const ticket=recruit(s,'away0',b);
  assert.ok(lobby(s,'away0').rating-floor>100);
  assert.throws(()=>s.request('away0',{op:'rank',ticket,target,request:'new-day-1'}),/请刷新/);
  const visitor=recruit(s,'fresh',b);
  s.request('fresh',{op:'rank',ticket:visitor,target,request:'new-day-2'});
  assert.ok(lobby(s,'guard').rating<floor);
  assert.equal(lobby(s,'guard').summary.rated,1);
});

test('weekly defense counts the first daily meeting per pair, full digest and benefits still available',t=>{
  const s=createArena(':memory:',Date.now,()=>0);t.after(()=>s.close());
  const target=recruit(s,'guard',b);
  for(let i=0;i<10;i++)s.request('visitor',accept(target,a,'repeat-0'+i));
  const l=lobby(s,'guard');
  assert.equal(l.lists[1][0].value,1);
  assert.equal(l.lists[3][0].value,1);
  assert.equal(l.defense.wins,10);
  assert.equal(l.summary.longest,10);
  assert.equal(l.summary.rivals,1);
  assert.equal(l.summary.points,25);
  assert.equal(l.summary.xp,5);
  assert.equal(l.rating,1200);
});

test('nearby humans rotate before repeating and recently fought opponents yield to newcomers',t=>{
  const s=createArena(':memory:',Date.now,()=>0);t.after(()=>s.close());
  const row=Array.from({length:8},(_,i)=>recruit(s,'user'+i,a));
  const l=lobby(s,'user0');
  assert.equal(l.nearby.length,7);
  const next=fillOpponents(l.nearby,1200,[],1);
  assert.ok(next.every(r=>!r.bot && l.opponents.every(p=>p.ticket!==r.ticket)));
  s.request('user0',accept(row[1]));
  assert.ok(lobby(s,'user0').opponents.every(r=>r.ticket!==row[1]));
});

test('a guard on another save never credits a lookalike, catches up in the vault, and ignores stale totals',()=>{
  const player=fresh();
  const guard={...decode(b),heroId:crypto.randomUUID(),wins:0,fights:0};
  const lookalike={...guard,heroId:crypto.randomUUID()};
  const totals=n=>({uid:42,coins:5*n,xp:0,fighters:[{card:b,heroId:guard.heroId,fights:n,wins:n}]});
  player.heroes=[guard];
  creditArena(player,totals(1));
  player.heroes=[lookalike];
  creditArena(player,totals(2));
  assert.equal(needsCredit(player,totals(2)),false);
  assert.equal(player.coins,10);
  assert.equal(lookalike.fights,0);
  assert.equal(guard.fights,1);
  player.vault=[guard];
  assert.equal(needsCredit(player,totals(2)),true);
  creditArena(player,totals(2));
  creditArena(player,totals(1));
  creditArena(player,totals(2));
  assert.equal(needsCredit(player,totals(2)),false);
  assert.equal(player.coins,10);
  assert.equal(guard.fights,2);
  assert.equal(guard.wins,2);
  assert.equal(lookalike.fights,0);
});

test('guard snapshots still credit the same hero after training, old cards cannot credit a replacement',t=>{
  for(const legacy of [false,true]) {
    const s=createArena(':memory:',Date.now,()=>0);t.after(()=>s.close());
    const save=fresh();
    save.heroes=[{...decode(b),wins:0,fights:0}];
    identifyRoster(save);
    const heroId=save.heroes[0].heroId;
    const target=s.request('guard',{op:'publish',card:b,heroId:legacy?undefined:heroId}).lobby.stand.ticket;
    save.bag.martial_token_type=1;
    reroll(save,'step');
    s.request('visitor',accept(target,a));
    const l=lobby(s,'guard');
    creditArena(save,l);creditArena(save,l);
    assert.equal(save.heroes[0].wins,1);
    assert.equal(save.heroes[0].fights,1);
    assert.equal(save.coins,25);
    assert.equal(needsCredit(save,l),false);
    save.heroes=[{...decode(b),heroId:crypto.randomUUID(),wins:0,fights:0}];
    s.request('visitor2',accept(target,a));
    creditArena(save,lobby(s,'guard'));
    assert.equal(save.heroes[0].wins,0);
  }
});

test('a withdrawn ranked target is never silently replaced by another candidate',t=>{
  const s=createArena(':memory:',Date.now,()=>0);t.after(()=>s.close());
  const ticket=recruit(s,'A',a);
  const target=recruit(s,'B',b);
  const other=recruit(s,'C',a);
  s.request('B',{op:'withdraw'});
  assert.throws(()=>s.request('A',{op:'rank',ticket,target,request:'no-swap-1'}),/对手/);
  const mine=lobby(s,'A');
  assert.equal(mine.games,0);
  assert.equal(mine.remaining,10);
  assert.deepEqual(mine.opponents.filter(o=>!o.bot).map(o=>o.ticket),[other]);
  assert.equal(mine.opponents[0].ticket,other);
  assert.equal(mine.opponents.filter(o=>o.bot).length,2);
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
    db.exec("ALTER TABLE battles DROP COLUMN rules; ALTER TABLE battles DROP COLUMN seed; UPDATE battles SET victor='b'");
    db.close();
    const migrated=createArena(path,Date.now,()=>0);
    try {
      const old=lobby(migrated,'A').recent[0];
      assert.equal(old.rules,1);
      assert.equal(old.victor,'b');
      assert.equal(duel(decode(old.a),decode(old.b),old.rules).victor,old.victor);
      const next=migrated.request('C',accept(ticket,first)).match;
      assert.equal(next.rules,3);
      assert.equal(next.victor,'a');
      assert.deepEqual(lobby(migrated,'A').recent[1],old);
    } finally { migrated.close(); }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('new attacks draw fresh seeds, retries and both viewpoints replay the identical event stream',t=>{
  let rolls=0;
  const s=createArena(':memory:',Date.now,()=>[0,2,0xffffffff][rolls++]);t.after(()=>s.close());
  const ticket=recruit(s,'owner',b);
  const query=accept(ticket);
  const first=s.request('visitor',query).match;
  const duplicate=s.request('visitor',query).match;
  const rematch={op:'rematch',card:b,battle:first.id,request:'join-002'};
  assert.throws(()=>s.request('stranger',rematch),/过期/);
  assert.throws(()=>s.request('owner',rematch),/过期/);
  const second=s.request('visitor',rematch).match;
  assert.equal(rolls,2);
  assert.equal(first.seed,0);
  assert.deepEqual(duplicate,first);
  assert.equal(second.seed,2);
  assert.notEqual(first.victor,second.victor);
  assert.notDeepEqual(replayDuel(first).events,replayDuel(second).events);
  assert.equal(second.coins,0);
  assert.deepEqual(second.gifts,[]);
  const last=s.request('visitor',accept(ticket,b,'join-003')).match;
  assert.equal(last.seed,0xffffffff);
  const reports=lobby(s,'owner').recent;
  for (const [i,match] of [last,second,first].entries()) {
    assert.equal(match.side,'a');
    assert.equal(reports[i].side,'b');
    assert.deepEqual(replayDuel(match),replayDuel(reports[i]));
    assert.equal(replayDuel(match).victor,match.victor);
  }
  assert.throws(()=>replayDuel({...first,seed:undefined}),/不完整/);
  assert.throws(()=>replayDuel({...first,rules:99}),/版本/);
  assert.equal(rolls,3);
  const actors=new Set(Array.from({length:32},(_,i)=>duel(decode(b),decode(b),3,i).events.find(e=>e.type==='turn_start').actor));
  assert.equal(actors.size,2);
});

test('one daily common pool, hidden choices and zero impact on rewards, records or rating',t=>{
  let now=Date.UTC(2026,11,21,15,59);
  const s=createArena(':memory:',()=>now,()=>42); t.after(()=>s.close());
  const ticket=recruit(s,'A',a);
  const pool=lobby(s,'A').pool;
  assert.equal(pool.length,5);
  assert.deepEqual(lobby(s,'B').pool,pool);
  assert.ok(pool.every(c=>decode(c).rating===4));
  const query={op:'draft',ticket,request:'draft-01'};
  assert.throws(()=>s.request('B',{op:'pick',card:b}),/同包/);
  s.request('A',{op:'pick',card:pool[0]});
  assert.throws(()=>s.request('B',query),/选/);
  const target=s.request('B',{op:'lookup',ticket}).target;
  assert.equal(target.drafted,true);
  assert.equal(target.pick,undefined);
  assert.equal(target.card,a);
  s.request('B',{op:'pick',card:pool[1]});
  assert.throws(()=>s.request('B',{op:'pick',card:pool.find(c=>c!==pool[1])}),/已选/);
  const first=s.request('B',query);
  assert.equal(first.match.a,pool[1]);
  assert.equal(first.match.b,pool[0]);
  assert.deepEqual(first.match.gifts,[]);
  assert.equal(first.match.draft,true);
  assert.deepEqual(first.lobby.fighters,[]);
  assert.equal(first.lobby.coins,0);
  assert.equal(first.lobby.games,0);
  assert.equal(lobby(s,'A').defense.games,0);
  assert.throws(()=>s.request('B',{...query,request:'draft-02'}),/交手/);
  assert.throws(()=>s.request('A',{op:'revenge',card:b,battle:first.match.id,request:'steal-01'}),/过期/);
  now+=60000;
  assert.equal(lobby(s,'B').pick,undefined);
  assert.deepEqual(replayDuel(lobby(s,'A').recent[0]),replayDuel(first.match));
});

test('separate defense and attack, placement, career rewards, rollover, retained peak and replays',t=>{
  let now=Date.UTC(2026,11,21,0,1);
  const s=createArena(':memory:',()=>now,()=>0); t.after(()=>s.close());
  const ticket=recruit(s,'hero',a);
  const save=fresh();
  let result;
  for (let i=0;i<3;i++) {
    const target=recruit(s,'other'+i,a);
    result=s.request('hero',{op:'rank',ticket,target,card:b,request:'attack-00'+i});
    assert.equal(result.match.a,b);
    assert.equal(result.lobby.stand.card,a);
    assert.equal(result.lobby.place[0],i===2?1+fixedOpponents.filter(u=>u.rating>result.lobby.rating).length:0);
    creditArena(save,result.lobby);
    creditArena(save,result.lobby);
  }
  const done=result.lobby;
  assert.ok(result.match.promotion);
  assert.equal(done.awards.packs,5);
  assert.equal(save.packs,15);
  assert.equal(save.coins,90);
  assert.equal(done.peak,done.rating);
  assert.equal(done.lists.length,6);
  assert.equal(done.lists[2][0].value,3);
  assert.equal(done.lists[5].length,4);
  now+=done.daysLeft*86400000;
  const reset=lobby(s,'hero');
  assert.equal(reset.daysLeft,28);
  assert.equal(reset.games,0);
  assert.equal(reset.wins,0);
  assert.equal(reset.rating,Number((1200+(done.rating-1200)*.5).toFixed(2)));
  assert.equal(reset.peak,done.peak);
  assert.equal(reset.remaining,10);
  assert.deepEqual(reset.completed,['1200']);
  assert.deepEqual(reset.recent,done.recent);
  assert.deepEqual(reset.awards,done.awards);
  const nextTicket=recruit(s,'hero',b);
  for (let i=0;i<3;i++) {
    const target=recruit(s,'season-two-'+i,a);
    result=s.request('hero',{op:'rank',ticket:nextTicket,target,request:'season-2-'+i});
  }
  assert.equal(result.lobby.awards.packs,7);
});

test('hosted arena requires verified identity and an owned card',async t=>{
  const s=createArena();t.after(()=>s.close());
  const request=verifiedArena(s,async token=>token==='session'?{subject:'account',roster:[a]}:undefined);
  await assert.rejects(()=>request('',{op:'lobby'}),/登录/);
  await assert.rejects(()=>request('unknown',{op:'lobby'}),/过期/);
  for(const op of ['publish','challenge','revenge','rematch','rank']) {
    await assert.rejects(()=>request('session',{op,card:b}),/自己/);
  }
  const response=await request('session',{op:'publish',card:a});
  assert.equal(response.lobby.stand.card,a);
  assert.notEqual(response.lobby.uid,lobby(s,'account').uid);
});

test('only a verified host, session and matching roster can publish a guard',async t=>{
  const s=createArena();
  const heroId=crypto.randomUUID(), origin='https://www.bilibili.com';
  const service=createServer(verifiedHandler(s,{origins:[origin],authenticate:async token=>
    token==='valid-session'?{subject:'test',roster:[{heroId,card:a}]}:undefined}));
  service.listen(0,'127.0.0.1');
  await once(service,'listening');
  t.after(()=>{service.close();s.close();});
  const send=(from,token,id)=>fetch('http://127.0.0.1:'+service.address().port+'/arena',{
    method:'POST',headers:{origin:from,authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({op:'publish',card:a,heroId:id})
  });
  assert.equal((await send('https://other.invalid','valid-session',heroId)).status,403);
  assert.equal((await send(origin,'expired',heroId)).status,400);
  assert.equal((await send(origin,'valid-session',crypto.randomUUID())).status,400);
  const response=await send(origin,'valid-session',heroId);
  assert.equal(response.status,200);
  assert.equal((await response.json()).lobby.stand.card,a);
});

test('refresh keeps the 100 point limit, nearby real players and same tier take priority',()=>{
  const person=(rating,i)=>({ticket:String(100000+i),rating,card:a,games:5,eligible:true});
  const pool=[1100,1300,1199,1250,1250.01,1099.99,1300.01].map(person);
  assert.deepEqual(fillOpponents(pool,1200,[]).map(r=>r.rating),[1250,1199,1250.01]);
  const pair=[pool[0],pool[1]];
  for (let i=0;i<400;i++) {
    const group=fillOpponents([...pair,...pool.slice(5)],1200,[],i);
    assert.deepEqual(group.slice(0,2).map(r=>r.rating),[1100,1300]);
    assert.ok(group[2].bot && Math.abs(1200-group[2].rating)<=100);
    assert.equal(new Set(group.map(r=>r.ticket)).size,3);
  }
  // A single remaining rival at the upper edge must not be duplicated.
  const edge=bots[0].rating+100;
  assert.deepEqual(fillOpponents([],edge,[bots[0].ticket]),[]);
  assert.deepEqual(fillOpponents([],edge,[],7),[bots[0]]);
  assert.equal(fillOpponents([],bots[0].rating,[bots[0].ticket]).length,3);
  const top={...person(bots[0].rating,1),value:bots[0].rating,mine:false};
  assert.equal(skyBoard([top])[0].ticket,top.ticket);
});

test('hosted settlement checks current scores again and rejects distant players or bots without side effects',t=>{
  const dir=mkdtempSync(join(tmpdir(),'toy-range-')), path=join(dir,'range.sqlite3');
  const arena=createArena(path,Date.now,()=>0), db=new DatabaseSync(path);
  t.after(()=>{db.close();arena.close();rmSync(dir,{recursive:true,force:true});});
  const ticket=recruit(arena,'attacker',b), target=recruit(arena,'guard',a);
  const alter=db.prepare('UPDATE players SET rating=? WHERE ticket=?');
  const action={op:'rank',ticket,target,card:b,request:'range-test'};
  alter.run(1200.01,ticket);
  for (const direction of [-1,1]) {
    alter.run(1200.01+100*direction,target);
    assert.equal(lobby(arena,'attacker').opponents[0].ticket,target);
    alter.run(Number((1200.01+100.01*direction).toFixed(2)),target);
    const attacker=lobby(arena,'attacker'), guard=lobby(arena,'guard');
    assert.equal(attacker.nearby.length,0);
    assert.ok(attacker.opponents.every(r=>r.bot));
    assert.throws(()=>arena.request('attacker',action),/请刷新/);
    assert.throws(()=>arena.request('attacker',{...action,target:bots[0].ticket}),/超出/);
    assert.deepEqual(lobby(arena,'attacker'),attacker);
    assert.deepEqual(lobby(arena,'guard'),guard);
  }
  alter.run(1300.01,target);
  assert.equal(arena.request('attacker',action).lobby.remaining,9);
});

test('solo settlement enforces both edges to a cent, without spending a game on rejection',()=>{
  const hero=bots[0];
  for(const direction of [-1,1]) {
    const save=fresh();
    save.heroes=[{...decode(a),wins:0,fights:0}];
    playSolo(save,{op:'publish',card:a});
    const q={op:'rank',target:hero.ticket,card:a,request:'solo-edge'};
    save.soloRank.rating=Number((hero.rating+100.01*direction).toFixed(2));
    const before=structuredClone(save);
    assert.throws(()=>playSolo(save,q),/超出/);
    assert.deepEqual(save,before);
    save.soloRank.rating=Number((hero.rating+100*direction).toFixed(2));
    assert.equal(playSolo(save,q).b,hero.card);
    assert.equal(save.soloRank.played.length,1);
  }
});

test('one calibrated field preserves every original ticket and covers the full skill pool',()=>{
  assert.equal(bots.length,1600);
  assert.equal(league.version,battleVersion);
  assert.equal(league.base,1628*1627);
  assert.equal(league.played,3366580);
  assert.deepEqual(entrants(),league.rows.map(row=>row[0]));
  assert.equal(new Set(bots.map(row=>row.ticket)).size,1600);
  assert.equal(new Set(bots.map(row=>row.card)).size,1600);
  assert.equal(new Set(bots.map(row=>decode(row.card).title.final_name)).size,1600);
  assert.ok(bots.every(bot=>Number(bot.ticket.slice(2))===-bot.id));
  assert.deepEqual(bots.filter(b=>b.id>=-1000).sort((a,b)=>b.id-a.id).map(b=>b.card),roster.rows.map(r=>r[0]));
  const extra=bots.filter(b=>b.id< -1000).map(b=>decode(b.card));
  for(const rating of [5,6]){
    const group=extra.filter(c=>c.rating===rating);
    assert.equal(group.length,300);
    assert.equal(group.every(c=>!!c.ascended===(rating===6)),true);
    for(const k of ['art','inner','step'])assert.equal(new Set(group.map(c=>c[k])).size,catalogs[k].length);
  }
  const page=skyBoard([]);
  assert.equal(page.length,1628);
  assert.equal(page.filter(row=>row.bot).length,1600);
  assert.equal(page.at(-1).place,1600+oldFriends.size);
  assert.ok(page.every((r,i)=>r.fixedRank===i+1 && !r.eligible && (!i||r.rating<=page[i-1].rating)));
  let total=0,decided=0;
  for(const [key,rating,wins,draws,games,rank] of league.rows){
    const row=page[rank-1], record=row.trial??row;
    assert.deepEqual([row.card,row.rating,record.wins,record.draws,record.games],[key,rating,wins,draws,games]);
    assert.ok(games>=3254 && wins+draws<=games && draws>=0 && wins>=0);
    total+=games;decided+=2*wins+draws;
  }
  assert.equal(total,2*league.played);
  assert.equal(decided,total);
  assert.ok(page.slice(0,10).some(b=>oldFriends.has(b.card)&&b.rating>1500));
  assert.equal(new Set(page.map(r=>fighter(rankedOpponent(r.card)).martialArt.name)).size,catalogs.art.length);
  const next=fillOpponents([],1200,[],1);
  assert.equal(next.length,3);
  assert.ok(next.every(row=>!fillOpponents([],1200,[]).includes(row)));
});

test('fresh battles favor the higher group at two rank gaps and opposite sides use new seeds',()=>{
  const page=skyBoard([]), samples=new Set();
  const window=i=>page.slice(i-11,i+10).map(b=>rankedOpponent(b.card));
  let counter=0x60000000;
  for(const [higher,lower] of [[500,800],[1200,1500]]){
    let wins=0;
    for(const a of window(higher))for(const b of window(lower)){
      const s=seedAt(counter++),t=seedAt(counter++);
      samples.add(s);samples.add(t);
      wins+=+(duel(a,b,battleVersion,s).victor==='a');
      wins+=+(duel(b,a,battleVersion,t).victor==='b');
    }
    assert.ok(wins>21*21*2*.6);
  }
  assert.equal(samples.size,2*21*21*2);
  for(let i=1;i<1628;i++)assert.notEqual(seedAt(i*stride),seedAt(i*stride+1));
  const positions=[1000,1200,1400,1600,1800,2000,2200].map(r=>{
    const group=fillOpponents([],r,[]);
    assert.equal(group.length,3);
    assert.ok(group.every(b=>Math.abs(r-b.rating)<=100));
    return group.map(b=>b.fixedRank);
  });
  for(let i=1;i<positions.length;i++)assert.ok(Math.max(...positions[i])<Math.min(...positions[i-1]));
});

test('empty server always offers ranked opponents; no simulated friends, rewards, weekly stats or rivalries',t=>{
  let now=Date.UTC(2026,11,21,15,59);
  const s=createArena(':memory:',()=>now,()=>31);t.after(()=>s.close());
  const ticket=recruit(s,'human',a);
  const initial=lobby(s,'human');
  assert.equal(initial.opponents.length,3);
  assert.ok(initial.opponents.every(o=>o.bot && Math.abs(o.rating-1200)<5));
  const bot=initial.opponents[0];
  const challenge={op:'rank',card:b,ticket,target:bot.ticket,request:'bot-match-01'};
  const first=s.request('human',challenge);
  assert.deepEqual(first,s.request('human',challenge));
  assert.equal(first.match.a,b);
  assert.equal(first.match.b,bot.card);
  assert.equal(first.match.bot,true);
  assert.equal(first.match.rival,undefined);
  assert.equal(first.lobby.stand.card,a);
  assert.equal(first.lobby.remaining,9);
  assert.equal(first.lobby.rating,eloPair(initial,bot,first.match.victor)[0]);
  assert.equal(first.lobby.peak,Math.max(first.lobby.rating,1200));
  assert.ok(first.lobby.completed.includes('rank'));
  assert.ok(first.lobby.awards.packs>=1);
  assert.equal(replayDuel(first.match).victor,first.match.victor);
  assert.ok(first.lobby.opponents.every(o=>o.ticket!==bot.ticket));
  assert.equal(first.lobby.opponents.length,3);
  assert.deepEqual(first.lobby.lists.slice(1,4),[[],[],[]]);
  assert.deepEqual({...first.lobby.defense},{games:0,wins:0});
  assert.throws(()=>s.request('human',{...challenge,request:'bot-match-02'}),/已挑战/);
  assert.throws(()=>s.request('human',accept(bot.ticket)),/六位/);
  assert.throws(()=>s.request('human',{op:'rematch',card:b,battle:first.match.id,request:'bot-match-03'}),/过期/);
  assert.equal(skyBoard(first.lobby.sky).find(r=>r.ticket===bot.ticket).rating,bot.rating);
  now+=60000;
  assert.equal(s.request('human',{...challenge,request:'bot-match-04'}).lobby.remaining,9);
  const second=recruit(s,'second',b);
  assert.equal(lobby(s,'human').opponents[0].ticket,second);
  assert.equal(lobby(s,'human').opponents.filter(o=>o.bot).length,2);
  recruit(s,'third',b);recruit(s,'fourth',b);
  assert.ok(lobby(s,'human').opponents.every(o=>!o.bot));
});

test('standalone ranking matches server scoring and payouts, preserves guard, and refuses duplicate games',t=>{
  let now=Date.UTC(2026,11,21,15,59);
  const server=createArena(':memory:',()=>now,()=>0);t.after(()=>server.close());
  const ticket=recruit(server,'user',a);
  const s=fresh(), synced=fresh();
  s.heroes=[a,b].map(card=>({...decode(card),wins:0,fights:0}));
  synced.heroes=structuredClone(s.heroes);
  s.active=1;
  playSolo(s,{op:'publish',card:a},now);
  for(let i=0;i<10;i++) {
    const q={op:'rank',ticket,target:soloLobby(s.soloRank,s.soloRank.day).opponents[0].ticket,card:b,request:'solo-rank-'+i};
    const online=server.request('user',q);
    creditArena(synced,online.lobby);
    const first=playSolo(s,q,now,()=>0);
    assert.deepEqual(first,playSolo(s,q,now,()=>1));
    assert.equal(first.victor,online.match.victor);
    assert.equal(first.delta,online.match.delta);
    assert.equal(s.soloRank.rating,online.lobby.rating);
    assert.equal(s.soloRank.guard,a);
    assert.equal(s.active,1);
    assert.deepEqual(s.heroes,synced.heroes);
    assert.equal(s.coins,synced.coins);
    assert.equal(s.packs,synced.packs);
    assert.equal(s.xp,synced.xp);
    assert.deepEqual(s.bag,synced.bag);
    if(!i) assert.throws(()=>playSolo(s,{...q,request:'duplicate'},now),/已挑战/);
  }
  assert.throws(()=>playSolo(s,{op:'rank',target:bots[0].ticket,card:b,request:'overflow'},now),/用完/);
  const next=soloLobby(s.soloRank,s.soloRank.day+1);
  assert.equal(next.remaining,10);
  assert.equal(next.place[0],lobby(server,'user').place[0]);
  assert.equal(next.recent.length,10);
  assert.ok(next.recent.every(r=>r.victor===replayDuel(r).victor));
});

test('totals ledger matches lobby, file-backed arena enables WAL, and HTTP handler preserves UTF-8 chunks',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'toy-wal-')), path=join(dir,'arena.sqlite3');
  const s=createArena(path,Date.now,()=>0);
  const origin='https://nfight.trpg.fun';
  let received;
  const checked={request(owner,body){received=body.note;return s.request(owner,body)}};
  const service=createServer(verifiedHandler(checked,{origins:[origin],authenticate:async token=>
    token==='ok'?{subject:'utf8-user',roster:[a]}:undefined}));
  service.listen(0,'127.0.0.1');
  await once(service,'listening');
  t.after(()=>{service.close();s.close();rmSync(dir,{recursive:true,force:true});});
  const checkDb=new DatabaseSync(path);
  try { assert.equal(checkDb.prepare('PRAGMA journal_mode').get().journal_mode,'wal'); }
  finally { checkDb.close(); }
  const ticket=recruit(s,'A',a), target=recruit(s,'B',b);
  s.request('A',{op:'rank',ticket,target,card:a,request:'totals-check-1'});
  const full=lobby(s,'A'), compact=s.totals('A');
  assert.deepEqual(compact,{uid:full.uid,coins:full.coins,xp:full.xp,awards:full.awards,fighters:full.fighters});
  // Verify multi-byte UTF-8 body split across TCP chunks does not corrupt JSON or bypass byte limit.
  const {request:httpReq}=await import('node:http');
  const payload=Buffer.from(JSON.stringify({op:'lobby',note:'江湖测试'}),'utf8');
  const split=payload.indexOf(Buffer.from('江'))+1;
  const reply=await new Promise((resolve,reject)=>{
    const req=httpReq({host:'127.0.0.1',port:service.address().port,path:'/arena',method:'POST',
      headers:{origin,authorization:'Bearer ok','content-type':'application/json','content-length':payload.length}},res=>{
      const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(chunks).toString('utf8')}));
    });
    req.on('error',reject);
    req.write(payload.subarray(0,split));
    setTimeout(()=>req.end(payload.subarray(split)),10);
  });
  assert.equal(received,'江湖测试');
  assert.equal(reply.status,200);
});
