import {useState,useEffect,type ReactNode} from 'react'
import {call,type Identity,type World} from './client'
import {Portrait} from '../toy/CardView'
import {displayName,fighter,rankedOpponent} from '../toy/game'
import type {Save} from '../toy/progress'
import type {ArenaClient} from '../toy/arenaClient'
import {LoginView} from '../src/auth/LoginView'
import {api} from '../src/api'

function Credentials({account,onAuthenticated}:{account?:Identity;onAuthenticated?:()=>Promise<boolean>}){
 const [register,mode]=useState<boolean|undefined>(account ? true : undefined)
 const [busy,wait]=useState(false)
 const [error,notify]=useState('')
 const [qq,show]=useState(false)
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
  catch(e){notify(e instanceof Error?e.message:'请求失败');wait(false)}
 }
 async function qqLogin(){
  try{
    const info=await api<{session:{displayName:string}}>('/api/session/bootstrap')
    if(account&&!window.confirm('将 QQ 角色「'+info.session.displayName+'」的登录身份关联到 '+account.id+'？两个存档将分别保留。'))return
    await authenticate('qq',{confirm:account?.id})
  }
  catch{show(true)}
 }
 return <div className="credentials">
 {!account&&!qq&&<>
 <button className="primary tryNow" disabled={busy} onClick={()=>authenticate('guest')}>游客试玩</button>
 <p className="tryHint">免注册 · 开包选侠客，取名就能打擂</p>
 <div className="authTabs">{['登录','注册'].map((t,i)=><button key={t} aria-pressed={register===!!i} aria-expanded={register===!!i} disabled={busy} onClick={()=>{mode(register===!!i?undefined:!!i);notify('')}}>{t}</button>)}</div></>}
 {qq?<><LoginView onAuthenticated={qqLogin} world/><button className="link" onClick={()=>show(false)}>返回</button></>:
 <>
 {register!==undefined&&!account?.password&&<form onSubmit={e=>{
   e.preventDefault();const form=new FormData(e.currentTarget)
   void authenticate(register?'register':'login',{...Object.fromEntries(form),account:account?.id})
 }}>
  <label>江湖名<input name="name" autoComplete="username" required minLength={2} maxLength={18} placeholder="输入江湖名"/></label>
  <label>密码<input name="password" type="password" autoComplete={register?'new-password':'current-password'} required minLength={8} maxLength={100} placeholder="至少 8 位"/></label>
  <button className="primary" disabled={busy}>{account?'保留进度并设置账号':register?'注册并进入江湖':'进入江湖'}</button>
 </form>}
 <div className="authLinks">
 {!account?.linked.includes('qq')&&<button disabled={busy} onClick={qqLogin}>{account?'绑定已验证的 QQ':'QQ 群登录'}</button>}
 </div>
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
   <Credentials onAuthenticated={enter}/>
   <div className="oldLink"><a href="/qq/">QQ 旧侠客与世界首领　›</a></div>
   <small>游客进度保留 7 天，请及时设置账号。<br/>本站以匿名标识统计来源和试玩进度。</small>
  </section>
 </div>
}
export function Account({account:a}:{account:Identity}){
 const [ticket,show]=useState('')
 const [warn,ask]=useState(false)
 const [error,notify]=useState('')
 async function logout(){
   if(a.guest&&!warn){ask(true);return}
   try{
     await call('logout',{account:a.id})
     await api('/api/auth/logout',{method:'POST'}).catch(()=>{})
     location.reload()
   }catch(e){notify(e instanceof Error?e.message:'退出失败，请重试')}
 }
 return <section className="accountSheet">
 <strong>{a.name}</strong><code>{a.id}</code>
 <p>{a.guest?'游客仅凭当前浏览器的 7 天会话访问。退出前请设置账号，避免丢失进度。':'开包、养成与排位进度随江湖号保存。'}</p>
 <Credentials account={a}/>
 <div className="bindings">
 {['qq','bilibili','hupu'].map((p,i)=><div key={p}><span>{['QQ 群','哔哩哔哩 Toy','虎扑'][i]}</span>
 {a.linked.includes(p)?'已绑定':a.enabled.includes(p)&&!a.guest?<button onClick={async()=>{try{show((await call<{key:string}>('pair',{provider:p,account:a.id})).key)}catch{show('暂时无法绑定')}}}>生成绑定码</button>:i===0?'未绑定':'可互发战书'}</div>)}
 {ticket&&<code>{ticket}</code>}
 </div>
 <a href="/qq/">进入 QQ 旧档与世界首领　›</a>
 <p>旧档独立保留，积分和道具不合并。跨端可用战书长码和 NF3 战报，六位码仅用于 Web 擂台。</p>
 {error&&<p role="alert">{error}</p>}
 <button className="link" onClick={logout}>{warn?'确认退出并放弃游客访问':'退出登录'}</button>
 </section>
}
export function Wings({account,save,arena,playing,accountOpen,jump,select}:{playing:boolean;account:Identity;save:Save;arena:ArenaClient;accountOpen:()=>void;jump:(tab:ArenaClient['tab'])=>void;select:(i:number)=>void}){
 const l=arena.lobby
 return <>
 <aside className="wing west">
  <button className="person" onClick={accountOpen}><i className="seal">{Array.from(account.name)[0]}</i><span>{account.name}<code>{account.id}</code></span>›</button>
  <h3>出战阵容 <small>{save.heroes.length} / 5</small></h3>
  {save.heroes.map((h,i)=><button key={h.heroId} className="fighterRow" onClick={()=>select(i)} aria-pressed={save.active===i}>
    <Portrait card={h}/><span>{displayName(h)}<small>{fighter(h).martialArt.name}</small></span><b>{save.active===i?'战':fighter(h).stars+'★'}</b>
  </button>)}
  {!save.heroes.length&&<div className="vacant"><div>侠</div>开启侠客包，选定第一位侠客</div>}
  <a href="/qq/?view=boss" className="bossDoor">世界首领 <small>QQ 群旧档　›</small></a>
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
