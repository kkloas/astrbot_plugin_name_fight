import {createRequire} from 'node:module'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {start} from './web.mjs'
import {accounts} from './accounts.mjs'
import {seedRoster} from './qq-roster.mjs'
import {code} from '../toy/game.ts'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const directory=mkdtempSync(join(tmpdir(),'nf-qq-duel-'))
const file=join(directory,'fighters.db'),subject='20000001'
seedRoster(file,subject)
const initial=accounts(directory,{},null,null,file)
const api=initial.request
let qq,web
try{
 qq=await api('qq','',{},async()=>({userId:subject,displayName:'群玩家'}))
 for(const name of ['云中客甲','云中客乙']){
  web=await api('register','',{name,password:'test-password'})
  for(const command of [['open','trio'],['name',0,false],['forge',['@'],false]]){
   const {rev}=await api('session',web.cookie,{})
   await api('command',web.cookie,{account:web.id,rev,command})
  }
  const hero=(await api('session',web.cookie,{})).save.heroes[0]
  await api('arena',web.cookie,{account:web.id,action:{op:'publish',heroId:hero.heroId,card:code(hero)}})
 }
}finally{initial.close()}
const output='../../qa/portable'
mkdirSync(output,{recursive:true})
const server=start({port:0,directory,botFile:file})
await new Promise(resolve=>server.once('listening',resolve))
const url='http://127.0.0.1:'+server.address().port+'/'
const errors=[]
let browser,page
try{
 browser=await chromium.launch({channel:'chrome',headless:true})
 const open=async(account,width)=>{
  page=await browser.newPage({viewport:{width,height:860},reducedMotion:'reduce'})
  page.setDefaultTimeout(8500)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
  await page.context().addCookies([{name:'nf_world',value:account.cookie,url}])
  await page.goto(url)
  await click('擂台')
 }
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 const snap=async name=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(200)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.screenshot({path:output+'/'+name+'.png'})
 }
 await open(qq,390)
 await click('排位')
 const candidates=page.locator('.rankCandidate[data-bot=false]')
 await candidates.first().waitFor()
 const names=await candidates.locator('.contestant b').allTextContents()
 assert.equal(names.length,2)
 assert.notEqual(names[0],names[1])
 for(const name of names)assert.match(name,/^无名剑客·[0-9A-F]{4}$/)
 await candidates.first().scrollIntoViewIfNeeded()
 await snap('qq-ranking')
 await candidates.first().getByRole('button',{name:'挑战',exact:true}).click()
 await click('守擂并挑战')
 await page.locator('.battle canvas').waitFor()
 await click('跳过动画')
 await page.locator('.results').waitFor()
 assert.match(await page.locator('.recapRow').first().innerText(),/沈照月/)
 const winner=await page.locator('.verdict').getAttribute('data-winner')
 if(winner==='a')assert.match(await page.locator('.verdict small').innerText(),/沈照月/)
 await snap('qq-ranked-result')
 await click('返回擂台')
 await click('恩怨录')
 await click('回放')
 await click('跳过动画')
 await click('返回擂台')
 await open(web,1366)
 await click('英雄榜')
 await click('战力榜')
 await page.locator('.leagueEntry .contestant').first().waitFor()
 assert.doesNotMatch(await page.locator('body').innerText(),/沈照月|本名侠客|Q1:/)
 await snap('qq-ranked-board')
 assert.deepEqual(errors,[])
 console.log('Web alias, QQ ranking, history, defense and replay OK')
}catch(e){
 console.error(errors,(await page?.locator('body').innerText())?.slice(-500))
 throw e
}finally{
 await browser?.close()
 await new Promise(resolve=>server.close(resolve))
}
