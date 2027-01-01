import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {accounts} from './accounts.mjs'
import {code,decode,draw} from '../toy/game.ts'
import {readReport} from '../toy/letters.ts'
import {apply} from './actions.mjs'
import {fresh} from '../toy/progress.ts'
function fixture(t,providers){
 const store=accounts(mkdtempSync(join(tmpdir(),'nf-account-')),providers)
 t.after(()=>store.close())
 return store.request
}
async function player(req){
 const {id,cookie}=await req('guest','',{})
 let rev=0
 const run=async(...command)=>{
  const r=await req('command',cookie,{account:id,rev,command})
  rev=r.rev;return r
 }
 const arena=action=>req('arena',cookie,{account:id,action})
 const state=()=>req('session',cookie,{})
 await run('open','trio','atk');await run('name',0,false)
 const result=await run('forge',['@'],false)
 const hero=result.save.heroes[0]
 return {id,cookie,run,arena,state,card:code(hero),heroId:hero.heroId}
}
test('guest upgrades preserve inventory, sign-in and spending are server decisions',async t=>{
 const req=fixture(t),a=await player(req)
 const before=await a.state()
 assert.equal(before.save.packs,9)
 await assert.rejects(()=>req('command',a.cookie,{account:a.id,rev:1,command:['sign']}),/存档已更新/)
 await assert.rejects(()=>a.run('save',{coins:500000}),/不支持/)
 await assert.rejects(()=>a.run('open','ten'),/检查/)
 assert.equal((await a.run('sign')).save.coins,50)
 assert.equal((await a.run('sign')).save.coins,50)
 assert.equal((await a.run('buyPack')).save.coins,30)
 const credentials={name:'试剑甲',password:'example-password'}
 await assert.rejects(()=>req('register',a.cookie,credentials),/登录已变化/)
 await assert.rejects(()=>req('register','',{...credentials,account:a.id}),/登录已变化/)
 const linked=await req('register',a.cookie,{...credentials,account:a.id})
 assert.equal(linked.id,a.id)
 assert.equal((await a.state()).account,null)
 await assert.rejects(()=>req('logout',linked.cookie,{account:'other'}),/账号已切换/)
 await req('logout',linked.cookie,{account:a.id})
 await assert.rejects(()=>req('login','',{...credentials,password:'wrong-pass'}),/不正确/)
 const signed=await req('login','',credentials)
 const restored=await req('session',signed.cookie,{})
 assert.equal(restored.save.heroes[0].heroId,a.heroId)
 assert.equal(restored.save.packs,12)
 assert.equal(restored.save.coins,30)
})
test('roster ownership, ranked duplicate protection and reward ledger',async t=>{
 const req=fixture(t),a=await player(req),b=await player(req)
 const publish=({arena,card,heroId})=>arena({op:'publish',card,heroId})
 await assert.rejects(()=>a.arena({op:'publish',card:b.card,heroId:b.heroId}),/请选择自己已获得的侠客/)
 const {ticket}=(await publish(a)).lobby.stand,target=(await publish(b)).lobby.stand.ticket
 const q={op:'rank',ticket,target,request:'test-case-0001',card:a.card,heroId:a.heroId}
 const r=await a.arena(q)
 assert.equal((await a.arena(q)).match.id,r.match.id)
 assert.equal((await b.arena({op:'lobby'})).lobby.recent[0].id,r.match.id)
 const credited=(await a.run('credit')).save
 assert.ok(credited.coins>0)
 assert.equal((await a.run('credit',{coins:1e6})).save.coins,credited.coins)
 assert.equal(credited.heroes[0].fights,1)
})
test('long codes and NF3 replays interoperate without contributing to ranked standings',async t=>{
 const a=await player(fixture(t))
 const r=await a.run('letter','0748131800113403',false)
 const record=readReport(r.report.shared)
 assert.equal(record.b,'0748131800113403')
 assert.equal(record.victor,r.report.rounds[0].victor)
 assert.equal((await a.arena({op:'lobby'})).lobby.games,0)
 await assert.rejects(()=>a.run('letter','1234'),/战书/)
})
test('replacing a hero keeps its long code practice-only in the vault',()=>{
 const s=fresh()
 const hero=i=>({...draw(4,()=>i*.1),heroId:'hero-'+i,fights:0,wins:0})
 s.heroes=[1,2,3,4,5].map(hero)
 const own=code(s.heroes[1])
 const progress=()=>[s.heroes[0].fights,s.heroes[0].wins,s.duelsToday,s.coins,s.xp]
 const before=progress()
 function practice(){
  const {report}=apply({},s,['letter',own,false])
  assert.equal(report.title,'自我练习')
  assert.equal(s.offlineReports[0].practice,true)
  assert.deepEqual(progress(),before)
 }
 practice()
 s.forged=hero(6)
 apply({},s,['join',1,true,false])
 apply({},s,['select',0])
 assert.equal(code(s.vault[0]),own)
 assert.ok(!s.heroes.some(h=>code(h)===own))
 practice()
 apply({},s,['letter',code(hero(7)),false])
 assert.equal(s.offlineReports[0].practice,false)
 assert.equal(s.heroes[0].fights,1)
 assert.equal(s.duelsToday,1)
})
test('QQ verification binds once, conflicts never replace another save',async t=>{
 const req=fixture(t),a=await player(req),b=await player(req)
 const identity=async()=>({userId:'test-qq',displayName:'测试'})
 await assert.rejects(()=>req('qq',a.cookie,{confirm:a.id},async()=>null),/验证/)
 await req('qq',a.cookie,{confirm:a.id},identity)
 await assert.rejects(()=>req('qq',b.cookie,{confirm:b.id},identity),/其他江湖号/)
 assert.equal((await req('qq','',{},identity)).id,a.id)
 await assert.rejects(()=>req('exchange','',{provider:'bilibili',proof:'x'}),/尚未开通/)
})
test('injected trusted platform proofs and single-use tickets link to the original account',async t=>{
 const req=fixture(t,{hupu:async proof=>proof==='valid'?'verified-subject':null})
 const a=await req('register','',{name:'测试乙',password:'only-a-test'})
 const {key}=await req('pair',a.cookie,{provider:'hupu',account:a.id})
 await assert.rejects(()=>req('exchange','',{provider:'hupu',key,proof:'invalid'}),/验证失败/)
 const input={provider:'hupu',key,proof:'valid'}
 assert.equal((await req('exchange','',input)).id,a.id)
 await assert.rejects(()=>req('exchange','',input),/绑定码无效/)
})
test('server handles training, item choices and team without accepting out-of-range slots',()=>{
 const s=fresh()
 s.heroes=[{...decode('0748131800113403'),fights:0,wins:0}]
 s.bag.martial_token_choice=1
 apply({},s,['reroll','art',true])
 const selected=s.choice.options[0]
 apply({},s,['choose',selected])
 assert.equal(s.heroes[0].art,selected)
 assert.throws(()=>apply({},s,['team',-1]))
 apply({},s,['team',0])
 const r=apply({},s,['pve',0,0,false])
 assert.ok(r.report.rounds.length>0)
 assert.equal(s.energy,90)
})


test('energy pill costs exactly 60 points and restores 30 energy',()=>{
 const s=fresh()
 s.coins=59
 s.energy=40
 const count=s.bag.energy_pill
 apply({},s,['buy','energy_pill'])
 assert.equal(s.coins,59)
 assert.equal(s.bag.energy_pill,count)
 s.coins=60
 apply({},s,['buy','energy_pill'])
 assert.equal(s.coins,0)
 assert.equal(s.bag.energy_pill,count+1)
 apply({},s,['restore'])
 assert.equal(s.energy,70)
 assert.equal(s.bag.energy_pill,count)
})

test('mirror choices are generated by the server and only consumed once',()=>{
 const s=fresh()
 s.heroes=[{...decode('0748131800113403'),heroId:'test',fights:0,wins:0}]
 s.bag.portrait_mirror=2
 apply({},s,['previewMirror',0])
 const {options,current}=s.mirrorPreview
 const other=[1,2,3,4,5].find(id=>id!==current&&!options.includes(id))
 assert.throws(()=>apply({},s,['mirror',0,other]))
 assert.equal(s.bag.portrait_mirror,2)
 apply({},s,['mirror',0,options[0]])
 assert.equal(s.heroes[0].portraitId,options[0])
 assert.throws(()=>apply({},s,['mirror',0,options[0]]))
 assert.equal(s.bag.portrait_mirror,1)
})

test('web server caches immutable world-assets while keeping HTML/API no-store and arena errors retain non-400 status',async t=>{
 const {start}=await import('./web.mjs')
 const {DatabaseSync}=await import('node:sqlite')
 const {mkdirSync,rmSync,writeFileSync}=await import('node:fs')
 const dir=mkdtempSync(join(tmpdir(),'nf-web-'))
 const webDir=mkdtempSync(join(tmpdir(),'nf-dist-'))
 mkdirSync(join(webDir,'world-assets'),{recursive:true})
 writeFileSync(join(webDir,'index.html'),'<!doctype html><title>test</title>')
 writeFileSync(join(webDir,'world-assets','app-test1234.js'),'console.log(1)')
 const server=start({port:0,directory:dir,webDir})
 await new Promise(resolve=>server.once('listening',resolve))
 t.after(async()=>{
  server.closeAllConnections?.()
  await new Promise(resolve=>server.close(resolve))
  rmSync(webDir,{recursive:true,force:true})
  rmSync(dir,{recursive:true,force:true})
 })
 const {port}=server.address(), base='http://127.0.0.1:'+port
 const home=await fetch(base+'/')
 assert.equal(home.status,200)
 assert.equal(home.headers.get('cache-control'),'no-store')
 const asset=await fetch(base+'/world-assets/app-test1234.js')
 assert.equal(asset.status,200)
 assert.match(asset.headers.get('cache-control')||'',/immutable/)
 const api=await fetch(base+'/api/v1/session',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:'{}'})
 assert.equal(api.status,200)
 assert.equal(api.headers.get('cache-control'),'no-store')
 const errDir=mkdtempSync(join(tmpdir(),'nf-err-'))
 const store=accounts(errDir)
 t.after(()=>{store.close();rmSync(errDir,{recursive:true,force:true})})
 const a=await player(store.request)
 // Simulate an internal SQLite error in arena.sqlite while accounts.sqlite stays healthy.
 const rawArena=new DatabaseSync(join(errDir,'arena.sqlite'))
 rawArena.exec('DROP TABLE players')
 rawArena.close()
 await assert.rejects(()=>store.request('arena',a.cookie,{account:a.id,action:{op:'lobby'}}),err=>{
  assert.notEqual(err.constructor.name,'Refusal')
  return true
 })
})

test('a guest enters only when the browser can resume the session within 72 hours',async t=>{
 const {funnel,report}=await import('./funnel.mjs')
 const {rmSync}=await import('node:fs')
 const directory=mkdtempSync(join(tmpdir(),'nf-entry-'))
 const hour=3600_000
 let now=Date.now()
 const tracker=funnel(directory,()=>now)
 t.after(()=>{tracker.close();rmSync(directory,{recursive:true,force:true})})
 const visit={id:'00000000-0000-4000-8000-000000000001',source:'exp1'}
 const session=account=>tracker.record('session',{visit},{account})
 const counts=()=>{
  const {visits,guests,entered}=report(directory,168,now)[0]
  return [visits,guests,entered]
 }
 session(null)
 tracker.record('guest',{visit},{})
 session(null) // The browser did not retain the guest cookie.
 assert.deepEqual(counts(),[1,1,0])
 now+=72*hour
 session({})
 session({})
 assert.deepEqual(counts(),[1,1,1])
 visit.id='00000000-0000-4000-8000-000000000002'
 session(null)
 now+=73*hour
 session({})
 assert.deepEqual(counts(),[2,1,1])
})

test('72h first-touch cohorts count settlements once, never practice, replays or arbitrary sources',async t=>{
 const {funnel,report}=await import('./funnel.mjs')
 const {rmSync}=await import('node:fs')
 const directory=mkdtempSync(join(tmpdir(),'nf-stat-'))
 let now=Date.now()
 const tracker=funnel(directory,()=>now)
 t.after(()=>{tracker.close();rmSync(directory,{recursive:true,force:true})})
 const visit={id:'00000000-0000-4000-8000-000000000001',source:'bili1'}
 const event=(route,result={},command)=>tracker.record(route,{visit,command},result)
 event('session')
 visit.source='share'
 event('guest')
 event('session',{account:{}})
 event('command',{},['open'])
 event('command',{save:{offlineReports:[{id:-1,practice:true}]}},['letter'])
 event('arena',{history:[{id:1}]})
 assert.equal(report(directory,72,now)[0].first,0)
 event('arena',{match:{id:1,ranked:true}})
 event('arena',{match:{id:1,ranked:true}})
 event('share')
 assert.deepEqual({...report(directory,72,now)[0]},{source:'bili1',visits:1,guests:1,entered:1,opened:1,first:1,ranked:1,friends:0,drafts:0,triads:0,second:0,copied:1,human_rank:0,bot_rank:0,short_found:0,short_accept:0,short_done:0,long_found:0,long_accept:0,long_done:0})
 event('command',{save:{offlineReports:[{id:-2,practice:false}]}},['letter'])
 assert.equal(report(directory,72,now)[0].second,1)
 now+=73*3600_000
 assert.deepEqual(report(directory,72,now),[])
 visit.id='00000000-0000-4000-8000-000000000002'
 visit.source='https://invalid.example/?challenge=do-not-store'
 event('session')
 assert.equal(report(directory,72,now)[0].source,'direct')
 now+=31*86400_000
 visit.id='00000000-0000-4000-8000-000000000003'
 event('session')
 assert.equal(report(directory,24*40,now)[0].visits,1)
})

test('one active triad settlement per match, independent of single-player IDs',async t=>{
 const {funnel,report}=await import('./funnel.mjs')
 const {rmSync}=await import('node:fs')
 const directory=mkdtempSync(join(tmpdir(),'nf-stat-triad-'))
 const now=Date.now(),tracker=funnel(directory,()=>now)
 t.after(()=>{tracker.close();rmSync(directory,{recursive:true,force:true})})
 const visit={id:'677615a3-c528-42c8-9757-a9f421ea9782',source:'share'}
 const track=(op,result)=>tracker.record('triad',{visit,action:{op}},{result})
 const stats=()=>report(directory,72,now)[0]
 tracker.record('session',{visit},{account:{}})
 track('lobby',{id:1,side:'a'})
 track('fight',{id:1,side:'b'})
 track('fight',{side:'a'})
 assert.equal(stats().first,0)
 track('fight',{id:1,side:'a'})
 track('fight',{id:1,side:'a'})
 const row=stats()
 assert.deepEqual([row.first,row.triads,row.ranked,row.friends,row.drafts,row.second],[1,1,0,0,0,0])
 tracker.record('arena',{visit},{match:{id:1,ranked:true}})
 assert.equal(stats().second,1)
})

test('legacy visits migrate once, guest invitations count by format, ranked humans and bots stay distinct',async t=>{
 const {DatabaseSync}=await import('node:sqlite')
 const {funnel,report}=await import('./funnel.mjs')
 const {rmSync}=await import('node:fs')
 const directory=mkdtempSync(join(tmpdir(),'nf-invite-'))
 const db=new DatabaseSync(join(directory,'visits.sqlite'))
 let now=Date.now()
 db.exec('CREATE TABLE visits(visitor TEXT PRIMARY KEY,source TEXT,landed INTEGER,guest INTEGER DEFAULT 0,entered INTEGER DEFAULT 0,opened INTEGER DEFAULT 0,first_kind TEXT,first_match TEXT,again INTEGER DEFAULT 0,copied INTEGER DEFAULT 0)')
 db.prepare("INSERT INTO visits(visitor,source,landed,first_kind) VALUES('prior','exp1',?,'rank')").run(now)
 db.close()
 funnel(directory).close()
 const tracker=funnel(directory,()=>now)
 t.after(()=>{tracker.close();rmSync(directory,{recursive:true,force:true})})
 for(const bot of [true,false]){
  const visit={id:crypto.randomUUID(),source:'exp1'}
  tracker.record('session',{visit},{account:{}})
  tracker.record('arena',{visit},{match:{ranked:true,id:1,bot}})
  tracker.record('arena',{visit},{match:{ranked:true,id:2,bot:!bot}})
  for(const kind of ['short','long'])for(const step of ['found','accept','accept','done','bad']){
   tracker.record('share',{visit,letter:{kind,step}},{})
  }
  tracker.record('arena',{visit,action:{op:'revenge'}},{match:{id:3}})
  tracker.record('command',{visit,command:['letter']},{save:{offlineReports:[{id:-1,practice:true}]}})
  if(bot)tracker.record('arena',{visit,action:{op:'challenge'}},{match:{id:4}})
  else tracker.record('command',{visit,command:['letter']},{save:{offlineReports:[{id:-2}]}})
 }
 const row=report(directory,72,now)[0]
 assert.deepEqual([row.ranked,row.human_rank,row.bot_rank,row.copied],[3,1,1,0])
 for(const kind of ['short','long'])assert.deepEqual(['found','accept','done'].map(s=>row[kind+'_'+s]),[2,2,1])
})
