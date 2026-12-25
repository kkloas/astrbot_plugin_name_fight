import { useEffect, useRef, useState } from 'react';
import { code, combatKey, decode, displayName, fighter, type Card, type Hero } from './game';
import { boards, extractTicket, rankedLimit, titleFor, type RecordLine, type Stand } from './ladder';
import { type ArenaClient, arenaTabs, deltaText, resultText } from './arenaClient';
import { Portrait, power, Stars } from './CardView';
import { SkillBook } from './SkillBook';
import type { ToyRank } from './platform';
import './arena.css';

type Props = {
  heroes: Hero[]; active: number; select: (i:number)=>void;
  client: ArenaClient; start: (opponent: Card)=>void;
  play: (match: RecordLine, replay: boolean)=>void; share: ()=>void;
};
const labels = ['当前 Elo · 在擂玩家','本周最长守擂连胜','本周击败的不同玩家','本周来战的不同玩家','历史最高 Elo'];
const valueOf = (n:number) => n.toLocaleString('zh-CN',{maximumFractionDigits:2});
function Name({card}: {card:Card}) {
  const f = fighter(card);
  const [reading,setReading]=useState(false);
  return <div className="contestant"><Portrait card={card}/><div><b>{f.name}</b>
    <small><button className="readOpponent" aria-label={'查看'+f.name+'的功法'} aria-haspopup="dialog"
      onClick={()=>setReading(true)}>{f.martialArt.name} ›</button> <Stars value={f.stars}/></small></div>
    {reading && <SkillBook card={card} initial="art" close={()=>setReading(false)}/>}</div>;
}

function Letter({client,hero,start,play,share}:Pick<Props,'client'|'start'|'play'|'share'> & {hero:Hero}) {
  const {send,lobby,busy,setError} = client;
  const [digits,setDigits] = useState('');
  const [target,setTarget] = useState<Stand>();
  const [hint,setHint] = useState('');
  const [reply,setReply] = useState('');
  const self = lobby?.stand;
  const current = self?.card===code(hero);
  const short = digits.length===6;
  const opponent = short ? (target?.ticket===digits ? decode(target.card) : null) : decode(digits);
  const same = opponent && combatKey(hero)===combatKey(opponent);
  function pasteText(text:string) {
    const value = extractTicket(text);
    if (value) setDigits(value);
    setHint(value ? '' : '请复制完整战书或挑战码');
  }
  useEffect(()=>{
    const press = (e:KeyboardEvent)=>{
      if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey) return;
      if (/^\d$/.test(e.key)) setDigits(prev=>(prev+e.key).slice(0,26));
      if (e.key==='Backspace') setDigits(prev=>prev.slice(0,-1));
    };
    const paste = (e:ClipboardEvent)=>pasteText(e.clipboardData?.getData('text') || '');
    window.addEventListener('keydown',press);
    window.addEventListener('paste',paste);
    return ()=>{window.removeEventListener('keydown',press);window.removeEventListener('paste',paste);};
  },[]);
  useEffect(()=>{
    setError(''); setTarget(undefined);
    if (!short || !client.online) return;
    let live = true;
    const timer=setTimeout(async ()=>{
      const response=await send({op:'lookup',ticket:digits});
      if (live) setTarget(response?.target);
    },350);
    return ()=>{live=false;clearTimeout(timer);};
  },[digits,send,short,setError,client.online]);
  async function copy() {
    if (!self) return;
    const f = fighter(decode(self.card)!);
    const text = '《名战江湖》'+f.stars+' 星「'+f.name+'」摆下擂台，一手'+f.martialArt.name+'，谁来破招？擂台码【'+self.ticket+'】';
    try { await navigator.clipboard.writeText(text); setReply('已复制 · 六位码仅限连接此擂台的玩家'); }
    catch { setReply(text); }
  }
  async function accept() {
    if (!opponent || busy) return;
    if (!short) return start(opponent);
    const response=await send({op:'challenge',ticket:digits,card:code(hero),request:crypto.randomUUID()});
    if (response?.match) play(response.match,false);
  }
  return <>
    {lobby && <div className="post">
      {self ? <><span>{current?'我的擂台':displayName(decode(self.card)!)} <strong>{self.ticket}</strong></span>
        <button onClick={copy}>复制战书</button></> : <><span>发六位码，邀好友来战</span>
        <button onClick={()=>client.setTab('排位')}>去摆擂</button></>}
    </div>}
    {reply && <p className="letterCopy" role="status">{reply}</p>}
    <div className="ticketHeading"><b>接战书</b>
      <button className="paste" onClick={async ()=>{
        try { pasteText(await navigator.clipboard.readText()); }
        catch { setHint('剪贴板不可用，请用数字键'); }
      }}>粘贴战书</button>
    </div>
    <div className={'digits'+(digits.length<=6?' sixDigits':'')} aria-label="挑战码"
      style={digits.length>13?{gridTemplateColumns:'repeat('+Math.ceil(digits.length/2)+',1fr)'}:undefined}>
      {digits.padEnd(digits.length<=6 ? 6 : 12,'·').split('').map((d,i)=><b key={i}>{d}</b>)}
    </div>
    <div className="opponent" role="status">{opponent ? <><Name card={opponent}/>
      <small>{same?'同属性将打平':short?'约战 · 不扣分':'离线切磋'}</small></> :
      hint || (short ? client.online ? client.error ? '请核对六位码或继续输入长码' : '正在寻访擂主…' : '六位码需连接擂台服务' :
        [9,12,13,14,16,19,26].includes(digits.length)?'挑战码有误，请核对数字':lobby?'输入六位擂台码或长码':'输入长码，离线切磋')}</div>
    <div className="keypad">{'123456789'.split('').map(d=><button key={d} onClick={()=>setDigits(prev=>(prev+d).slice(0,26))}>{d}</button>)}
      <button onClick={()=>{setDigits('');setHint('');}}>清空</button>
      <button onClick={()=>setDigits(prev=>(prev+'0').slice(0,26))}>0</button>
      <button onClick={()=>setDigits(prev=>prev.slice(0,-1))}>退格</button></div>
    <button className="primary" disabled={!opponent || busy} onClick={accept}>接下战书</button>
    <button className="link" onClick={share}>分享我的战书</button>
  </>;
}

function PlatformBoard({hero,start}: {hero:Hero; start:Props['start']}) {
  const [rows,setRows]=useState<ToyRank[]>([]);
  const [status,setStatus]=useState('');
  const [loading,setLoading]=useState(false);
  const sdk=window.toy;
  async function read(submit:boolean) {
    if (loading || !sdk?.getRankList) return;
    setLoading(true);
    try {
      if (submit) {
        if (!sdk.submitScore) throw new Error();
        await sdk.submitScore({board:1,score:power(hero),scoreNote:'NF1-'+code(hero)});
      }
      const list=await sdk.getRankList({board:1,period:'week',limit:20,withScoreNote:true});
      setRows(Array.isArray(list)?list:[]);
      const me=await sdk.getMyRank?.({board:1,period:'week'}).catch(()=>undefined);
      setStatus(me?.ranked?'本周第 '+me.rank+' 名':submit?'已提交，榜单以平台记录为准':'本周暂无个人名次');
    } catch { setStatus('榜单暂不可用，请在 B 站登录后重试'); }
    finally {setLoading(false);}
  }
  useEffect(()=>{void read(false);},[]);
  if (!sdk?.getRankList) return <p>请在 B 站 Toy 内打开战力周榜。</p>;
  return <div className="boardSheet">
    <h2>侠客战力周榜</h2>
    <p>本周最高战力 · 榜上侠客可离线切磋，不计 Elo</p>
    <button disabled={loading} className="link" onClick={()=>read(true)}>提交本周战力 · {power(hero)}</button>
    <p role="status">{loading?'正在揭榜…':status}</p>
    {rows.map(row=>{
      const note=typeof row.scoreNote==='string' && /^NF1-\d{9,26}$/.test(row.scoreNote) ? row.scoreNote.slice(4) : '';
      const card=decode(note);
      return <div className="rankRow" key={row.rank}><i>{row.rank}</i>
        <b>{row.nickname || '无名侠客'}</b><strong>{row.score}</strong>
        {card && power(card)===row.score ? <button onClick={()=>start(card)}>切磋</button> : <small>无快照</small>}</div>;
    })}
  </div>;
}

export default function Arena({heroes,active,select,client,start,play,share}:Props) {
  const {lobby,send,tab,setTab,busy,error,setError} = client;
  const [board,setBoard] = useState(0);
  const [ask,setAsk] = useState<'withdraw'|'replace'>();
  const [target,setTarget] = useState<Stand>();
  const mounted = useRef(true);
  useEffect(()=>{ mounted.current=true; return ()=>{mounted.current=false;}; },[]);
  const hero=heroes[active], card=code(hero), self=lobby?.stand;
  const current=self?.card===card;
  const unavailable=!client.online;
  const through = lobby?.recent[0]?.id;
  useEffect(()=>{
    if (tab==='恩怨录' && through && lobby?.unread) void send({op:'read',through});
  },[through,tab,lobby?.unread,send]);
  function switchTo(next:typeof tab) {
    setAsk(undefined); setTarget(undefined); setTab(next); setError('');
    if (client.online && next!=='恩怨录') void send({op:'lobby'},true);
  }
  async function fight(action: {op:'revenge';battle:number}|{op:'rank';target:string}|{op:'challenge';ticket:string}) {
    const request=crypto.randomUUID();
    const response=await send(action.op==='rank' ? {...action,ticket:self!.ticket,request} : {...action,card,request});
    if (response?.match && mounted.current) play(response.match,false);
  }
  return <section className="arena">
    <div className="arenaHead"><h1>天下论剑</h1>
      <span>{lobby ? '本机擂台 · Elo '+ valueOf(lobby.rating) : window.toy?.getRankList?'B 站 · 战力周榜':'离线切磋'}</span></div>
    <div className="arenaTabs">{arenaTabs.filter(name=>client.online || name==='战书' || (name==='英雄榜' && window.toy?.getRankList)).map(name=><button key={name} aria-pressed={tab===name}
      onClick={()=>switchTo(name)} disabled={busy}>{name}{name==='恩怨录' && !!lobby?.unread && <sup>{lobby.unread}</sup>}</button>)}</div>
    <div className="arenaHero">
      <Name card={hero}/>
      <label>换将⌄<select aria-label="选择出战侠客" value={active} disabled={busy} onChange={e=>{select(Number(e.target.value));setAsk(undefined);setTarget(undefined);}}>
        {heroes.map((h,i)=><option key={i} value={i}>{displayName(h)} · {fighter(h).stars} 星</option>)}
      </select></label></div>
    {error && <p role="alert" className="arenaError">{error}</p>}
    {tab==='战书' && <Letter {...{client,hero,start,play,share}}/>}
    {tab==='英雄榜' && !lobby && <PlatformBoard hero={hero} start={start}/>}
    {tab!=='战书' && !lobby && !(tab==='英雄榜' && window.toy?.getRankList) && <div className="arenaEmpty">
      <h2>静候开擂</h2>
      <p>{unavailable?'此版本尚未连接双人擂台，可在战书页使用长码切磋。':'本机擂台未连接，可稍后重试或使用长码。'}</p>
      {!unavailable && <button className="link" onClick={()=>send({op:'lobby'})}>重新连接</button>}</div>}
    {tab==='排位' && lobby && <>
      <div className="rankScroll">
        <em>论剑榜　{lobby.place[0]?'第 '+lobby.place[0]+' 名':'未上榜'}</em>
        <strong>{valueOf(lobby.rating)}</strong><b>{titleFor(lobby.rating)}</b>
        <div><span>排位 {lobby.games} 场</span><span>取胜 {lobby.wins} 场</span><span>今日剩 {lobby.remaining}/{rankedLimit}</span></div>
      </div>
      {self && <div className="post"><span>守擂 · {displayName(decode(self.card)!)}</span>
        <button onClick={()=>switchTo('战书')}>战书 {self.ticket} ›</button></div>}
      {ask ? <><p>{ask==='withdraw'?'撤擂后旧码失效，保留积分和战报。':'换将后旧码失效，历史战报保留。'}</p>
        <div className="actions"><button disabled={busy} onClick={async ()=>{
          setAsk(undefined);await send(ask==='withdraw'?{op:'withdraw'}:{op:'publish',card});
        }}>{ask==='withdraw'?'确认撤擂':'确认换将'}</button><button onClick={()=>setAsk(undefined)}>取消</button></div></> :
      <>{current ? <div className="rankOpponents">
        <div className="ticketHeading"><b>选择排位对手</b>
          <button disabled={busy} onClick={()=>{setTarget(undefined);void send({op:'lobby'});}}>刷新对手</button></div>
        {!lobby.remaining ? <p>今日排位次数已用完</p> : !lobby.opponents.length ?
          <p>暂无可挑战的擂主，邀请好友摆擂或去历练吧。</p> :
          lobby.opponents.map(row=><div key={row.ticket} className="rankCandidate">
            <div className="rankRow"><Name card={decode(row.card)!}/>
              <strong><small>Elo</small> {valueOf(row.rating)}<small className="rankId">擂台 {row.ticket}</small></strong>
              <button disabled={busy} onClick={()=>{setTarget(row);setError('');}}>挑战</button>
            </div>
            {target?.ticket===row.ticket && <div className="rankConfirm">
              <p>挑战「{displayName(decode(row.card)!)}」 · 擂台 {row.ticket}<br/>本局计入双方 Elo，各用一次排位机会。</p>
              <div className="actions"><button disabled={busy} onClick={()=>fight({op:'rank',target:row.ticket})}>确认排位</button>
                <button disabled={busy} onClick={()=>setTarget(undefined)}>取消</button></div>
            </div>}
          </div>)}
      </div> : <>
        <button className="primary" disabled={busy}
          onClick={()=>self ? setAsk('replace') : send({op:'publish',card})}>
          {self?'更新守擂侠客':'摆下擂台'}</button>
        <p>摆擂七天，公开侠客快照，接受排位与约战。</p></>}
      <small>每日最多 10 场排位，含守擂。同一对手每日一次。</small>
      {self && <button className="link" onClick={()=>setAsk('withdraw')}>撤下擂台</button>}</>}
    </>}
    {tab==='英雄榜' && lobby && <>
      <div className="arenaTabs minor">{boards.map((name,i)=><button key={name} aria-pressed={board===i}
        onClick={()=>{setBoard(i);setTarget(undefined);}}>{name}</button>)}</div>
      <div className="boardSheet"><p>{labels[board]}　·　{lobby.place[board]?'我排第 '+lobby.place[board]+' 名':'我未上榜'}</p>
        {target && <div className="duelPrompt"><Name card={decode(target.card)!}/>
          <button onClick={()=>fight({op:'challenge',ticket:target.ticket})} disabled={busy}>确认约战</button>
          <button onClick={()=>setTarget(undefined)}>取消</button></div>}
        {lobby.lists[board].map(row=><div className="rankRow" key={row.ticket}>
          <i>{row.place}</i><Name card={decode(row.card)!}/><strong>{valueOf(row.value)}</strong>
          {row.mine ? <small>我</small> : <button disabled={busy} onClick={()=>{setTarget(row);setError('');window.scrollTo(0,0);}}>挑战</button>}
        </div>)}
        {!lobby.lists[board].length && <p>虚位以待，先去摆下擂台吧。</p>}
      </div><p>仅展示在擂玩家 · 点名约战不增减 Elo</p></>}
    {tab==='恩怨录' && lobby && <div className="boardSheet">
      <div className="ticketHeading"><b>最近交手</b><button disabled={busy} onClick={()=>send({op:'lobby'})}>刷新战报</button></div>
      {!lobby.recent.length && <p>还没有交手记录，摆擂后可在这里查看来战者。</p>}
      {lobby.recent.map(r=><div key={r.id} className="duelLog">
        <b data-won={r.victor===r.side}>{resultText(r)}</b><div>
          <strong>{r.side==='b'?'守擂 · ':r.revenge?'复仇 · ':r.ranked?'排位 · ':'约战 · '}{displayName(decode(r.side==='a'?r.b:r.a)!)}</strong>
          <small>{new Date(r.at).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})}　{deltaText(r)}{r.coins?' · 积分 +'+r.coins:''}</small></div>
        <button onClick={()=>play(r,true)}>回放</button>
        {r.side==='b' && <button disabled={busy} onClick={()=>fight({op:'revenge',battle:r.id})}>{r.victor==='a'?'复仇':'回敬'}</button>}</div>)}
      <p>可在七天内挑战对方当时的侠客。<br/>同一对玩家每天只发一次约战奖励。</p>
    </div>}
  </section>;
}
