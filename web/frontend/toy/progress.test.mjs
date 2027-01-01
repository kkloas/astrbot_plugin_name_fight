import test from 'node:test';
import assert from 'node:assert/strict';
import { blocked } from './names.ts';
import { code, decode, duel, fighter, pack, packRatings, rollStars, validHero } from './game.ts';
import { levelCost, packLevels, packModes, canOpen, forge, storeForged, fresh, gain, feed, breakthrough, openPack, beginNaming, recruitSummon, consumeSummon, buyPack, sign, buy, refresh, reroll, chooseSkill, parseSave, visit, restore, tick, readSave, settleDuel, mirrorOffer, useMirror } from './progress.ts';
import { challenge, claim, dailyTrainingXP, stages, relay, leadTeam, unlocked } from './pve.ts';

const hero = { seed: 2, alias: 13, rating: 1, hp: 0, atk: 0, spd: 0, fights: 0, wins: 0 };

test('K saves retain seeded and chosen portraits while new draws and mirrors use all 76', () => {
  const old = fresh();
  delete old.portraitPool;
  const card = seed => ({...hero, seed});
  old.heroes = [card(0), {...card(250), portraitId: 7}];
  old.pending = { cards: [card(500), card(739), card(810)], xp: 5, bonus: 0 };
  old.forged = card(1200);
  old.summon = card(1965);
  const save = parseSave(JSON.stringify(old));
  const faces = s => [...s.heroes, ...s.pending.cards, s.forged, s.summon].map(c => fighter(c).portrait);
  assert.deepEqual(faces(save), [12, 7, 22, 26, 27, 35, 49]);
  assert.deepEqual(save.heroes.map(code), old.heroes.map(code));
  assert.deepEqual(faces(parseSave(JSON.stringify(save))), faces(save));
  save.heroes.push(card(1698));
  const next = parseSave(JSON.stringify(save));
  assert.equal(fighter(next.heroes[2]).portrait, 68);
  next.bag.portrait_mirror = 1;
  const offer = mirrorOffer(next, 0, () => .9999);
  assert.deepEqual(offer.options, [76, 75, 74]);
  useMirror(next, offer, 76);
  assert.equal(fighter(parseSave(JSON.stringify(next)).heroes[0]).portrait, 76);
});

test('a mirror changes only the chosen hero after confirmation, including across saves', () => {
  const s = fresh();
  delete s.bag.portrait_mirror;
  const save = parseSave(JSON.stringify(s));
  assert.equal(save.bag.portrait_mirror, 0);
  assert.equal(mirrorOffer(save, 0), undefined);
  save.coins = 49;
  buy(save, 'portrait_mirror');
  assert.equal(save.bag.portrait_mirror, 0);
  save.coins = 100;
  buy(save, 'portrait_mirror');
  assert.equal(save.coins, 50);
  assert.equal(mirrorOffer(save, 0), undefined);
  save.heroes.push({...hero, heroId:'first'}, {...hero, seed:739, heroId:'second'});
  const before = structuredClone(save);
  const offer = mirrorOffer(save, 1, () => 0);
  assert.equal(new Set([offer.current, ...offer.options]).size, 4);
  const selected = offer.options[1];
  for (const id of [0, 50, 77, offer.current, 1.5, '3', 28]) useMirror(save, offer, id);
  assert.deepEqual(save, before);
  useMirror(save, offer, selected);
  const h = save.heroes[1];
  assert.equal(save.active, 0);
  assert.equal(save.bag.portrait_mirror, 0);
  assert.deepEqual(save.heroes[0], before.heroes[0]);
  assert.deepEqual(h, {...before.heroes[1], portraitId:selected});
  assert.equal(code(h), code(before.heroes[1]));
  assert.deepEqual(fighter(h), {...fighter(before.heroes[1]), portrait:selected});
  assert.equal(fighter(parseSave(JSON.stringify(save)).heroes[1]).portrait, selected);
  assert.equal(mirrorOffer(save, 1), undefined);
  buy(save, 'portrait_mirror');
  useMirror(save, offer, offer.options[0]);
  assert.equal(save.bag.portrait_mirror, 1);
  const next = mirrorOffer(save, 1, () => .9999);
  assert.ok(!next.options.includes(selected));
  save.heroes[1] = {...h, heroId:'replacement'};
  useMirror(save, next, next.options[0]);
  assert.equal(save.bag.portrait_mirror, 1);
  assert.equal(fighter(save.heroes[1]).portrait, selected);
});

test('all 10000 ordinary outcomes, half-star cutoffs, guarantees and fate odds', () => {
  const counts = Array(11).fill(0);
  for (let i=0;i<10000;i++) counts[(rollStars(()=>(i+.5)/10000)-1)*2]++;
  assert.deepEqual(counts,[1000,1800,2100,2000,1600,950,400,99,50,0,1]);
  assert.equal(rollStars(()=>.9949),5);
  assert.equal(rollStars(()=>.9999),6);
  assert.deepEqual(packRatings('fate',()=>.002999),[6,6,6]);
  assert.deepEqual(packRatings('fate',()=>.003),[5,5,5]);
  assert.deepEqual(packRatings('ten',()=>0),[1,1,1,1,1,1,1,1,1,4]);
  assert.deepEqual(packRatings('five',()=>0),[1,1,1,1,3.5]);
  const rolls=[.999,...Array(9).fill(0)];
  assert.deepEqual(packRatings('ten',()=>rolls.shift()),[5,1,1,1,1,1,1,1,1,1]);
});

test('each edition can give an innate six at its first available level',t=>{
  let rolls=[];
  t.mock.method(Math,'random',()=>rolls.shift()??.4);
  for (const kind of ['trio','five','ten','focus']) {
    const s=fresh();
    s.level=packLevels[kind];
    if (kind==='five') sign(s);
    s.bag.focus_token=1;
    rolls=[.995,.99999];
    openPack(s,kind);
    assert.deepEqual(s.pending.cards.slice(0,2).map(c=>c.rating),[5,6]);
    beginNaming(s,1);
    forge(s,['@'],{nickname:'初见'});
    const c=parseSave(JSON.stringify(s)).heroes[0];
    assert.equal(c.rating,6);
    assert.ok(!c.ascended);
    assert.deepEqual(fighter(decode(code(c))).stats,fighter(c).stats);
  }
});

test('level costs round each halved threshold independently and cap at 200',()=>{
  for(let level=1;level<=40;level++) {
    assert.equal(levelCost(level), Math.round(Math.min(400,100+(level-1)*25)/2));
  }
  const s=fresh();
  gain(s,112);
  assert.deepEqual([s.level,s.xp],[2,62]);
  gain(s,1);
  assert.deepEqual([s.level,s.xp],[3,0]);
});

test('round half points in old saves before settling level rewards',()=>{
  const s=parseSave(JSON.stringify({...fresh(),level:2,xp:41.5}));
  assert.equal(s.xp,42);
  const next=parseSave(JSON.stringify({...fresh(),level:3,xp:74.5}));
  assert.deepEqual([next.level,next.xp,next.packs],[4,0,18]);
  assert.equal(parseSave(JSON.stringify(next)).packs,18);
});

test('old progress over the new threshold grants level rewards once on load',()=>{
  const s=parseSave(JSON.stringify({...fresh(),level:9,xp:295}));
  assert.deepEqual([s.level,s.xp,s.packs,s.bag.focus_token,s.bag.special_summon_token],[10,145,25,1,1]);
  const again=parseSave(JSON.stringify(s));
  assert.deepEqual([again.level,again.xp,again.packs,again.bag.focus_token,again.bag.special_summon_token],[10,145,25,1,1]);
});

test('level, check-in and pack rewards are issued exactly once', () => {
  const s = fresh();
  sign(s); sign(s);
  assert.equal(s.coins,50);
  assert.equal(s.packs,12);
  assert.equal(gain(s,50+63+75+88+1),39);
  assert.equal(s.level,5);
  assert.equal(s.xp,1);
  openPack(s);
  const pending = structuredClone(s);
  openPack(s);
  assert.deepEqual(s,pending);
  assert.equal(s.packs,50);
  assert.equal(s.pending.cards.length,3);
  assert.equal(s.hand,undefined);
  const expected = 1 + 5;
  assert.equal(s.xp,expected);
  beginNaming(s,1);
  assert.equal(s.hand.length,15);
  const partner = s.hand.slice(1).find(c => !blocked(s.hand[0]+c));
  forge(s,[s.hand[0],partner],{nickname:'路人甲'});
  assert.equal(s.xp,expected);
  storeForged(s,0);
  storeForged(s,1);
  assert.equal(s.heroes.length,1);
  settleDuel(s,true); settleDuel(s,false);
  assert.equal(s.coins,78);
  s.packs = 0;
  openPack(s);
  assert.equal(s.pending,undefined);
  assert.equal(s.hand,undefined);
});

test('shop, half-star thresholds, breakthrough and special summon preview', () => {
  const s = fresh();
  s.heroes.push({ ...hero });
  const h = s.heroes[0];
  buy(s,'star_exp_pill_s');
  assert.equal(s.bag.star_exp_pill_s,0);
  s.level=20;
  s.days=7;
  s.coins = 800 + 900 + 90;
  for (const id of ['star_exp_pill_m','special_summon_token','breakthrough_pill']) buy(s,id);
  assert.equal(s.coins,0);
  feed(s,'star_exp_pill_m');
  assert.equal(h.rating,1.5);
  assert.equal(h.exp,20);
  s.bag.star_exp_pill_m = 30;
  while(h.rating < 5 && s.bag.star_exp_pill_m) feed(s,'star_exp_pill_m',true);
  assert.equal(h.rating,5);
  assert.equal(h.exp,0);
  assert.equal(s.bag.star_exp_pill_m,11);
  const before = fighter(h);
  breakthrough(s);
  assert.equal(fighter(h).stats.hp, Math.round(before.stats.hp*1.1));
  assert.equal(s.bag.breakthrough_pill,0);
  assert.ok(validHero(h));
  assert.deepEqual(fighter(decode(code(h))), fighter(h));
  openPack(s,'special');
  const first = structuredClone(s.summon);
  openPack(s,'special');
  assert.deepEqual(s.summon,first);
  assert.equal(first.rating,5);
  assert.equal(s.bag.special_summon_token,1);
  beginNaming(s,0,true);
  forge(s,['@'],{nickname:'路人甲'},true);
  assert.equal(s.bag.special_summon_token,0);
  assert.equal(s.heroes.length,2);
  recruitSummon(s,1);
  assert.equal(s.heroes[1].title.final_name,'路人甲');
  assert.equal(s.summonHand,undefined);
  assert.equal(s.heroes[1].seed,first.seed);
  assert.equal(s.bag.special_summon_token,0);
});

test('a scroll cannot teach a new occupant or overwrite a changed skill, even with an old slot', () => {
  const s = fresh();
  s.heroes = [{...hero,heroId:'first'}, {...hero,heroId:'other'}];
  s.bag.martial_token_choice = 1;
  reroll(s,'art',true);
  const [original,other] = s.heroes;
  const [a,b] = s.choice.options;
  s.heroes.reverse();
  chooseSkill(s,a);
  assert.equal(original.art,a);
  assert.equal(other.art,undefined);
  s.bag.martial_token_choice = 1;
  reroll(s,'art',true);
  const index = s.choice.options.find(i=>i!==b);
  const replaced = structuredClone(s);
  replaced.heroes[0] = {...other,heroId:'different'};
  chooseSkill(replaced,index);
  assert.equal(replaced.heroes[0].art,undefined);
  assert.equal(replaced.choice,undefined);
  other.art = b;
  chooseSkill(s,index);
  assert.equal(other.art,b);
  assert.equal(s.choice,undefined);
  assert.equal(s.bag.martial_token_choice,0);
});

test('skill selection and rerolls update portable challenge snapshots for all three skill types', () => {
  const s = fresh();
  s.heroes.push({ ...hero, rating: 4.5 });
  const h = s.heroes[0];
  s.bag.martial_token_choice = 3;
  for (const skill of ['art','step','inner']) {
    reroll(s,skill,true);
    const candidates = s.choice.options;
    assert.equal(new Set(candidates).size,3);
    chooseSkill(s,candidates[0]);
    assert.equal(h[skill],candidates[0]);
    assert.deepEqual(fighter(decode(code(h))),fighter(h));
  }
  s.bag.martial_token_basic = 1;
  const old = h.art;
  reroll(s,'art');
  assert.notEqual(h.art,old);
  assert.deepEqual(fighter(decode(code(h))),fighter(h));
  for (let seed = 0; seed < 100; seed++) {
    const rival = {...h,seed,rating:6};
    const left = duel(h,rival,2), right = duel(rival,h,2);
    assert.deepEqual(left.hp,{a:right.hp.b,b:right.hp.a});
  }
});

test('v1 roster and challenges retain the old stats and can progress', () => {
  const legacy = { ...decode('025054008'), fights: 2, wins: 1 };
  globalThis.localStorage = { getItem: k => k.endsWith('v1') ? JSON.stringify({heroes:[legacy],active:0}) : null };
  const s = readSave();
  delete globalThis.localStorage;
  assert.deepEqual(s.heroes[0],legacy);
  assert.deepEqual(s.team,[0]);
  s.level=20; s.days=7;
  s.bag.breakthrough_pill = 1;
  breakthrough(s);
  assert.equal(code(s.heroes[0]).length,14);
  assert.deepEqual(fighter(decode(code(s.heroes[0]))),fighter(s.heroes[0]));
});

test('all 30 stages create bounded relay replays, each survivor carries actual HP', () => {
  const s = fresh();
  s.team = [0,1,2];
  s.heroes = s.team.map(i => ({ ...hero, seed:i*29, rating:6 }));
  assert.equal(stages.length,30);
  for (const [i,stage] of stages.entries()) {
    const result = relay(s,i,1,() => .51);
    assert.ok(result.rounds.length > 0 && result.rounds.length <= stage.enemies.length + 2);
    for (const [j,r] of result.rounds.entries()) {
      assert.ok(r.events.every(e => e.hpAfter === undefined || (e.hpAfter >= 0 && e.hpAfter <= e.maxHp)));
      if (!j || stage.trait.between_duels || i >= 12) continue;
      const prev = result.rounds[j-1];
      if (prev.victor === 'a') assert.equal(r.attacker.currentHp, prev.hp.a);
      else assert.equal(r.defender.currentHp, prev.hp.b);
    }
  }
});

test('stage locks, first clear, repeat drops, daily energy and chapter chests', () => {
  const s = fresh();
  assert.equal(challenge(s,0),undefined);
  s.team = [0,1,2];
  s.heroes = s.team.map(i => ({...hero,seed:i+1,rating:6}));
  assert.equal(challenge(s,1),undefined);
  assert.equal(challenge(s,0,0,true),undefined);
  assert.equal(s.firstJourney,undefined);
  assert.ok(challenge(s,0,0,false,() => .56).stars);
  assert.equal(s.energy,90);
  assert.equal(s.coins,20);
  assert.equal(s.xp,60+dailyTrainingXP-50-63);
  assert.equal(s.level,3);
  s.stars['1-1'] = 3;
  challenge(s,0,0,true,() => .01);
  assert.equal(s.bag.star_exp_pill_s,1);
  assert.equal(s.coins,25);
  assert.equal(s.xp,80+dailyTrainingXP-50-63);
  visit(s,'2099-01-01');
  assert.equal(s.trainedToday,false);
  assert.equal(parseSave(JSON.stringify(s)).firstJourney,true);
  s.stars['1-2'] = 3;
  claim(s,0,6); claim(s,0,6); claim(s,0,12);
  assert.equal(s.coins,75);
  assert.equal(s.chests.length,1);
  refresh(s,s.last + 3*tick);
  assert.equal(s.energy,83);
  s.bag.energy_pill = 2;
  restore(s); restore(s);
  assert.equal(s.energy,100);
  assert.equal(s.bag.energy_pill,1);
  s.energy=0;
  assert.equal(challenge(s,0),undefined);
});

test('shop packs cost exactly one duel win and never consume an in-progress pack', () => {
  const s=fresh();
  s.coins=19;
  buyPack(s);
  assert.equal(s.coins,19);
  assert.equal(s.packs,10);
  openPack(s);
  const pending=structuredClone(s.pending);
  s.coins=20;
  buyPack(s); buyPack(s);
  assert.equal(s.packs,10);
  assert.equal(s.coins,0);
  assert.deepEqual(s.pending,pending);
  const xp = fresh();
  assert.equal(gain(xp,50),8);
  xp.level=4;
  assert.equal(gain(xp,88),15);
});

test('one to three distinct allies can venture, but only a full team can sweep',()=>{
  const s=fresh();
  s.heroes=[0,1,2,3].map(seed=>({...hero,seed,rating:6}));
  for (const team of [[],[0,0],[0,1,2,3],[4]]) {
    s.team=team;
    assert.equal(challenge(s,0),undefined);
    assert.equal(s.energy,100);
  }
  s.team=[];
  leadTeam(s,0);
  assert.equal(challenge(s,0,0,false,()=>.56).stars,1);
  assert.equal(s.stars['1-1'],1);
  assert.equal(s.energy,90);
  leadTeam(s,1);
  assert.deepEqual(s.team,[1,0]);
  assert.equal(challenge(s,0,0,false,()=>.56).stars,2);
  assert.equal(s.stars['1-1'],2);
  leadTeam(s,2);
  assert.equal(challenge(s,0,0,false,()=>.56).stars,3);
  leadTeam(s,3);
  assert.deepEqual(s.team,[3,2,1]);
  leadTeam(s,2);
  assert.deepEqual(s.team,[2,3,1]);
  s.team=[2];
  assert.equal(challenge(s,0,0,true),undefined);
  assert.equal(s.energy,70);
});

test('multi packs charge once, survive reload and keep one fully named fighter', () => {
  for (const [kind,size,cost,min] of [['five',5,1,3.5],['ten',10,3,4]]) {
    const s=fresh();
    s.level=packLevels[kind];
    s.coins=10;
    s.packs=cost-1;
    openPack(s,kind);
    assert.equal(s.coins,10);
    assert.equal(s.pending,undefined);
    assert.equal(s.xp,0);
    s.packs++;
    if (kind==='five') {
      s.coins=9;
      openPack(s,kind);
      assert.equal(s.coins,9);
      assert.equal(s.packs,1);
      assert.equal(s.pending,undefined);
      s.coins++;
    }
    openPack(s,kind);
    assert.equal(s.coins,kind==='five'?0:10);
    const cards=s.pending.cards;
    assert.equal(cards.length,size);
    assert.ok(Math.max(...cards.map(c=>c.rating))>=min);
    assert.equal(new Set(cards.map(c=>c.art)).size,size);
    assert.equal(s.packs,0);
    assert.equal(s.xp,5*cost);
    beginNaming(s,size-1);
    const restored=parseSave(JSON.stringify(s));
    openPack(restored,'trio');
    assert.deepEqual(restored.pending,s.pending);
    assert.equal(restored.coins,s.coins);
    forge(restored,['@'],{nickname:'独孤'});
    assert.equal(restored.heroes[0].seed,cards.at(-1).seed);
    assert.equal(restored.active,0);
    assert.deepEqual(restored.team,[0]);
    assert.equal(restored.pending,undefined);
    assert.equal(restored.forged,undefined);
    assert.equal(parseSave(JSON.stringify(restored)).heroes.length,1);
  }
});

test('first boss rewards a special token exactly once and subsequent chapters have no waiting period',()=>{
  const s=fresh();
  s.team=[0,1,2];
  s.heroes=s.team.map(i=>({...hero,seed:i+1,rating:6}));
  s.stars['1-5']=3;
  const result=challenge(s,5,0,false,()=>.56);
  assert.ok(result.stars);
  assert.match(result.text,/特殊召唤令/);
  assert.equal(s.bag.special_summon_token,1);
  const copy=parseSave(JSON.stringify(s));
  challenge(copy,5,0,false,()=>.56);
  assert.equal(copy.bag.special_summon_token,1);
  openPack(copy,'special');
  assert.equal(copy.summon.rating,5);
  assert.equal(copy.days,1);
  assert.equal(unlocked(copy,12),false);
  copy.stars['2-6']=copy.stars['4-6']=3;
  assert.equal(unlocked(copy,12),true);
  assert.equal(unlocked(copy,24),true);
});

test('milestones open in order and locked packs and tokens never charge',()=>{
  const s=fresh();
  for(const [level,available] of [[1,1],[2,2],[3,3],[4,3],[5,4],[9,4],[10,5],[14,5],[15,6]]) {
    s.level=level;
    assert.deepEqual(packModes.filter(k=>canOpen(s,k)),['trio','five','ten','focus','special','fate'].slice(0,available));
    s.coins=2000;
    s.fatePacks=s.bag.focus_token=s.bag.special_summon_token=1;
    const copy=structuredClone(s);
    for(const kind of packModes.slice(available)) openPack(s,kind);
    if(level<5) buy(s,'focus_token');
    if(level<10) buy(s,'special_summon_token');
    assert.deepEqual(s,copy);
  }
});

test('previously paid draws and previews can finish below the new level gates',()=>{
  const old=fresh();
  old.pending={kind:'ten',cards:pack('ten'),xp:15,bonus:0};
  old.summon=pack('fate')[0];
  old.bag.special_summon_token=1;
  const s=parseSave(JSON.stringify(old));
  beginNaming(s,2);
  forge(s,['@'],{nickname:'先来'});
  beginNaming(s,0,true);
  forge(s,['@'],{nickname:'后到'},true);
  assert.deepEqual(s.heroes.map(h=>h.seed),[old.pending.cards[2].seed,old.summon.seed]);
  assert.equal(s.packs,old.packs);
  assert.equal(s.bag.special_summon_token,0);
});

test('fate starts at 15, catches up unpaid milestones and never pays twice',()=>{
  const s=fresh();
  s.level=14;
  gain(s,199);
  assert.equal(s.fatePacks,0);
  gain(s,1);
  assert.deepEqual([s.level,s.fatePacks,s.nextFateLevel],[15,1,25]);
  for(const [level,oldNext,count,next] of [[14,20,0,15],[16,20,1,25],[20,30,0,25],[25,30,1,35],[34,40,0,35]]) {
    const saved=parseSave(JSON.stringify({...fresh(),level,nextFateLevel:oldNext}));
    assert.deepEqual([saved.fatePacks,saved.nextFateLevel],[count,next]);
    assert.equal(parseSave(JSON.stringify(saved)).fatePacks,count);
  }
});

test('training and milestone rewards are independent of visits',()=>{
  const s=fresh();
  s.heroes=[{...hero,rating:4.5,exp:500}];
  s.bag.star_exp_pill_s=1;
  feed(s,'star_exp_pill_s',true);
  assert.equal(s.heroes[0].rating,5);
  assert.equal(s.bag.star_exp_pill_s,0);
  gain(s,902);
  s.coins=800;
  buy(s,'special_summon_token');
  assert.equal(s.coins,0);
  openPack(s,'special');
  assert.equal(s.summon.rating,5);
  assert.deepEqual([s.level,s.bag.focus_token,s.bag.special_summon_token],[10,2,2]);
  s.bag.breakthrough_pill=1;
  gain(s,337);
  assert.equal(s.level,11);
  breakthrough(s);
  assert.equal(s.bag.breakthrough_pill,1);
  gain(s,1);
  assert.equal(s.level,12);
  breakthrough(s);
  assert.ok(s.heroes[0].ascended);
  assert.equal(s.bag.breakthrough_pill,0);
  gain(s,1588);
  assert.deepEqual([s.days,s.level,s.fatePacks],[1,20,1]);
  openPack(s,'fate');
  assert.ok(s.pending.cards.every(c=>[5,6].includes(c.rating)&&!c.ascended));
  assert.equal(parseSave(JSON.stringify(s)).fatePacks,0);
  gain(s,4000);
  assert.deepEqual([s.level,s.fatePacks,s.nextFateLevel],[40,2,45]);
  visit(s,'2098-01-04');
  visit(s,'2098-01-04');
  visit(s,'2098-01-01');
  assert.equal(s.days,2);
  assert.equal(s.fatePacks,2);
});

test('old previews, level gifts and completed first boss rewards migrate only once',()=>{
  const legacy={...fresh(),level:20,summon:{...hero,rating:6}};
  legacy.bag.special_summon_token=1;
  legacy.stars['1-6']=1;
  delete legacy.days;
  delete legacy.nextFateLevel;
  delete legacy.bag.focus_token;
  const loaded=parseSave(JSON.stringify(legacy));
  assert.deepEqual([loaded.bag.special_summon_token,loaded.bag.focus_token,loaded.fatePacks],[3,4,1]);
  assert.deepEqual(parseSave(JSON.stringify(loaded)).bag,loaded.bag);
  assert.equal(parseSave(JSON.stringify(loaded)).fatePacks,1);
  beginNaming(loaded,0,true);
  forge(loaded,['@'],{nickname:'旧友'},true);
  assert.equal(loaded.heroes[0].rating,6);
  assert.equal(loaded.bag.special_summon_token,2);
  const paid=parseSave(JSON.stringify({...legacy,days:8,nextFate:14,fatePacks:0}));
  assert.equal(paid.fatePacks,0);
  assert.equal(paid.nextFateLevel,25);
});

test('focus uses one token and selects the strongest of three equal builds for every stat', t=>{
  const s=fresh();
  s.level=5;
  openPack(s,'focus','eva');
  assert.equal(s.pending,undefined);
  s.bag.focus_token=1;
  openPack(s,'focus','eva');
  assert.equal(s.bag.focus_token,0);
  assert.equal(s.packs,10);
  assert.equal(parseSave(JSON.stringify(s)).pending.focus,'eva');
  let rolls=[];
  t.mock.method(Math,'random',()=>rolls.shift()??.4);
  for (const stat of ['hp','atk','def','spd','crt','eva']) {
    rolls=[...Array(18).fill(.5),.1,.8];
    const cards=pack('focus',stat);
    const c=cards[0];
    assert.equal(fighter(c).stats[stat],Math.max(...[5000,1000,8000].map(seed=>fighter({...c,seed}).stats[stat])));
    assert.deepEqual(fighter(decode(code(c))).stats,fighter(c).stats);
  }
});

test('full roster never overwrites without confirmation and long-code rewards stop at ten per day',()=>{
  const s=fresh();
  s.heroes=Array.from({length:5},(_,alias)=>({...hero,alias}));
  const before=structuredClone(s.heroes);
  openPack(s);
  beginNaming(s,0);
  forge(s,['@'],{nickname:'小白'});
  assert.deepEqual(s.heroes,before);
  const draft=parseSave(JSON.stringify(s));
  draft.choice={slot:1,options:[1,2,3],skill:'art'};
  storeForged(draft,1);
  assert.deepEqual(draft.heroes,before);
  storeForged(draft,2);
  assert.equal(draft.heroes[2].title.final_name,'小白');
  for(let i=0;i<11;i++) settleDuel(draft,true);
  assert.equal(draft.coins,200);
  assert.equal(draft.heroes[2].wins,11);
  visit(draft,'2099-01-01');
  settleDuel(draft,true);
  assert.equal(draft.coins,220);
});

test('a full roster can defer or decline a special draw without touching its ordinary pack or team',()=>{
  const s=fresh();
  s.level=10;
  s.heroes=Array.from({length:5},(_,i)=>({...hero,seed:100+i,alias:i}));
  s.active=3;
  s.team=[3,4,1];
  s.bag.special_summon_token=2;
  openPack(s,'trio');
  beginNaming(s,1);
  const before=structuredClone(s);
  openPack(s,'special');
  beginNaming(s,0,true);
  assert.equal(forge(s,['@'],{nickname:'试剑'},true),undefined);
  assert.equal(s.summon.title.final_name,'试剑');
  assert.equal(s.bag.special_summon_token,2);
  const resumed=parseSave(JSON.stringify(s));
  openPack(resumed,'special');
  assert.deepEqual(resumed.summon,s.summon);
  assert.deepEqual(resumed.summonHand,s.summonHand);
  assert.match(forge(resumed,['@'],{nickname:'试剑'}),/已用此名/);
  assert.deepEqual(consumeSummon(resumed),s.summon);
  assert.equal(consumeSummon(resumed),undefined);
  assert.equal(resumed.bag.special_summon_token,1);
  assert.equal(resumed.summon,undefined);
  assert.equal(resumed.summonHand,undefined);
  for (const k of ['heroes','team','active','choice','pending','hand','packs','level','xp','coins'])
    assert.deepEqual(resumed[k],before[k],k);
  openPack(resumed,'special');
  assert.equal(resumed.summon.rating,5);
  assert.equal(resumed.summon.title,undefined);
  consumeSummon(resumed);
  assert.equal(resumed.bag.special_summon_token,0);
  openPack(resumed,'special');
  assert.equal(resumed.summon,undefined);
});
