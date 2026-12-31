import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {accounts} from './accounts.mjs'
import {saveCenter} from './save-center.mjs'
import {portableDemo} from './preview-portable.mjs'
import {fresh} from '../toy/progress.ts'
import {start} from './web.mjs'

const temp=()=>mkdtempSync(join(tmpdir(),'nf-passport-'))
function harness(t,directory=temp(),center=portableDemo(directory).preview.saveCenter){
 const store=accounts(directory,{},undefined,center)
 let closed=false
 function close(){if(!closed){closed=true;store.close()}}
 t.after(close)
 const request=store.request
 const login=platform=>request('save-login','',{platform})
 const state=u=>request('session',u.cookie,{})
 const call=async(u,path,body={})=>request(path,u.cookie,{account:u.id,rev:(await state(u)).rev,...body})
 const inspect=(u,body)=>call(u,'save-inspect',body)
 const apply=(u,p,mode)=>call(u,'save-apply',{proof:p.proof,mode})
 const file=async u=>(await call(u,'save-export',{kind:'file'})).file
 const code=async u=>(await call(u,'save-export',{kind:'code'})).code
 return {close,login,state,call,inspect,apply,file,code,directory}
}

test('four sources, both import paths, 11 unique fighters, no duplicated wallet and persistent redirects',async t=>{
 const {login,state,call,inspect,apply,code,file,directory,close}=harness(t)
 const [qq,web,bili,hupu]=await Promise.all(['qq','web','bili','hupu'].map(login))
 const first=await state(qq)
 const old=await file(qq)
 assert.equal(first.save.heroes.length,5)
 const sourceFile=await file(web)
 const firstImport=await inspect(qq,{file:sourceFile})
 assert.equal(firstImport.merged.heroes,6)
 await apply(qq,firstImport,'merge')
 await assert.rejects(()=>inspect(qq,{file:sourceFile}),/已合并/)
 assert.equal((await state(web)).account,null)
 const byCode=await code(bili)
 const draft=await inspect(qq,{code:byCode})
 await apply(qq,draft,'merge')
 await assert.rejects(()=>inspect(qq,{code:byCode}),/无效/)
 await apply(qq,await inspect(qq,{file:await file(hupu)}),'merge')
 const s=(await state(qq)).save
 assert.equal(s.heroes.length,5)
 assert.equal(s.vault.length,6)
 assert.equal(new Set([...s.heroes,...s.vault].map(h=>h.heroId)).size,11)
 const total=3860+20+600+1200
 assert.equal(s.coins,total)
 assert.equal(s.bag.energy_pill,6)
 assert.equal(s.realmHistory.qq.history.items,16)
 assert.equal((await call(qq,'save-list')).history.length,6)
 assert.deepEqual(s.heroes,first.save.heroes)
 const id=qq.id
 close()
 const next=harness(t,directory)
 for(const platform of ['web','qq','bili','hupu']){
  const a=await next.login(platform)
  assert.equal(a.id,id)
  assert.equal((await next.state(a)).save.coins,total)
 }
 const a=await next.login('bili')
 const p=await next.inspect(a,{file:old})
 assert.deepEqual(p.modes,['restore'])
 await next.apply(a,p,'restore')
 assert.equal((await next.state(a)).save.coins,total)
})

test('proofs are one-use and bound to target session and both revisions, switched libraries keep old slots',async t=>{
 const {login,code,call,state,inspect,apply,file}=harness(t)
 const a=await login('web'),b=await login('bili'),c=await login('hupu')
 await assert.rejects(()=>inspect(a,{id:b.id}),/尚未收录/)
 const token=await code(b)
 const p=await inspect(a,{code:token})
 const q=await inspect(c,{code:token})
 await assert.rejects(()=>apply(c,p,'merge'),/确认已失效/)
 await apply(a,p,'keep')
 await assert.rejects(()=>apply(a,p,'keep'),/确认已失效/)
 await assert.rejects(()=>apply(c,q,'merge'),/迁移码/)
 assert.equal((await call(a,'save-list')).others[0].id,b.id)
 const data=await file(b)
 const earlier=await inspect(a,{file:data})
 await call(b,'command',{command:['buyPack']})
 await assert.rejects(()=>apply(a,earlier,'merge'),/来源存档已更新/)
 const stale=await inspect(a,{file:data})
 assert.deepEqual(stale.modes,['use','keep'])
 assert.equal(stale.source.coins,580)
 await assert.rejects(()=>apply(a,stale,'merge'),/确认已失效/)
 const clone=await login('web')
 const change=await inspect(a,{id:b.id})
 await call(clone,'command',{command:['sign']})
 await assert.rejects(()=>apply(a,change,'merge'),/确认已失效/)
 const switched=await apply(a,await inspect(a,{id:b.id}),'use')
 assert.equal(switched.id,b.id)
 assert.equal((await state(clone)).account,null)
 assert.equal((await state(switched)).account.platform,'web')
 assert.equal((await call(switched,'save-list')).others[0].id,a.id)
 const previous=await apply(switched,await inspect(switched,{id:a.id}),'use')
 assert.equal(previous.id,a.id)
 assert.equal((await state(previous)).save.coins,70)
})

test('history and signed files restore lineup without rolling back purchases or erasing new heroes',async t=>{
 const {login,call,state,inspect,apply,file}=harness(t)
 const a=await login('hupu'),b=await login('bili')
 const before=await file(a)
 await call(a,'save-backup')
 const [{key}]=(await call(a,'save-list')).history
 await assert.rejects(()=>inspect(b,{key}),/找不到/)
 await call(a,'command',{command:['buyPack']})
 await call(a,'command',{command:['select',2]})
 await apply(a,await inspect(a,{key}),'restore')
 const s=await state(a)
 assert.equal(s.save.active,0)
 assert.equal(s.save.coins,1180)
 await call(a,'command',{command:['select',1]})
 await apply(a,await inspect(a,{file:before}),'restore')
 assert.equal((await state(a)).save.active,0)
 assert.equal((await state(a)).save.coins,1180)
 const edit=JSON.parse(before)
 edit.payload=edit.payload.replace('1200','1300')
 await assert.rejects(()=>inspect(b,{file:JSON.stringify(edit)}),/签名/)
 await assert.rejects(()=>inspect(a,{file:'bad'}),/无法读取/)
 await assert.rejects(()=>inspect(a,{file:'x'.repeat(1048577)}),/1 MB/)
 await assert.rejects(()=>inspect(a,{file:before,id:b.id}),/一种/)
})

test('verification enforces owner, expiry and transactional rollback even on a late database failure',async t=>{
 const directory=temp(),owner='test',seeds={web:()=>({name:'甲',state:fresh()}),qq:()=>({name:'乙',state:fresh()})}
 let time=Date.now()
 const config={owner,seeds,now:()=>time}
 const a=harness(t,directory,saveCenter(config))
 const b=harness(t,directory,saveCenter({...config,owner:'other'}))
 const main=await a.login('web'),alt=await a.login('qq'),stranger=await b.login('qq')
 const key=await a.code(alt)
 await assert.rejects(()=>b.inspect(stranger,{code:key}),/无效/)
 const original=await a.file(alt)
 await assert.rejects(()=>b.inspect(stranger,{file:original}),/签名/)
 const proof=await a.inspect(main,{code:key})
 time+=181000
 await assert.rejects(()=>a.apply(main,proof,'keep'),/确认已失效/)
 time+=420000
 await assert.rejects(()=>a.inspect(main,{code:key}),/过期/)
 const next=await a.code(alt)
 const db=new DatabaseSync(join(directory,'accounts.sqlite'))
 t.after(()=>db.close())
 db.exec("CREATE TRIGGER reject_merge BEFORE INSERT ON nf_imports BEGIN SELECT RAISE(ABORT,'failed insert'); END")
 const p=await a.inspect(main,{code:next})
 await assert.rejects(()=>a.apply(main,p,'merge'),/failed insert/)
 assert.equal((await a.call(main,'save-list')).history.length,0)
 assert.equal((await a.state(main)).rev,0)
 db.exec('DROP TRIGGER reject_merge')
 await a.apply(main,await a.inspect(main,{code:next}),'merge')
})

test('every pair of platforms can exchange a file and a migration code in either direction',async t=>{
 const {login,state,file,code,inspect,apply,call}=harness(t)
 const ends=await Promise.all(['web','qq','hupu','bili'].map(login))
 for(const source of ends){
  const data=await file(source)
  for(const dest of ends.filter(u=>u.id!==source.id)){
   const byFile=await inspect(dest,{file:data})
   const byCode=await inspect(dest,{code:await code(source)})
   assert.deepEqual(byCode.source,byFile.source)
   assert.deepEqual(byCode.merged,byFile.merged)
   assert.equal(byFile.source.id,source.id)
   await apply(dest,byCode,'keep')
   assert.equal((await state(dest)).account.id,dest.id)
  }
 }
 for(const u of ends)assert.equal((await call(u,'save-list')).others.length,3)
})

test('no simulator login or save export on an ordinary server',async t=>{
 const server=start({directory:temp(),port:0})
 t.after(()=>server.close())
 await new Promise(resolve=>server.once('listening',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 for(const path of ['save-login','save-export','save-list']){
  const res=await fetch(origin+'/api/v1/'+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'})
  assert.ok(!res.ok)
  assert.ok(!res.headers.has('set-cookie'))
 }
})
