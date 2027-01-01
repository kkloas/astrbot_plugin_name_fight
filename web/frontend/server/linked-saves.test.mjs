import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {request} from 'node:http'
import {randomUUID} from 'node:crypto'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {accounts} from './accounts.mjs'
import {seedRoster} from './qq-roster.mjs'
import {needsCredit} from '../toy/progress.ts'
import {code,decode,fighter,power,replayDuel} from '../toy/game.ts'
import {publicCard,challengeText} from '../toy/letters.ts'
import {start} from './web.mjs'

const subject='20000001'
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'nf-connected-')),file=join(dir,'fighters.db')
 seedRoster(file,subject)
 const store=accounts(dir,{},null,null,file),req=store.request
 t.after(()=>store.close())
 const sql=new DatabaseSync(file)
 t.after(()=>sql.close())
 const create=()=>req('guest','',{})
 const state=a=>req('session',a.cookie,{})
 const bot=(action,extra={})=>store.bot({subject,action,...extra})
 const web=async(a,path,body={})=>req(path,a.cookie,{account:a.id,rev:(await state(a)).rev,...body})
 const qq=async(a=null,id=subject)=>{
  const auth=async()=>({userId:id,displayName:'测试玩家'})
  const p=await req('qq-preview',a?.cookie||'',{confirm:a?.id},auth)
  return req('qq',a?.cookie||'',{confirm:a?.id,proof:p.proof},auth)
 }
 const python=code=>execFileSync('python',['-B','-c',`from database import FighterRepository
from pathlib import Path
import sys
repo=FighterRepository(Path(sys.argv[1]))
uid=sys.argv[2]
${code}`,file,subject],{cwd:new URL('../../../',import.meta.url),env:{...process.env,PYTHONUTF8:'1'},windowsHide:true})
 return {create,state,web,bot,qq,sql,python,req}
}
test('upgrading a previously linked Web session preserves old Web heroes without IDs beside the group roster',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'nf-upgrade-')),botFile=join(directory,'fighters.db')
 seedRoster(botFile,subject)
 const old=accounts(directory)
 const a=await old.request('qq','',{},async()=>({userId:subject,displayName:'老玩家'}))
 for(const command of [['open','trio'],['name',0,false],['forge',['@'],false]]){
  const {rev}=await old.request('session',a.cookie,{})
  await old.request('command',a.cookie,{account:a.id,rev,command})
 }
 old.close()
 const db=new DatabaseSync(join(directory,'accounts.sqlite'))
 db.prepare("UPDATE users SET state=json_remove(state,'$.heroes[0].heroId') WHERE id=?").run(a.id)
 db.close()
 const store=accounts(directory,{},null,null,botFile)
 t.after(()=>store.close())
 const first=await store.request('session',a.cookie,{})
 assert.equal(first.save.heroes.length,5)
 assert.equal(first.account.botActive,true)
 const input={account:a.id,rev:first.rev}
 const p=await store.request('save-inspect',a.cookie,{...input,id:a.id})
 assert.equal(p.merged.heroes,6)
 await store.request('save-apply',a.cookie,{...input,proof:p.proof,mode:'merge'})
 const after=await store.request('session',a.cookie,{})
 assert.ok(after.save.vault[0].heroId)
 assert.equal(store.bot({subject,action:'status'}).heroes,6)
})

test('verified group login opens old roster; Web and Python Bot both change the same native balance and active slot',async t=>{
 const {state,web,bot,qq,sql,python,req}=setup(t)
 assert.throws(()=>bot('status'),/验证/)
 const a=await qq()
 const first=await state(a)
 assert.equal(first.save.heroes.length,5)
 assert.equal(first.account.botActive,true)
 assert.equal(first.save.coins,3860)
 assert.equal(first.account.saveId,bot('status').id)
 assert.equal(first.rev,(await state(a)).rev)
 assert.equal(first.save.heroes[0].rating,6)
 const stats=first.save.heroes.map(h=>fighter(h).stats)
 const got=await web(a,'command',{command:['buyPack']})
 assert.equal(got.save.coins,3840)
 assert.equal(sql.prepare('SELECT points FROM user_wallets WHERE user_id=?').get(subject).points,3840)
 const sel=await web(a,'command',{command:['select',1]})
 python("assert repo.get_active_fighter(uid)['name']=='陆听泉'\nrepo.set_active_fighter(uid,'顾惊鸿')\nrepo.buy_item(uid,'energy_pill')")
 await assert.rejects(()=>req('command',a.cookie,{account:a.id,rev:sel.rev,command:['buyPack']}),/更新/)
 const changed=await state(a)
 assert.equal(changed.save.active,2)
 assert.equal(changed.save.coins,3780)
 assert.equal(changed.save.bag.energy_pill,1)
 assert.deepEqual(changed.save.heroes.map(h=>fighter(h).stats),stats)
 const b=await qq()
 assert.equal(b.id,a.id)
 assert.equal((await state(b)).save.coins,3780)
 const guest=await req('guest','',{})
 const restored=await qq(guest)
 assert.equal(restored.id,a.id)
 assert.equal((await state(restored)).account.archives[0].id,guest.id)
})

test('Bot migration code to Web, merge, purchase and vault swap do not duplicate assets or change the QQ binding',async t=>{
 const {state,web,bot,qq,sql,req,python}=setup(t)
 const a=await req('register','',{name:'独立玩家',password:'local-test-credentials'})
 for(const command of [['open','trio'],['name',0,false],['forge',['@'],false],['sign']])await web(a,'command',{command})
 const before=await state(a)
 const b=await qq(a)
 assert.equal(a.id,b.id)
 const {others}=await web(b,'save-list')
 assert.equal(others[0].id,before.account.saveId)
 const use=await web(b,'save-inspect',{id:others[0].id})
 await web(b,'save-apply',{proof:use.proof,mode:'use'})
 const webOnly=await state(b)
 assert.equal(webOnly.save.heroes.length,1)
 assert.equal(webOnly.account.botActive,false)
 assert.equal(bot('status').heroes,5)
 const {code}=bot('export')
 const p=await web(b,'save-inspect',{code})
 assert.equal(p.merged.heroes,6)
 await web(b,'save-apply',{proof:p.proof,mode:'merge'})
 const result=await state(b)
 assert.equal(result.save.coins,3910)
 assert.equal(result.save.vault.length,1)
 assert.equal(result.save.heroes[0].heroId,before.save.heroes[0].heroId)
 assert.equal(bot('status').coins,3910)
 assert.equal(bot('status').heroes,6)
 assert.equal(result.account.botActive,true)
 await assert.rejects(()=>web(b,'save-inspect',{code}),/迁移码/)
 const pending=bot('list')
 assert.equal(pending.others.length,0)
 assert.equal(pending.history.length,2)
 const backup=await web(b,'save-export',{kind:'file'})
 await web(b,'swap',{slot:0,heroId:result.save.vault[0].heroId})
 const swapped=await state(b)
 assert.equal(swapped.save.heroes[0].heroId,result.save.vault[0].heroId)
 assert.equal(swapped.save.vault[0].heroId,before.save.heroes[0].heroId)
 assert.equal(sql.prepare('SELECT count(*) AS n FROM user_fighters WHERE user_id=?').get(subject).n,5)
 python("assert len(repo.get_user_fighters(uid))==5\nrepo.buy_item(uid,'energy_pill')")
 const restore=await web(b,'save-inspect',backup)
 await web(b,'save-apply',{proof:restore.proof,mode:'restore'})
 assert.equal(bot('status').coins,3850)
 assert.equal((await state(b)).save.heroes[0].heroId,before.save.heroes[0].heroId)
 assert.equal((await state(await qq())).save.coins,3850)
})

test('Bot confirmation is private, checks revisions and supports Web to group import',async t=>{
 const {state,web,bot,qq,sql}=setup(t)
 const a=await qq()
 const {others}=await web(a,'save-list')
 const preview=await web(a,'save-inspect',{id:others[0].id})
 await web(a,'save-apply',{mode:'use',proof:preview.proof})
 await web(a,'command',{command:['sign']})
 const {code}=await web(a,'save-export',{kind:'code'})
 const p=bot('inspect',{code})
 assert.equal(p.merged.coins,3910)
 assert.throws(()=>bot('apply',{subject:'30000002',proof:p.proof,mode:'merge'}),/验证/)
 sql.prepare('UPDATE user_wallets SET points=points-10 WHERE user_id=?').run(subject)
 assert.throws(()=>bot('apply',{proof:p.proof,mode:'merge'}),/失效|变化|更新/)
 const verified=bot('inspect',{code})
 bot('apply',{proof:verified.proof,mode:'merge'})
 assert.equal(bot('status').coins,3900)
 assert.equal((await state(a)).save.coins,3900)
 assert.equal((await state(a)).account.botActive,true)
 const other=await qq(null,'30000002')
 const file=await web(a,'save-export',{kind:'file'})
 await assert.rejects(()=>web(other,'save-inspect',file),/签名/)
 assert.throws(()=>bot('inspect',{code}),/迁移码/)
 assert.equal((await state(other)).save.heroes.length,0)
})

test('unfinished Web or QQ decisions prevent the Bot from replacing the active save',async t=>{
 const {web,bot,qq,sql}=setup(t)
 const a=await qq()
 const original=bot('status')
 const id=bot('list').others[0].id
 const switchWeb=await web(a,'save-inspect',{id})
 await web(a,'save-apply',{mode:'use',proof:switchWeb.proof})
 const ready=bot('inspect',{id})
 await web(a,'command',{command:['open','trio']})
 assert.throws(()=>bot('apply',{mode:'use',proof:ready.proof}),/更新/)
 assert.throws(()=>bot('inspect',{id}),/开包/)
 sql.prepare('INSERT INTO web_summon_previews VALUES(?,?,0)').run(subject,'{}')
 assert.throws(()=>bot('inspect',{id}),/召唤/)
 assert.equal(bot('status').id,original.id)
 assert.equal(bot('status').coins,original.coins)
})

test('Web ranks native QQ fighters using private roster verification and immutable anonymous stats',async t=>{
 const {qq,state,web,create,sql,bot}=setup(t)
 const a=await qq(),b=await create()
 const arena=(u,action)=>web(u,'arena',{action})
 const identity=h=>({heroId:h.heroId,card:code(h)})
 const hero=(await state(a)).save.heroes[0],card=code(hero)
 const decoded=decode(card)
 assert.deepEqual(fighter(decoded).stats,fighter(hero).stats)
 assert.equal(power(decoded),power(hero))
 for(const key of ['stars','martialArt','neigong','qinggong'])assert.deepEqual(fighter(decoded)[key],fighter(hero)[key])
 assert.match(fighter(decoded).name,/^无名剑客·[0-9A-F]{4}$/)
 assert.equal(challengeText(hero),'')
 assert.equal(publicCard(card),undefined)
 assert.equal(decode(card+',0'),null)
 assert.equal(decode(card.replace(/,[^,]+$/,',Infinity')),null)
 for(const command of [['open','trio'],['name',0,false],['forge',['@'],false]])await web(b,'command',{command})
 const rival=(await state(b)).save.heroes[0]
 const fake=structuredClone(hero)
 fake.qqFighter.stats.atk++
 await assert.rejects(()=>arena(a,{op:'publish',...identity(fake)}),/自己已获得/)
 await assert.rejects(()=>arena(b,{op:'publish',...identity(hero)}),/自己已获得/)
 const guard=(await arena(a,{op:'publish',...identity(hero)})).lobby.stand
 assert.match(guard.ticket,/^\d{6}$/)
 const lookup=await arena(b,{op:'lookup',ticket:guard.ticket})
 assert.equal(lookup.target.card,card)
 for(const privateValue of [hero.heroId,hero.qqFighter.name,subject,'.img'])assert.ok(!JSON.stringify(lookup).includes(privateValue))
 const foe=(await arena(b,{op:'publish',...identity(rival)})).lobby.stand
 const action={op:'rank',...identity(hero),ticket:guard.ticket,target:foe.ticket,request:'qq-rank-0001'}
 const {match,lobby}=await arena(a,action)
 assert.equal(lobby.games,1)
 assert.equal(match.ranked,true)
 assert.equal(replayDuel(match).victor,match.victor)
 assert.equal((await arena(a,action)).match.id,match.id)
 const credited=await web(a,'command',{command:['credit']})
 assert.equal(credited.save.heroes[0].fights,hero.fights+1)
 assert.equal(bot('status').coins,credited.save.coins)
 const again=await web(a,'command',{command:['credit']})
 assert.equal(again.save.coins,credited.save.coins)
 assert.equal(again.save.heroes[0].fights,hero.fights+1)
 sql.prepare('UPDATE fighters SET atk=atk+1 WHERE name=?').run(hero.qqFighter.name)
 const upgraded=(await state(a)).save.heroes[0]
 assert.notEqual(code(upgraded),card)
 assert.equal(fighter(decode(code(upgraded))).name,fighter(decoded).name)
 await assert.rejects(()=>arena(a,{op:'publish',...identity(hero)}),/自己已获得/)
 const past=(await arena(b,{op:'lobby'})).lobby.recent[0]
 assert.deepEqual(replayDuel(past).attacker.stats,fighter(hero).stats)
 const defense=await arena(b,{op:'challenge',...identity(rival),ticket:guard.ticket,request:'qq-defense-0001'})
 assert.deepEqual(replayDuel(defense.match).defender.stats,fighter(hero).stats)
 assert.equal(replayDuel(defense.match).victor,defense.match.victor)
})

test('a QQ reroll retires only the offer for the changed skill, including after a Web refresh',async t=>{
 const {state,web,qq,python,req,sql}=setup(t)
 const a=await qq()
 for(const [skill,category] of [['art','martial_art'],['inner','neigong'],['step','qinggong']]){
  const item=skill==='art'?'martial_token_basic':'martial_token_type'
  await web(a,'command',{command:['buy','martial_token_choice']})
  const {save,rev}=await web(a,'command',{command:['reroll',skill,true]})
  python(`repo.buy_item(uid,'${item}')
hero=repo.get_user_fighters(uid)[0]
repo.reroll_loadout_random(uid,hero['name'],'${category}','${item}')`)
  const submit=(rev,index)=>req('command',a.cookie,{account:a.id,rev,command:['choose',index]})
  await assert.rejects(()=>submit(rev,save.choice.options[0]),/更新/)
  const current=await state(a)
  const h=current.save.heroes[0]
  assert.equal(h.heroId,save.heroes[0].heroId)
  assert.notEqual(h[skill],save.heroes[0][skill])
  assert.equal(current.save.choice,undefined)
  assert.equal(current.save.bag.martial_token_choice,save.bag.martial_token_choice)
  const pick=save.choice.options.find(k=>k!==h[skill])
  await assert.rejects(()=>submit(current.rev,pick),e=>e.status===409&&/候选已失效/.test(e.message))
  const result=await state(a)
  assert.equal(result.save.choice,undefined)
  assert.equal(result.save.heroes[0][skill],h[skill])
  assert.deepEqual(result.save.bag,current.save.bag)
  assert.equal(sql.prepare(`SELECT ${category}_id AS skill FROM fighters WHERE id=?`).get(h.qqFighter.id).skill,
   fighter(h)[{art:'martialArt',inner:'neigong',step:'qinggong'}[skill]].id)
 }
 assert.equal((await state(await qq())).save.choice,undefined)
})

test('rejecting a stale command persists the retired offer even if QQ changes back before refresh',async t=>{
 const {state,web,qq,req,sql}=setup(t)
 const a=await qq()
 await web(a,'command',{command:['buy','martial_token_choice']})
 const {save,rev}=await web(a,'command',{command:['reroll','art',true]})
 const hero=save.heroes[save.choice.slot]
 const change=sql.prepare('UPDATE fighters SET martial_art_id=? WHERE id=?')
 change.run(fighter({...hero,art:save.choice.options[0]}).martialArt.id,hero.qqFighter.id)
 await assert.rejects(()=>req('command',a.cookie,{account:a.id,rev,command:['choose',save.choice.options[1]]}),/更新/)
 change.run(fighter(hero).martialArt.id,hero.qqFighter.id)
 const refreshed=await state(a)
 assert.equal(refreshed.save.choice,undefined)
 assert.equal(refreshed.save.heroes[0].art,hero.art)
 assert.equal(refreshed.save.bag.martial_token_choice,save.bag.martial_token_choice)
})

test('a Bot replacement retires the pending Web skill choice without locking the account',async t=>{
 const {state,web,bot,qq,python,req}=setup(t)
 const a=await qq()
 await web(a,'command',{command:['buy','martial_token_choice']})
 const {save,rev}=await web(a,'command',{command:['reroll','art',true]})
 assert.equal(save.choice.slot,0)
 python("repo.replace_fighter_for_user(uid,1,'杨清风')")
 const after=await state(a)
 assert.equal(after.save.choice,undefined)
 assert.equal(after.save.bag.martial_token_choice,save.bag.martial_token_choice)
 assert.notEqual(after.save.heroes[0].heroId,save.heroes[0].heroId)
 assert.equal(after.save.heroes[0].qqFighter.name,'杨清风')
 await assert.rejects(()=>req('command',a.cookie,{account:a.id,rev,command:['choose',save.choice.options[0]]}),/更新/)
 assert.equal(bot('status').heroes,5)
 const next=await qq()
 assert.equal((await state(next)).save.choice,undefined)
 await web(next,'command',{command:['select',1]})
})

test('a defense on a different save credits the returning fighter once',async t=>{
 const {state,web,create,qq,python}=setup(t)
 const a=await qq(),b=await create()
 const first=await state(a),guard=first.save.heroes[0]
 const identity=h=>({heroId:h.heroId,card:code(h)})
 const {ticket}=(await web(a,'arena',{action:{op:'publish',...identity(guard)}})).lobby.stand
 for(const command of [['open','trio'],['name',0,false],['forge',['@'],false]])await web(b,'command',{command})
 const rival=(await state(b)).save.heroes[0]
 async function use(id){
  const {proof}=await web(a,'save-inspect',{id})
  await web(a,'save-apply',{proof,mode:'use'})
 }
 await use((await web(a,'save-list')).others[0].id)
 const {match}=await web(b,'arena',{action:{op:'challenge',ticket,...identity(rival),request:'away-defense-01'}})
 const {lobby}=await web(a,'arena',{action:{op:'lobby'}})
 const away=await web(a,'command',{command:['credit']})
 assert.equal(needsCredit(away.save,lobby),false)
 await use(first.account.saveId)
 const home=await state(a)
 assert.equal(needsCredit(home.save,lobby),true)
 for(let i=0;i<2;i++){
  const {save}=await web(a,'command',{command:['credit']})
  assert.equal(save.coins,home.save.coins)
  assert.equal(save.heroes[0].fights,guard.fights+1)
  assert.equal(save.heroes[0].wins,guard.wins+Number(match.victor==='b'))
  assert.equal(needsCredit(save,lobby),false)
 }
 python("assert repo.get_active_fighter(uid)['battles']=="+(guard.fights+1))
})

test('an inactive QQ save keeps its score without taking an empty leaderboard prize',async t=>{
 const {state,web,bot,qq,python}=setup(t)
 const a=await qq()
 python(`
repo.create_fighter_for_user('20000002','王大侠')
repo.record_group_battle('g','沈照月','王大侠','沈照月')
assert repo.get_group_leaderboard('g',1)[0]['user_id']==uid
`)
 const active=(await state(a)).account.saveId
 const use=id=>bot('apply',{mode:'use',proof:bot('inspect',{id}).proof})
 use((await web(a,'save-list')).others[0].id)
 python(`
assert repo.get_group_leaderboard('g',1)[0]['user_id']=='20000002'
rewards=repo.settle_daily_leaderboard('g','1v1','2027-01-01')['rewards']
assert [(r['rank'],r['user_id']) for r in rewards]==[(1,'20000002')]
`)
 use(active)
 python("assert repo.get_group_leaderboard('g',1)[0]['user_id']==uid")
})

test('a first time player with no progress uses one slot from sign-in onward',async t=>{
 const {web,state,qq,bot,sql}=setup(t)
 const id='60000009',a=await qq(null,id)
 const first=await state(a)
 assert.equal(first.account.botActive,true)
 assert.equal((await web(a,'save-list')).others.length,0)
 await web(a,'command',{command:['sign']})
 assert.equal(bot('status',{subject:id}).coins,50)
 assert.equal(sql.prepare('SELECT points FROM user_wallets WHERE user_id=?').get(id).points,50)
 const b=await qq(null,id)
 assert.equal((await state(b)).account.saveId,first.account.saveId)
})

test('private gateway must hold the correct account lock before a shared write',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'nf-lock-')),botFile=join(directory,'bot.db')
 seedRoster(botFile,subject)
 const store=accounts(directory,{},null,null,botFile)
 const id=async()=>({userId:subject,displayName:'群友'})
 const user=await store.request('qq','',{},id)
 const {rev}=await store.request('session',user.cookie,{})
 store.close()
 const socketPath=process.platform==='win32'?'\\\\.\\pipe\\nf-'+randomUUID():join(directory,'local.sock')
 const origin='https://nf.example'
 const server=start({directory,botFile,socketPath,publicOrigin:origin})
 t.after(()=>server.close())
 await new Promise(resolve=>server.once('listening',resolve))
 const send=(route,body,extra={})=>new Promise((resolve,reject)=>{
  const r=request({socketPath,path:'/api/v1/'+route,method:'POST',
    headers:{origin,host:'nf.example','content-type':'application/json',...extra}},res=>{
    let data=''
    res.on('data',chunk=>data+=chunk)
    res.on('end',()=>resolve({status:res.statusCode,lock:res.headers['x-world-lock'],...JSON.parse(data)}))
  })
  r.on('error',reject)
  r.end(JSON.stringify(body))
 })
 const cmd={account:user.id,rev,command:['buyPack']}
 const headers={cookie:'__Host-nf_world='+user.cookie,'x-world-address':'local'}
 assert.equal((await send('bot-saves',{subject,action:'status'},headers)).status,404)
 const a=await send('command',cmd,headers)
 assert.equal(a.status,423)
 assert.equal(a.lock,subject)
 assert.equal((await send('command',cmd,{...headers,'x-world-lock':'11111111'})).status,423)
 assert.equal((await send('command',cmd,{...headers,'x-world-lock':a.lock})).status,200)
 assert.equal((await send('bot-saves',{subject,action:'status'})).coins,3840)
})

test('public HTTP cannot call the private Bot entry or the four-platform simulator',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'nf-live-http-')),file=join(dir,'bot.db')
 seedRoster(file,subject)
 const server=start({directory:dir,botFile:file,port:0})
 t.after(()=>server.close())
 await new Promise(resolve=>server.once('listening',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 for(const route of ['bot-saves','save-login']){
  const response=await fetch(origin+'/api/v1/'+route,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({subject,action:'status',platform:'web'})})
  assert.ok([401,404].includes(response.status))
 }
})
