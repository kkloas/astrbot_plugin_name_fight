// Run after build:world. Three local, temporary guest profiles, no live accounts.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {code,draw,newId} from '../toy/game.ts'
import {fresh} from '../toy/progress.ts'
import {report} from './funnel.mjs'
import {start} from './web.mjs'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const executablePath=process.env.PLAYWRIGHT_EXECUTABLE_PATH
const directory=mkdtempSync(join(tmpdir(),'nf-arena-browser-'))
let n=0
const roster={
 guest(){
   const offset=++n*.15
   const heroes=[4,4.5,6].map((level,i)=>({...draw(level,()=>offset+i*.04),heroId:newId(),wins:0,fights:0}))
   const vault=[{...draw(5,()=>offset+.1),heroId:newId(),wins:0,fights:0}]
   return {...fresh(),heroes,vault,team:[0,1,2]}
 },
 close(){}
}
const server=start({port:0,directory,preview:{roster}})
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const api=origin+'/api/v1/'
let browser
try{
 browser=await chromium.launch(executablePath?{executablePath}:{channel:'chrome'})
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.setDefaultTimeout(7000)
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 const stats=()=>report(directory)[0]
 async function guest(context){
   async function post(path,data={}){
     const res=await context.request.post(api+path,{headers:{origin},data})
     assert(res.ok(),await res.text())
     return res.json()
   }
   const {id:account}=await post('guest')
   const {save:{heroes,vault}}=await post('session')
   const {lobby:{stand}}=await post('arena',{account,action:{op:'publish',card:code(heroes[0]),heroId:heroes[0].heroId}})
   const publish=async lineup=>(await post('triad',{account,action:{
     op:'stand',cards:lineup.map(code),heroIds:lineup.map(h=>h.heroId)
   }})).me
   return {ticket:stand.ticket,team:await publish(heroes),heroes,vault,publish}
 }
 const a=await guest(page.context()),b=await guest(await browser.newContext()),c=await guest(await browser.newContext())
 // Gate the first response instead of depending on a slow machine or network.
 async function holdLookup(route){
   const release=Promise.withResolvers()
   const held=page.waitForRequest(r=>r.url()===api+route&&r.postDataJSON().action.op==='lookup')
   await page.route(api+route,async handler=>{
     if(handler.request().postDataJSON().action.op!=='lookup')return handler.continue()
     await release.promise
     await handler.continue()
   })
   return {held,release:release.resolve}
 }
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
   writeText:async()=>{if(!window.allowCopy)throw Error('Clipboard permission denied')}
 }}))
 await page.goto(origin)
 await click('擂台')
 await click('战书')
 await click('复制战书')
 await page.locator('.letterCopy').filter({hasText:a.ticket}).waitFor()
 assert.equal(stats().copied,0)
 await page.evaluate(()=>{window.allowCopy=true})
 const copied=page.waitForResponse(api+'share')
 await click('复制战书')
 await copied
 assert.equal(stats().copied,1)
 await click('分享我的战书')
 const modalCopy=page.waitForResponse(api+'share')
 await page.getByRole('button',{name:/复制擂台码/}).click()
 await modalCopy
 assert.equal(stats().copied,1)
 await page.keyboard.press('Escape')
 const input=page.getByLabel('战书或战报',{exact:true})
 const first=await holdLookup('arena')
 await input.fill(b.ticket)
 await first.held
 const replacement=page.waitForRequest(r=>r.url()===api+'arena'&&r.postDataJSON().action.ticket===c.ticket)
 await input.fill(c.ticket)
 await replacement
 first.release()
 await page.locator('.letterSheet button.primary:enabled').waitFor()
 await input.fill(code(a.heroes[1]))
 await page.locator('.opponent').getByText(/· 练习/).waitFor()
 await input.fill(code(a.vault[0]))
 await page.locator('.opponent').getByText(/· 练习/).waitFor()
 const practice=page.waitForResponse(r=>r.url()===api+'command'&&r.request().postDataJSON().command[0]==='letter')
 await click('接下战书')
 const response=await practice
 assert.deepEqual(response.request().postDataJSON().command,['letter',code(a.vault[0]),true])
 const {save}=await response.json()
 assert.equal(save.offlineReports[0].practice,true)
 assert.equal(save.duelsToday,0)
 assert.deepEqual([stats().long_found,stats().long_accept,stats().long_done],[0,0,0])
 console.log('PASS single lookup replacement, roster and vault practice, failed copy excluded and two copy entries deduplicated')

 async function reloadTeams(){
   await page.reload()
   await click('擂台')
   await page.getByRole('button',{name:/三侠论剑/}).click()
   await page.locator('.triadBanner').getByText(/今日可战/).waitFor()
 }
 await reloadTeams()
 const team=page.getByLabel('对方战书')
 const old=await holdLookup('triad')
 await team.fill(b.team.ticket)
 await click('查看对手')
 await old.held
 await team.fill(c.team.ticket)
 old.release()
 await page.locator('.triad[aria-busy=false]').waitFor()
 assert.equal(await page.locator('.triadConfirm').count(),0)
 await click('查看对手')
 await page.locator('.triadConfirm strong').filter({hasText:c.team.ticket}).waitFor()
 const updated=await c.publish(c.heroes.toReversed())
 assert.equal(updated.ticket,c.team.ticket)
 await click('确认出战')
 await page.getByRole('alert').filter({hasText:'重新确认'}).waitFor()
 assert.equal(stats().first,0)
 await click('查看对手')
 const match=page.waitForResponse(r=>r.url()===api+'triad'&&r.request().postDataJSON().action.op==='fight')
 await click('确认出战')
 const {result,remaining}=await (await match).json()
 assert.equal(remaining,9)
 assert.equal(result.ticket,c.team.ticket)
 assert.deepEqual(result.b,updated.cards)
 await click('跳过动画')
 const outcome=await page.locator('.results').getAttribute('data-outcome')
 await click('返回擂台')
 const banner=await page.locator('.triadBanner').innerText()
 await reloadTeams()
 assert.equal(await page.locator('.triadBanner').innerText(),banner)
 await click('战报')
 await click('回放')
 await click('跳过动画')
 assert.equal(await page.locator('.results').getAttribute('data-outcome'),outcome)
 await click('返回擂台')
 assert.equal(await page.locator('.triadBanner').innerText(),banner)
 assert.deepEqual([stats().first,stats().triads,stats().second],[1,1,0])
 console.log('PASS stale team lookup discarded, changed lineup rejected, ticket reconfirmed, reload and replay count once')
}finally{
 await browser?.close()
 server.closeAllConnections()
 await new Promise(resolve=>server.close(resolve))
 rmSync(directory,{recursive:true,force:true})
}
