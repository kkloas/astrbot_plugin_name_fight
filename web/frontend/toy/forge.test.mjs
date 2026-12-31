import test from 'node:test';
import assert from 'node:assert/strict';
import { blocked, compose, deal, glyphs, ID, namedCard, namePools, restoreHand, safeAvatar, shortID, validTiles } from './names.ts';
import { code, decode, displayName, duel, fighter, fullName, validHero } from './game.ts';
import { beginNaming, forge, fresh, openPack, parseSave, settleDuel, storeForged } from './progress.ts';

const guest={nickname:'路人甲'};

test('a missing or blank profile leaves the pending pack untouched',()=>{
  const s=fresh();
  openPack(s);
  beginNaming(s,0);
  const before=structuredClone(s);
  for (const profile of [undefined,{nickname:'  '}]) {
    assert.match(forge(s,[ID],profile),/读取 B 站昵称/);
    assert.deepEqual(s,before);
  }
});

test('fifteen single-use tiles and one optional native ID form ordered recipes', () => {
  assert.equal(new Set(glyphs).size,glyphs.length);
  assert.ok(glyphs.length >= 500 && glyphs.length < 1000);
  for (const pool of namePools) for (const word of pool) {
    assert.ok(validTiles([...word]),word);
    assert.ok(!blocked(word),word);
  }
  for (let i=0; i<250; i++) {
    const hand = deal();
    assert.equal(hand.length,15);
    assert.equal(new Set(hand).size,15);
    for (const pool of namePools) assert.ok(pool.some(word => [...word].every(c => hand.includes(c))));
  }
  for (const parts of [[],['圣'],[ID,ID],['圣','圣'],['圣',ID,'锅','王'],['圣','A']])
    assert.equal(validTiles(parts),false);
  const recipes = [
    [[ID],'A_1'], [['圣',ID],'圣-A_1'], [[ID,'王'],'A_1-王'], [['狂',ID,'神'],'狂-A_1-神'],
    [[ID,'锅','王'],'A_1-锅王'], [['圣','锅',ID],'圣锅-A_1'], [['圣','锅','王'],'圣锅王']
  ];
  for (const [parts,expected] of recipes) {
    assert.ok(validTiles(parts));
    assert.equal(compose(parts,'A_1'),expected);
  }
  assert.equal(new Set(recipes.map(([,name])=>namedCard(name).imprint.appearanceSeed)).size,7);
});

// Fixtures generated directly with database.FighterRepository._build_generated_fighter.
test('legacy name codes retain Python skills, star pools and final attributes', () => {
  for (const [key,name,rating,art,inner,step,stats] of [
    ['7750304300298','圣锅王',4.5,18,11,4,[464,118,51,90.52,8.91,38.04]],
    ['17303173409031428790169873','路人甲',3,9,4,6,[515,48,74,64,15.95,26.16]],
    ['15469059637016211916022893','狂-Player_6789-神',1,11,9,8,[384,48,99,44.63,22.65,19.8]],
    ['00538048301512020750278353','非-Äßの茶',4.5,6,8,6,[436,116,98,38.12,33.67,26.03]],
    ['12016674248158533850363557','玩家101',6,11,13,6,[614,79,108,59.88,29.65,19.54]]
  ]) {
    const c = decode(key);
    assert.equal(code(c),key);
    const freshCard = namedCard(name);
    assert.equal(freshCard.rating,rating);
    assert.deepEqual(freshCard.imprint.raw,c.imprint.raw);
    assert.deepEqual([c.rating,c.art,c.inner,c.step],[rating,art,inner,step]);
    assert.deepEqual(Object.values(fighter(c).stats),stats);
  }
  assert.equal(namedCard('刘山').rating,5);
  assert.equal(namedCard('非茶').rating,6);
});

test('本名生成覆盖新增功法，旧式本名战书可还原新配装',()=>{
  const seen=new Set();
  for(let i=0;i<128;i++){
    const nickname='侠客'+i;
    const c=namedCard(nickname,{nickname});
    assert.deepEqual(c,namedCard(nickname,{nickname}));
    const f=fighter(c);
    for(const skill of [f.martialArt,f.neigong,f.qinggong]) seen.add(skill.name);
    const copy=decode(code(c));
    assert.deepEqual([copy.art,copy.inner,copy.step],[c.art,c.inner,c.step]);
    assert.deepEqual(fighter(copy).stats,f.stats);
  }
  for(const name of ['九阴白骨爪','玉箫剑法','九阴真经','碧海心经','螺旋九影','奇门八卦步','五轮大转','龙象般若功','迦楼罗身法','醉仙八式','烟雨十三楼','断岳流星锤'])
    assert.ok(seen.has(name),name);
});

test('本名取名保留翻牌时抽到的新增功法',()=>{
  for(const i of [0,1,2,3,4,5]){
    const j=Math.min(i,2);
    const s=fresh();
    openPack(s);
    Object.assign(s.pending.cards[0],{art:21+i,inner:15+j,step:12+j});
    beginNaming(s,0);
    assert.equal(forge(s,[ID],guest),undefined);
    const h=parseSave(JSON.stringify(s)).heroes[0];
    const copy=decode(code(h));
    for(const card of [h,copy]) assert.deepEqual([card.art,card.inner,card.step],[21+i,15+j,12+j]);
  }
});

test('invalid, sensitive and duplicate recipes keep the same hand without granting XP', () => {
  const s = fresh();
  openPack(s);
  beginNaming(s,0);
  const xp = s.xp;
  s.hand = [...'圣锅王八非茶刘山'];
  assert.ok(blocked('王八'));
  assert.match(forge(s,['王','八'],guest),/因果过重/);
  assert.match(forge(s,['小','茶'],guest),/选定/);
  assert.equal(s.xp,xp);
  assert.equal(forge(s,['圣','锅','王'],guest),undefined);
  assert.equal(s.hand,undefined);
  assert.equal(s.xp,xp);
  const pending = structuredClone(s);
  assert.match(forge(s,[ID],guest),/选定/);
  assert.deepEqual(s,pending);
  settleDuel(s,true);
  storeForged(s,0);
  assert.equal(s.heroes[0].wins,1);
  assert.equal(s.forged,undefined);
  openPack(s);
  beginNaming(s,2);
  s.hand = [...'圣锅王八非茶刘山'];
  const before = structuredClone(s);
  assert.match(forge(s,['圣','锅','王'],guest),/已有此侠客/);
  assert.deepEqual(s,before);
});

test('long IDs and avatar URLs are frozen, shortened solely on display and absent from challenge codes', () => {
  const s = fresh();
  openPack(s);
  beginNaming(s,1);
  const selected = structuredClone(s.pending.cards[1]);
  const nick = '茶👩‍🌾B_09长昵称-77';
  const profile = {nickname:nick,avatar:safeAvatar('//i0.hdslb.com/a.jpg')};
  assert.equal(profile.avatar,'https://i0.hdslb.com/a.jpg');
  assert.equal(safeAvatar('https://hdslb.com.example.com/a'),undefined);
  assert.equal(shortID(nick),'茶👩‍🌾B_09…');
  s.hand = [...'圣锅王八非茶刘山'];
  forge(s,['圣',ID,'山'],profile);
  storeForged(s,0);
  profile.nickname = '新名字';
  const h = parseSave(JSON.stringify(s)).heroes[0];
  assert.ok(validHero(h));
  assert.equal(fullName(h),'圣-'+nick+'-山');
  assert.equal(displayName(h),'圣-茶👩‍🌾B_09…-山');
  assert.equal(h.title.hasUserId,true);
  assert.deepEqual(fighter(h).stats,fighter(selected).stats);
  const rival = decode(code(h));
  assert.equal(rival.title.avatar,undefined);
  assert.equal(displayName(rival),'本名侠客');
  assert.deepEqual(fighter(rival).stats,fighter(h).stats);
});

test('legacy hashed challenge formats preserve growth and mirrored battle results', () => {
  for (const c of [namedCard('圣锅王'),namedCard('非茶'),namedCard('路人甲',guest)]) {
    const h = {...c,rating:6,ascended:true,art:19,inner:13,step:10};
    const text = code(h);
    assert.equal(text.length,c.imprint.hasUserId?26:13);
    assert.equal(code(decode(text)),text);
    assert.deepEqual(fighter(decode(text)).stats,fighter(h).stats);
    assert.equal(decode(text.slice(0,-1)+(Number(text.at(-1))+1)%10),null);
    const other = namedCard('神王');
    const a = duel(h,other,2), b = duel(other,decode(text),2);
    assert.deepEqual(a.hp,{a:b.hp.b,b:b.hp.a});
  }
  assert.equal(decode('9'.repeat(26)),null);
  assert.equal(decode('7'+'00'.repeat(6)),null);
});

test('choose one of three before naming, persist the hand and preserve the exact combat build', () => {
  for (const i of [0,1,2]) {
    const s = fresh();
    openPack(s);
    const original = structuredClone(s.pending.cards);
    assert.match(forge(s,[ID],guest),/选定/);
    beginNaming(s, (i+1)%3);
    const hand = [...s.hand];
    beginNaming(s,i);
    assert.deepEqual(s.hand,hand);
    const next = parseSave(JSON.stringify(s));
    assert.equal(next.pending.selected,i);
    const alt = structuredClone(next);
    forge(alt,[ID],guest);
    const word = namePools[0].find(name => validTiles([...name],hand));
    forge(next,[...word],guest);
    for(const draft of [next,alt]) {
      const h=draft.heroes[0];
      assert.equal(draft.hand,undefined);
      assert.equal(draft.pending,undefined);
      assert.ok(validHero(h));
      for(const k of ['stats','stars','martialArt','neigong','qinggong','portrait'])
        assert.deepEqual(fighter(h)[k],fighter(original[i])[k]);
      const wide = !h.title.hasUserId && [...h.title.final_name].some(c => glyphs.indexOf(c) >= 99);
      assert.equal(code(h).length,wide ? 19 : 16);
      assert.deepEqual(fighter(decode(code(h))).stats,fighter(h).stats);
      const rival=original[(i+2)%3];
      assert.deepEqual(duel(h,rival,2).hp,duel(original[i],rival,2).hp);
      assert.deepEqual(duel(decode(code(h)),rival,2).hp,duel(h,rival,2).hp);
      assert.equal(duel(next.heroes[0],alt.heroes[0],2).victor,null);
      assert.ok(validHero(parseSave(JSON.stringify(draft)).heroes[0]));
    }
    assert.deepEqual(fighter(decode(code(next.heroes[0]))),fighter(next.heroes[0]));
  }
});

test('unfinished letter-only saves receive one replacement pack on migration', () => {
  const old=fresh();
  old.packs=0;
  old.hand=deal();
  const loaded=parseSave(JSON.stringify(old));
  assert.equal(loaded.packs,1);
  assert.equal(loaded.hand,undefined);
  assert.equal(parseSave(JSON.stringify(loaded)).packs,1);
});

test('pending drafts and summons keep all eight old letters and add seven exactly once', () => {
  const s = fresh();
  openPack(s);
  beginNaming(s,2);
  const old = [...'刘非锅王小大白夜'];
  s.hand = old;
  s.summon = s.pending.cards[0];
  s.summonHand = old.slice().reverse();
  const loaded = parseSave(JSON.stringify(s));
  assert.equal(loaded.packs,s.packs);
  assert.deepEqual(loaded.pending,s.pending);
  for (const key of ['hand','summonHand']) {
    assert.equal(new Set(loaded[key]).size,15);
    assert.deepEqual(loaded[key].slice(0,8),s[key]);
    assert.deepEqual(parseSave(JSON.stringify(loaded))[key],loaded[key]);
    assert.deepEqual(parseSave(JSON.stringify(s))[key],loaded[key]);
  }
  for (const bad of [null,old.slice(0,7),old.concat('叶'),Array(8).fill('刘'),[...old.slice(1),'猫鱼']])
    assert.equal(restoreHand(bad),undefined);
});

test('expanded names share the same stats with old and wide challenge codes', () => {
  for (const final_name of ['圣锅王','鸣人','五条悟','灰原哀','流川枫']) {
    const h = {seed:1234,alias:0,hp:0,atk:0,spd:0,rating:3.5,title:{hasUserId:false,final_name}};
    const text = code(h);
    if (final_name === '圣锅王') assert.equal(text,'1234750304189009');
    else assert.equal(text.length,19);
    assert.deepEqual(decode(text),h);
    assert.equal(decode(text.slice(0,-1)+(Number(text.at(-1))+1)%10),null);
  }
  assert.equal(decode('9999999999999999999'),null);
});
