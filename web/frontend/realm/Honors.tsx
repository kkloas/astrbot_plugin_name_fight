import {useEffect,useRef,useState} from 'react'
import type {Commit} from './client'
import type {Save} from '../toy/progress'
import {medals,tasks,progress,honorInfo,type Task} from './honor'
import './honors.css'

export {honorInfo}
type Props={save:Save; commit:Commit; close:()=>void; act:(key:Task)=>void; notice:string; busy:boolean}

const paths={
 pack:'M7 5h17v22H7zM10 5v22M13 10h8M13 14h5M17 18l3 3-3 3-3-3z',
 book:'M15.5 9C11 5 7 5 3 6v18c5-1 9 0 12.5 3C20 24 24 23 29 24V6c-5-1-9 0-13.5 3v18M7 11l5 1.5M7 16l5 1.5M20 12l5-1M20 17l5-1',
 double:'M4 8h13v17H4zM17 6l9-2 3 17-9 2M8 13h5M8 17h4M21 9l2 9',
 star:'M16 2l4 9 10 2-7 7 1.5 10L16 25l-9 5 2-10-7-7 10-2zM16 10v8l6-3',
 lotus:'M16 27C4 18 13 9 16 4c5 6 10 15 0 23zM16 27C8 28 4 22 3 13l7 3M16 27c8 1 12-5 13-14l-7 3M8 29h16',
 sword:'M11 18L24 5l5-1-1 6-13 12M7 15l11 11M11 21l-7 7M4 25l3 3M15 17l9-9',
 flag:'M8 29V3M8 6c8-6 12 5 20 0l-5 7 5 6c-9 5-13-5-20 0M4 29h10M13 8v9'
}
function Badge({id}:{id:keyof typeof paths}){
 return <i className="nfInsignia" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={paths[id]}/></svg></i>
}
export function Honors({save,commit,close,act,notice,busy}:Props){
 const ref=useRef<HTMLDialogElement>(null)
 const list=useRef<HTMLDivElement>(null)
 const [daily,setDaily]=useState(false)
 const {h,unpaidA,unpaidD}=honorInfo(save)
 const finished=medals.filter(([k,,,,,n])=>progress(h,k)>=n).length
 useEffect(()=>{ref.current?.showModal()},[])
 const maximum=tasks.reduce((v,[,,,amount])=>v+amount,0)
 const total=tasks.reduce((v,[k,,,amount])=>v+(h.paid.includes(k)?amount:0),0)
 const rows=daily?tasks:[...medals].sort((a,b)=>{
   const weight=([k,t,,,,goal]:typeof medals[number])=>progress(h,k)<goal?3:!h.claimed.includes(k)?0:h.title===t?1:2
   return weight(a)-weight(b)
 })
 return <dialog ref={ref} className="nfScroll" aria-label="江湖成就" onCancel={close}>
  <div className="nfVista">
    <div className="nfHaze" aria-hidden="true"><svg viewBox="0 0 360 100" preserveAspectRatio="none">
     <circle cx="263" cy="43" r="22" fill="#b64426" opacity=".8"/>
     <path d="M90 100L160 69 167 70 195 54 205 60 217 55 238 71 269 51 276 53 300 34 325 51 360 31V100Z" fill="#416a61" opacity=".24"/>
     <path d="M150 100L226 80 241 71 249 74 302 51 318 57 354 31 360 27V100Z" fill="#264e4a" opacity=".45"/>
     <path d="M232 100L281 85 305 68 317 71 360 49V100Z" fill="#143e3b" opacity=".8"/>
     <path d="M201 21q5 0 8 4 3-7 10-8M180 31q6 0 8 3 2-5 8-6M225 30q4-1 5 2 2-4 6-4" fill="none" stroke="#345047" strokeWidth="1.45"/>
    </svg></div>
    <button className="nfDismiss" aria-label="关闭" type="button" onClick={close}>×</button>
    <div className="nfCalligraphy"><span>江湖成就</span><i>录</i></div>
    <div className="nfCaption">已解锁 <b>{finished}</b> / {medals.length}<span>·</span>{h.title?'佩戴「'+h.title+'」':'尚未佩戴称号'}</div>
    <div className="nfMeter"><i style={{width:100*finished/medals.length+'%'}}/></div>
  </div>
  <div className="nfRibbon">{['成就图鉴','每日任务'].map((v,i)=><button key={v} aria-label={v} aria-pressed={!!i===daily} onClick={()=>{setDaily(!!i);list.current?.scrollTo(0,0)}}>{v}{(i?unpaidD:unpaidA)>0&&<i>{i?unpaidD:unpaidA}</i>}</button>)}</div>
  <div className="nfBrief">{daily?<><span>今日已领 <b>{total} / {maximum}</b> 积分</span><span>北京时间零点重置</span></>:<><span>累计开包自本版起计</span><span>每项仅领一次</span></>}</div>
  <div className="nfPages" ref={list} tabIndex={0}>
   {rows.map(([k,title,desc,points,symbol,limit])=>{
    const count=Math.min(limit,progress(h,k)),done=count>=limit,paid=(daily?h.paid:h.claimed).includes(k)
    const on=!daily&&h.title===title
    return <div key={k} className="nfMedal" data-mode={on?'on':paid?'paid':done?'ready':'locked'}>
     <Badge id={symbol}/>
     <div className="nfGoal"><b>{title}</b><span>{desc}</span>
      {!done&&limit>1&&<div className="nfScale"><div className="nfMeter"><i style={{width:100*count/limit+'%'}}/></div>{count}/{limit}</div>}
     </div>
     <div className="nfPrize">
      {!paid&&<span>积分 +{points}</span>}
      {paid?daily?<strong>已领取</strong>:<button disabled={busy} aria-label={(on?'卸下':'佩戴')+title} onClick={()=>commit('wear',k)}>{on?'卸下':'佩戴'}</button>:
       done?<button className="nfTake" disabled={busy} aria-label={'领取'+title} onClick={()=>commit('honor',k,h.day)}>领取</button>:
       (k==='open'||k==='fight'||k==='journey'||k==='train')?<button disabled={busy} aria-label={title+'，去完成'} onClick={()=>act(k)}>去完成 ›</button>:limit===1?<small>未达成</small>:null}
     </div>
    </div>
   })}
  </div>
  <div className="nfEnd" role="status">{notice||<><span>我的积分　<b>{save.coins.toLocaleString('zh-CN')}</b></span><span>{daily?'完成四项再领 20 积分':'领取成就，佩戴称号'}</span></>}</div>
 </dialog>
}
