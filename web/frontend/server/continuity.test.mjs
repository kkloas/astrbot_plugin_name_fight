import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {accounts} from './accounts.mjs'
import {demo} from './preview-saves.mjs'
import {fighter,code} from '../toy/game.ts'
import {apply} from './actions.mjs'
import {fresh} from '../toy/progress.ts'

function client(t,directory=mkdtempSync(join(tmpdir(),'nf-switch-')),roster){
 const db=accounts(directory,{},roster)
 t.after(()=>db.close())
 const req=db.request
 const state=a=>req('session',a.cookie,{})
 const command=(a,rev,...command)=>req('command',a.cookie,{account:a.id,rev,command})
 const qq=(a,q,proof)=>req('qq',a?.cookie||'',{confirm:a?.id,proof},async()=>q)
 const preview=(a,q)=>req('qq-preview',a?.cookie||'',{confirm:a?.id},async()=>q)
 const enter=async(a,q)=>qq(a,q,(await preview(a,q)).proof)
 return {req,state,command,qq,preview,enter}
}

test('two devices and the simulated bot share one revision, with reversible guest access and one-time cutover',async t=>{
 const {directory,preview:{group,roster,identity:q}}=await demo()
 const {req,state,command,preview,qq,enter}=client(t,directory,roster)
 const guest=await req('guest','',{}),g=await state(guest)
 const old=roster.read(q.userId)
 const p=await preview(guest,q)
 assert.deepEqual([p.switching,p.heroes,p.coins,p.guestHeroes,p.guestCoins],[true,5,3860,1,20])
 assert.equal(p.webCoins,50)
 assert.equal((await state(guest)).save.heroes.length,1)
 assert.equal((await state(group)).save.heroes.length,0)
 await assert.rejects(()=>qq(guest,{userId:'other'},p.proof),/重新预览/)
 const a=await qq(guest,q,p.proof)
 assert.equal(a.id,group.id)
 assert.equal((await state(guest)).account,null)
 const s=await state(a)
 assert.equal(s.account.qqHistory.webCoins,50)
 assert.equal(s.save.heroes.length,5)
 assert.equal(s.save.heroes[s.save.active].rating,6)
 assert.deepEqual(s.save.heroes.map(h=>fighter(h).stats),old.heroes.map(h=>h.qqFighter.stats))
 assert.deepEqual(s.save.team,[0,2,1])
 assert.equal(s.save.coins,3860)
 const b=await enter(null,q)
 assert.equal(b.id,a.id)
 await command(group,s.rev,'select',2)
 assert.equal((await state(b)).save.active,2)
 await assert.rejects(()=>command(a,s.rev,'buyPack'),/存档已更新/)
 await command(b,s.rev+1,'buyPack')
 assert.equal((await state(group)).save.coins,3840)
 const main=await state(a)
 const archive=main.account.archives[0]
 const request={source:guest.id,sourceRev:archive.rev,rev:main.rev,account:a.id}
 const stranger=await req('guest','',{})
 await assert.rejects(()=>req('collect',stranger.cookie,{...request,rev:0,account:stranger.id}),/未找到/)
 await assert.rejects(()=>req('collect',a.cookie,{...request,sourceRev:-1}),/游客进度/)
 await req('collect',a.cookie,request)
 await assert.rejects(()=>req('collect',a.cookie,request),/存档已更新/)
 const after=await state(a)
 assert.equal(after.save.vault[0].heroId,g.save.heroes[0].heroId)
 assert.equal(after.account.archives[0].heroes.length,0)
 assert.equal(after.account.archives[0].coins,20)
 const swap={account:a.id,rev:after.rev,heroId:after.save.vault[0].heroId,slot:4}
 await assert.rejects(()=>req('swap',a.cookie,{...swap,slot:5}),/有效/)
 await req('swap',a.cookie,swap)
 const replaced=await state(a)
 assert.equal(replaced.save.heroes.length,5)
 assert.equal(replaced.save.heroes[4].heroId,swap.heroId)
 assert.equal(replaced.save.vault[0].heroId,s.save.heroes[4].heroId)
 const returned=await req('restore',a.cookie,{...request,sourceRev:replaced.account.archives[0].rev,rev:replaced.rev})
 assert.equal(returned.id,guest.id)
 assert.equal((await state(returned)).save.coins,20)
 await assert.rejects(()=>enter(returned,{userId:'foreign'}),/原主账号/)
 const back=await enter(returned,q)
 const restored=await state(back)
 assert.equal(restored.save.coins,3840)
 assert.equal(restored.save.vault.length,1)
 assert.deepEqual(roster.read(q.userId),old)
 const sql=new DatabaseSync(join(directory,'accounts.sqlite'),{readOnly:true})
 const backups=sql.prepare('SELECT previous,original FROM cutovers').all()
 sql.close()
 assert.equal(backups.length,1)
 assert.equal(JSON.parse(backups[0].previous).coins,50)
 assert.equal(JSON.parse(backups[0].original).heroes.length,5)
 const hero=restored.save.heroes[2]
 const published=await req('arena',back.cookie,{account:back.id,action:{op:'publish',heroId:hero.heroId,card:code(hero)}})
 assert.equal(published.lobby.stand.card,code(hero))
 await assert.rejects(()=>req('arena',back.cookie,{account:back.id,action:{op:'publish',heroId:hero.heroId,card:code(restored.save.heroes[1])}}),/请选择自己已获得/)
 const trained=await command(back,restored.rev,'feed','star_exp_pill_s',false)
 assert.equal(trained.save.bag.star_exp_pill_s,11)
 const fight=await command(back,trained.rev,'pve',0,0,false)
 assert.ok(fight.report.rounds.length)
})

test('confirmation binds both revisions, account, source session and identity, and cannot be replayed',async t=>{
 const {req,preview,state,qq,enter,command}=client(t)
 const q={userId:'qa',displayName:'原主'}
 const a=await enter(null,q)
 const guest=await req('guest','',{})
 const p=await preview(guest,q)
 await assert.rejects(()=>qq(guest,q,'fake'),/重新预览/)
 await command(a,0,'sign')
 await assert.rejects(()=>qq(guest,q,p.proof),/重新预览/)
 const next=await preview(guest,q)
 await command(guest,0,'sign')
 await assert.rejects(()=>qq(guest,q,next.proof),/重新预览/)
 assert.equal((await state(guest)).save.coins,50)
 const valid=await preview(guest,q)
 const switched=await qq(guest,q,valid.proof)
 await assert.rejects(()=>qq(guest,q,valid.proof),/已变化/)
 assert.equal(switched.id,a.id)
 assert.equal((await state(a)).save.coins,50)
 assert.equal((await state(a)).account.archives[0].coins,50)
 const web=await req('register','',{name:'独立账号',password:'a-test-secret'})
 const second=await enter(web,q)
 assert.equal(second.id,a.id)
 assert.equal((await state(a)).account.archives.length,1)
 const login=await req('login','',{name:'独立账号',password:'a-test-secret'})
 assert.equal(login.id,web.id)
})

test('failed cutover rolls back login, binding, old wallet, roster and archive references',async t=>{
 const source={read:()=>({heroes:Array(6).fill({heroId:'collision'}),history:{},coins:999}),close(){}}
 const {req,enter,state}=client(t,undefined,source)
 const u=await req('guest','',{})
 const q={userId:'not-linked'}
 await assert.rejects(()=>enter(u,q),/冲突/)
 assert.equal((await state(u)).account.guest,true)
 source.read=()=>null
 const current=await enter(u,q)
 assert.equal(current.id,u.id)
 assert.equal((await state(current)).save.coins,0)
 assert.equal((await state(current)).account.archives.length,0)
})

test('a name stays reserved in the vault for both normal and special recruitment',()=>{
 const s=fresh(), player={name:'柳随风'}
 s.vault=[{heroId:'old',title:{final_name:player.name}}]
 s.level=10
 s.bag.special_summon_token=1
 for(const special of [false,true]){
   apply(player,s,['open',special?'special':'trio'])
   apply(player,s,['name',0,special])
   const before=structuredClone(s)
   assert.throws(()=>apply(player,s,['forge',['@'],special]),/已有此侠客/)
   assert.deepEqual(s,{...before,last:s.last})
 }
})

test('a vaulted namesake may replace its counterpart, but cannot join beside it',async t=>{
 const unit=(heroId,name)=>({seed:1,alias:1,hp:0,atk:0,spd:0,rating:3,fights:7,wins:3,heroId,title:{final_name:name}})
 const seed={...fresh(),team:[0,1],heroes:[unit('a','柳随风'),unit('b','江彤')],vault:[unit('c','柳随风')]}
 const {req,state}=client(t,undefined,{guest:()=>structuredClone(seed),close(){}})
 const u=await req('guest','',{})
 const before=await state(u)
 const swap=slot=>req('swap',u.cookie,{account:u.id,rev:before.rev,heroId:'c',slot})
 for(const slot of [1,2])await assert.rejects(()=>swap(slot),/同名/)
 const unchanged=await state(u)
 assert.equal(unchanged.rev,before.rev)
 assert.deepEqual(unchanged.save,{...before.save,last:unchanged.save.last})
 await swap(0)
 const {save}=await state(u)
 assert.deepEqual(save.heroes.map(h=>h.heroId),['c','b'])
 assert.deepEqual(save.vault.map(h=>h.heroId),['a'])
})

test('pending recruitment rechecks the lineup before spending a token or moving an incumbent',()=>{
 for(const ordinary of [true,false]){
   const s=fresh()
   const unit={seed:77,alias:2,hp:0,atk:0,spd:0,rating:3,fights:7,wins:3,title:{final_name:'叶秋'}}
   s.heroes=[{...unit,heroId:'first'},{...unit,heroId:'second',title:{final_name:'柳白'}}]
   s.bag.special_summon_token=1
   s[ordinary?'forged':'summon']={...unit}
   assert.throws(()=>apply({},s,['join',1,ordinary]),/同名/)
   assert.equal(s.bag.special_summon_token,1)
   assert.equal(s.vault,undefined)
   assert.deepEqual(s.heroes.map(h=>h.heroId),['first','second'])
   apply({},s,['join',0,ordinary])
   assert.equal(s.vault[0].heroId,'first')
   assert.equal(s.bag.special_summon_token,ordinary?1:0)
 }
})

test('normal recruitment keeps the displaced hero, and an invalid summon cannot duplicate a hero',()=>{
 const s=fresh()
 const unit={seed:77,alias:2,hp:0,atk:0,spd:0,rating:3,fights:7,wins:3}
 s.heroes=Array.from({length:5},(_,i)=>({...unit,alias:i,heroId:'hero-'+i}))
 s.forged={...unit,alias:7}
 s.summon={...unit,title:{final_name:'未招募'}}
 assert.throws(()=>apply({},s,['join',1,false,false]),/操作无效/)
 assert.equal(s.vault,undefined)
 apply({},s,['join',1,true,false])
 assert.equal(s.vault[0].heroId,'hero-1')
 assert.equal(s.vault[0].wins,3)
 assert.equal(s.heroes.length,5)
 assert.equal(s.heroes[1].alias,7)
})

test('QQ cutover keeps a conflicting web hero in the vault even with a free slot',async t=>{
 const unit={seed:0,alias:1,hp:0,atk:0,spd:0,rating:3,fights:0,wins:0}
 const name='秋水客'
 const native={...unit,heroId:'original',title:{final_name:name}}
 const qqSave={...fresh(),history:{},team:[0],heroes:[native]}
 const roster={read:()=>structuredClone(qqSave),close(){}}
 const {req,command,enter,state}=client(t,undefined,roster)
 const u=await req('register','',{name,password:'local-test-pass'})
 await command(u,0,'open','trio')
 await command(u,1,'name',0,false)
 const start=await command(u,2,'forge',['@'],false)
 const main=await enter(u,{userId:'existing'})
 const {save}=await state(main)
 assert.deepEqual(save.heroes,[native])
 assert.deepEqual(save.vault,start.save.heroes)
})

test('existing Web heroes survive full QQ roster, assets are not added or lost on re-login',async t=>{
 const seed=fresh()
 const unit={seed:0,alias:1,hp:0,atk:0,spd:0,rating:3,fights:0,wins:0}
 const qqSave={...seed,history:{},coins:320,team:[0],heroes:Array.from({length:5},(_,i)=>({...unit,heroId:'source-'+i}))}
 const roster={read:()=>qqSave,close(){}}
 const {req,command,enter,state}=client(t,undefined,roster)
 const u=await req('register','',{name:'老玩家',password:'local-test-pass'})
 await command(u,0,'open','trio')
 await command(u,1,'name',0,false)
 const start=await command(u,2,'forge',['@'],false)
 const q={userId:'existing'}
 const main=await enter(u,q)
 assert.equal(main.id,u.id)
 const data=await state(main)
 assert.deepEqual(data.save.vault,start.save.heroes)
 assert.equal(data.save.coins,320)
 await command(main,data.rev,'buyPack')
 const again=await state(await enter(null,q))
 assert.deepEqual(again.save.vault,start.save.heroes)
 assert.equal(again.save.coins,300)
})
