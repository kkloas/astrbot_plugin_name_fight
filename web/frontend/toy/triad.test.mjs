import assert from 'node:assert/strict'
import test from 'node:test'
import {runTriad,triadTitles,triadCards} from './triad.ts'
import {code} from './game.ts'

const a=['020100226807','097601302402','175102226804']
const b=['252603302403','330104226805','407605302401']
const same=n=>Array.from({length:3},(_,i)=>code({seed:n+i*775,alias:i,hp:0,atk:0,spd:0,rating:5}))

test('三侠 · 阵容和种子校验',()=>{
  for(const invalid of [a.slice(1),a.concat(a[0]),[a[0],a[0],a[1]],[a[0],a[1],'invalid'],new Array(3)]){
    assert.throws(()=>triadCards(invalid))
  }
  for(const seed of [-1,0.5,NaN,2**32])assert.throws(()=>runTriad(a,b,seed))
})
test('三侠 · 最多五场，不回血，替补满血，逐场回放一致',()=>{
  const game=runTriad(a,b,28)
  assert.equal(game.rounds.length,5)
  assert.deepEqual(runTriad(a,b,28),game)
  for(const [index,match] of game.rounds.entries()){
    const prev=game.rounds[index-1]
    for(const side of ['a','b']){
      const unit=side==='a'?match.attacker:match.defender
      assert.equal(unit.currentHp,prev?.victor===side?prev.hp[side]:unit.stats.hp)
    }
  }
  assert.equal(game.victor,'b')
})
test('三侠 · 同名两队按位置判胜，双退和最终平局',()=>{
  const game=runTriad(same(101),same(101),101)
  assert.equal(game.victor,null)
  assert.deepEqual(game.cursor,{a:3,b:3})
  assert.deepEqual(game.starts.slice(-2),[{a:1,b:1},{a:2,b:2}])
  assert.deepEqual(game.rounds.map(m=>m.victor),['a','b',null,null])
})
test('三侠 · 一穿三、压阵逆转和百胜称号',()=>{
  const sweep=runTriad(a,b,2)
  assert.deepEqual(triadTitles(sweep,'a',0),[])
  assert.deepEqual(triadTitles(sweep,'b',99),['一骑当千','兵不血刃'])
  const comeback=runTriad(same(2),same(2),2)
  assert.deepEqual(triadTitles(comeback,'b',100),['力挽狂澜','三侠无双'])
})
