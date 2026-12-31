import {legacy} from './start.mjs'
import {start} from './web.mjs'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {once} from 'node:events'
const directory=mkdtempSync(join(tmpdir(),'nf-qq-'))
const db=join(directory,'qq.db'),port=8422,qqPort=8423
const qq=legacy(port,qqPort,db)
const world=start({directory,port,qqPort})
const origin='http://127.0.0.1:'+port
const jar=new Map()
async function send(path,body){
 const method=body?'POST':'GET'
 const r=await fetch(origin+path,{method,headers:{origin,'content-type':'application/json',cookie:Array.from(jar.entries()).map(([k,v])=>k+'='+v).join('; ')},body:JSON.stringify(body)})
 for(const h of r.headers.getSetCookie()){
  const [name,value]=h.split(';')[0].split('=')
  jar.set(name,value)
 }
 const value=await r.json()
 assert.ok(r.ok,JSON.stringify(value).slice(0,110))
 return value
}
try{
 for(let i=0;i<60;i++){
   if((await fetch(origin+'/api/health')).ok)break
   await wait(180)
 }
 const challenge=await send('/api/auth/challenge',{})
 execFileSync('python',['-c',`import sys
from pathlib import Path
from web_auth import WebAuthRepository,WebIdentity
from database import FighterRepository
db=Path(sys.argv[1])
r=FighterRepository(db)
r.create_fighter_for_user("20000001","测试老侠客")
WebAuthRepository(db).confirm(sys.argv[2],WebIdentity("20000001","30000001","测试群友"))`,db,challenge.code],{cwd:'../..',env:{...process.env,PYTHONUTF8:'1'}})
 assert.equal((await send('/api/auth/challenge/exchange',{})).status,'authenticated')
 const before=await send('/api/session/bootstrap')
 assert.equal(before.fighters[0].name,'测试老侠客')
 const linked=await send('/api/v1/qq',{})
 const state=await send('/api/v1/session',{})
 assert.equal(state.account.id,linked.id)
 assert.deepEqual(state.account.linked,['qq'])
 await send('/api/v1/command',{account:linked.id,rev:state.rev,command:['sign']})
 const after=await send('/api/session/bootstrap')
 assert.deepEqual(before.wallet,after.wallet)
 assert.deepEqual(before.fighters,after.fighters)
 assert.ok((await fetch(origin+'/qq/')).ok)
 assert.ok((await send('/api/world-boss')).assets)
 console.log('QQ account, old roster, inventory isolation, boss and Web session passed')
}finally{world.close();qq.kill()}
