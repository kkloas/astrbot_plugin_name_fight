import { useEffect,useRef,useState } from 'react';
import { fighter, code, power, type Hero, type Card } from './game';
import { Portrait,Stats } from './CardView';
import { once, opponents, points, publicCard, type Guard, type Post } from './jianghu';
import { readReport } from './letters';
import type { Human } from './useHuman';
import type { Report } from './Battle';
import './humanArena.css';

export const invitedTag=new URLSearchParams(location.search).get('duelist')||'';
const owner=(g:Guard)=>g.user||fighter(g.card).name;
function Unit({card,label}:{card:Card;label:string}){
  const f=fighter(card);
  return <div className="humanUnit"><Portrait card={card}/><div><small>{label}</small>
    <strong>{f.name}</strong><span>{f.martialArt.name} · {power(card)}</span></div></div>;
}
function Refresh({h}:{h:Human}){
  return <button className="humanLink" disabled={h.busy} onClick={()=>h.refresh(true)}>{h.busy?'同步中':'刷新'}</button>;
}
function Hint({h}:{h:Human}){
  return <>{!!h.note&&!h.panel&&<p className="humanHint" role="status">{h.note}</p>}
    {h.page?.readOnly&&<p className="humanHint">{h.page.readOnly}</p>}</>;
}
export function HumanRanks({h,hero}:{h:Human;hero:Hero}){
  const {page,me}=h;
  const [offset,setOffset]=useState(0);
  const list=page?opponents(page,hero):[];
  const invited=list.find(g=>g.tag===invitedTag);
  if(invited)list.splice(0,list.length,invited,...list.filter(x=>x!==invited));
  const start=offset>=list.length?0:offset;
  return <>
    <section className="humanBox" aria-label="真人论剑">
      <div className="humanTop"><b>真人论剑</b><span>本周 {page?.population??'—'} 人　今日 {page?.points??'—'} 分</span><Refresh h={h}/></div>
      <Hint h={h}/>
      {page&&<>
        {me?<div className="humanMine"><span>本周守将 · {fighter(me.card).name}</span>
          <button className="humanLink" onClick={()=>h.open({type:'share',payload:code(me.card)})}>邀好友</button></div>:
          !page.readOnly&&<div className="humanMine"><span>每周选一位已有侠客守擂</span>
          <button className="humanAction" onClick={()=>h.open({type:'join'})} disabled={h.busy}>真人摆擂</button></div>}
        {invitedTag&&!invited&&invitedTag!==me?.tag&&<small>未找到邀请你的擂主，可稍后刷新。</small>}
        {list.slice(start,start+2).map(g=>{
          const rated=once(page,g.tag);
          return <div className="humanRival" key={g.tag}>
            <Unit card={g.card} label={(g===invited?'好友邀战 · ':'')+owner(g)}/>
            <button className="humanAction" disabled={!!page.readOnly||h.busy} onClick={()=>h.inspect(g)}>{rated?'挑战真人':'再切磋'}</button>
          </div>;
        })}
        {list.length>2&&<button className="humanLink humanNext" onClick={()=>setOffset(start+2>=list.length?0:start+2)}>换一批 · {1+start/2}/{Math.ceil(list.length/2)}</button>}
        <small>{list.length?'按战力相近推荐 · 论剑分独立，不扣排位次数':'静候来客 · 先摆擂，再邀好友来战'}</small>
      </>}
    </section>
    <div className="humanDivider">本地排位</div>
  </>;
}
function Entry({h,p}:{h:Human;p:Post}){
  const r=readReport(p.body)!;
  const defend=h.me?.tag===p.target, attack=h.me?.tag===p.author;
  const name=(tag:string,digits:string)=>h.page?.guards.find(g=>g.tag===tag)?.user||fighter(publicCard(digits)!).name;
  const a=publicCard(r.a)!, b=publicCard(r.b)!;
  const victor=!r.victor?'平局':defend||attack?(r.victor===(defend?'b':'a')?'胜':'负'):(r.victor==='a'?'攻胜':'守胜');
  const who=attack?'我':name(p.author,r.a), other=defend?'我':name(p.target,r.b);
  return <article className="humanEntry">
    <div><b>{defend&&!h.labeled(p)&&<i>未读</i>}{who}{p.returning?'向':'挑战'}{other}{p.returning?'复仇':''}</b>
    <strong data-win={victor.includes('胜')}>{victor}</strong></div>
    <div><span>{fighter(a).martialArt.name} 对 {fighter(b).martialArt.name}<small>{attack?'出战':defend?'守擂':'观战'} · 攻方 +{points(p.body)} 论剑分</small></span>
    <button className="humanAction" disabled={h.busy} onClick={()=>h.watch(p)}>观看战报</button></div>
  </article>;
}
export function HumanHistory({h}:{h:Human}){
  const [all,showAll]=useState(false);
  const [limit,more]=useState(5);
  const list=h.page?.posts.filter(p=>all||p.author===h.me?.tag||p.target===h.me?.tag)||[];
  list.sort((a,b)=>Number(h.unread.includes(b))-Number(h.unread.includes(a)));
  return <section className="humanBox" aria-label="真人战报">
    <div className="humanTop"><b>真人战报</b><span>今日 {list.length} 战</span><Refresh h={h}/></div>
    <div className="arenaTabs minor">{['我的交手','江湖战报'].map((t,i)=><button key={t}
      aria-pressed={all===!!i} onClick={()=>{showAll(!!i);more(5)}}>{t}</button>)}</div>
    <Hint h={h}/>
    {list.slice(0,limit).map(p=><Entry key={p.author+p.target} h={h} p={p}/>)}
    {list.length>limit&&<button className="humanLink" onClick={()=>more(n=>n+10)}>查看更多</button>}
    <small>{!list.length?'暂无战报 · ':''}仅展示当日在榜对局，观战不计分</small>
  </section>;
}
export function HumanEnd({h,report}:{h:Human;report:Report}){
  const f=report.human;
  if(!f)return null;
  const enemy=!f.fresh && h.me?.tag===f.post.target?h.page?.guards.find(g=>g.tag===f.post.author):undefined;
  const revenge=report.rounds[0].victor==='a';
  return <div className="humanEnd">
    {f.fresh&&<span role="status">{h.receipt}</span>}
    {enemy&&!h.page?.readOnly&&<button className="humanAction" disabled={h.busy} onClick={()=>h.inspect(enemy,revenge)}>{revenge?'发起复仇':'回敬一战'}</button>}
  </div>;
}
function Send({payload,tag}:{payload:string;tag?:string}){
  const [note,tell]=useState(''),[qr,show]=useState(''),[text,put]=useState(payload);
  const report=!!readReport(payload);
  const path=report?'index.html?challenge='+encodeURIComponent(payload)+'&watch=1':'index.html?duelist='+tag;
  const sdk=window.toy;
  async function copy(){
    try{await navigator.clipboard.writeText(text);tell('已复制');}catch{tell('请长按下方内容复制');}
  }
  async function send(){
    try{if(!sdk?.share)throw Error();await sdk.share({path});}
    catch{tell('分享面板不可用，可生成二维码或复制下方内容');}
  }
  async function showCode(){
    try{
      if(!sdk?.getQrCode)throw Error();
      const {base64,url}=await sdk.getQrCode({path});
      show(base64);put(url);tell('好友扫码或打开链接即可进入');
    }catch{tell('二维码暂不可用，可复制下方内容');}
  }
  return <><h2>{report?'分享战报':'邀请好友'}</h2><p>{report?'好友可直接观战，回看不计分。':'通过 B 站分享或二维码邀好友来擂台。仅复制侠客码时，好友可在「战书」切磋。'}</p>
    {qr&&<img className="humanQR" src={qr} alt="B 站擂台二维码"/>}
    <button className="primary" onClick={send}>打开分享面板</button>
    <div className="actions"><button onClick={showCode}>生成二维码</button><button onClick={copy}>{qr?'复制链接':report?'复制战报码':'复制侠客码'}</button></div>
    <textarea aria-label="分享内容" readOnly value={text} onFocus={e=>e.target.select()}/><p role="status">{note}</p></>;
}
export function HumanDialog({h,heroes,active}:{h:Human;heroes:Hero[];active:number}){
  const box=useRef<HTMLDialogElement>(null);
  useEffect(()=>{box.current?.showModal()},[]);
  const [index,select]=useState(active);
  const p=h.panel;
  if(!p)return null;
  const hero=heroes[active], choice=heroes[index]||hero;
  const canScore=p.type==='fight'&&h.page&&once(h.page,p.target.tag);
  return <dialog ref={box} className="humanDialog" onCancel={h.close}>
    <button className="close" aria-label="关闭" onClick={h.close}>×</button>
    {p.type==='join'&&<>
      <h2>真人摆擂</h2>
      <Unit card={choice} label="本周守擂侠客"/>
      <select aria-label="选择真人守将" value={index} disabled={h.busy} onChange={e=>select(+e.target.value)}>
        {heroes.map((x,i)=><option key={i} value={i}>{fighter(x).name} · {fighter(x).martialArt.name} · {power(x)}</option>)}
      </select>
      <p>本周守将锁定至周一零点。进攻可换将，本地撤擂不影响真人守擂。</p>
      <p>确认后，榜单会公开你的 B 站昵称、守将和战力。计分时会公开交手战报。</p>
      <button className="primary" disabled={h.busy} onClick={()=>h.enroll(choice,p.target)}>{h.busy?'正在摆擂':'确认真人摆擂'}</button>
    </>}
    {p.type==='fight'&&<>
      <h2>{p.revenge?'复仇之战':'真人论剑'}</h2>
      <Unit card={p.target.card} label={owner(p.target)+' · 本周守将'}/>
      <Stats card={p.target.card}/>
      <p>我方出战 · {fighter(hero).name}（{fighter(hero).martialArt.name}）</p>
      <p>{canScore?'今日前两位不同对手计论剑分，胜 3、平 2、负 1。战报随成绩公开。':'本场只切磋，不计分、不自动发布战报。'}不占排位次数，不改变段位。</p>
      <button className="primary" disabled={h.busy} onClick={()=>h.challenge(p.target,p.revenge)}>{canScore?p.revenge?'确认复仇':'确认挑战':'确认切磋'}</button>
    </>}
    {p.type==='share'&&<Send payload={p.payload} tag={h.me?.tag}/>}
    {h.note&&<p role="alert">{h.note}</p>}
  </dialog>;
}
