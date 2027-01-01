import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,sign} from '../toy/progress.ts'
import {draw} from '../toy/game.ts'
import {apply,initHonor} from './actions.mjs'
import {beijingDay} from '../realm/honor.ts'
import {mergeSaves,restoreFormation} from './save-merge.mjs'

const hero=heroId=>({...draw(4,()=>0.25),heroId,title:{final_name:'侠客'+heroId},wins:1,fights:3,exp:13})
const save=(active,reserve=[])=>({...fresh(),heroes:active.map(hero),vault:reserve.map(hero),
  active:0,team:active.slice(0,3).map((_,i)=>i)})
const ids=heroes=>heroes.map(h=>h.heroId)

test('same names survive across four independent saves, duplicate IDs keep the primary fighter',()=>{
  const main=save(['a','b','c','d','e'])
  main.active=3
  main.team=[3,0,2]
  const source=save(['c','f','g','h'])
  for(const h of [...main.heroes,...source.heroes])h.title={final_name:'同名侠客'}
  source.heroes[0].exp=99
  const inputs=structuredClone([main,source])
  const merged=mergeSaves(mergeSaves(mergeSaves(main,source),save(['i','j'])),save(['k']))
  assert.deepEqual(ids(merged.heroes),['a','b','c','d','e'])
  assert.deepEqual(ids(merged.vault),['f','g','h','i','j','k'])
  assert.equal(merged.heroes[2].exp,13)
  assert.equal(merged.active,3)
  assert.deepEqual(merged.team,main.team)
  merged.heroes[0].exp=0
  merged.vault[0].exp=0
  assert.deepEqual([main,source],inputs)
})

test('fill vacant slots without displacing the primary reserves or losing old skill and stat records',()=>{
  const source=save(['a','b','c','d','e'],['f'])
  source.heroes[3].qqFighter={name:'测试侠客',stats:{hp:445}}
  source.team=[4,1,3]
  source.active=3
  const merged=mergeSaves(save([],['b']),source)
  assert.deepEqual(ids(merged.heroes),['a','c','d','e'])
  assert.deepEqual(ids(merged.vault),['b','f'])
  assert.equal(merged.active,2)
  assert.deepEqual(merged.team,[3,2])
  assert.deepEqual(merged.heroes[2].qqFighter,source.heroes[3].qqFighter)
})

test('merge and formation recovery retain conflicting fighters in the vault and remap team indices',()=>{
  const a=save(['a']),b=save(['b','c'])
  a.heroes[0].title=b.heroes[0].title={final_name:'木青'}
  b.heroes[1].title={final_name:'柳青'}
  const merged=mergeSaves(a,b)
  assert.deepEqual(ids(merged.heroes),['a','c'])
  assert.deepEqual(ids(merged.vault),['b'])
  const old=save(['b','a','c'])
  old.active=2
  const restored=restoreFormation(merged,old)
  assert.deepEqual(ids(restored.heroes),['b','c'])
  assert.deepEqual(ids(restored.vault),['a'])
  assert.deepEqual(restored.team,[0,1])
  assert.equal(restored.active,1)
})

test('combine independent inventories, never re-award a quest, chest, title or sign-in',()=>{
  const a=save(['a']),b=save(['b'])
  Object.assign(a,{coins:35,packs:10,stars:{'1-1':3},chests:['0-6'],energy:19,level:3,xp:42,
    supportClaimed:{like:true},soloRank:{games:6},arenaLedger:{uid:'primary'},duelsToday:8})
  Object.assign(b,{coins:70,packs:12,stars:{'1-1':1,'1-2':2},chests:['0-6','0-12'],energy:93,level:15,xp:8,
    supportClaimed:{coin:true},soloRank:{games:18},arenaLedger:{uid:'other'},duelsToday:1,trainedToday:true,
    fatePacks:1,nextFateLevel:25,signed:b.visited})
  a.bag.energy_pill=3
  b.bag.energy_pill=4
  const ha=initHonor(a),hb=initHonor(b)
  ha.daily.journey=2
  ha.opens=8
  hb.daily.journey=3
  hb.paid=['journey']
  hb.opens=5
  hb.claimed=['first']
  hb.title='初入江湖'
  const s=mergeSaves(a,b)
  assert.deepEqual([s.coins,s.bag.energy_pill,s.energy,s.level,s.xp],[105,7,19,15,8])
  assert.deepEqual([s.packs,s.nextFateLevel,s.fatePacks,s.duelsToday,s.trainedToday],[12,25,1,8,true])
  assert.deepEqual(s.supportClaimed,{coin:true,like:true})
  assert.deepEqual(s.chests,['0-6','0-12'])
  assert.deepEqual(s.stars,{'1-1':3,'1-2':2})
  assert.deepEqual(s.arenaLedger,a.arenaLedger)
  assert.deepEqual(s.soloRank,a.soloRank)
  assert.equal(s.honor.title,'初入江湖')
  assert.equal(s.honor.opens,8)
  assert.equal(s.honor.daily.journey,3)
  assert.throws(()=>apply({},s,['honor','journey',beijingDay()]),/已领取/)
  assert.throws(()=>apply({},s,['honor','first']),/已领取/)
  assert.equal(sign(s),undefined)
  assert.equal(s.coins,105)
})

test('daily limits and paid tasks follow the later day independently of argument order',()=>{
  const earlier=save(['a']),later=save(['b'])
  earlier.visited='2026-01-01'
  earlier.duelsToday=8
  earlier.trainedToday=true
  later.visited='2026-01-02'
  later.duelsToday=4
  const a=initHonor(earlier,earlier.visited)
  a.daily.open=1
  a.paid=['open']
  const b=initHonor(later,later.visited)
  b.daily.train=1
  b.paid=['train']
  for(const s of [mergeSaves(earlier,later),mergeSaves(later,earlier)]){
    assert.equal(s.visited,later.visited)
    assert.equal(s.trainedToday,false)
    assert.equal(s.duelsToday,4)
    assert.deepEqual(s.honor.paid,['train'])
    assert.equal(s.honor.daily.open,0)
    assert.equal(s.honor.daily.train,1)
  }
})

test('restore uses living IDs and keeps current training, purchases, reward history and new fighters',()=>{
  const old=save(['x','c','a'],['d','b'])
  old.active=2
  old.team=[1,0,2]
  old.coins=1000
  old.bag.energy_pill=10
  initHonor(old).title='初入江湖'
  const live=save(['b','d','a','e'],['c','f'])
  live.heroes[2].exp=300
  live.coins=4
  live.bag.energy_pill=1
  live.mirrorPreview={slot:2}
  initHonor(live).claimed=['first']
  const before=structuredClone([live,old])
  const s=restoreFormation(live,old)
  assert.deepEqual(ids(s.heroes),['c','a'])
  assert.deepEqual(ids(s.vault),['d','b','e','f'])
  assert.equal(s.active,1)
  assert.deepEqual(s.team,[0,1])
  assert.equal(s.heroes[1].exp,300)
  assert.equal(s.coins,4)
  assert.equal(s.bag.energy_pill,1)
  assert.equal(s.mirrorPreview,undefined)
  assert.equal(s.honor.title,'初入江湖')
  assert.deepEqual(s.honor.claimed,['first'])
  assert.deepEqual([live,old],before)
  old.honor.title='天命所归'
  assert.equal(restoreFormation(live,old).honor.title,'')
  assert.throws(()=>restoreFormation(live,save(['x'])),/没有可用/)
})

test('reject malformed rosters, pending decisions, and invalid or overflowing balances',()=>{
  const good=save(['a'])
  for(const bad of [save(['a'],['a']),save([''])]){
    assert.throws(()=>mergeSaves(good,bad),/侠客编号/)
    assert.throws(()=>restoreFormation(good,bad),/侠客编号/)
  }
  for(const key of ['choice','forged','pending','hand','summon','summonHand','pveSession']){
    const busy={...save(['b']),[key]:{status:'pending'}}
    assert.throws(()=>mergeSaves(busy,good),/请先/)
    assert.throws(()=>mergeSaves(good,busy),/请先/)
    assert.throws(()=>restoreFormation(busy,good),/请先/)
  }
  const bad=save(['b'])
  bad.coins=-1
  assert.throws(()=>mergeSaves(good,bad),/数量异常/)
  bad.coins=0
  bad.bag.energy_pill=Number.MAX_SAFE_INTEGER
  good.bag.energy_pill=1
  assert.throws(()=>mergeSaves(good,bad),/数量异常/)
  bad.bag.energy_pill=0
  bad.bag.unknown_item=1
  assert.throws(()=>mergeSaves(good,bad),/尚未适配/)
  delete bad.bag.unknown_item
  delete bad.nextFateLevel
  assert.throws(()=>mergeSaves(good,bad),/先升级存档/)
})
