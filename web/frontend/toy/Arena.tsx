import { fillOpponents, skyBoard } from './bots';
import { useEffect, useMemo, useRef, useState } from 'react';
import { code, newId, decode, displayName, fighter, type Card, type Hero } from './game';
import { boards, defenseLimit, extractTicket, rankedLimit, titleFor, tier, tasks, milestones, placements, rivalry, eloPair, type Rival, type Lobby, type RecordLine, type Stand } from './ladder';
import { type ArenaClient, arenaTabs, deltaText, resultText } from './arenaClient';
import { timed } from './cloud';
import { Portrait, power, Stars, Stats } from './CardView';
import { SkillBook } from './SkillBook';
import type { ToyRank } from './platform';
import './arena.css';

type Props = {
  invitation:string; clearInvitation:()=>void; offline?:RecordLine[];
  heroes: Hero[]; active: number; select: (i:number)=>void;
  client: ArenaClient; start: (opponent: Card,practice?:boolean)=>void;
  play: (match: RecordLine, replay: boolean)=>void; share: ()=>void;
};
const labels = ['赛季 Elo','本周最长守擂连胜','本周击败的不同玩家','本周来战的不同玩家','历史最高 Elo','守擂侠客战力'];
const valueOf = (n:number) => n.toLocaleString('zh-CN',{maximumFractionDigits:2});
function Name({card,title}: {card:Card;title?:string}) {
  const f = fighter(card);
  const [reading,setReading]=useState(false);
  return <div className="contestant"><Portrait card={card}/><div><b data-title={title}>{f.name}</b>
    <small><button className="readOpponent" aria-label={'查看'+f.name+'的功法'} aria-haspopup="dialog"
      onClick={()=>setReading(true)}>{f.martialArt.name} ›</button> <Stars value={f.stars}/></small></div>
    {reading && <SkillBook card={card} initial="art" close={()=>setReading(false)}/>}</div>;
}

export function Newcomer({invitation,recruit,online,reconnect}:{online:boolean;reconnect?:()=>void;invitation:string;recruit:(ticket:string)=>void}) {
  const [text,setText]=useState(invitation);
  const ticket=extractTicket(text) ?? '';
  const short=ticket.length===6;
  const valid=short ? online : !!decode(ticket);
  return <section className="arena">
    <div className="arenaHead"><h1>接战书</h1><span>初入江湖</span></div>
    <div className="arenaEmpty">
      <h2>{valid?'战书已收下':'有朋友邀你一战？'}</h2>
      <p>{online?'粘贴战书或输入挑战码':'请好友分享侠客长码，粘贴整段战书即可'}。招到第一位侠客后，回来确认对手。</p>
      <input value={text} inputMode="numeric" maxLength={500} aria-label="好友战书" placeholder={online?"六位擂台码或长码":"好友的侠客长码"} onPaste={e=>{const raw=e.clipboardData.getData('text');e.preventDefault();setText(extractTicket(raw)??raw.slice(0,500));}}
        onChange={e=>setText(e.target.value)}/>
      {text && !valid && <p role="alert">{short?'六位码仅限在线擂台，请改用好友的长码':'请核对挑战码'}</p>}
      {reconnect && <button className="link" onClick={reconnect}>重新连接在线擂台</button>}
      <button className="primary" disabled={!!text && !valid} onClick={()=>recruit(ticket)}>{valid?'收下战书，去招募':'去招募首位侠客'}</button>
    </div>
  </section>;
}

function Rivalry({r}:{r?:Rival}) {
  if (!r) return null;
  return <small className="rivalry">{rivalry(r.games)} · {r.wins}胜 {r.losses}负{r.wins+r.losses<r.games?' '+(r.games-r.wins-r.losses)+'平':''}</small>;
}

function Draft({client}:{client:ArenaClient}) {
  const {lobby,busy,send}=client;
  const [choice,setChoice]=useState('');
  if (!lobby) return null;
  const selected=lobby.pick || (lobby.pool.includes(choice)?choice:'');
  return <details className="arenaDetails">
    <summary>同包论剑 <span>{lobby.pick?'今日已选将':'今日五选一'}</span></summary>
    <p>所有人每天共用五位四星侠客。双方暗选一位，锁定后输入好友的六位码对决。每日零点换包，不入库、不计分、不消耗卡包。</p>
    <div className="dailyDraft">{lobby.pool.map((c,i)=><button key={i} disabled={!!lobby.pick || busy}
      aria-pressed={c===selected} onClick={()=>setChoice(c)}><Portrait card={decode(c)!}/>{displayName(decode(c)!)}</button>)}</div>
    {selected && <Stats card={decode(selected)!}/>}
    {!lobby.pick ? <button className="primary" disabled={!selected || busy} onClick={()=>send({op:'pick',card:selected})}>锁定今日侠客</button>
      :<p>已锁定「{displayName(decode(selected)!)}」，对手开战前看不到你的选择。</p>}
  </details>;
}

function Letter({client,hero,start,play,share,invitation,clearInvitation}:Pick<Props,'invitation'|'clearInvitation'|'client'|'start'|'play'|'share'> & {hero:Hero}) {
  const {send,lobby,busy,setError} = client;
  const [digits,setDigits] = useState(invitation);
  useEffect(()=>{ if (invitation) clearInvitation(); },[]);
  const [target,setTarget] = useState<Stand>();
  const [hint,setHint] = useState('');
  const [reply,setReply] = useState('');
  const self = lobby?.stand;
  const current = self?.card===code(hero);
  const short = digits.length===6;
  const opponent = short ? (target?.ticket===digits ? decode(target.card) : null) : decode(digits);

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
    const text = '《名战江湖》'+f.stars+' 星「'+f.name+'」摆下擂台，一手'+f.martialArt.name+'，战力 '+power(decode(self.card)!)+'，谁来破招？擂台码【'+self.ticket+'】';
    try { await navigator.clipboard.writeText(text); setReply('已复制 · 六位码仅限连接此擂台的玩家'); }
    catch { setReply(text); }
  }
  async function accept() {
    if (!opponent || busy) return;
    if (!short) return start(opponent,code(hero)===digits);
    const response=await send({op:'challenge',ticket:digits,card:code(hero),request:newId()});
    if (response?.match) play(response.match,false);
  }
  return <>
    {!client.online && <p className="offlineHint">粘贴好友长码即可切磋。战报仅自己可见，好友不会收到通知。</p>}
    {client.online && lobby && <div className="post">
      {self ? <><span>{current?'我的擂台':displayName(decode(self.card)!)} <strong>{self.ticket}</strong></span>
        <button onClick={copy}>复制战书</button></> : <><span>发六位码，邀好友来战</span>
        <button onClick={()=>client.setTab('排位')}>去摆擂</button></>}
    </div>}
    {reply && <p className="letterCopy" role="status">{reply}</p>}
    {client.online && <Draft client={client}/>}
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
      <small>{short?'约战 · 不扣分':digits===code(hero)?'自我练习 · 无奖励':'离线切磋'}</small></> :
      hint || (short ? client.online ? client.error ? '请核对六位码或继续输入长码' : '正在寻访擂主…' : '六位码仅限在线擂台，请换长码或继续输入' :
        [9,12,13,14,16,19,26].includes(digits.length)?'挑战码有误，请核对数字':client.online && lobby?'输入六位擂台码或长码':'输入长码，离线切磋')}</div>
    <div className="keypad">{'123456789'.split('').map(d=><button key={d} onClick={()=>setDigits(prev=>(prev+d).slice(0,26))}>{d}</button>)}
      <button onClick={()=>{setDigits('');setHint('');}}>清空</button>
      <button onClick={()=>setDigits(prev=>(prev+'0').slice(0,26))}>0</button>
      <button onClick={()=>setDigits(prev=>prev.slice(0,-1))}>退格</button></div>
    <button className="primary" disabled={!opponent || busy} onClick={accept}>接下战书</button>
    {short && target && <Rivalry r={target.rival}/>}
    {short && target?.drafted && <button className="link" disabled={busy || !lobby?.pick} onClick={async ()=>{
      const response=await send({op:'draft',ticket:digits,request:newId()});
      if (response?.match) play(response.match,false);
    }}>{lobby?.pick?'同包对决':'对手已选将，请先在同包论剑中选将'}</button>}
    <button className="link" onClick={share}>分享我的战书</button>
  </>;
}

function PlatformBoard({hero,start}: {hero:Hero; start:Props['start']}) {
  const [rows,setRows]=useState<ToyRank[]>([]);
  const [myRank,setMyRank]=useState<number>();
  const [status,setStatus]=useState('');
  const [loading,setLoading]=useState(false);
  const sdk=window.toy;
  async function read(submit:boolean) {
    if (loading || !sdk?.getRankList) return;
    setLoading(true);
    try {
      if (submit) {
        if (!sdk.submitScore) throw new Error();
        await timed(sdk.submitScore({board:1,score:power(hero),scoreNote:'NF1-'+code(hero)}),5000);
      }
      const list=await timed(sdk.getRankList({board:1,period:'week',limit:20,withScoreNote:true}),5000);
      const me=sdk.getMyRank ? await timed(sdk.getMyRank({board:1,period:'week'}),3500).catch(()=>undefined) : undefined;
      setRows(Array.isArray(list)?list:[]);
      setMyRank(me?.ranked ? me.rank : me?.ranked===false ? 0 : undefined);
      setStatus(!me?'个人名次暂不可用，仅可练习':me.ranked?'本周第 '+me.rank+' 名':submit?'已提交，榜单以平台记录为准':'本周暂无个人名次');
    } catch { setStatus('榜单暂不可用，请在 B 站登录后重试'); }
    finally {setLoading(false);}
  }
  useEffect(()=>{void read(false);},[]);
  if (!sdk?.getRankList) return <p>请在 B 站 Toy 内打开战力周榜。</p>;
  return <div className="boardSheet">
    <h2>侠客战力周榜</h2>
    <p>每周保留最高战力，切磋不计 Elo。自己的快照仅供练习，无奖励。</p>
    {sdk.submitScore && <button disabled={loading} className="link" onClick={()=>read(true)}>提交本周战力 · {power(hero)}</button>}
    <p role="status">{loading?'正在揭榜…':status}</p>
    {rows.map(row=>{
      const note=typeof row.scoreNote==='string' && /^NF1-\d{9,26}$/.test(row.scoreNote) ? row.scoreNote.slice(4) : '';
      const card=decode(note);
      const mine=row.rank===myRank;
      const practice=myRank===undefined || mine || note===code(hero);
      return <div className="rankRow platformRow" key={row.rank}><i>{row.rank}</i>
        <b>{mine?'我 · ':''}{row.nickname || '无名侠客'}</b><strong>{row.score}</strong>
        {card && power(card)===row.score ? <button onClick={()=>start(card,practice)}>{practice?'练习':'切磋'}</button> : <small>无快照</small>}</div>;
    })}
  </div>;
}

function Season({lobby}:{lobby:Lobby}) {
  const {rating,games,place,remaining,daysLeft,completed,defense}=lobby;
  const division=tier(rating);
  const placing=games<placements;
  const goals=lobby.uid===-1?tasks.slice(0,3):tasks;
  return <>
    <div className="rankScroll" data-tier={division.index}>
      <header><span>赛季还剩 {daysLeft} 天</span><span>{place[0]?'天榜第 '+place[0]+' 名':placing?'定段中 · '+games+'/'+placements:'未上榜'}</span></header>
      <strong>{valueOf(rating)}</strong><b>{placing?'定段赛':titleFor(rating,place[0])}</b>
      <progress value={placing?games:division.progress} max={placing?placements:100}/>
      <small>{placing?'再战 '+(placements-games)+' 场定段':division.next?'距'+titleFor(division.next).split(' ')[0]+' 还差 '+valueOf(division.next-rating)+' 分':'已达最高段位'}</small>
      <div><span>主动 {games} 战 {lobby.wins} 胜</span><span>今日剩 {remaining}/{rankedLimit}</span></div>
    </div>
    <details className="arenaDetails">
      <summary>论剑奖励 <span>今日 {goals.filter(([k])=>completed.includes(k)).length}/{goals.length} · 自动领取</span></summary>
      {lobby.uid!==-1 && <p>仅主动出战参与定段。守擂每日前 {defenseLimit} 场排位计分，失败扣分减半，之后只记战绩。</p>}
      <p>{lobby.uid!==-1 && <>今日守擂 {defense.games} 战 {defense.wins} 胜 · </>}北京时间零点更新</p>
      {goals.map(([k,name,item])=><div key={k}><b>{name}</b><span>{item}</span><em>{completed.includes(k)?'已领':'待完成'}</em></div>)}
      <p>定段后首次达到对应分数领取，跨赛季保留</p>
      {milestones.map(([n,item])=><div key={n}><b>{n} 分</b><span>{item}</span><em>{completed.includes(String(n))?'已领':'待完成'}</em></div>)}
    </details>
  </>;
}

function Confirm({row,lobby,busy,cancel,rank,casual}:{row:Stand;lobby:Lobby;busy:boolean;cancel:()=>void;rank:()=>void;casual?:()=>void}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{ref.current?.scrollIntoView({block:'nearest'});},[]);
  const opponent=decode(row.card)!;
  const delta=(v:'a'|'b')=>valueOf(eloPair(lobby,row,v)[0]-lobby.rating);
  return <div ref={ref} className="rankConfirm">
    <p>挑战「{displayName(opponent)}」 · {row.bot?'人机 · 模拟 '+row.games+' 场 / '+row.wins+' 胜':'擂台 '+row.ticket} · {fighter(opponent).stars} 星</p>
    <Rivalry r={row.rival}/>
    <Stats card={opponent}/>
    {row.eligible && <p>预计胜 +{delta('a')}　负 {delta('b')} 分<br/>{row.bot?'消耗 1 次排位，正常计分和发奖。':'仅你消耗 1 次机会，守方按当日保护规则计分。'}</p>}
    {row.bot && !row.eligible && <p>{!lobby.stand?'请先到排位页选择守将并摆擂':!lobby.remaining?'今日排位次数已用完':'今天已挑战过这名人机'}</p>}
    {casual && <p>约战不计分，不消耗排位次数。</p>}
    <div className="actions">
      {row.eligible && <button disabled={busy} onClick={rank}>确认排位</button>}
      {casual && <button disabled={busy} onClick={casual}>确认约战</button>}
      <button onClick={cancel}>取消</button>
    </div>
  </div>;
}

export default function Arena({invitation,clearInvitation,offline=[],heroes,active,select,client,start,play,share}:Props) {
  const {lobby,send,tab,setTab,busy,error,setError} = client;
  const [board,setBoard] = useState(!client.online && window.toy?.getRankList?-1:0);
  const [ask,setAsk] = useState<'withdraw'>();
  const [target,setTarget] = useState<Stand>();
  const mounted = useRef(true);
  useEffect(()=>{ mounted.current=true; return ()=>{mounted.current=false;}; },[]);
  const hero=heroes[active], card=code(hero), self=lobby?.stand;
  const [guard,setGuard]=useState(self?.card??card);
  useEffect(()=>{if(self) setGuard(self.card);},[self?.card]);
  const changing=!!self && guard!==self.card;
  const [batch,setBatch]=useState(0);
  const [page,setPage]=useState(0);
  const boardRef=useRef<HTMLDivElement>(null);
  const opponents=useMemo(()=>!lobby?.stand || !lobby.remaining ? [] : !batch?lobby.opponents:
    fillOpponents(lobby.nearby??lobby.opponents.filter(row=>!row.bot),lobby.rating,lobby.playedBots,batch),[lobby,batch]);
  const combined=useMemo(()=>lobby && board===0 && tab==='英雄榜' ?
    skyBoard(lobby.sky??[],!!lobby.stand && lobby.remaining>0,lobby.playedBots??[]):[],[lobby,board,tab]);
  const perPage=20, pages=Math.max(1,Math.ceil(combined.length/perPage)), currentPage=Math.min(page,pages-1);
  const visible=board===0 ? combined.slice(currentPage*perPage,(currentPage+1)*perPage) : lobby?.lists[board]??[];
  const jump=(n:number)=>{
    setPage(n);setTarget(undefined);
    boardRef.current?.scrollIntoView({block:'start'});
  };
  const pager=lobby && <div className="skyPager">
    <button disabled={!currentPage} onClick={()=>jump(currentPage-1)}>上页</button>
    <label>{currentPage*perPage+1}–{Math.min(combined.length,(currentPage+1)*perPage)} ⌄
      <select aria-label="天榜名次" value={currentPage} onChange={e=>jump(Number(e.target.value))}>
        {Array.from({length:pages},(_,i)=><option key={i} value={i}>第 {i*perPage+1}–{Math.min(combined.length,(i+1)*perPage)} 名</option>)}
      </select>
    </label>
    <button disabled={currentPage>=pages-1} onClick={()=>jump(currentPage+1)}>下页</button>
    {!!lobby.place[0] && <button onClick={()=>jump(Math.floor((lobby.place[0]-1)/perPage))}>我的</button>}
  </div>;
  const unavailable=!client.online;
  const [older,setOlder]=useState<RecordLine[]>([]);
  const [end,setEnd]=useState(false);
  useEffect(()=>{setOlder([]);setEnd(false);setTarget(undefined);},[lobby?.uid]);
  const past=new Map([...(lobby?.recent??[]),...older].map(r=>[r.id,r]));
  const reports=[...past.values(),...offline].sort((a,b)=>b.at-a.at);
  const before=past.size ? Math.min(...past.keys()) : 0;
  const summary=lobby?.summary;
  async function history() {
    const rows=(await send({op:'history',before}))?.history;
    if(rows) {
      setOlder(old=>[...old,...rows]);
      setEnd(rows.length<40);
    }
  }
  const incoming=lobby?.unread && lobby.recent.find(r=>r.side==='b');
  const legend=!!lobby && lobby.rating>=1600 && lobby.place[0]>0 && lobby.place[0]<=10;
  const through = lobby?.recent[0]?.id;
  useEffect(()=>{
    if (tab==='恩怨录' && through && lobby?.unread && !lobby.archivedUnread && client.online) void send({op:'read',through});
  },[through,tab,lobby?.unread,lobby?.archivedUnread,client.online,send]);
  function switchTo(next:typeof tab) {
    setAsk(undefined); setTarget(undefined); setTab(next); setError('');
    if (next==='排位') setBatch(0);
    if (client.online && next!=='恩怨录') void send({op:'lobby'},true);
  }
  async function fight(action: {op:'revenge'|'rematch';battle:number}|{op:'rank';target:string}|{op:'challenge';ticket:string}) {
    const request=newId();
    const response=await send(action.op==='rank' ? {...action,ticket:self!.ticket,card,request} : {...action,card,request});
    if (response?.match && mounted.current) play(response.match,false);
  }
  return <section className="arena">
    <div className="arenaHead"><h1>天下论剑</h1>
      <span>{lobby ? (!client.online?'本地排位':client.local?'本机擂台':'在线擂台')+' · Elo '+ valueOf(lobby.rating) : window.toy?.getRankList?'B 站 · 战力周榜':'离线切磋'}</span></div>
    <div className="arenaTabs">{arenaTabs.map(name=><button key={name} aria-pressed={tab===name}
      onClick={()=>switchTo(name)} disabled={busy}>{name}{name==='恩怨录' && !!lobby?.unread && <sup>{lobby.unread}</sup>}</button>)}</div>
    {client.reconnect && <button className="link" disabled={busy} onClick={client.reconnect}>在线擂台暂不可用 · 重新连接</button>}
    {!!incoming && tab!=='恩怨录' && <button className="arenaNews" onClick={()=>switchTo('恩怨录')}>
      <b>「{displayName(decode(incoming.a)!)}」前来{incoming.draft?'论剑':'挑战'} · {resultText(incoming)}</b>
      <span>{lobby?.unread} 场待阅 ›</span>
    </button>}
    <div className={'arenaHero'+(legend?' legend':'')}>
      <Name card={hero}/>
      <label>出战换将⌄<select aria-label="选择出战侠客" value={active} disabled={busy} onChange={e=>{select(Number(e.target.value));setAsk(undefined);setTarget(undefined);}}>
        {heroes.map((h,i)=><option key={i} value={i}>{displayName(h)} · {fighter(h).stars} 星</option>)}
      </select></label></div>
    {error && <p role="alert" className="arenaError">{error}</p>}
    {tab==='战书' && <Letter {...{client,hero,start,play,share,invitation,clearInvitation}}/>}
    {tab==='英雄榜' && !lobby && <PlatformBoard hero={hero} start={start}/>}
    {tab!=='战书' && tab!=='恩怨录' && !lobby && !(tab==='英雄榜' && window.toy?.getRankList) && <div className="arenaEmpty">
      <h2>静候开擂</h2>
      <p>{unavailable?'此版本尚未连接双人擂台，可在战书页使用长码切磋。':'擂台未连接，可稍后重试或使用长码。'}</p>
      {!unavailable && <button className="link" onClick={()=>send({op:'lobby'})}>重新连接</button>}</div>}
    {tab==='排位' && lobby && <>
      <div className="guardPanel">
        <div className="guardPicker">
          <span>守擂</span>
          <Name card={heroes.find(h=>code(h)===guard) ?? decode(guard)!}/>
          <label>选守将⌄<select aria-label="选择守擂侠客" value={guard} disabled={busy} onChange={e=>{
            setGuard(e.target.value);setAsk(undefined);setTarget(undefined);
          }}>
            {self && !heroes.some(h=>code(h)===self.card) && <option value={self.card}>当前守擂快照</option>}
            {heroes.map((h,i)=><option key={i} value={code(h)}>{displayName(h)} · {fighter(h).stars} 星</option>)}
          </select></label>
        </div>
        {self && !changing && <div className="guardFooter">
          <span>守擂中 · 进攻换将不影响守擂</span>
          {client.online && <button onClick={()=>switchTo('战书')}>战书 {self.ticket} ›</button>}
        </div>}
        {changing && self && <div className="guardFooter">
          <span>当前守擂 · {displayName(decode(self.card)!)}</span>
          <button onClick={()=>setGuard(self.card)}>撤销选择</button>
        </div>}
      </div>
      {changing && !ask && self && <>
        <p>{client.online?'更换守将后旧码失效，出战侠客不变。':'更换守将不影响进攻人选。'}</p>
        <button className="primary" disabled={busy} onClick={()=>send({op:'publish',card:guard})}>确认更换守将</button>
      </>}
      <Season lobby={lobby}/>
      {ask==='withdraw' ? <><p>{client.online?'撤擂后旧码失效，保留积分和战报。':'撤擂后暂时下榜，保留积分和战报。'}</p>
        <div className="actions"><button disabled={busy} onClick={async ()=>{
          setAsk(undefined);await send({op:'withdraw'});
        }}>确认撤擂</button><button onClick={()=>setAsk(undefined)}>取消</button></div></> :
      <>
      {self ? <div className="rankOpponents">
        <div className="ticketHeading"><b>选择排位对手</b>
          <button disabled={busy} onClick={()=>{setTarget(undefined);setBatch(n=>n+1);void send({op:'lobby'});}}>刷新对手</button></div>
        {!lobby.remaining ? <p>今日排位次数已用完</p> :
          opponents.map(row=><div key={row.ticket} className="rankCandidate" data-bot={!!row.bot}>
            <div className="rankRow"><Name card={decode(row.card)!}/>
              <strong><small>Elo</small> {valueOf(row.rating)}<small className="rankId">{row.bot?'人机':'擂台 '+row.ticket}</small></strong>
              <button disabled={busy} onClick={()=>{setTarget(row);setError('');}}>挑战</button>
            </div>
            {target?.ticket===row.ticket && <Confirm row={row} lobby={lobby} busy={busy} cancel={()=>setTarget(undefined)}
              rank={()=>fight({op:'rank',target:row.ticket})}/>}
          </div>)}
      </div> : <>
        <button className="primary" disabled={busy} onClick={()=>send({op:'publish',card:guard})}>摆下擂台</button>
        <p>{client.online?'摆擂七天，公开守将快照。优先推荐真人对手，空位由人机补齐。':'摆擂后可挑战千名人机，本地排位独立记录。'}</p></>}
      <small>每日主动排位 10 次，同一对手每天仅计分一次。人机分数固定。</small>
      {self && <button className="link" onClick={()=>setAsk('withdraw')}>撤下擂台</button>}</>}
    </>}
    {tab==='英雄榜' && lobby && <>
      <div className="arenaTabs minor">{boards.map((name,i)=>(client.online || !i) && <button key={name} aria-pressed={board===i}
        onClick={()=>{setBoard(i);setPage(0);setTarget(undefined);}}>{name}</button>)}
        {window.toy?.getRankList && <button aria-pressed={board===-1}
          onClick={()=>{setBoard(-1);setTarget(undefined);}}>B 站战力周榜</button>}
      </div>
      {board===-1 ? <PlatformBoard hero={hero} start={start}/> :
      <div className="boardSheet" ref={boardRef}>
        {board===1 && <small>同一对玩家每天只有首次交手计入守擂连胜</small>}
        <p>{labels[board]}　·　{lobby.place[board]?'我排第 '+lobby.place[board]+' 名':'我未上榜'}</p>
        {board===0 && <>
          <small>{client.online?'真人与 1000 名人机同榜':'本地千人天榜'} · 每页 {perPage} 位</small>
          {pager}
        </>}
        {visible.map(row=><div key={row.ticket}><div className={'rankRow'+(!board && row.place<=10 && row.rating>=1600?' legend':'')}>
          <i>{row.place}</i><Name card={(row.mine && heroes.find(h=>code(h)===row.card)) || decode(row.card)!} title={titleFor(row.rating,row.place)}/>
          <strong>{valueOf(row.value)}{row.bot && <small className="rankId">人机</small>}</strong>
          {row.mine ? <small>我</small> : <button disabled={busy} onClick={()=>{setTarget(row);setError('');}}>挑战</button>}
        </div>
        {target?.ticket===row.ticket && <Confirm row={row} lobby={lobby} busy={busy} cancel={()=>setTarget(undefined)}
          rank={()=>fight({op:'rank',target:row.ticket})} casual={row.bot?undefined:()=>fight({op:'challenge',ticket:row.ticket})}/>}</div>)}
        {board===0 && pager}
        {!visible.length && <p>虚位以待，先去摆下擂台吧。</p>}
      </div>}
    </>}
    {tab==='恩怨录' && <div className="boardSheet">
      {summary && lobby && <section className="defenseDigest">
        <header>今日守擂 <span>计分 {summary.rated}/{defenseLimit} 场</span></header>
        <div><strong>{lobby.defense.games}</strong> 战　{lobby.defense.wins} 胜　{summary.losses} 负　{lobby.defense.games-lobby.defense.wins-summary.losses} 平</div>
        <small>最长连胜 {summary.longest} 场 · 宿敌 {summary.rivals} 人 · Elo {summary.delta>0?'+':''}{valueOf(summary.delta)}</small>
        <small>积分 +{summary.points}　阅历 +{summary.xp}　{summary.rated>=defenseLimit?'今日守擂已保护':'守擂失利扣分减半'}</small>
      </section>}
      {!!lobby?.archivedUnread && through && <div className="post">
        <span>共 {lobby.unread} 条未读，其中 {lobby.archivedUnread} 条在较早战报</span>
        <button disabled={busy} onClick={()=>send({op:'read',through})}>全部已读</button>
      </div>}
      <div className="ticketHeading"><b>最近交手</b>{client.online && <button disabled={busy} onClick={()=>send({op:'lobby'})}>刷新战报</button>}</div>
      {!reports.length && <p>{client.online?'暂无交手，摆擂后可在这里查看来战者。':'暂无交手。挑战人机或接下好友长码后，可在这里回放。'}</p>}
      {reports.map(r=><div key={r.id} className="duelLog">
        <b data-won={r.victor===r.side}>{resultText(r)}</b><div>
          <strong>{r.bot?'排位 · 人机 · ':r.draft?'同包 · ':r.practice?'练习 · ':r.offline?'离线 · ':r.side==='b'?'守擂 · ':r.revenge?'复仇 · ':r.ranked?'排位 · ':'约战 · '}{displayName(decode(r.side==='a'?r.b:r.a)!)}</strong>
          <small>{new Date(r.at).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})}　{deltaText(r)}{r.coins?' · 积分 +'+r.coins:''}</small>
          {r.gifts?.length?<small>{r.gifts.join('、')}</small>:null}
          {r.promotion && <small>段位 · {r.promotion}</small>}<Rivalry r={r.rival}/></div>
        <button onClick={()=>play(r,true)}>回放</button>
        {r.offline?<button onClick={()=>start(decode(r.b)!,r.practice)}>再战</button>:
          !r.draft && !r.bot && Date.now()-r.at<7*86400000 && <button disabled={busy}
          onClick={()=>fight({op:r.side==='b'?'revenge':'rematch',battle:r.id})}>{r.side==='a'?'再战':r.victor==='a'?'复仇':'回敬'}</button>}</div>)}
      {client.online && past.size>=40 && !end && <button className="link" disabled={busy} onClick={history}>查看更早战报</button>}
      <p>{client.online && lobby?'再战或复仇将用当前出战侠客挑战对方当时的侠客，七天内有效，不计排位分。每日每对玩家限十场约战，仅首场发放对战奖励。':'本地排位保留最近四十场，离线切磋保留最近十场。'}</p>
    </div>}
  </section>;
}
