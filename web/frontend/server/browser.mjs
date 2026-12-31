import {createRequire} from 'node:module'
import {report} from './funnel.mjs'
import {start} from './web.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const output='../../qa'
mkdirSync(output,{recursive:true})
const directory=mkdtempSync(join(tmpdir(),'nf-browse-'))
const server=start({port:0,directory})
await new Promise(resolve=>server.once('listening',resolve))
const base='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
let current
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const shot=async(p,name)=>{
 await p.evaluate(()=>document.fonts.ready)
 await p.waitForTimeout(250)
 await p.screenshot({path:output+'/'+name+'.jpg',quality:91})
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name)
}
const player=async(name,width,height,guest=false,invite='')=>{
 const p=current=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('response',async r=>{if(r.status()>=400){errors.push(r.url());console.log(r.url(),r.status(),(await r.text().catch(()=>'' )).slice(0,85))}})
 await p.goto(base+(invite?'?challenge='+invite:guest?'?src=bili1':''))
 await p.locator('.entry').waitFor()
 await shot(p,name+'-entry')
 assert.equal(await p.locator('.credentials input').count(),0)
 if(guest)await click(p,'游客试玩')
 else{
 await click(p,'注册')
 await p.getByLabel('江湖名').fill(name)
 await p.getByLabel('密码',{exact:true}).fill('test-only-password')
 await click(p,'注册并进入江湖')
 }
 if(invite)await click(p,'收下战书，去招募')
 await p.locator('.foil[aria-busy=false]').waitFor()
 await shot(p,name+'-pack')
 await click(p,'抽卡开包');await click(p,'全部翻开')
 await p.getByRole('button',{name:'保留这位，去取名'}).waitFor()
 await shot(p,name+'-draw')
 await click(p,'保留这位，去取名')
 await p.locator('.hand:not(.falling)').waitFor()
 await click(p,'本名');await click(p,'确认取名')
 if(guest){
  if(invite){
   await click(p,'接下战书')
   await click(p,'跳过动画')
   await p.locator('.results').waitFor()
   return p
  }
  await click(p,'去打擂台')
  await p.getByRole('button',{name:'摆下擂台',exact:true}).waitFor()
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('navigation')[0].type),'navigate')
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.endsWith('/api/v1/session')).length),2)
 }else{
 await click(p,'查看侠客录')
 await p.locator('.roster .painted').first().waitFor()
 await shot(p,name+'-hero')
 await click(p,'擂台');await click(p,'排位')
 }
 await click(p,'摆下擂台')
 await p.getByRole('button',{name:'刷新对手'}).waitFor()
 await shot(p,name+'-rank')
 return p
}
try{
 const a=await player('青衫客',1440,900)
 const b=await player('踏雪无痕',390,844,true)
 await click(b.locator('.rankCandidate[data-bot=false]'),'挑战')
 await click(b,'确认排位')
 await b.locator('.battle canvas').waitFor();await shot(b,'battle')
 await click(b,'跳过动画');await b.locator('.results').waitFor();await shot(b,'result')
 current=a
 await a.bringToFront();await a.reload();await a.locator('.duelDot').waitFor()
 await click(a,'擂台')
 await a.locator('.arenaTabs button[aria-pressed=true]').filter({hasText:'恩怨录'}).waitFor()
 await a.getByRole('button',{name:'回放',exact:true}).waitFor()
 await shot(a,'history')
 await click(a,'回放');await click(a,'跳过动画');await click(a,'返回擂台')
 await click(a,'战书')
 const ticket=await a.locator('.post strong').textContent()
 assert.match(ticket,/^\d{6}$/)
 current=b;await b.bringToFront()
 await b.goto(base+'?challenge='+ticket)
 await b.setViewportSize({width:1440,height:900})
 await click(b,'接下战书');await b.locator('.battle canvas').waitFor()
 assert.equal(await b.locator('.east .bout,.east .score').count(),0)
 await shot(b,'desktop-battle')
 await click(b,'跳过动画');await b.locator('.east .bout').first().waitFor()
 await click(b,'返回擂台')
 await b.setViewportSize({width:390,height:844})
 await b.goto(base+'?challenge=0748131800113403')
 const pending=b.waitForResponse(async r=>r.url().endsWith('/api/v1/command')&&r.request().postDataJSON().command[0]==='letter')
 await click(b,'接下战书')
 const shared=(await (await pending).json()).report.shared
 assert.match(shared,/NF3-/)
 await click(b,'跳过动画');await b.locator('.results').waitFor()
 current=a;await a.bringToFront()
 await a.getByLabel('战书或战报',{exact:true}).fill(shared)
 await click(a,'观看战报');await a.locator('.battle canvas').waitFor()
 await click(a,'跳过动画');await a.locator('.results').waitFor()
 await shot(a,'nf3')
 current=b;await b.bringToFront();await b.goto(base)
 await click(b,'历练');await b.locator('.journey .primary').click();await click(b,'跳过动画');await b.locator('.results').waitFor()
 await shot(b,'pve')
 await player('应战客',320,720,true,'0748131800113403')
 const stats=report(directory)
 assert.equal(stats.find(r=>r.source==='share').friends,1)
 assert.deepEqual({...stats.find(r=>r.source==='bili1')},{source:'bili1',visits:1,guests:1,entered:1,opened:1,first:1,ranked:1,friends:0,drafts:0,second:1,copied:0})
 assert.equal(stats.find(r=>r.source==='direct').first,0)
 const blocked=current=await browser.newPage({viewport:{width:390,height:844}})
 await blocked.route('**/api/v1/guest',async route=>{
  const response=await route.fetch()
  await blocked.context().clearCookies()
  await route.fulfill({response,headers:{...response.headers(),'set-cookie':''}})
 })
 await blocked.goto(base+'?src=exp1')
 await click(blocked,'游客试玩')
 await blocked.getByRole('alert').filter({hasText:'Cookie'}).waitFor({timeout:5000})
 assert.equal(await blocked.getByRole('button',{name:'游客试玩'}).isEnabled(),true)
 const failedEntry=report(directory).find(r=>r.source==='exp1')
 assert.equal(failedEntry.guests,1)
 assert.equal(failedEntry.entered,0)
 assert.deepEqual(errors,[])
 console.log('免注册与战书直达、来源统计、账号注册、开包、命名、双人排位、回放、六位码、跨端长码、NF3 与历练通过')
}catch(e){
 console.log((await current.locator('body').innerText()).slice(-440))
 await current.screenshot({path:output+'/last.png'});throw e
}finally{await browser.close();server.close()}
