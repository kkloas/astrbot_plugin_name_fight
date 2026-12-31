import {createRequire} from 'node:module'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {start} from './web.mjs'
import {portableDemo} from './preview-portable.mjs'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright')
const directory=mkdtempSync(join(tmpdir(),'nf-portable-chrome-'))
const output='../../qa/portable'
mkdirSync(output,{recursive:true})
const server=start({port:0,...portableDemo(directory)})
await new Promise(resolve=>server.once('listening',resolve))
const url='http://127.0.0.1:'+server.address().port+'/'
let browser,page
const errors=[]
try{
 browser=await chromium.launch({channel:'chrome',headless:true})
 page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(5500)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 const tap=name=>page.getByRole('button',{name,exact:true}).click()
 const snap=async name=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(200)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.screenshot({path:output+'/'+name+'.png'})
 }
 await page.goto(url)
 await page.locator('.passportGate').waitFor()
 await snap('entry')
 await page.locator('.passportGate button').filter({hasText:'虎扑'}).click()
 await page.locator('.saveDoors').waitFor()
 await snap('home')
 await tap('导出存档')
 const waitDownload=page.waitForEvent('download')
 await tap('下载 .nfight 存档文件')
 const dl=await waitDownload
 assert.match(dl.suggestedFilename(),/\.nfight$/)
 const file=join(directory,'demo.nfight')
 await dl.saveAs(file)
 await tap('Web')
 await page.locator('.importField').waitFor()
 await page.locator('.passport input[type=file]').setInputFiles(file)
 await tap('分别保留')
 await tap('确认分别保留')
 await page.locator('.saveOther').click()
 await page.locator('.fileRecord').filter({hasText:'虎扑'}).click()
 await tap('使用导入存档')
 await tap('确认切换')
 await page.locator('.fileOverview').filter({hasText:'1,200'}).waitFor()
 await tap('导出存档')
 await tap('生成迁移码')
 const code=await page.getByLabel('本次迁移码').inputValue()
 await tap('QQ 群')
 await page.getByPlaceholder('输入或粘贴迁移码').fill(code)
 await tap('核对迁移码')
 await tap('合并已有进度')
 await snap('merge')
 await tap('确认合并')
 await page.locator('.fileOverview').filter({hasText:'5,060'}).waitFor()
 await tap('收藏仓库')
 assert.equal(await page.locator('.fileReserve').count(),3)
 await snap('vault')
 await tap('历史备份')
 await tap('立即备份')
 await page.locator('.fileRecord').filter({hasText:'手动备份'}).first().click()
 await tap('确认恢复')
 await page.locator('.fileOverview').waitFor()
 await page.setViewportSize({width:1350,height:900})
 await snap('desktop')
 const other=await browser.newPage({viewport:{width:360,height:700}})
 other.setDefaultTimeout(5000)
 await other.goto(url)
 await other.locator('.passportGate button').filter({hasText:'虎扑'}).click()
 await other.locator('.fileOverview').filter({hasText:'5,060'}).waitFor()
 assert.deepEqual(errors,[])
 console.log('Browser passed: download/import, keep, switch, code, merge, vault, restore, clean device')
}catch(e){
 if(page){
  console.error((await page.locator('body').innerText()).slice(-420))
  await page.screenshot({path:output+'/failure.png'})
 }
 throw e
}finally{
 await browser?.close()
 server.close()
}
