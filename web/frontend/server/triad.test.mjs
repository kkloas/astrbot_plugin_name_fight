import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {draw,code,newId,fighter,decode} from '../toy/game.ts'
import {fresh} from '../toy/progress.ts'
import {runTriad,triadTitles} from '../toy/triad.ts'
import {createTriad} from './triad.mjs'
import {accounts} from './accounts.mjs'
import {seedRoster} from './qq-roster.mjs'
import {start} from './web.mjs'

function team(heroes){
 return {cards:heroes.map(code),heroIds:heroes.map(h=>h.heroId??'')}
}
function roster(n){
 return [4,4.5,6].map((level,i)=>({...draw(level,()=>.1+n*.1+i*.03),heroId:newId(),wins:0,fights:0}))
}
test('two Web sessions: roster checks, invitations, concurrent retries, independent rating, public replay and withdrawal',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'nf-triad-'))
 let id=0
 const server=start({port:0,directory,preview:{roster:{
   guest:()=>({...fresh(),heroes:roster(++id)}),close(){}
 }}})
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 async function post(cookie,route,body={}){
   const r=await fetch(origin+'/api/v1/'+route,{method:'POST',headers:{
     origin,cookie,'content-type':'application/json'
   },body:JSON.stringify(body)})
   const data=await r.json()
   if(!r.ok)throw Error(r.status+' '+data.error)
   return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 async function guest(){
   const {data:{id},cookie}=await post('','guest')
   const play=async(action,route='triad')=>(await post(cookie,route,{account:id,action})).data
   const {save}=(await post(cookie,'session')).data
   return {id,cookie,play,...team(save.heroes)}
 }
 const a=await guest(),b=await guest()
 await assert.rejects(post('','triad',{action:{op:'lobby'}}),/401/)
 await assert.rejects(post(a.cookie,'triad',{account:b.id,action:{op:'lobby'}}),/409/)
 await assert.rejects(a.play({op:'stand',cards:b.cards,heroIds:b.heroIds}),/当前存档/)
 await assert.rejects(a.play({op:'stand',cards:a.cards,heroIds:b.heroIds}),/当前存档/)
 await assert.rejects(a.play({op:'stand',cards:[...a.cards.slice(1),a.cards[2]],heroIds:a.heroIds}),/不同/)
 const solo=async()=> (await a.play({op:'lobby'},'arena')).lobby
 const before=await solo()
 const {me:{ticket}}=await b.play({op:'stand',cards:b.cards,heroIds:b.heroIds})
 assert.match(ticket,/^[1-9]\d{5}$/)
 await assert.rejects(b.play({op:'lookup',ticket}),/自己/)
 assert.deepEqual((await a.play({op:'lookup',ticket})).found.cards,b.cards)
 const fight={op:'fight',ticket,cards:a.cards,heroIds:a.heroIds,targetCards:b.cards,request:'dual-test-1',seed:-1,delta:999}
 const [first,retry]=await Promise.all([a.play(fight),a.play(fight)])
 assert.deepEqual(first,retry)
 const {result,me,remaining}=first
 assert(Number.isSafeInteger(result.id)&&result.id>0)
 assert.equal(retry.result.id,result.id)
 assert.equal(me.games,1)
 assert.equal(remaining,9)
 assert.equal(me.rating,1200+result.delta)
 assert.deepEqual(me.cards,a.cards)
 assert.ok(result.seed>=0)
 const match=runTriad(result.a,result.b,result.seed)
 assert.equal(result.victor,match.victor)
 assert.deepEqual(first.titles,triadTitles(match,'a',me.wins))
 assert.equal(first.board.length,2)
 const defense=await b.play({op:'lobby'})
 assert.equal(defense.history.length,1)
 assert.deepEqual(defense.history[0],{...result,delta:-result.delta||0,side:'b',ticket:me.ticket})
 assert.equal(defense.me.rating+me.rating,2400)
 assert.equal(defense.remaining,10)
 assert.deepEqual(defense.titles,triadTitles(match,'b',defense.me.wins))
 assert.equal(defense.rivals[0].ticket,me.ticket)
 for(const privateId of [a.id,b.id,...a.heroIds,...b.heroIds])assert(!JSON.stringify(defense).includes(privateId))
 await assert.rejects(a.play({...fight,cards:a.cards.toReversed()}),/已用于/)
 await b.play({op:'withdraw'})
 await assert.rejects(a.play({...fight,request:'dual-test-2'}),/撤擂/)
 const after=await a.play({op:'lobby'})
 assert.deepEqual(after.history,[result])
 assert.deepEqual(after.rivals,[])
 assert.equal(after.remaining,9)
 assert.deepEqual((await a.play(fight)).result,result)
 const unchanged=await solo()
 for(const key of ['remaining','rating','games','wins','recent'])assert.deepEqual(unchanged[key],before[key])
})

test('a stable team ticket cannot settle a different lineup or charge for a stale confirmation',t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 const triad=createTriad(db),a=roster(1),b=roster(2)
 const stand=heroes=>triad('B',b,{op:'stand',...team(heroes)}).me
 const send=action=>triad('A',a,action)
 const {ticket}=stand(b)
 const seen=send({op:'lookup',ticket}).found
 const current=stand(b.toReversed())
 assert.equal(current.ticket,ticket)
 const before=send({op:'lobby'})
 const fight={op:'fight',ticket,...team(a),request:'confirmation-1'}
 assert.throws(()=>send(fight),e=>e.status===409&&/刷新网页/.test(e.message))
 for(const targetCards of [undefined,seen.cards,current.cards.slice(1)]){
   assert.throws(()=>send({...fight,targetCards}),e=>e.status===409&&/重新确认/.test(e.message))
 }
 assert.deepEqual(send({op:'lobby'}),before)
 assert.equal(triad('B',b,{op:'lobby'}).me.games,0)
 const confirmed={...fight,targetCards:current.cards}
 const first=send(confirmed)
 assert.deepEqual(first.result.b,current.cards)
 assert.equal(first.remaining,9)
 stand(b)
 assert.deepEqual(send(confirmed).result,first.result)
 assert.deepEqual(send(fight).result,first.result)
 assert.throws(()=>send({...fight,targetCards:seen.cards}),/已用于/)
 const second=send({...fight,targetCards:seen.cards,request:'confirmation-2'})
 assert.notEqual(first.result.id,second.result.id)
 assert.equal(second.remaining,8)
})

test('three per opponent, ten outgoing per Beijing day, no replay double charge, titles retained',t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 let now=Date.parse('2026-12-31T15:59:59Z')
 const triad=createTriad(db,()=>now)
 const teams=[1,2,3,4].map(n=>{
   const other=roster(n)
   return triad('defense'+n,other,{op:'stand',...team(other)}).me
 })
 const heroes=roster(0)
 const fight=(n,k)=>triad('attacker',heroes,{op:'fight',...team(heroes),ticket:teams[n].ticket,targetCards:teams[n].cards,request:'request-'+k})
 let last=fight(0,0)
 const titles=new Set(last.titles)
 for(let k=1;k<10;k++){
   last=fight(Math.floor(k/3),k)
   for(const title of titles)assert(last.titles.includes(title))
   last.titles.forEach(title=>titles.add(title))
   if(k===2){
     assert(last.rivals.every(row=>row.ticket!==teams[0].ticket))
     assert.throws(()=>fight(0,'retry'),/三次/)
   }
 }
 assert.equal(last.remaining,0)
 assert.throws(()=>fight(3,'blocked'),/次数/)
 assert.deepEqual(fight(3,9).result,last.result)
 now+=1000
 const next=fight(0,10)
 assert.equal(next.remaining,9)
 assert.equal(next.me.games,11)
})

test('linked QQ teams use original six stats and anonymous snapshots through a restart',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'nf-qq-triad-')),file=join(directory,'fighters.db')
 const subject='20000001'
 seedRoster(file,subject)
 let store=accounts(directory,{},null,null,file)
 t.after(()=>store.close())
 const qq=await store.request('qq','',{},async()=>({userId:subject,displayName:'三侠私密名'}))
 const state=async p=>(await store.request('session',p.cookie,{})).save
 const play=(p,action)=>store.request('triad',p.cookie,{account:p.id,action})
 const heroes=(await state(qq)).heroes.slice(0,3)
 const guard=await play(qq,{op:'stand',...team(heroes)})
 const guest=await store.request('guest','',{})
 const seed=new DatabaseSync(join(directory,'accounts.sqlite'))
 try{
   seed.prepare('UPDATE users SET state=? WHERE id=?').run(JSON.stringify({...fresh(),heroes:roster(2)}),guest.id)
 }finally{seed.close()}
 const publicTeam=(await play(guest,{op:'lobby'})).rivals[0]
 assert.deepEqual(publicTeam.cards,team(heroes).cards)
 assert.ok(publicTeam.cards.every(card=>card.startsWith('Q1:')))
 assert.deepEqual(publicTeam.cards.map(c=>fighter(decode(c)).stats),heroes.map(h=>fighter(h).stats))
 assert.doesNotMatch(JSON.stringify(publicTeam),/三侠私密名|沈照月|陆听泉|顾惊鸿|portrait/)
 await assert.rejects(play(guest,{op:'stand',...team(heroes)}),/当前存档/)
 const a=await play(guest,{op:'fight',request:'web-vs-qq',ticket:publicTeam.ticket,targetCards:publicTeam.cards,...team((await state(guest)).heroes)})
 const b=await play(qq,{op:'fight',request:'qq-vs-web',ticket:a.me.ticket,targetCards:a.me.cards,...team(heroes)})
 assert.equal(b.history[1].side,'b')
 assert.equal(b.history[0].side,'a')
 assert.equal(b.me.games,2)
 assert.equal(b.remaining,9)
 for(const battle of b.history)assert.equal(runTriad(battle.a,battle.b,battle.seed).victor,battle.victor)
 store.close()
 store=accounts(directory,{},null,null,file)
 const restored=await play(qq,{op:'lobby'})
 assert.equal(restored.me.ticket,guard.me.ticket)
 assert.deepEqual(restored.history,b.history)
 assert.deepEqual(restored.me,b.me)
})

test('failed second team settlement rolls back both scores, automatic guard and the request key',t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 const triad=createTriad(db),a=roster(1),b=roster(2)
 const guard=triad('defense',b,{op:'stand',...team(b)})
 const before=triad('attacker',a,{op:'lobby'})
 const challenge={op:'fight',ticket:guard.me.ticket,targetCards:guard.me.cards,request:'retry-after-rollback',...team(a)}
 db.exec(`CREATE TEMP TRIGGER fail_defense BEFORE UPDATE OF games ON triad_players
   WHEN NEW.owner='defense' BEGIN SELECT RAISE(ABORT,'settlement error'); END`)
 assert.throws(()=>triad('attacker',a,challenge),/settlement error/)
 assert.deepEqual(triad('attacker',a,{op:'lobby'}),before)
 assert.deepEqual(triad('defense',b,{op:'lobby'}),guard)
 db.exec('DROP TRIGGER fail_defense')
 const result=triad('attacker',a,challenge)
 assert.equal(result.me.games,1)
 assert.equal(result.history.length,1)
 assert.equal(result.remaining,9)
})
