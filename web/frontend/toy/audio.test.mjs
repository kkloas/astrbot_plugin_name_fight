import { test } from 'node:test';
import assert from 'node:assert/strict';
import { battleCues } from '../src/audio/battleCues.ts';
import cues from '../src/audio/cues.json' with { type: 'json' };
import schools from '../src/audio/schools.json' with { type: 'json' };
import { decode,duel } from './game.ts';

test('演武绝技按时间排序，闪避时不播放命中，护心有独立提示',()=>{
  const match=duel(decode('208525831837'),decode('572872332227'),2);
  const list=battleCues(match);
  assert.ok(list.every((cue,i)=>cue.id in cues && (!i || cue.time>=list[i-1].time)));
  for (const id of ['dragon','hiss','revive','gong']) assert.ok(list.some(s=>s.id===id),id);
  const attacks=match.events.filter(e=>e.type==='damage' && e.cause==='strike');
  const hits=list.filter(s=>['palm','lash'].includes(s.id));
  assert.deepEqual(hits.map(s=>s.time),attacks.map(e=>e.time));
  assert.deepEqual(list.filter(s=>s.id==='dodge').map(s=>s.time),
    match.events.filter(e=>e.type==='dodge').map(e=>e.time));
});

const fighter={name:'甲',martialArt:{id:'palm_xianglong',name:'掌法',type:'palm'},stats:{hp:500}};
function score(events) {
  return battleCues({events,attacker:fighter,defender:fighter,winner:null});
}

test('格挡与暴击同回合叠加，下一招重置格挡，暴击绝杀保留腿法和暴击层',()=>{
  const list=score([
    {type:'attack',time:600,action:1,weaponType:'sword'},
    {type:'guard',time:990,action:1,multiplier:.6},
    {type:'damage',time:1030,action:1,cause:'strike',crit:true,amount:30},
    {type:'attack',time:2500,action:2,weaponType:'leg'},
    {type:'damage',time:2900,action:2,cause:'strike',crit:true,hpAfter:0,amount:150},
  ]);
  assert.deepEqual(list.map(s=>s.id),['slash','parry','cut','critical','sleeve','sweep','kick','critical','finish']);
  assert.deepEqual(list.filter(s=>s.id==='critical' && s.accent).map(s=>s.time),[1030,2900]);
});

test('武器各有命中音，暴击附加一次，力道随掉血占比改变',()=>{
  for (const [weaponType,hit] of Object.entries({palm:'palm',sword:'cut',blade:'chop',leg:'kick',
    staff:'pole',flexible_weapon:'lash',hidden_weapon:'pierce',musical_instrument:'wave'})) {
    const play=(amount,crit=false)=>score([
      {type:'attack',time:600,weaponType},
      {type:'damage',time:1000,cause:'strike',crit,amount},
    ]);
    const light=play(12), strong=play(110), critical=play(110,true);
    assert.ok(strong.find(s=>s.id===hit).volume>light.find(s=>s.id===hit).volume);
    assert.ok(!light.some(s=>s.id==='heavy'));
    assert.ok(strong.some(s=>s.id==='heavy'));
    assert.ok(!strong.some(s=>s.id==='critical'));
    assert.deepEqual(critical.filter(s=>s.id==='critical').map(s=>s.time),[1000]);
    assert.ok(critical.some(s=>s.time===1000 && s.id===hit));
  }
});

test('绝技暴击遇到护心保命不会误播终结，闪避没有命中层',()=>{
  const attack={type:'attack',time:600,action:1,weaponType:'palm',move:'绝技·亢龙有悔',martialArtId:'palm_xianglong'};
  const list=score([attack,{type:'damage',action:1,time:1000,cause:'strike',crit:true,amount:213,hpAfter:0},
    {type:'heal',action:1,time:1040,cause:'fatal_block'}]);
  assert.deepEqual(list.filter(s=>s.time>=1000).map(s=>s.id),['palm','critical','quake','revive']);
  assert.deepEqual(score([attack,{type:'dodge',action:1,time:1000}]).filter(s=>s.time>=1000).map(s=>s.id),['dodge','land']);
});

test('音效分段间保留压缩余量，避免连带播出下一条',()=>{
  for (const bank of [cues,schools]) {
    let end=0;
    for (const [offset,duration] of Object.values(bank)) {
      assert.ok(offset-end>.09 && duration>0);
      end=offset+duration;
    }
  }
});

test('九阴和玉箫闪避时保留出招声，跳过命中',()=>{
  for (const [martialArtId,weaponType,move,id,accent] of [
    ['claw_jiuyin','unarmed','摧坚神爪','claw','hiss'],
    ['flute_yuxiao','short_weapon','碧波逐浪','flute','wave']
  ]) {
    const list=score([{type:'attack',time:600,action:1,martialArtId,weaponType,move},
      {type:'dodge',action:1,time:1000}]);
    assert.deepEqual(list.map(s=>s.id),['charge',accent,...(weaponType==='unarmed'?['sleeve']:[]),id,'dodge','land']);
    assert.ok(list.find(s=>s.id===id).time<1000);
    assert.ok(id in schools);
  }
});

test('新武学音效区分出手、命中和密宗触发，闪避不播放落锤',()=>{
  for(const [martialArtId,id] of Object.entries({fist_zuixian:'wine',umbrella_yanyu:'parasol',hammer_duanyue:'chain',wheel_wulun:'wheel'})){
    const attack={type:'attack',time:550,action:1,martialArtId};
    const missed=score([attack,{type:'dodge',action:1,time:950}]);
    assert.ok(missed.some(c=>c.id===id && c.time<950));
    assert.ok(!missed.some(c=>['stone','snap','seal'].includes(c.id)));
  }
  const cues=score([{type:'status_apply',time:100,status:'stacking_offense',stacks:1},
    {type:'passive_trigger',time:500,effect:'dodge_gauge_boost'},
    {type:'damage',cause:'mark_detonate',time:1000,amount:30}]);
  assert.deepEqual(cues.map(c=>c.id),['elephant','wing','seal']);
});
