import {createRequire} from 'node:module'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {start} from './web.mjs'
import {accounts} from './accounts.mjs'
import {seedRoster} from './qq-roster.mjs'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const directory=mkdtempSync(join(tmpdir(),'nf-linked-browser-'))
const file=join(directory,'fighters.db'),subject='20000001'
seedRoster(file,subject)
const initial=accounts(directory,{},null,null,file)
let linked
try{
 const call=initial.request
 const a=await call('register','',{name:'试剑江湖',password:'local-test-credentials'})
 for(const command of [['open','trio'],['name',0,false],['forge',['@'],false],['sign']]){
  const {rev}=await call('session',a.cookie,{})
  await call('command',a.cookie,{account:a.id,rev,command})
 }
 const identity=async()=>({userId:subject,displayName:'试剑江湖'})
 const p=await call('qq-preview',a.cookie,{confirm:a.id},identity)
 linked=await call('qq',a.cookie,{confirm:a.id,proof:p.proof},identity)
}finally{initial.close()}
const output='../../qa/portable'
mkdirSync(output,{recursive:true})
const server=start({port:0,directory,botFile:file})
await new Promise(resolve=>server.once('listening',resolve))
const url='http://127.0.0.1:'+server.address().port+'/'
let browser,page
const errors=[]
try{
 browser=await chromium.launch({channel:'chrome',headless:true})
 page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 const tap=name=>page.getByRole('button',{name,exact:true}).click()
 const snap=async name=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(220)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.screenshot({path:output+'/'+name+'.png'})
 }
 await page.context().addCookies([{name:'nf_world',value:linked.cookie,url}])
 await page.goto(url)
 await page.locator('.accountBtn').click()
 await page.locator('.saveOther').waitFor()
 assert.match(await page.locator('.fileOwner').innerText(),/与 Bot 同步/)
 await snap('linked')
 await page.locator('.saveOther').click()
 await page.locator('.fileRecord').click()
 await tap('合并已有进度')
 await page.getByRole('button',{name:'确认合并'}).waitFor()
 await snap('linked-confirm')
 await tap('确认合并')
 await page.locator('.saveOther').waitFor()
 await tap('收藏仓库')
 await snap('linked-vault')
 await tap('历史备份')
 await page.locator('.fileRecord').first().waitFor()
 assert.equal(await page.locator('.fileRecord').count(),2)
 await page.setViewportSize({width:1366,height:820})
 await snap('linked-history')
 assert.deepEqual(errors,[])
 console.log('Web + Bot browser OK')
}catch(e){
 console.error(errors,(await page?.locator('body').innerText())?.slice(-420))
 throw e
}finally{
 await browser?.close()
 await new Promise(resolve=>server.close(resolve))
}
const final=accounts(directory,{},null,null,file)
try{
 const bot=final.bot({subject,action:'status'})
 assert.equal(bot.heroes,6)
 assert.equal(bot.coins,3910)
}finally{final.close()}
