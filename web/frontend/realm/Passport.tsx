import {useEffect,useRef,useState,type ReactNode} from 'react'
import type {Save} from '../toy/progress'
import {displayName} from '../toy/game'
import {call,type Identity,type Platform} from './client'

const platforms={web:'Web',qq:'QQ 群',hupu:'虎扑',bili:'B 站 Toy'}
const keys=Object.keys(platforms) as Platform[]
export function platformName(id?:string){
 return platforms[id as Platform]||'江湖'
}
const initial={web:1,qq:5,hupu:3,bili:2}
type Summary={id:string;name:string;platform:string;rev:number;level:number;heroes:number;lineup:number;coins:number;items:number;active:string}
type Catalog={others:Summary[];history:(Summary&{key:number;at:number;reason:string})[]}
const choices={
 use:['使用导入存档','切换至这份进度，当前存档仍可找回。'],
 keep:['分别保留','继续当前进度，稍后在「其他存档」切换。'],
 merge:['合并已有进度','保留当前阵容，多余侠客转入收藏。来源档将并入当前档，两端共用进度。'],
 restore:['恢复阵容与称号','恢复出战顺序、阵容和称号。保留最新的积分、道具、培养和领奖记录。']
}
type Mode=keyof typeof choices
type Inspection={proof:string;source:Summary;merged?:Summary;modes:Mode[];warning:string}
type Page='home'|'export'|'import'|'others'|'history'
type Ticket={code:string;expires:number}
const success={use:'已切换到导入存档',keep:'已分别保留，可在「其他存档」切换',merge:'合并完成，超出阵容的侠客已收入收藏',restore:'已恢复阵容与称号'}
const format=(n:number)=>n.toLocaleString('zh-CN')
const message=(error:unknown)=>error instanceof Error?error.message:'存档操作失败，请重试'
function reopen(next:Mode|'import'|'home'){
 // No transfer credentials or save data are persisted in the browser.
 try{
   sessionStorage.setItem('nf-open-save','yes')
   sessionStorage.setItem('nf-save-view',next)
 }catch{}
 location.reload()
}
function landing(){
 try{
   const view=sessionStorage.getItem('nf-save-view')
   if(view==='import')return {page:'import' as const,notice:''}
   if(view&&Object.prototype.hasOwnProperty.call(success,view))return {page:'home' as const,notice:success[view as Mode]}
 }catch{}
 return {page:'home' as const,notice:''}
}

export function PlatformGate(){
 const [busy,wait]=useState(false)
 const [error,notify]=useState('')
 async function login(platform:Platform){
   wait(true);notify('')
   try{
     await call('save-login',{platform})
     reopen('home')
   }catch(e){notify(message(e));wait(false)}
 }
 return <div className="passportGate">
   <span>本机预览 · 四端模拟</span>
   <h2>江湖存档</h2>
   <p>选择一端进入，再去另一端导入存档。</p>
   <div>{keys.map(id=><button key={id} disabled={busy} onClick={()=>login(id)}>
     <b>{platforms[id]}</b><small>初始 {initial[id]} 位侠客</small>
   </button>)}</div>
   <small>同一位模拟玩家 · 不影响正式进度</small>
   {error&&<p role="alert">{error}</p>}
 </div>
}

function FileSummary({label,row}:{label:string;row:Summary}){
 return <section className="saveStamp">
   <div><b>{label}</b><span>{platformName(row.platform)} · Lv.{row.level}</span></div>
   <strong>{row.name}</strong> <small>{row.id}</small>
   <div>{row.heroes} 位侠客　{format(row.coins)} 积分　{row.items} 件物品</div>
   {row.active&&<small>出战 · {row.active}</small>}
 </section>
}

function MigrationCode({ticket,busy}:{ticket:Ticket;busy:boolean}){
 const [now,tick]=useState(Date.now)
 const [copy,setCopy]=useState('复制迁移码')
 const field=useRef<HTMLInputElement>(null)
 const left=Math.max(0,Math.ceil((ticket.expires-now)/1000))
 useEffect(()=>{
   const timer=setInterval(()=>tick(Date.now()),1000)
   return ()=>clearInterval(timer)
 },[])
 async function copyCode(){
   try{await navigator.clipboard.writeText(ticket.code);setCopy('已复制')}
   catch{field.current?.select();setCopy('已选中，请手动复制')}
 }
 return <div className="codeSlip">
  <small role="timer">{left?'仅可使用一次 · '+Math.floor(left/60)+' 分 '+String(left%60).padStart(2,'0')+' 秒后失效':'迁移码已过期，请重新生成'}</small>
  <input ref={field} readOnly value={ticket.code} onFocus={e=>e.target.select()} aria-label="本次迁移码"/>
  <button disabled={busy||!left} onClick={copyCode}>{copy}</button>
 </div>
}

function download(text:string,id:string,rev:number){
 const url=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}))
 const a=document.createElement('a')
 a.href=url;a.download=id+'-v'+rev+'.nfight'
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function Passport({account:a,save,rev,history,busy,wait,children}:{
 account:Identity;save:Save;rev:number;history:boolean;busy:boolean;wait:(value:boolean)=>void;children?:ReactNode
}){
 const [entry]=useState(landing)
 const [page,open]=useState<Page>(history?'history':entry.page)
 const [error,fail]=useState('')
 const [notice,notify]=useState(entry.notice)
 const [ticket,show]=useState<Ticket>()
 const [code,edit]=useState('')
 const [catalog,list]=useState<Catalog>()
 const [preview,compare]=useState<Inspection>()
 const [choice,choose]=useState<Mode>()
 const fileInput=useRef<HTMLInputElement>(null)
 const top=useRef<HTMLDivElement>(null)
 const request=<T,>(path:string,body={})=>call<T>('save-'+path,{account:a.id,rev,...body})
 const heroes=save.heroes.length+(save.vault?.length??0)
 const active=save.heroes[save.active]
 const linked=a.linked.includes('qq')
 const current={id:a.saveId??a.id,name:a.name,platform:a.platform||'',rev,level:save.level,heroes,lineup:save.heroes.length,
   active:active?displayName(active):'',coins:save.coins,items:Object.values(save.bag).reduce((n,x)=>n+x,0)}

 async function run(action:()=>Promise<void>){
   if(busy)return
   wait(true);fail('');notify('')
   try{await action()}
   catch(e){fail(message(e))}
   finally{wait(false)}
 }
 function go(target:Page){
   fail('');notify('');compare(undefined);choose(undefined)
   if(page!==target)list(undefined)
   open(target)
 }
 useEffect(()=>{try{sessionStorage.removeItem('nf-save-view')}catch{}},[])
 useEffect(()=>{
   if(page==='others'||page==='history')void run(async()=>list(await request<Catalog>('list')))
 },[page])
 useEffect(()=>{
   const parent=top.current?.parentElement
   if(parent)parent.scrollTop=0
 },[preview,page])
 function inspect(load:()=>Promise<{file:string}|{code:string}|{id:string}|{key:number}>){
   void run(async()=>{
     const result=await request<Inspection>('inspect',await load())
     choose(result.modes.length===1?result.modes[0]:undefined)
     compare(result)
   })
 }
 async function switchTo(platform:Platform){
   await request('login',{platform})
   reopen(page==='export'?'import':'home')
 }
 const switcher=a.portable&&<div className="changeWorld">
   <h3>切换模拟端</h3>
   <div>{keys.map(id=><button key={id} aria-pressed={a.platform===id} disabled={busy||id===a.platform} onClick={()=>run(()=>switchTo(id))}>{platforms[id]}</button>)}</div>
 </div>
 const confirm=preview&&choice&&<button className="primary" disabled={busy} onClick={()=>run(async()=>{
   await request('apply',{proof:preview.proof,mode:choice})
   reopen(choice)
 })}>{({use:'确认切换',keep:'确认分别保留',merge:'确认合并',restore:'确认恢复'})[choice]}</button>

 return <div className="passport" ref={top}>
 {notice&&<p role="status">{notice}</p>}
 {preview?<div className="compareFiles">
   <h3>{page==='history'?'核对历史备份':'核对两份存档'}</h3>
   <FileSummary label="当前" row={current}/>
   <FileSummary label={page==='history'?'备份':'来源'} row={preview.source}/>
   {preview.warning&&<p className="fileWarning">{preview.warning}</p>}
   {preview.modes.map(mode=><button className="saveOption" key={mode} disabled={busy}
     aria-pressed={choice===mode} aria-label={choices[mode][0]} onClick={()=>choose(mode)}>
     <b>{choices[mode][0]}</b><span>{choices[mode][1]}</span>
   </button>)}
   {choice==='merge'&&preview.merged&&<section className="mergeResult">
    <b>合并后 · Lv.{preview.merged.level}</b><span>{format(preview.merged.coins)} 积分　{format(preview.merged.items)} 件物品</span>
    <div>共 {preview.merged.heroes} 位侠客　·　出战 {preview.merged.lineup} 位　收藏 {preview.merged.heroes-preview.merged.lineup} 位</div>
   </section>}
   <div className="saveConfirm">
    <button className="link" disabled={busy} onClick={()=>go(page)}>取消</button>
    {confirm}
   </div>
 </div>:page==='home'?<>
   <div className="fileOverview">
     <span>江湖等级<b>Lv.{save.level}</b></span>
     <span>全部侠客<b>{heroes} 位</b></span>
     <span>积分<b>{format(save.coins)}</b></span>
   </div>
   <div className="saveDoors">
    <button onClick={()=>go('export')} disabled={busy}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M4 13v7h16v-7M12 15V3m-5 5 5-5 5 5"/></svg>导出存档</button>
    <button onClick={()=>go('import')} disabled={busy}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M4 13v7h16v-7M12 3v12m-5-5 5 5 5-5"/></svg>导入存档</button>
   </div>
   <button className="saveOther" onClick={()=>go('others')} disabled={busy}>其他存档 <span>{a.unified&&linked?'切换或合并':'查看与切换'}　›</span></button>
   <div className="saveSync"><small>存档版本 {rev} · 操作后自动保存</small>
    <button type="button" disabled={busy} onClick={()=>reopen('home')}>同步最新进度</button>
   </div>
   {a.unified&&<p className="saveHint">{a.parked?'此游客档已托管。验证原 QQ 即可返回主档。'
     :a.guest?'游客会话仅在本浏览器保留 7 天。请先设置账号或验证 QQ，备份文件不能用于登录。'
     :!linked?'用 QQ 验证后，可在「其他存档」核对群侠客并选择切换或合并。'
     :a.botActive?'当前与 QQ 群机器人共用进度。群内操作后，点击「同步最新进度」查看变化。'
     :'当前与群机器人分别保留进度。在「其他存档」可切换或合并。'}</p>}
   {children}
   {a.qqHistory&&<details className="originRecord"><summary>{a.unified?'江湖履历':'迁入记录'} · QQ 群</summary>
    <p>{a.qqHistory.fights} 战 {a.qqHistory.wins} 胜 · 历练 {a.qqHistory.stages} 关<br/>世界首领 · {a.qqHistory.boss}</p>
   </details>}
   {switcher}
   {a.portable&&<p>可用迁移码或 .nfight 文件带走进度。切换平台会打开该端上次使用的存档。</p>}
   {save.heroes.some(h=>h.qqFighter)&&<p>群侠客可参加 Web 排位和六位码约战。公开守擂时使用匿名江湖名和游戏头像。</p>}
 </>:page==='export'?<>
   <h3>导出存档</h3>
   {ticket?<MigrationCode key={ticket.code} ticket={ticket} busy={busy}/>:<p>迁移码有效期 10 分钟，仅用一次，请勿转发。</p>}
   <button className={ticket?'link':'primary'} disabled={busy} onClick={()=>run(async()=>show(await request<Ticket>('export',{kind:'code'})))}>
    {ticket?'重新生成迁移码':'生成迁移码'}
   </button>
   <button className="saveAction" disabled={busy} onClick={()=>run(async()=>{
     const {file}=await request<{file:string}>('export',{kind:'file'})
     download(file,current.id,rev)
     notify('已请求下载，请妥善保管签名文件。')
   })}>下载 .nfight 存档文件</button>
   {a.portable?<p>复制迁移码或下载文件后，切换到另一端导入。</p>:<>
    <p>迁移码与文件仅供本人同一江湖号使用。备份文件包含进度，请妥善保管。</p>
    <p className="saveHint">{linked?'用已关联的 QQ 私聊机器人，发送「/存档 导入 迁移码」。请勿在群里发送迁移码。':'与群机器人互通前，请先在「账号」验证本人 QQ。'}</p>
   </>}
   {switcher}
 </>:page==='import'?<>
   <form className="importField" onSubmit={e=>{e.preventDefault();inspect(async()=>({code:code.trim()}))}}>
    <label htmlFor="saveTicket">导入存档</label>
    <input id="saveTicket" value={code} placeholder="输入或粘贴迁移码" onChange={e=>edit(e.target.value)}
     autoComplete="off" spellCheck={false} maxLength={64} disabled={busy}/>
    <button className="primary" disabled={busy||!code.trim()}>核对迁移码</button>
   </form>
   <input type="file" hidden ref={fileInput} accept=".nfight" onChange={e=>{
    const file=e.target.files?.[0]
    e.target.value=''
    if(file)inspect(async()=>{
      if(!/\.nfight$/i.test(file.name)||!file.size||file.size>1024*1024)throw Error('请选择不超过 1 MiB 的 .nfight 存档文件')
      return {file:await file.text()}
    })
   }}/>
   <button className="saveAction" disabled={busy} onClick={()=>fileInput.current?.click()}>选择 .nfight 存档文件</button>
   {a.unified&&<p className="saveHint">{linked?'用同一 QQ 私聊机器人发送「/存档 导出」，在这里输入收到的迁移码。':'请先登录原江湖号。群侠客需用同一 QQ 在「账号」验证后导入。'}</p>}
   <p>导入前可核对侠客和资产，确认后才会更改存档。</p>
 </>:page==='history'?<>
   <button className="saveAction" disabled={busy} onClick={()=>run(async()=>{
     await request('backup')
     list(await request<Catalog>('list'))
     notify('当前存档已备份')
   })}>立即备份</button>
   <p>恢复仅调整阵容与称号，积分和道具以最新记录为准。</p>
   {catalog?.history.map(row=><button className="fileRecord" key={row.key} onClick={()=>inspect(async()=>({key:row.key}))} disabled={busy}>
    <b>{row.reason} · 版本 {row.rev}</b><small>{new Date(row.at).toLocaleString('zh-CN')}　{row.heroes} 位侠客</small>
   </button>)}
   {catalog&&!catalog.history.length&&<p>暂无历史备份</p>}
 </>:<>
   <h3>其他存档</h3>
   {catalog?.others.map(row=><button className="fileRecord" key={row.id} disabled={busy} onClick={()=>inspect(async()=>({id:row.id}))}>
     <b>{row.name} · {platformName(row.platform)}</b>
     <small>Lv.{row.level}　{row.heroes} 位侠客　{format(row.coins)} 积分</small>
     {a.unified&&<small>{row.id}{row.active?'　出战 · '+row.active:''}</small>}
   </button>)}
   {catalog&&!catalog.others.length&&<p>{a.unified&&!linked?'暂无其他存档。可在「账号」验证 QQ 后查看原有群侠客。':a.unified&&a.botActive?'当前已与群机器人共用进度，暂无其他独立存档。':'暂无其他存档。导入时选择「分别保留」，可在这里找到它。'}</p>}
 </>}
 {error&&<><p role="alert">{error}</p><button className="link" onClick={()=>location.reload()}>刷新存档</button></>}
 {!preview&&page!=='home'&&!history&&<button className="link" disabled={busy} onClick={()=>go('home')}>返回存档</button>}
 </div>
}
