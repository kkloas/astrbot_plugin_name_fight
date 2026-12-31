import test from 'node:test'
import assert from 'node:assert/strict'
import { biliTriad } from './triadBili.ts'
import { runTriad, triadTitles } from './triad.ts'
import { openCloud } from './cloud.ts'
import { code, draw } from './game.ts'

const left=['399335316938','036032331605','015824821780']
const right=[21,88,394].map(seed=>code({...draw(6),seed,
  title:{hasUserId:true,nickname:'某位玩家',final_name:'某位玩家'}}))

function mockStore(t){
  const map=new Map()
  globalThis.localStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
  t.after(()=>delete globalThis.localStorage)
  return map
}

test('two Toy cloud slots on one device can exchange static letters without touching any leaderboard or progression',async t=>{
  const map=mockStore(t)
  async function account(){
    const data={}
    const client=await openCloud({getCloudStorage:async()=>data,setCloudStorage:async items=>Object.assign(data,items)})
    assert.ok(client.save.cloudSlot)
    return {send:action=>biliTriad(action,client.save.cloudSlot),data}
  }
  const a=await account(),b=await account()
  const before=JSON.stringify([a.data,b.data])
  const {ticket}=(await a.send({op:'stand',cards:left})).me
  assert.equal((await b.send({op:'lobby'})).me.ticket,'')
  assert.deepEqual((await b.send({op:'lookup',ticket:'《名战江湖》三侠战书【'+ticket+'】'})).found.cards,left)
  const action={op:'fight',request:'double-click',cards:right,ticket}
  const duel=await b.send(action), r=duel.result
  assert.equal(r.delta,0)
  assert.equal(duel.me.games,1)
  assert.deepEqual([r.a,r.b],[right,left])
  const replay=runTriad(r.a,r.b,r.seed)
  assert.equal(r.victor,replay.victor)
  assert.deepEqual(duel.titles,triadTitles(replay,'a',duel.me.wins))
  assert.deepEqual((await b.send(action)).result,r)
  assert.equal((await b.send({op:'lobby'})).me.games,1)
  assert.equal((await a.send({op:'lobby'})).history.length,0)
  assert.equal((await biliTriad({op:'lobby'})).history.length,0)
  assert.equal((await a.send({op:'withdraw'})).me.ticket,'')
  assert.deepEqual((await b.send({op:'lookup',ticket})).found.cards,left)
  const returned=await b.send({op:'stand',cards:right})
  assert.match(returned.me.ticket,/^NFTEAM1-[\d-]+$/)
  assert.deepEqual((await a.send({op:'lookup',ticket:returned.me.ticket})).found.cards,right)
  assert.equal(JSON.stringify([a.data,b.data]),before)
  assert.equal(map.size,2)
  for(const [key,value] of map){
    assert.match(key,/^name-fight:toy:triad:v1:/)
    assert.doesNotMatch(value,/某位玩家/)
  }
})

test('rejects corrupt, duplicated, foreign and self tickets without writing a match',async t=>{
  mockStore(t)
  const {ticket}=(await biliTriad({op:'stand',cards:left},'a')).me
  for(const bad of [ticket.slice(0,-1),ticket+'0',left[0],'NFTEAM2-'+ticket,'123456','NF3-123', 'x'.repeat(501)]){
    await assert.rejects(biliTriad({op:'fight',cards:right,ticket:bad},'b'))
  }
  for(const cards of [[...left,left[0]],[left[0],left[0],left[1]],['Q1:tag',left[1],left[2]],[]]){
    await assert.rejects(biliTriad({op:'stand',cards},'b'))
  }
  await assert.rejects(biliTriad({op:'lookup',ticket},'a'))
  await assert.rejects(biliTriad({op:'fight',cards:left,ticket},'b'))
  assert.equal((await biliTriad({op:'lobby'},'b')).me.games,0)
})

test('session-only storage retains at most ten team replays and survives unavailable storage',async()=>{
  const {ticket}=(await biliTriad({op:'stand',cards:left},'blocked1')).me
  for(let i=0;i<11;i++)await biliTriad({op:'fight',cards:right,ticket},'blocked2')
  const lobby=await biliTriad({op:'lobby'},'blocked2')
  assert.equal(lobby.history.length,10)
  assert.equal(lobby.me.games,11)
  assert.equal(lobby.board.length,0)
})
