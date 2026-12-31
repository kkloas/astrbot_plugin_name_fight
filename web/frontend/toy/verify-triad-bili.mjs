// Local release check with two independent, simulated Toy SDK sessions.
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fresh,parseSave} from './progress.ts'
import {decode} from './game.ts'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const dir=resolve(process.argv[2]),shots=resolve(process.argv[3])
mkdirSync(shots,{recursive:true})
const base='https://nf.test/toy/main/'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-networking']})
const errors=[],scores=[]
const tap=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'}).click()
async function picture(p,name){
  await p.evaluate(()=>document.fonts.ready)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' width')
  await p.screenshot({path:join(shots,name+'.png')})
}
async function open(width,offset){
  const p=await browser.newPage({viewport:{width,height:width===320?660:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',userAgent:'Mozilla/5.0 (Linux; Android) BiliApp/1.0'})
  p.setDefaultTimeout(5000)
  p.on('pageerror',err=>errors.push(err.message))
  await p.route('**/*',route=>{
    const url=route.request().url(),item=url.slice(base.length)
    if(!url.startsWith(base)||!(/^(index\.html|assets\/[\w.-]+)$/.test(item))||!existsSync(join(dir,item))){
      errors.push(url);return route.abort()
    }
    return route.fulfill({path:join(dir,item)})
  })
  const save=fresh()
  save.heroes=['399335316938','036032331605','015824821780'].map(key=>{
    const hero=decode(key)
    return {...hero,seed:hero.seed+offset,heroId:crypto.randomUUID(),fights:7,wins:3}
  })
  save.team=[0,1,2];save.level=4;save.cloudSlot=crypto.randomUUID();save.cloudRevision=crypto.randomUUID()
  parseSave(JSON.stringify(save))
  await p.exposeFunction('recordScore',score=>scores.push(score))
  await p.addInitScript(save=>{
    window.toy={
      getCloudStorage:async()=>({namefight_slot:save.cloudSlot,namefight_v3:JSON.stringify(save)}),
      setCloudStorage:async()=>{},
      getContainerState:async()=>({safeArea:{top:42,bottom:30}}),
      getMyRank:async()=>({ranked:false,score:0,rank:0}),getRankList:async()=>[],getRankInfo:async()=>({total:0,list:[]}),
      submitScore:async score=>{await window.recordScore(score);return {score:score.score}}
    }
  },save)
  await p.goto(base+'index.html')
  await tap(p,'擂台');await tap(p,/三侠论剑/)
  return p
}
try{
  const a=await open(390,0),b=await open(320,10)
  assert.deepEqual(await a.evaluate(async()=>{
    const logo=new Image()
    logo.src=document.querySelector('link[rel=icon]').href
    await logo.decode()
    return [logo.naturalWidth,logo.naturalHeight,getComputedStyle(document.querySelector('.brandMark')).backgroundImage.includes(logo.src)]
  }),[192,192,true])
  await tap(a,/调整顺序/)
  const names=await a.locator('.triadParty b').allTextContents()
  await tap(a,'重新排阵')
  const roster=a.locator('.triadEdit button')
  for(const j of [2,1,0]) await roster.nth(j).click()
  assert.deepEqual(await a.locator('.triadParty b').allTextContents(),names.reverse())
  await picture(a,'00-roster')
  await tap(a,'完成编队')
  await tap(a,'生成战书')
  const ticket=await a.getByLabel('我的三侠战书').inputValue()
  assert.match(ticket,/^NFTEAM1-/)
  await picture(a,'01-letter')
  await b.getByLabel('对方战书').fill(ticket)
  await tap(b,'查看对手')
  await b.locator('.triadConfirm').waitFor()
  await b.locator('.triadConfirm').scrollIntoViewIfNeeded()
  await picture(b,'02-check')
  await tap(b,'确认出战')
  await b.locator('.triadStrip').waitFor()
  await picture(b,'03-fight')
  await tap(b,/跳过/)
  await b.locator('.triadResult').waitFor()
  const result=await b.locator('.triadResult').innerText()
  await picture(b,'04-result')
  await tap(b,'返回擂台')
  await b.reload()
  await tap(b,'擂台');await tap(b,/三侠论剑/);await tap(b,'战报');await tap(b,'回放')
  await tap(b,/跳过/)
  assert.equal(await b.locator('.triadResult').innerText(),result)
  await tap(b,'返回擂台')
  await tap(b,'称号');await picture(b,'05-titles')
  assert.deepEqual(scores.filter(x=>x.board!==1),[])
  assert.deepEqual(errors,[])
  console.log('dual SDK sessions: stand, challenge, skip, reopen, replay and titles verified. No team score submitted.', result)
}finally{await browser.close()}
