import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogs, code, decode, draw, duel, fight, fighter, pack } from './game.ts';
import { fresh, parseSave } from './progress.ts';
import { manual } from './manual.ts';
import { stateAt } from '../../../web_animation/battle/replay.js';

const base=decode('074800226807');
const dragon=decode('208525831837'), whip=decode('572872332227');

test('catalog extension preserves old heroes, draft, stats, codes and historical results',()=>{
  const hero={...base,exp:80,fights:9,wins:3};
  const save={...fresh(),heroes:[hero],team:[0],packs:4,coins:88,pending:{cards:[base,dragon,whip],xp:28,bonus:0}};
  const loaded=parseSave(JSON.stringify(save));
  assert.deepEqual(loaded.heroes,[hero]);
  assert.deepEqual(loaded.pending,save.pending);
  assert.deepEqual([loaded.packs,loaded.coins],[4,88]);
  const f=fighter(loaded.heroes[0]);
  assert.equal(code(hero),'074800226807');
  assert.deepEqual([f.martialArt.id,f.neigong.id,f.qinggong.id],['sword_xuantie','biyun_xinfa','shadow_fragrance']);
  assert.deepEqual(f.stats,{hp:452,atk:73,def:100,spd:46.44,crt:21.88,eva:24.16});
  const rival=decode('000200226804');
  assert.deepEqual(duel(rival,base,1).hp,{a:0,b:107});
  assert.deepEqual(duel(rival,base,2).hp,{a:52,b:0});
});

test('draws reach each appended set and keep star rolls even on duplicate portraits',t=>{
  const rolls=[];
  t.mock.method(Math,'random',()=>rolls.shift() ?? .99999);
  for (const [offset,names] of [
    [0,['五轮大转','龙象般若功','迦楼罗身法']],
    [3,['降龙十八掌','擒龙混元功','游龙踏步']],
    [2,['九阴白骨爪','九阴真经','螺旋九影']],
    [1,['玉箫剑法','碧海心经','奇门八卦步']],
  ]) {
    rolls.push(.5,.5,...['art','inner','step'].map(k=>1-(offset+(k==='art'?3.5:.5))/catalogs[k].length));
    const f=fighter(draw(5));
    assert.deepEqual([f.martialArt.name,f.neigong.name,f.qinggong.name],names);
  }
  const trio=pack('trio').map(fighter);
  assert.equal(new Set(trio.map(c=>c.martialArt.id)).size,3);
  assert.equal(new Set(trio.map(c=>c.portrait)).size,3);
  assert.deepEqual(trio.map(c=>c.stars),[6,6,6]);
});

test('every skill combination fits the original 5-digit field and decodes without collision',()=>{
  const seen=new Set();
  for(let tier=0;tier<11;tier++)
  for(let art=-1;art<catalogs.art.length;art++)
    for(let inner=-1;inner<catalogs.inner.length;inner++)
      for(let step=-1;step<catalogs.step.length;step++){
        const c={...base,rating:tier<9 ? 1+tier/2 : 6};
        if(tier===10)c.ascended=true;
        if(art>=0)c.art=art;
        if(inner>=0)c.inner=inner;
        if(step>=0)c.step=step;
        const key=code(c);
        assert.equal(key.length,12);
        assert.deepEqual(decode(key),c);
        assert.ok(!seen.has(key));
        seen.add(key);
      }
  for (const old of ['0748131800113403','0157571200302409']) {
    assert.equal(code(decode(old)),old);
    const trained={...decode(old),art:20,inner:14,step:11};
    assert.deepEqual(decode(code(trained)),trained);
  }
});

for(const cause of ['strike','thorns','bleeding']) test('神照经 saves once from '+cause+' and expires on the next lethal hit',()=>{
  const make=(art,inner,spd)=>({...fighter({...base,art,inner,step:0}),stats:{hp:300,def:0,spd,crt:0,eva:0,atk:100}});
  const a=make(cause==='bleeding'?15:0,cause==='thorns'?7:11,65),b=make(0,cause==='thorns'?1:7,50);
  if(cause==='thorns')a.currentHp=1;
  else b.currentHp=cause==='strike'?1:90;
  const side=cause==='thorns'?'a':'b';
  for(let repeat=0;repeat<2;repeat++) {
    const result=fight(a,b,()=>.01);
    const hp=result.events.filter(e=>e.target===side&&e.hpAfter!==undefined);
    const saved=hp.findIndex(e=>e.cause==='fatal_block');
    assert.ok(saved>0);
    assert.equal(hp.filter(e=>e.cause==='fatal_block').length,1);
    assert.equal(hp[saved-1].cause,cause);
    assert.equal(hp[saved-1].hpAfter,0);
    assert.equal(hp[saved].sourceSkill.id,'shenzhao_jing');
    assert.equal(hp[saved].type,'heal');
    assert.equal(stateAt(result,hp[saved].time).hp[side],1);
    assert.equal(hp.at(-1).hpAfter,0);
    assert.equal(result.hp[side],0);
  }
});

test('live exhibition includes both ultimates, actual bleed, dodge boost, defense and one life save',()=>{
  const d=duel(dragon,whip,2), reversed=duel(whip,dragon,2);
  assert.deepEqual(d.hp,{a:reversed.hp.b,b:reversed.hp.a});
  const e=d.events;
  assert.ok(e.every((x,i)=>i===0||x.time>e[i-1].time));
  for(const [id,name] of [['palm_xianglong','绝技·亢龙有悔'],['whip_baimang','绝技·白蟒索命']]){
    assert.ok(e.some(x=>x.martialArtId===id&&x.move===name&&x.moveIndex===7));
  }
  assert.ok(e.some(x=>x.cause==='bleeding'&&x.amount>0));
  assert.ok(e.some(x=>x.effect==='dodge_damage_boost'&&x.sourceSkill.id==='youlong_tabu'));
  assert.ok(e.some(x=>x.status==='crisis_defense'&&x.sourceSkill.id==='xianglong_hunyuan_gong'));
  const saved=e.find(x=>x.cause==='fatal_block');
  assert.equal(saved.hpAfter,1);
  assert.ok(e.some(x=>x.time>saved.time&&x.actor===saved.target&&x.type==='attack'));
  assert.deepEqual(stateAt(d,e.at(-1).time).hp,d.hp);
  assert.match(manual(whip,'inner').effects[0],/免死 1 次.*保留 1 点/);
  assert.match(manual(whip,'art').moves.at(-1).effects[0],/80%.*流血 4 回合.*60%/);
  assert.match(manual(dragon,'art').moves[6].effects[0],/14%.*眩晕/);
  assert.match(manual(dragon,'inner').effects[0],/40%.*46%/);
  assert.match(manual(dragon,'step').effects[0],/13%/);
});

test('醉意落空保留、伞势抵挡后回锋、第三锤破甲、三印引爆',()=>{
  function make(art,pick=()=>true,eva=0){
    const hero=fighter({...base,art,inner:0,step:14});
    return {...hero,stats:{hp:3000,atk:90,spd:50,def:40,crt:0,eva},
      neigong:{...hero.neigong,passives:[]},
      martialArt:{...hero.martialArt,moves:[hero.martialArt.moves.find(pick)]}};
  }
  const wine=fight(make(24,m=>m.spend),make(0,undefined,100),()=>.3);
  assert.deepEqual(wine.events.filter(e=>e.status==='wine').map(e=>e.stacks),[1,2,3]);
  assert.ok(wine.events.some(e=>e.effect==='dodge_gauge_boost'&&e.gaugeValue<=100));
  const umbrella=fight(make(25,m=>m.guard),make(0),()=>.5);
  assert.deepEqual(umbrella.events.filter(e=>['canopy','riposte'].includes(e.status)).slice(0,4)
    .map(e=>[e.status,e.stacks]),[['canopy',1],['canopy',0],['riposte',1],['riposte',0]]);
  const hammer=fight(make(26),make(0),()=>.5);
  assert.deepEqual(hammer.events.filter(e=>e.status==='momentum').slice(0,3).map(e=>e.stacks),[1,2,0]);
  assert.ok(hammer.events.some(e=>e.status==='armor_broken'&&e.action===5&&e.duration===2));
  const wheel=fight(make(23),make(0),()=>.3);
  const burst=wheel.events.find(e=>e.cause==='mark_detonate');
  assert.equal(burst.stacks,3);
  assert.equal(stateAt(wheel,burst.time-1).markStacks.b,2);
  assert.equal(stateAt(wheel,burst.time).markStacks.b,0);
});
