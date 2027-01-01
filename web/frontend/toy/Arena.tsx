import { fillOpponents, skyBoard } from './bots';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { code, newId, decode, displayName, fighter, oldFriends, rankedOpponent, type Card, type Hero } from './game';
import { boards, defenseLimit, preferredRange, rankRange, rankedLimit, titleFor, tier, tasks, milestones, placements, rivalry, eloPair, type Rival, type Lobby, type RecordLine, type Stand } from './ladder';
import { type ArenaClient, arenaTabs, deltaText, resultText } from './arenaClient';
import { WeeklyBoard, type useWeekly } from './WeeklyBoard';
import { challengeText, ownsLetter, readLetter, readReport, reportText } from './letters';
import { Portrait, power, Stars, Stats } from './CardView';
import { SkillBook } from './SkillBook';
import './arena.css';
import { HumanRanks,HumanHistory } from './HumanArena';
import type { Human } from './useHuman';

type Props = {
  invitation:string; clearInvitation:()=>void; offline?:RecordLine[];
  heroes: Hero[]; vault?: Hero[]; active: number; select: (i:number)=>void;
  simulate: (opponent: Card)=>void;
  client: ArenaClient; start: (opponent: Card,practice?:boolean)=>void;
  play: (match: RecordLine, replay: boolean, received?:boolean)=>void; share: ()=>void;
  weekly: ReturnType<typeof useWeekly>;
  human:Human;
  league?: ComponentType<LeagueProps>;
  trackLetter?: (step:'found'|'accept',kind:'short'|'long')=>void;
  onShareCopied?: ()=>void;
};
export type LeagueProps = Pick<Props,'client'|'heroes'|'play'|'simulate'> & {lobby:Lobby;hero:Hero};
const labels = ['赛季排位分','本周最长守擂连胜','本周击败的不同玩家','本周来战的不同玩家','历史最高 Elo','守擂侠客战力'];
const valueOf = (n:number) => n.toLocaleString('zh-CN',{maximumFractionDigits:2});
export function Name({card,title}: {card:Card;title?:string}) {
  const f = fighter(card);
  const [reading,setReading]=useState(false);
  return <div className="contestant"><Portrait card={card}/><div><b data-title={title}>{f.name}</b>
    <small><button className="readOpponent" aria-label={'查看'+f.name+'的功法'} aria-haspopup="dialog"
      onClick={()=>setReading(true)}>{f.martialArt.name} ›</button> <Stars value={f.stars}/></small></div>
    {reading && <SkillBook card={card} initial="art" close={()=>setReading(false)}/>}</div>;
}

export function Newcomer({invitation,recruit,online,reconnect,watch}:{watch:(body:string)=>void;online:boolean;reconnect?:()=>void;invitation:string;recruit:(ticket:string)=>void}) {
  const [text,setText]=useState(invitation);
  const ticket=readLetter(text);
  const short=ticket.length===6;
  const report=!!readReport(ticket);
  const valid=short ? online : !!decode(ticket) || report;
  return <section className="arena">
    <div className="arenaHead"><h1>接战书</h1><span>初入江湖</span></div>
    <div className="arenaEmpty">
      <h2>{report?'收到好友战报':valid?'战书已收下':'有朋友邀你一战？'}</h2>
      {report?<p>可以直接观战，回看不计分。</p>:<p>{online?'粘贴战书或输入挑战码':'可以粘贴整段战书或战报'}。招到第一位侠客后，回来确认对手。</p>}
      <input value={text} inputMode="numeric" maxLength={500} aria-label="好友战书" placeholder={online?"六位擂台码或长码":"好友的战书或战报"} onPaste={e=>{const raw=e.clipboardData.getData('text');e.preventDefault();setText(readLetter(raw)||raw.slice(0,500));}}
        onChange={e=>setText(e.target.value)}/>
      {text && !valid && <p role="alert">{short?'六位码仅限在线擂台，请改用好友的长码':'请核对挑战码'}</p>}
      {reconnect && <button className="link" onClick={reconnect}>重新连接在线擂台</button>}
      {report&&<button className="primary" onClick={()=>watch(ticket)}>观看战报</button>}
      <button className="primary" disabled={!!text && !valid} onClick={()=>recruit(ticket)}>{valid&&!report?'收下战书，去招募':'去招募首位侠客'}</button>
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

function Letter({client,hero,heroes,vault,start,play,share,invitation,clearInvitation,trackLetter,onShareCopied}:Pick<Props,'invitation'|'clearInvitation'|'client'|'heroes'|'vault'|'start'|'play'|'share'|'trackLetter'|'onShareCopied'> & {hero:Hero}) {
  const {send,lobby,busy,setError} = client;
  const [digits,setDigits] = useState(invitation);
  useEffect(()=>{ if (invitation) clearInvitation(); },[]);
  const [target,setTarget] = useState<Stand>();
  const [lookup,setLookup] = useState<{ticket:string;signal:AbortSignal}>();
  const [hint,setHint] = useState('');
  const [reply,setReply] = useState('');
  const self = lobby?.stand;
  const current = self?.card===code(hero);
  const received=useMemo(()=>readReport(digits),[digits]);
  const actions=useRef<HTMLDivElement>(null);
  const short = digits.length===6 && /^\d+$/.test(digits);
  const opponent = short ? (target?.ticket===digits ? decode(target.card) : null) : /^\d+$/.test(digits) ? decode(digits) : null;
  const kind=short?'short':'long';
  const practice=!!opponent && !short && ownsLetter({heroes,vault},opponent);
  const isInvite=!!opponent && !received && !practice;
  useEffect(()=>{
    if (isInvite) trackLetter?.('found',kind);
  },[isInvite,digits,kind,trackLetter]);

  useEffect(()=>{
    if (received || opponent) actions.current?.scrollIntoView({block:'nearest'});
  },[digits,!!opponent,!!received]);
  function pasteText(text:string) {
    const value = readLetter(text);
    setDigits(value);
    setReply('');
    setHint(value ? '' : '请粘贴完整战书或战报，检查版本与校验码');
  }
  useEffect(()=>{
    const press = (e:KeyboardEvent)=>{
      if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(e.key)) setDigits(prev=>(prev+e.key).slice(0,26));
      if (e.key==='Backspace') setDigits(prev=>prev.slice(0,-1));
    };
    const paste = (e:ClipboardEvent)=>{
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault(); pasteText(e.clipboardData?.getData('text') || '');
    };
    window.addEventListener('keydown',press);
    window.addEventListener('paste',paste);
    return ()=>{window.removeEventListener('keydown',press);window.removeEventListener('paste',paste);};
  },[]);
  useEffect(()=>{
    setError(''); setTarget(undefined); setLookup(undefined);
    if (!short || !client.online) return;
    const controller=new AbortController();
    const timer=setTimeout(()=>setLookup({ticket:digits,signal:controller.signal}),350);
    return ()=>{controller.abort();clearTimeout(timer);};
  },[digits,short,setError,client.online]);
  // A different arena action may own the request slot when the debounce expires.
  useEffect(()=>{
    if (!lookup || busy || lookup.signal.aborted) return;
    setLookup(undefined);
    void send({op:'lookup',ticket:lookup.ticket},false,lookup.signal).then(response=>{
      if (!lookup.signal.aborted) setTarget(response?.target);
    });
  },[lookup,busy,send]);
  async function copy() {
    if (!self) return;
    const f = fighter(decode(self.card)!);
    const text = '《名战江湖》'+f.stars+' 星「'+f.name+'」摆下擂台，一手'+f.martialArt.name+'，战力 '+power(decode(self.card)!)+'，谁来破招？擂台码【'+self.ticket+'】';
    await copyLetter(text,'已复制 · 六位码仅限连接此擂台的玩家');
  }
  async function copyLetter(text:string,message:string) {
    try { await navigator.clipboard.writeText(text); }
    catch { setReply(text); return; }
    setReply(message);
    onShareCopied?.();
  }
  async function accept() {
    if (!opponent || busy) return;
    if (isInvite) trackLetter?.('accept',kind);
    if (!short) return start(opponent,practice);
    const response=await send({op:'challenge',ticket:digits,card:code(hero),request:newId()});
    if (response?.match) play(response.match,false);
  }
  return <>
    {!hero.qqFighter && !client.online && !received && !opponent && <div className="post offlinePost">
      <span>我的战力 <strong>{power(hero)}</strong></span>
      <button onClick={()=>copyLetter(challengeText(hero),'已复制战书，发给好友即可切磋')}>复制我的战书</button>
    </div>}
    {client.online && lobby && <div className="post">
      {self ? <><span>{current?'我的擂台':displayName(decode(self.card)!)} <strong>{self.ticket}</strong></span>
        <button onClick={copy}>复制战书</button></> : <><span>发六位码，邀好友来战</span>
        <button onClick={()=>client.setTab('排位')}>去摆擂</button></>}
    </div>}
    {reply && <p className="letterCopy" role="status">{reply}</p>}
    {client.online && <Draft client={client}/>}
    <div className="letterSheet boardSheet" ref={actions}>
      <div className="ticketHeading"><b>接战书</b>
        <button className="paste" onClick={async ()=>{
          try { pasteText(await navigator.clipboard.readText()); }
          catch { setDigits('');setHint('请长按输入框，粘贴完整战书或战报'); }
        }}>粘贴战书或战报</button>
      </div>
      <div className="letterField" data-ready={!!received || !!opponent}>
        {received && <span>已收到好友战报</span>}
        <input aria-label="战书或战报" inputMode={received?'text':'numeric'} readOnly={!!received} autoComplete="off" maxLength={500}
          placeholder={client.online?'六位擂台码、战书或战报':'粘贴整段文字或输入挑战码'} value={digits}
          onChange={e=>{const raw=e.target.value;setHint('');setDigits(/^\d*$/.test(raw)?raw.slice(0,26):readLetter(raw)||raw);}}/>
        {digits && <button aria-label="清空" onClick={()=>{setDigits('');setHint('');}}>×</button>}
      </div>
      {received ? <>
        <div className="received"><Name card={decode(received.a)!}/><b>对</b><Name card={decode(received.b)!}/></div>
        <p>好友战报 · 仅回放，不计战绩和奖励</p>
        <button className="primary" onClick={()=>play(received,true,true)}>观看战报</button>
      </> : <>
        <div className="opponent" role="status">{opponent ? <><Name card={opponent}/>
          <small>战力 {power(opponent)} · {short?'约战':practice?'练习':'离线切磋'}</small></> :
          hint || (short ? client.online ? client.error ? '请核对六位码或继续输入长码' : '正在寻访擂主…' : '六位码仅限在线擂台，请粘贴完整战书' :
            digits?'战书或战报不完整，请核对内容':'识别后可查看对手的六维、武学和战力')}</div>
        {opponent && <Stats card={opponent}/>}
        {trackLetter && isInvite && <p className="offlineHint">对方离线也能接战 · 切磋不扣排位次数</p>}
        {hero.qqFighter&&opponent&&!short?<p>群侠客请使用本服六位擂台码约战，或换一位侠客接长码。</p>:
          <button className="primary" disabled={!opponent || busy} onClick={accept}>接下战书</button>}
      </>}
    </div>
    {!client.online && <p className="offlineHint">{received?'观看后可用当前侠客再约一战。':'按好友分享时的阵容切磋。打完可复制战报发给好友回看。'}</p>}
    {short && target && <Rivalry r={target.rival}/>}
    {short && target?.drafted && <button className="link" disabled={busy || !lobby?.pick} onClick={async ()=>{
      const response=await send({op:'draft',ticket:digits,request:newId()});
      if (response?.match) play(response.match,false);
    }}>{lobby?.pick?'同包对决':'对手已选将，请先在同包论剑中选将'}</button>}
    {client.online && <button className="link" onClick={share}>分享我的战书</button>}
  </>;
}

function Season({lobby}:{lobby:Lobby}) {
  const {rating,games,place,remaining,daysLeft}=lobby;
  const division=tier(rating);
  const placing=games<placements;
  return <>
    <div className="rankScroll" data-tier={division.index}>
      <header><span>赛季还剩 {daysLeft} 天</span><span>{place[0]?'天榜第 '+place[0]+' 名':placing?'定段中 · '+games+'/'+placements:'未上榜'}</span></header>
      <strong>{valueOf(rating)}</strong><b>{placing?'定段赛':titleFor(rating,place[0])}</b>
      <progress value={placing?games:division.progress} max={placing?placements:100}/>
      <small>{placing?'再战 '+(placements-games)+' 场定段':division.next?'距'+titleFor(division.next).split(' ')[0]+' 还差 '+valueOf(division.next-rating)+' 分':'已达最高段位'}</small>
      <div><span>主动 {games} 战 {lobby.wins} 胜</span><span>今日剩 {remaining}/{rankedLimit}</span></div>
    </div>
    <Rewards lobby={lobby}/>
  </>;
}

export function Rewards({lobby}:{lobby:Lobby}) {
  const {completed,defense,weekly}=lobby;
  const goals=lobby.uid===-1?tasks.slice(0,3):tasks;
  return <details className="arenaDetails">
      <summary>论剑奖励 <span>今日 {goals.filter(([k])=>completed.includes(k)).length}/{goals.length} · 自动领取</span></summary>
      {weekly && <p>每周主动排位后，下周按段位领 20 至 80 积分。{weekly.played?'本周预计 +'+weekly.projected+'。':'本周尚未出战。'}{weekly.earned>0&&'上周 +'+weekly.earned+' 已到账。'}</p>}
      {lobby.uid!==-1 && <p>仅主动出战参与定段。守擂每日前 {defenseLimit} 场排位计分，失败扣分减半，之后只记战绩。</p>}
      <p>{lobby.uid!==-1 && <>今日守擂 {defense.games} 战 {defense.wins} 胜 · </>}北京时间零点更新</p>
      {goals.map(([k,name,item])=><div key={k}><b>{name}</b><span>{item}{weekly && k==='win' && ' · 积分 +20'}</span><em>{completed.includes(k)?'已领':'待完成'}</em></div>)}
      <p>定段后首次达到对应分数领取，跨赛季保留</p>
      {milestones.map(([n,item])=><div key={n}><b>{n} 分</b><span>{item}</span><em>{completed.includes(String(n))?'已领':'待完成'}</em></div>)}
    </details>;
}

export function Confirm({row,lobby,busy,cancel,mode,confirm,joining=false}:{row:Stand;lobby:Lobby;busy:boolean;cancel:()=>void;mode:'rank'|'simulate';confirm:()=>void;joining?:boolean}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{ref.current?.scrollIntoView({block:'end'});},[]);
  const opponent=rankedOpponent(row.card)!;
  const oldFriend=oldFriends.has(row.card);
  const ranked=mode==='rank';
  const record=oldFriend?row.trial:row.bot?row:undefined;
  const origin=<>{oldFriend ? <><br/>江湖旧友 · 往日 {row.games} 战 {row.wins} 胜</>
    : !row.bot ? ' · 真人 · 擂台 '+row.ticket : null}
    {record && <><br/>天榜赛 · {record.wins} 胜 {record.draws??0} 平 {record.games-record.wins!-(record.draws??0)} 负</>}</>;
  const delta=(v:'a'|'b')=>valueOf(eloPair(lobby,row,v)[0]-lobby.rating);
  return <div ref={ref} className="rankConfirm">
    <p>挑战「{displayName(opponent)}」 · {fighter(opponent).stars} 星{origin}</p>
    <Rivalry r={row.rival}/>
    <Stats card={opponent}/>
    {ranked ? <p>预计胜 +{delta('a')}　负 {delta('b')} 分<br/>{row.bot?'消耗 1 次排位，正常计分和发奖。':'仅你消耗 1 次机会，守方按当日保护规则计分。'}</p>
      : <p>模拟不限次数，不计分、不记战绩、不发奖励。</p>}
    {joining && <p className="leagueConsent">确认后，当前侠客将公开守擂 7 天，离线也能应战。可随时撤擂。</p>}
    <div className="actions">
      <button disabled={busy} onClick={confirm}>{joining?'守擂并挑战':ranked?'确认排位':'开始模拟'}</button>
      <button disabled={busy} onClick={cancel}>取消</button>
    </div>
  </div>;
}

export default function Arena({weekly,human,invitation,clearInvitation,offline=[],heroes,vault,active,select,client,start,simulate,play,share,league:League,trackLetter,onShareCopied}:Props) {
  const {lobby,send,tab,setTab,busy,error,setError} = client;
  const [board,setBoard] = useState(0);
  const [showTraining,setTraining]=useState(false);
  const training=showTraining && tab==='英雄榜';
  useEffect(()=>{setTraining(false);},[tab]);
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
  const opponents=useMemo(()=>!lobby?.stand || !lobby.remaining ? [] :
    fillOpponents(lobby.nearby??lobby.opponents.filter(row=>!row.bot),lobby.rating,lobby.playedBots,batch),[lobby,batch]);
  const combined=useMemo(()=>lobby && (!League || training) && board===0 && tab==='英雄榜' ?
    skyBoard(lobby.sky??[]):[],[League,training,lobby,board,tab]);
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
  const [shared,setShared]=useState('');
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
  const unread=(lobby?.unread||0)+human.unread.length;
  const incoming=lobby?.unread && lobby.recent.find(r=>r.side==='b');
  const legend=!!lobby && lobby.rating>=1600 && lobby.place[0]>0 && lobby.place[0]<=10;
  const through = lobby?.recent[0]?.id;
  useEffect(()=>{
    if (tab==='恩怨录' && through && lobby?.unread && !lobby.archivedUnread && client.online) void send({op:'read',through});
  },[through,tab,lobby?.unread,lobby?.archivedUnread,client.online,send]);
  function switchTo(next:typeof tab) {
    setTraining(false);
    setAsk(undefined); setTarget(undefined); setTab(next); setError('');
    if (next==='排位') setBatch(0);
    if (client.online && next!=='恩怨录') void send({op:'lobby'},true);
  }
  async function fight(action: {op:'revenge'|'rematch';battle:number}|{op:'rank';target:string}) {
    const request=newId();
    const response=await send(action.op==='rank' ? {...action,ticket:self!.ticket,card,request} : {...action,card,request});
    if (response?.match && mounted.current) play(response.match,false);
  }
  return <section className="arena">
    <div className="arenaHead"><h1>天下论剑</h1>
      <span>{League ? lobby?'本赛季还剩 '+lobby.daysLeft+' 天':'江湖擂台':tab==='战书' && !client.online?'好友切磋 · 离线':tab==='英雄榜' && board===-1?'B 站 · 本周战力':lobby ? (!client.online?'本地排位':client.local?'本机擂台':'在线擂台')+' · Elo '+ valueOf(lobby.rating) : window.toy?.getRankList?'B 站 · 战力周榜':'离线切磋'}</span></div>
    <div className="arenaTabs">{arenaTabs.map(name=><button key={name} aria-pressed={tab===name}
      onClick={()=>switchTo(name)} disabled={busy}>{name}{name==='恩怨录' && !!unread && <sup>{unread}</sup>}</button>)}</div>
    <div className="arenaBody" key={tab}>
    {client.reconnect && <button className="link" disabled={busy} onClick={client.reconnect}>在线擂台暂不可用 · 重新连接</button>}
    {!!human.unread.length&&tab!=='恩怨录'&&<button className="arenaNews" onClick={()=>switchTo('恩怨录')}>
      <b>真人擂台 · 有人向你挑战</b><span>{human.unread.length} 场待阅 ›</span>
    </button>}
    {!!incoming && tab!=='恩怨录' && <button className="arenaNews" onClick={()=>switchTo('恩怨录')}>
      <b>「{displayName(decode(incoming.a)!)}」前来{incoming.draft?'论剑':'挑战'} · {resultText(incoming)}</b>
      <span>{lobby?.unread} 场待阅 ›</span>
    </button>}
    <div className={'arenaHero'+(legend?' legend':'')}>
      <Name card={hero}/>
      {League && <span className="leaguePower">战力 <b>{power(hero)}</b></span>}
      <label>{League?'换将⌄':'出战换将⌄'}<select aria-label="选择出战侠客" value={active} disabled={busy} onChange={e=>{select(Number(e.target.value));setAsk(undefined);setTarget(undefined);}}>
        {heroes.map((h,i)=><option key={i} value={i}>{displayName(h)} · {fighter(h).stars} 星</option>)}
      </select></label></div>
    {error && <p role="alert" className="arenaError">{error}</p>}
    {tab==='战书' && <Letter {...{client,hero,heroes,vault,start,play,share,invitation,clearInvitation,trackLetter,onShareCopied}}/>}
    {tab==='英雄榜' && !lobby && <WeeklyBoard weekly={weekly} simulate={simulate}/>}
    {tab!=='战书' && tab!=='恩怨录' && !lobby && !(tab==='英雄榜' && window.toy?.getRankList) && <div className="arenaEmpty">
      <h2>静候开擂</h2>
      <p>{unavailable?'此版本尚未连接双人擂台，可在战书页使用长码切磋。':'擂台未连接，可稍后重试或使用长码。'}</p>
      {!unavailable && <button className="link" onClick={()=>send({op:'lobby'})}>重新连接</button>}</div>}
    {League && lobby && (tab==='排位'||tab==='英雄榜') && <>
      {!training && <League {...{client,lobby,heroes,hero,play,simulate}}/>}
      {tab==='英雄榜' && <button className="link" disabled={busy} onClick={()=>{
        setTraining(!training);setBoard(0);setPage(0);setTarget(undefined);
      }}>{training?'‹ 返回真人双榜':'更多榜单 · 模拟切磋 ›'}</button>}
    </>}
    {(!League || training) && <>
    {tab==='排位' && lobby && <>
      {human.enabled&&<HumanRanks h={human} hero={hero}/>}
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
        <small>分差不超过 {rankRange} 分{client.online?' · 优先匹配 '+preferredRange+' 分内的真人':' · 本地人机'}</small>
        {!lobby.remaining ? <p>今日排位次数已用完</p> :
          !opponents.length ? <p>暂无相近分数的对手，可稍后刷新或去英雄榜模拟。</p> :
          opponents.map(row=><div key={row.ticket} className="rankCandidate" data-bot={!!row.bot}>
            <div className="rankRow"><Name card={decode(row.card)!}/>
              <strong><small>Elo</small> {valueOf(row.rating)}<small className="rankId">{row.bot?'人机':'真人 '+row.ticket}</small></strong>
              <button disabled={busy} onClick={()=>{setTarget(row);setError('');}}>挑战</button>
            </div>
            {target?.ticket===row.ticket && <Confirm row={row} lobby={lobby} busy={busy} cancel={()=>setTarget(undefined)}
              mode="rank" confirm={()=>fight({op:'rank',target:row.ticket})}/>}
          </div>)}
      </div> : <>
        <button className="primary" disabled={busy} onClick={()=>send({op:'publish',card:guard})}>摆下擂台</button>
        <p>{client.online?'摆擂七天，公开守将快照。优先推荐真人对手，空位由人机补齐。':'摆擂后可挑战分差 100 以内的人机，本地排位独立记录。'}</p></>}
      <small>每日主动排位 {rankedLimit} 次，同一对手每天仅计分一次。人机分数固定。</small>
      {self && <button className="link" onClick={()=>setAsk('withdraw')}>撤下擂台</button>}</>}
    </>}
    {tab==='英雄榜' && lobby && <>
      <div className="arenaTabs minor">{boards.map((name,i)=>(client.online || !i) && <button key={name} aria-pressed={board===i}
        onClick={()=>{setBoard(i);setPage(0);setTarget(undefined);}}>{name}</button>)}
        {window.toy?.getRankList && <button aria-pressed={board===-1}
          onClick={()=>{setBoard(-1);setTarget(undefined);}}>B 站战力周榜</button>}
      </div>
      {board===-1 ? <WeeklyBoard weekly={weekly} simulate={simulate}/> :
      <div className="boardSheet" ref={boardRef}>
        {board===1 && <small>同一对玩家每天只有首次交手计入守擂连胜</small>}
        <p>{labels[board]}　·　{lobby.place[board]?'我排第 '+lobby.place[board]+' 名':'我未上榜'}</p>
        <small>榜上模拟不计分，上分请到「排位」。</small>
        {board===0 && <>
          <br/><small>{client.online?'擂台天榜':'本地天榜'} · 共 {combined.length} 位 · 每页 {perPage} 位</small>
          {pager}
        </>}
        {visible.map(row=><div key={row.ticket}><div className={'rankRow'+(!board && row.place<=10 && row.rating>=1600?' legend':'')}>
          <i>{row.place}</i><Name card={(row.mine && heroes.find(h=>code(h)===row.card)) || rankedOpponent(row.card)!} title={titleFor(row.rating,row.place)}/>
          <strong>{valueOf(row.value)}{!row.mine && <small className="rankId">{row.bot?'人机':oldFriends.has(row.card)?'旧友':'真人'}</small>}</strong>
          {row.mine ? <small>我</small> : <button disabled={busy} onClick={()=>{setTarget(row);setError('');}}>模拟</button>}
        </div>
        {target?.ticket===row.ticket && <Confirm row={row} lobby={lobby} busy={busy} cancel={()=>setTarget(undefined)}
          mode="simulate" confirm={()=>simulate(rankedOpponent(row.card)!)}/>}</div>)}
        {board===0 && pager}
        {!visible.length && <p>虚位以待，先去摆下擂台吧。</p>}
      </div>}
    </>}
    </>}
    {tab==='恩怨录' && human.enabled&&<HumanHistory h={human}/>}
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
      <div className="ticketHeading"><b>{human.enabled?'本地交手':'最近交手'}</b>{client.online && <button disabled={busy} onClick={()=>send({op:'lobby'})}>刷新战报</button>}</div>
      {shared && <p className="letterCopy" role="status">{shared}</p>}
      {!reports.length && <p>{client.online?'暂无交手，摆擂后可在这里查看来战者。':'暂无交手。打过排位或接下好友长码后，可在这里回放。'}</p>}
      {reports.map(r=><div key={r.id} className="duelLog">
        <b data-won={r.victor===r.side}>{resultText(r)}</b><div>
          <strong>{r.bot?'排位 · 人机 · ':r.draft?'同包 · ':r.practice?'练习 · ':r.offline?'离线 · ':r.side==='b'?'守擂 · ':r.revenge?'复仇 · ':r.ranked?'排位 · ':'约战 · '}{displayName(rankedOpponent(r.side==='a'?r.b:r.a)!)}</strong>
          <small>{new Date(r.at).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})}　{deltaText(r)}{r.coins?' · 积分 +'+r.coins:''}</small>
          {r.gifts?.length?<small>{r.gifts.join('、')}</small>:null}
          {r.promotion && <small>段位 · {r.promotion}</small>}<Rivalry r={r.rival}/></div>
        {r.offline && <button aria-label="分享战报" onClick={async()=>{
          const text=reportText(r);
          try {await navigator.clipboard.writeText(text);setShared('已复制战报，好友粘贴后可回看');}
          catch {setShared(text);}
        }}>分享</button>}
        <button onClick={()=>play(r,true)}>回放</button>
        {r.offline?<button onClick={()=>start(decode(r.b)!,r.practice)}>再战</button>:
          !r.draft && !r.bot && !oldFriends.has(r.b) && Date.now()-r.at<7*86400000 && <button disabled={busy}
          onClick={()=>fight({op:r.side==='b'?'revenge':'rematch',battle:r.id})}>{r.side==='a'?'再战':r.victor==='a'?'复仇':'回敬'}</button>}</div>)}
      {client.online && past.size>=40 && !end && <button className="link" disabled={busy} onClick={history}>查看更早战报</button>}
      <p>{client.online && lobby?'再战或复仇将用当前出战侠客挑战对方当时的侠客，七天内有效，不计排位分。每日每对玩家限十场约战，仅首场发放对战奖励。':'本地排位保留最近四十场，离线切磋保留最近十场。'}</p>
    </div>}
    </div>
  </section>;
}
