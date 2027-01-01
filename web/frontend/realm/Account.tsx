import {useState,useEffect,type ReactNode} from 'react'
import {call,RemoteError,type Archive,type Identity,type QQPreview,type World} from './client'
import {Portrait} from '../toy/CardView'
import {displayName,fighter,rankedOpponent,type Hero} from '../toy/game'
import {hasNamesake,slots,type Save} from '../toy/progress'
import type {ArenaClient} from '../toy/arenaClient'
import {LoginView} from '../src/auth/LoginView'
import {api} from '../src/api'
import {Passport,PlatformGate,platformName} from './Passport'
import './account.css'

function Balance({count,coins}:{count:number;coins:number}){
 return <span className="fileBalance"><b>{count}</b> 位侠客　<b>{coins.toLocaleString('zh-CN')}</b> 积分</span>
}

function Credentials({account,onAuthenticated}:{account?:Identity;onAuthenticated?:()=>Promise<boolean>}){
 const [register,mode]=useState<boolean>()
 const [busy,wait]=useState(false)
 const [error,notify]=useState('')
 const [qq,show]=useState(false)
 const [preview,compare]=useState<QQPreview>()
 async function authenticate(action:string,body:unknown={}){
  if(busy)return
  wait(true);notify('')
  try{
    await call(action,body)
    if(onAuthenticated){
      try{
       if(!await onAuthenticated()){
        notify('无法保留登录状态，请允许本站使用 Cookie 后重试。')
        wait(false)
       }
       return
      }
      catch{}
    }
    location.reload()
  }
  catch(e){if(action==='qq')compare(undefined);notify(e instanceof Error?e.message:'请求失败');wait(false)}
 }
 async function qqLogin(){
  if(busy)return
  wait(true);notify('')
  try{
    const target=await call<QQPreview>('qq-preview',{confirm:account?.id})
    compare(target);show(false)
  }
  catch(e){
    if(e instanceof RemoteError&&e.status===401&&!qq)show(true)
    else notify(e instanceof Error?e.message:'无法读取存档，请重试')
  }finally{wait(false)}
 }
 if(preview)return <div className="credentials saveCompare">
  <h3>{preview.linked?'找到了你的江湖存档':'确认关联 QQ'}</h3>
  <div className="fileStrip destination"><small>江湖存档</small><strong>{preview.name}</strong>
    <Balance count={preview.heroes} coins={preview.coins}/>
    {preview.webCoins!==undefined&&<span className="fileBalance">原 Web 积分（{preview.webCoins}）与背包单独保留</span>}</div>
  {account&&<div className="fileStrip"><small>{account.guest?'当前游客':'当前账号'}</small><strong>{account.name}</strong>
    <Balance count={preview.guestHeroes} coins={preview.guestCoins}/></div>}
  <p>{preview.switching&&account ? account.guest
   ?'确认后，上方 QQ 账号可访问此游客档。在「江湖存档」里可切回，或将侠客收入收藏仓库。'
   :'切换后当前账号仍可独立登录，进度不会合并。'
   :preview.linked?'换设备时，用同一 QQ 即可找回这份存档。':'确认后，此 QQ 将关联'+(account?'当前':'新的')+'江湖号。'+(account?.unified?'已有 Web 进度可在「其他存档」查看。':'')}</p>
  <button className="primary" disabled={busy} onClick={()=>authenticate('qq',{confirm:account?.id,proof:preview.proof})}>{preview.linked?'进入江湖存档':'确认关联并进入'}</button>
  <button className="link" disabled={busy} onClick={()=>compare(undefined)}>{account?.guest?'继续游客体验':'返回'}</button>
 </div>
 return <div className="credentials">
 {!account&&!qq&&<>
 <button className="primary tryNow" disabled={busy} onClick={()=>authenticate('guest')}>游客试玩</button>
 <p className="tryHint">免注册 · 开包选侠客，取名就能打擂</p>
 <button className="qqRecover" disabled={busy} onClick={qqLogin}>QQ 群登录</button>
 <div className="authTabs">{['登录','注册'].map((t,i)=><button key={t} aria-pressed={register===!!i} aria-expanded={register===!!i} disabled={busy} onClick={()=>{mode(register===!!i?undefined:!!i);notify('')}}>{t}</button>)}</div></>}
 {qq?<><LoginView onAuthenticated={qqLogin} world/><button className="link" disabled={busy} onClick={()=>{show(false);notify('')}}>返回</button></>:
 <>
 {account&&(!account.linked.includes('qq')||account.preview&&!account.qqHistory)&&<button className="qqRecover" disabled={busy} onClick={qqLogin}>{account.guest?'用 QQ 找回存档':account.linked.includes('qq')?'接入群侠客':'验证 QQ 并查看存档'}</button>}
 {account&&!account.password&&!account.parked&&<button className="link" aria-expanded={!!register} disabled={busy} onClick={()=>{mode(register?undefined:true);notify('')}}>{register?'收起账号设置':account.guest?'为游客档设置江湖名和密码':'设置江湖名和密码'}</button>}
 {register!==undefined&&!account?.password&&<form onSubmit={e=>{
   e.preventDefault();const form=new FormData(e.currentTarget)
   void authenticate(register?'register':'login',{...Object.fromEntries(form),account:account?.id})
 }}>
  <label>江湖名<input name="name" autoComplete="username" required minLength={2} maxLength={18} placeholder="输入江湖名"/></label>
  <label>密码<input name="password" type="password" autoComplete={register?'new-password':'current-password'} required minLength={8} maxLength={100} placeholder="至少 8 位"/></label>
  <button className="primary" disabled={busy}>{account?'保留进度并设置账号':register?'注册并进入江湖':'进入江湖'}</button>
 </form>}
 </>}
 {error&&<p role="alert">{error}</p>}
 </div>
}

export function Gate({render}:{render:(world:World)=>ReactNode}){
 const [world,set]=useState<World>()
 const [error,fail]=useState(false)
 useEffect(()=>{call<World>('session').then(set).catch(()=>fail(true))},[])
 const enter=async()=>{
  const next=await call<World>('session')
  if(!next.account)return false
  set(next)
  return true
 }
 if(error)return <div className="inkWait startup"><button onClick={()=>location.reload()}>连接失败 · 重新连接</button></div>
 if(!world)return <div className="inkWait startup">正在展开江湖绘卷</div>
 if(world.account)return render(world)
 return <div className="entry">
  <section className="frontispiece">
    <div className="mast"><span className="brandMark" aria-hidden="true" />NAME FIGHT</div>
    <h1>名战江湖</h1>
    <p>以名入武林，凭一纸战书论高下</p>
    <div className="triptych" aria-hidden><i/><i/><i/></div>
  </section>
  <section className="ledger">
   {world.portable?<PlatformGate/>:<>
   {world.preview&&<><div className="trialSeal">本机预览 · QQ 验证使用模拟账号</div>
    <p className="trialTip">先试玩 1 位侠客的游客档，再从「账号」用 QQ 找回 5 位群侠客。</p></>}
   <Credentials onAuthenticated={enter}/>
   {!world.preview&&<div className="oldLink"><a href="/qq/">QQ 群侠客与世界首领　›</a></div>}
   <small>游客进度保留 7 天，请及时设置账号。<br/>本站以匿名标识统计来源和试玩进度。</small>
   </>}
  </section>
 </div>
}
function FighterLine({hero}:{hero:Hero}){
 const unit=fighter(hero)
 return <div className="fileFighter"><Portrait card={hero}/><span>{displayName(hero)}
   <small>{unit.martialArt.name} · {unit.stars} 星</small></span></div>
}
type Transfer={action:'restore'|'collect';source:Archive}|{action:'swap';hero:Hero}

export function Account({account:a,save,rev}:{account:Identity;save:Save;rev:number}){
 const [ticket,show]=useState('')
 const [warn,ask]=useState(false)
 const [error,notify]=useState('')
 const [busy,wait]=useState(false)
 const [page,open]=useState('存档')
 const [transfer,choose]=useState<Transfer>()
 const [slot,pick]=useState(-1)
 const vault=save.vault||[]
 const history=a.qqHistory
 const full=save.heroes.length>=slots
 const namesake=transfer?.action==='swap'&&hasNamesake(save.heroes,transfer.hero)
 const replace=full||namesake
 const tabs=a.unified?['存档','收藏仓库','历史备份','账号设置']:['存档','收藏仓库',a.portable?'历史备份':'账号设置']
 const ownerLabel=a.portable?platformName(a.platform)+' · 模拟':a.parked?'已托管':a.guest?'游客':a.botActive?'与 Bot 同步':a.linked.includes('qq')?'QQ 已关联':'江湖号'
 function change(page:string,transfer?:Transfer){
   open(page);choose(transfer);pick(-1);notify('');ask(false);show('')
 }
 async function confirmTransfer(){
   if(busy||!transfer)return
   wait(true);notify('')
   try{
     const target=transfer.action==='swap'?{heroId:transfer.hero.heroId,slot:replace?slot:save.heroes.length}:{source:transfer.source.id,sourceRev:transfer.source.rev}
     await call(transfer.action,{account:a.id,rev,...target})
     location.reload()
   }catch(e){notify(e instanceof Error?e.message:'操作失败，请刷新后重试');wait(false)}
 }
 async function logout(){
   if(a.guest&&!a.parked&&!warn){ask(true);return}
   wait(true)
   try{
     await call('logout',{account:a.id})
     if(!a.preview)await api('/api/auth/logout',{method:'POST'}).catch(()=>{})
     location.reload()
   }catch(e){notify(e instanceof Error?e.message:'退出失败，请重试');wait(false)}
 }
 const archives=a.archives?.map(source=><section className="fileArchive" key={source.id}>
   <h3>保留的游客档 <small>Lv.{source.level}</small></h3>
   <strong>{source.name}</strong>
   <Balance count={source.heroes.length} coins={source.coins}/>
   {source.heroes.map(hero=><FighterLine key={hero.heroId} hero={hero}/>)}
   {!source.heroes.length&&<p>此档暂无侠客，剩余进度已保留。</p>}
   <div className="archiveActions">
     <button onClick={()=>change(page,{action:'restore',source})}>切回游客档</button>
     {source.heroes.length>0&&<button onClick={()=>change(page,{action:'collect',source})}>收入收藏</button>}
   </div>
 </section>)
 return <section className={'accountSheet'+(a.unified?' unifiedSheet':'')}>
 {a.preview&&!a.portable&&<div className="trialSeal">本机预览 · 模拟数据 <a href="/group" target="_blank" rel="noopener">查看模拟群聊 ›</a></div>}
 <div className="fileOwner"><i className="seal">{Array.from(a.name)[0]}</i>
   <div><strong>{a.name}</strong><code>{a.unified?'存档 ':''}{a.saveId??a.id}</code></div>
   <small>{ownerLabel}</small>
 </div>
 <div className="fileTabs">{tabs.map(label=><button key={label} aria-label={label} aria-pressed={label===page} disabled={busy} onClick={()=>change(label)}>{a.unified?label.slice(0,2):label}{label==='收藏仓库'&&vault.length>0&&<b>{vault.length}</b>}</button>)}</div>
 <div key={transfer?.action||page} className="fileBody">
 {transfer ? <div className="fileTransfer">
   {transfer.action==='swap'?<>
     <h3>{replace?'调换出战侠客':'加入出战阵容'}</h3>
     <FighterLine hero={transfer.hero}/>
     {transfer.hero.qqFighter&&<p>群侠客可参加 Web 排位，摆擂后可用六位码约战。</p>}
     {replace&&<><p>{namesake?'同名侠客不能同时出战，请调换阵容中的同名侠客。':'请选择一位侠客换回收藏仓库。'}两位侠客的培养进度都会保留。</p>
       <div className="swapGrid">{save.heroes.map((hero,i)=><button key={hero.heroId} aria-pressed={slot===i} disabled={busy||hasNamesake(save.heroes,transfer.hero,i)} onClick={()=>pick(i)}>
        <Portrait card={hero}/><span>{displayName(hero)}</span>
       </button>)}</div></>}
     <button className="primary" disabled={busy||replace&&slot<0} onClick={confirmTransfer}>{replace?'确认调换':'确认加入阵容'}</button>
   </>:<>
     <h3>{transfer.action==='collect'?'将侠客收入收藏仓库？':'切回游客档？'}</h3>
     <strong>{transfer.source.name}</strong>
     <Balance count={transfer.source.heroes.length} coins={transfer.source.coins}/>
     {transfer.source.heroes.map(hero=><FighterLine key={hero.heroId} hero={hero}/>)}
     <p>{transfer.action==='collect'?'以上侠客会移出游客档，保留原有培养进度。积分、道具和其他进度留在游客档。':'当前进度保留在江湖号内。返回主档时，请再次验证 QQ。'}</p>
     <button className="primary" disabled={busy} onClick={confirmTransfer}>{transfer.action==='collect'?'确认收入收藏':'确认切回游客档'}</button>
   </>}
   <button className="link" disabled={busy} onClick={()=>change(page)}>取消</button>
 </div>:(a.unified||a.portable)&&(page==='存档'||page==='历史备份')?<Passport account={a} save={save} rev={rev} history={page==='历史备份'} busy={busy} wait={wait}>
   {a.unified&&<>
    {!a.linked.includes('qq')&&<Credentials account={a}/>}
    {archives}
    <a className="worldRecord" href="/qq/">群侠客与世界首领　›</a>
   </>}
 </Passport>:page==='存档'?<>
 <div className="fileOverview">
   <span>江湖等级<b>Lv.{save.level}</b></span><span>出战侠客<b>{save.heroes.length} / {slots}</b></span><span>积分<b>{save.coins.toLocaleString('zh-CN')}</b></span>
 </div>
 {a.guest&&<p>{a.parked?'这份游客进度已由江湖主档保管，可随时验证原 QQ 返回主档。':'换设备后，用之前验证过的 QQ 找回进度。游客只能通过本浏览器的 7 天会话访问。'}</p>}
 {history&&<p>群侠客可参加 Web 排位，摆擂后可用六位码约战。</p>}
 {(!a.linked.includes('qq')||a.preview&&!history)&&<Credentials account={a}/>}
 {archives}
 {history&&<section className="fileHistory"><h3>QQ 群江湖履历 <small>迁入时</small></h3>
  <dl><dt>战绩</dt><dd>{history.fights} 战 {history.wins} 胜</dd>
  <dt>历练</dt><dd>通关 {history.stages} 关</dd>
  <dt>世界首领</dt><dd>{history.boss||'暂无记录'}</dd>
  <dt>背包</dt><dd>{history.items} 件</dd>
  <dt>群积分</dt><dd>{history.points.toLocaleString('zh-CN')}</dd></dl>
  {history.webCoins!==undefined&&<p>Web 原有 {history.webCoins} 积分、{history.webItems??0} 件物品单独封存，未叠加。</p>}
 </section>}
 {!a.preview&&<a href="/qq/">进入 QQ 群侠客与世界首领　›</a>}
 </>:page==='收藏仓库'?<>
   <p>出战阵容最多 {slots} 位，调换侠客时保留培养进度。</p>
   {vault.map(hero=><div key={hero.heroId} className="fileReserve"><FighterLine hero={hero}/>
     <button onClick={()=>change(page,{action:'swap',hero})}>{full||hasNamesake(save.heroes,hero)?'调换':'加入阵容'}</button></div>)}
   {!vault.length&&<div className="emptyReserve"><i>藏</i>仓库暂无侠客
    {a.archives?.some(s=>s.heroes.length>0)&&<button className="link" onClick={()=>change('存档')}>查看保留的游客档 ›</button>}</div>}
 </>:<>
 {a.unified&&<p className="profileNo">江湖号 <code>{a.id}</code></p>}
 <Credentials account={a}/>
 <div className="bindings">
 {['qq','bilibili','hupu'].map((p,i)=><div key={p}><span>{['QQ 群','哔哩哔哩 Toy','虎扑'][i]}</span>
 {a.linked.includes(p)?'已绑定':a.enabled.includes(p)&&!a.guest?<button onClick={async()=>{try{show((await call<{key:string}>('pair',{provider:p,account:a.id})).key)}catch{show('暂时无法绑定')}}}>生成绑定码</button>:i===0?'未绑定':'可互发战书'}</div>)}
 {ticket&&<code>{ticket}</code>}
 </div>
 <p>新版侠客可用战书长码和 NF3 战报跨端切磋，六位码仅用于 Web 擂台。</p>
 {warn&&<p role="alert">退出后可能无法找回游客进度，请先设置账号。</p>}
 <button className="link" disabled={busy} onClick={logout}>{warn?'确认退出并放弃游客访问':'退出登录'}</button>
 </>}
 {error&&<><p role="alert">{error}</p><button className="link" onClick={()=>location.reload()}>刷新存档</button></>}
 </div>
 </section>
}
export function Wings({account,save,arena,playing,accountOpen,jump,select}:{playing:boolean;account:Identity;save:Save;arena:ArenaClient;accountOpen:()=>void;jump:(tab:ArenaClient['tab'])=>void;select:(i:number)=>void}){
 const l=arena.lobby
 return <>
 {account.portable&&!playing?<button className="trialGuide" onClick={accountOpen}>
   <b>{platformName(account.platform)} · 模拟</b>江湖存档　导入 / 导出　›
 </button>:account.preview&&!playing&&<button className="trialGuide" onClick={accountOpen}>
  <b>本机预览</b>{account.guest?'打开账号，用 QQ 找回存档':account.archives?.some(a=>a.heroes.length)?'查看已保留的游客侠客':save.vault?.length?'打开账号，调换收藏侠客':'打开账号，查看模拟群聊'} ›
 </button>}
 <aside className="wing west">
  <button className="person" onClick={accountOpen}><i className="seal">{Array.from(account.name)[0]}</i><span>{account.name}<code>{account.saveId??account.id}</code></span>›</button>
  <h3>出战阵容 <small>{save.heroes.length} / 5</small></h3>
  {save.heroes.map((h,i)=><button key={h.heroId} className="fighterRow" onClick={()=>select(i)} aria-pressed={save.active===i}>
    <Portrait card={h}/><span>{displayName(h)}<small>{fighter(h).martialArt.name}</small></span><b>{save.active===i?'战':fighter(h).stars+'★'}</b>
  </button>)}
  {!save.heroes.length&&<div className="vacant"><div>侠</div>开启侠客包，选定第一位侠客</div>}
  {account.portable?<button className="bossDoor portableDoor" onClick={accountOpen}>江湖存档 <small>切换平台　›</small></button>:account.preview?<a className="bossDoor" href="/group" target="_blank" rel="noopener">模拟群聊 <small>本机预览　›</small></a>:<a href="/qq/?view=boss" className="bossDoor">世界首领 <small>QQ 群　›</small></a>}
 </aside>
 <aside className="wing east">
  {playing ? <><h3>天下论剑</h3><p>比武进行中，结束后揭晓战绩。</p></> : <>
  <h3>天下论剑 <small>{l?'赛季余 '+l.daysLeft+' 天':'连接中'}</small></h3>
  <button className="score" onClick={()=>jump('排位')}><strong>{l?.rating??'—'}</strong> 排位分 <span>去打擂　›</span></button>
  <div className="standing"><span>胜场 {l?.wins??0}</span><span>今日可战 {l?.remaining??'—'} 场</span></div>
  <button className="ticket" onClick={()=>jump('战书')}>{l?.stand?'擂台码　'+l.stand.ticket:'接战书'}　›</button>
  <h3>恩怨录 <button onClick={()=>jump('恩怨录')}>全部 ›</button></h3>
  {!l?.recent.length&&<p>首次排位确认后，离线也能应战。战报会留在这里。</p>}
  {l?.recent.slice(0,4).map(r=><button className="bout" key={r.id} onClick={()=>jump('恩怨录')}><b>{!r.victor?'平':r.victor===r.side?'胜':'负'}</b>{displayName(rankedOpponent(r.side==='a'?r.b:r.a)!)}<small>{r.ranked?'排位':'约战'}</small></button>)}
  <button className="leader" onClick={()=>jump('英雄榜')}>查看英雄榜　›</button></>}
 </aside>
 </>
}
