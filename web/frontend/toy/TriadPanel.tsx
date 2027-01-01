import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { code, displayName, fighter, newId, type Hero } from './game'
import { Portrait } from './CardView'
import type { Report } from './Battle'
import { runTriad, triadCards, triadHonors, type TriadAction, type TriadGuard, type TriadLobby, type TriadRecord } from './triad'
import './triad.css'

const Battle=lazy(()=>import('./Battle'))
type Props={heroes:Hero[]; active:number; transport:(action:TriadAction)=>Promise<TriadLobby>; friendly?:boolean}
const roles=['先锋','中坚','压阵']
const label=(g:TriadGuard)=>g.name||displayName(triadCards(g.cards)[0])+'队'
const change=(value:number)=>(value>0?'+':'')+Number(value.toFixed(2))

export function TriadSwitch({children,...props}:Props & {children:ReactNode}){
  const [team,setTeam]=useState(false)
  const [report,setReport]=useState<Report>()
  const box=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const main=box.current?.closest('main')
    if(main)main.scrollTop=0
  },[report,team])
  return <div ref={box} className="triadSwitch">
    {!report && <div className="triadModes" role="group" aria-label="论剑模式">
      <button aria-pressed={!team} onClick={()=>setTeam(false)}>单人论剑 <small>1V1</small></button>
      <button aria-pressed={team} onClick={()=>setTeam(true)}>三侠论剑 <small>3V3</small></button>
    </div>}
    {team?<div hidden={!!report} className="triadWrap"><Triad {...props} play={setReport}/></div>:children}
    {report&&<Suspense fallback={<p>展开三侠战报…</p>}>
      <Battle report={report} back={()=>setReport(undefined)} share={()=>{}} challenge={()=>{}}/>
    </Suspense>}
  </div>
}

function Triad({heroes,active,transport,friendly,play}:Props & {play:(r:Report)=>void}){
  const [lobby,setLobby]=useState<TriadLobby>()
  const [order,setOrder]=useState(()=>[active,...heroes.map((_,i)=>i).filter(i=>i!==active)].slice(0,3))
  const [editing,setEditing]=useState(false)
  const [tab,setTab]=useState('约战')
  const [ticket,setTicket]=useState('')
  const lookupVersion=useRef(0)
  const [target,setTarget]=useState<TriadGuard>()
  const prompt=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(target)prompt.current?.scrollIntoView({block:'nearest'})},[target])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const lock=useRef(false)
  const initialized=useRef(false)
  const retry=useRef<{key:string;id:string}>()
  const selected=order.map(i=>heroes[i]).filter(Boolean)
  const cards=selected.map(code)
  const ready=cards.length===3 && new Set(cards).size===3
  const guarding=!!lobby?.me.cards.length
  const same=guarding && JSON.stringify(cards)===JSON.stringify(lobby?.me.cards)
  const records=lobby?.history??[]
  const list=tab==='三侠榜'?lobby?.board:lobby?.rivals

  function watch(r:TriadRecord){
    try{
      const game=runTriad(r.a,r.b,r.seed)
      if(game.victor!==r.victor)throw Error('战报规则已变，请重新约战')
      // Decode the saved combat state first. Only restore private display details on this side.
      game.teams[r.side].forEach((unit,i)=>{
        const own=heroes.find(h=>code(h)===r[r.side][i])
        if(!own)return
        unit.card=own;unit.name=displayName(own)
        game.rounds.forEach((round,n)=>{
          if(game.starts[n][r.side]!==i)return
          const f=r.side==='a'?round.attacker:round.defender
          f.card=own;f.name=unit.name
        })
      })
      play({title:'三侠论剑 · '+(r.side==='a'?'我方出战':'我方守擂'),music:'rank',rounds:game.rounds,side:r.side,triad:game,
        text:friendly?'好友切磋 · 不计排位分':'三侠论剑分 '+change(r.delta)+' · 共 '+game.rounds.length+' 场'})
    }catch(e){setError(e instanceof Error?e.message:'战报暂不可用')}
  }

  async function send(op:TriadAction['op'],key?:string){
    if(lock.current)return
    const version=lookupVersion.current
    lock.current=true;setBusy(true);setError('');setNotice('')
    try{
      const action:TriadAction={op,ticket:key}
      if(op==='fight'||op==='stand'){
        if(!ready)throw Error('请先选齐三名不同的侠客')
        action.cards=cards
        action.heroIds=selected.map(h=>h.heroId??'')
      }
      if(op==='fight'){
        if(!target||key!==target.ticket)throw Error('请重新确认对手')
        if(!friendly)action.targetCards=target.cards
        const fingerprint=JSON.stringify(action)
        if(retry.current?.key!==fingerprint)retry.current={key:fingerprint,id:newId()}
        action.request=retry.current.id
      }
      const next=await transport(action)
      if(op==='lookup'&&version!==lookupVersion.current)return
      if(op==='fight')retry.current=undefined
      setLobby(next)
      if(!initialized.current){
        const positions=next.me.cards.map(c=>heroes.findIndex(h=>code(h)===c))
        if(positions.length===3&&positions.every(i=>i>=0))setOrder(positions)
        initialized.current=true
      }
      if(op==='lookup'&&!next.found)throw Error('未找到这支队伍，请核对战书')
      setTarget(next.found)
      if(op==='stand')setNotice(friendly?'战书已备好，长按下方战书复制给好友。':'阵容已保存，可将队码发给好友。')
      if(op==='withdraw')setNotice('已收擂，保留三侠积分与战绩。')
      if(op==='fight'&&next.result)watch(next.result)
    }catch(e){
      if(op==='lookup'&&version!==lookupVersion.current)return
      if(op==='fight'&&e instanceof Error&&'status' in e&&e.status===409)setTarget(undefined)
      setError(e instanceof TypeError?'暂未连上三侠擂台，请重试':e instanceof Error?e.message:'暂未连上三侠擂台，请重试')
    }
    finally{lock.current=false;setBusy(false)}
  }
  useEffect(()=>{void send('lobby')},[])
  const options=friendly?['约战','战报','称号']:['约战','三侠榜','战报','称号']
  return <section className="triad" aria-busy={busy}>
    <div className="triadBanner">
      <div><h1>三侠论剑</h1><small>{friendly?'好友战书 · 三阵连战':lobby?'今日可战 '+lobby.remaining+'/10 · 同一队限 3 场':'真人擂台 · 三阵连战'}</small></div>
      {!friendly&&lobby?<div><strong>{Math.round(lobby.me.rating).toLocaleString()}</strong><small>三侠分 · {lobby.me.wins} 胜 / {lobby.me.games} 战</small></div>:<b>以武会友</b>}
    </div>
    <div className="triadLine"><b>我的阵容</b>
      <button disabled={busy} onClick={()=>{setEditing(!editing);setTarget(undefined)}}>{editing?'完成编队':'调整顺序 ›'}</button>
    </div>
    <div className="triadParty">{roles.map((role,i)=>{
      const hero=selected[i]
      return <button key={role} disabled={busy} onClick={()=>{
        if(editing&&hero)setOrder(order.filter((_,j)=>j!==i))
        setEditing(true);setTarget(undefined)
      }}>
        <i>{role}</i>
        {hero?<><Portrait card={hero}/><b>{displayName(hero)}</b><small>{fighter(hero).martialArt.name}</small></>:<span>＋ 选侠</span>}
      </button>
    })}</div>
    {editing&&<div className="triadEdit">
      <p>按点选顺序上阵，再点一次移出。历练队伍不变。</p>
      {heroes.map((hero,i)=><button key={i} disabled={busy||(!order.includes(i)&&order.length===3)}
        aria-pressed={order.includes(i)} onClick={()=>setOrder(order.includes(i)?order.filter(x=>x!==i):[...order,i])}>
        {order.includes(i)?roles[order.indexOf(i)]+' · ':''}{displayName(hero)}</button>)}
      <button onClick={()=>setOrder([])} disabled={busy}>重新排阵</button>
    </div>}
    {!ready&&<p role="status">{heroes.length<3?'还差 '+(3-heroes.length)+' 位侠客，去开包招募后即可参战。':'选齐三名不同的侠客后即可出战。'}</p>}
    <div className="arenaTabs">{options.map(name=><button key={name} aria-pressed={tab===name} onClick={()=>{
      lookupVersion.current++;setTab(name);setTarget(undefined);setNotice('');setError('')
    }}>{name}</button>)}</div>
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {busy&&!lobby&&<p>正在展开战书…</p>}
    {!busy&&!lobby&&<button className="triadLink" onClick={()=>send('lobby')}>重新连接</button>}
    {tab==='约战'&&<>
      <div className="triadLine"><b>{friendly?'好友约战':same?'已守擂':'我的守擂'}</b>
        {guarding&&!friendly&&<span>队码 <strong>{lobby!.me.ticket}</strong></span>}
        {!friendly&&guarding&&<button disabled={busy} onClick={()=>send('withdraw')}>收擂</button>}
        {(friendly||!same)&&<button disabled={!ready||busy||!lobby} onClick={()=>send('stand')}>
          {friendly?'生成战书':guarding?'更新守擂':'摆下擂台'}</button>}
      </div>
      {guarding&&friendly&&<textarea aria-label="我的三侠战书" readOnly value={lobby!.me.ticket} onFocus={e=>e.target.select()}/>}
      <form className="triadLookup" onSubmit={e=>{e.preventDefault();void send('lookup',ticket.trim())}}>
        <input value={ticket} maxLength={friendly?1024:12} aria-label="对方战书" placeholder={friendly?'粘贴好友的三侠战书':'输入好友的三侠队码'} onChange={e=>{lookupVersion.current++;setTicket(e.target.value);setTarget(undefined);setError('')}}/>
        <button disabled={!ticket.trim()||busy||!lobby}>查看对手</button>
      </form>
    </>}
    {target&&(tab==='约战'||tab==='三侠榜')?<div className="triadConfirm" ref={prompt}>
      <strong>对阵 · {label(target)}{!friendly&&' · 队码 '+target.ticket}</strong>
      <div>{triadCards(target.cards).map((c,i)=><span key={i}><Portrait card={c}/><b>{displayName(c)}</b><small>{fighter(c).martialArt.name}</small></span>)}</div>
      <p>{friendly?'战书切磋不改变排位分。':'出战消耗 1 次，将同时公开本次阵容守擂，可随时收擂。'}</p>
      <button disabled={busy} onClick={()=>setTarget(undefined)}>返回</button>
      <button className="triadDuel" disabled={!ready||busy||(!friendly&&!lobby?.remaining)} onClick={()=>send('fight',target.ticket)}>确认出战</button>
    </div>:!friendly&&(tab==='约战'||tab==='三侠榜')&&lobby&&<>
      <div className="triadLine"><b>{tab==='约战'?'相近对手':'三侠论剑榜'}</b>
        <button disabled={busy} onClick={()=>send('lobby')}>↻ 刷新</button></div>
      {!list?.length&&<p>暂无对手，先摆下擂台，把队码发给好友。</p>}
      {list?.map((g,i)=><div className="triadRow" key={g.ticket}>
        {tab==='三侠榜'&&<b>{g.rank??i+1}</b>}
        <div className="triadFaces">{triadCards(g.cards).map((c,j)=><Portrait key={j} card={c}/>)}</div>
        <span><b>{label(g)}</b><small>{Math.round(g.rating)} 分 · {g.wins} 胜</small></span>
        {g.ticket===lobby.me.ticket?<b>我</b>:<button className="triadDuel" disabled={busy} onClick={()=>{setTarget(g);setError('');setNotice('')}}>挑战</button>}
      </div>)}
    </>}
    {tab==='战报'&&(!records.length?<p>完成三侠对战后，可在这里回看每一场。</p>:records.map((r,i)=>
      <div className="triadRow" key={i}><strong>{r.victor===r.side?'胜':r.victor?'负':'平'}</strong>
        <span><b>{r.side==='a'?'出战':'守擂'} · {displayName(triadCards(r.side==='a'?r.b:r.a)[0])}队</b><small>{new Date(r.at).toLocaleString()}</small></span>
        {!friendly&&<b>{change(r.delta)}</b>}<button className="triadLink" onClick={()=>watch(r)}>回放</button>
      </div>))}
    {tab==='称号'&&triadHonors.map(([title,rule])=><div className="triadRow" key={title}>
      <span><b>{title}</b><small>{rule}</small></span><strong>{lobby?.titles.includes(title)?'已达成':'未达成'}</strong>
    </div>)}
    <p className="triadNote">依次出阵，胜者保留气血。平局双方退场，先破三阵者胜。{friendly?'好友战书记录出战时的阵容，称号及最近 10 场战报仅保存在本机。':'每日零点（北京时间）刷新次数，单人分与三侠分独立。'}</p>
  </section>
}
