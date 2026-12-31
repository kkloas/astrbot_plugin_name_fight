import {createRequire} from 'node:module'
import {start} from './web.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const output='../../qa'
mkdirSync(output,{recursive:true})
const server=start({port:8420,directory:mkdtempSync(join(tmpdir(),'nf-browse-'))})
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
const player=async(name,width,height)=>{
 const p=current=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 p.setDefaultTimeout(6400)
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 p.on('response',async r=>{if(r.status()>=400){errors.push(r.url());console.log(r.url(),r.status(),(await r.text().catch(()=>'' )).slice(0,85))}})
 await p.goto('http://127.0.0.1:8420/')
 await p.locator('.entry').waitFor()
 await shot(p,name+'-entry')
 await click(p,'注册')
 await p.getByLabel('江湖名').fill(name)
 await p.getByLabel('密码',{exact:true}).fill('test-only-password')
 await click(p,'注册并进入江湖')
 await p.locator('.foil[aria-busy=false]').waitFor()
 await shot(p,name+'-pack')
 await click(p,'抽卡开包');await click(p,'全部翻开')
 await p.getByRole('button',{name:'保留这位，去取名'}).waitFor()
 await shot(p,name+'-draw')
 await click(p,'保留这位，去取名')
 await p.locator('.hand:not(.falling)').waitFor()
 await click(p,'本名');await click(p,'确认取名');await click(p,'查看侠客录')
 await p.locator('.roster .painted').first().waitFor()
 await shot(p,name+'-hero')
 await click(p,'擂台');await click(p,'排位');await click(p,'摆下擂台')
 await p.getByRole('button',{name:'刷新对手'}).waitFor()
 await shot(p,name+'-rank')
 return p
}
try{
 const a=await player('青衫客',1440,900)
 const b=await player('踏雪无痕',390,844)
 await click(b.locator('.rankCandidate[data-bot=false]'),'挑战')
 await click(b,'确认排位')
 await b.locator('.battle canvas').waitFor();await shot(b,'battle')
 await click(b,'跳过动画');await b.locator('.results').waitFor();await shot(b,'result')
 current=a
 await a.bringToFront();await a.reload();await a.locator('.duelDot').waitFor()
 await click(a,'擂台');await a.locator('.arenaTabs sup').waitFor()
 await a.locator('.arenaTabs').getByRole('button',{name:/恩怨录/}).click()
 await shot(a,'history')
 await click(a,'回放');await click(a,'跳过动画');await click(a,'返回擂台')
 await click(a,'战书')
 const ticket=await a.locator('.post strong').textContent()
 assert.match(ticket,/^\d{6}$/)
 current=b;await b.bringToFront()
 await b.goto('http://127.0.0.1:8420/?challenge='+ticket)
 await click(b,'接下战书');await click(b,'跳过动画');await click(b,'返回擂台')
 await b.goto('http://127.0.0.1:8420/?challenge=0748131800113403')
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
 current=b;await b.bringToFront();await b.goto('http://127.0.0.1:8420/')
 await click(b,'历练');await b.locator('.journey .primary').click();await click(b,'跳过动画');await b.locator('.results').waitFor()
 await shot(b,'pve')
 assert.deepEqual(errors,[])
 console.log('双账号注册、开包、命名、双人排位、回放、六位码、跨端长码、NF3 与历练通过')
}catch(e){
 console.log((await current.locator('body').innerText()).slice(-440))
 await current.screenshot({path:output+'/last.png'});throw e
}finally{await browser.close();server.close()}
