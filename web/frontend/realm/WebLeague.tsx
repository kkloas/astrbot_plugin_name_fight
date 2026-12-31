import {useEffect, useMemo, useRef, useState} from 'react';
import {Confirm, Name, Rewards, type LeagueProps} from '../toy/Arena';
import {fillOpponents} from '../toy/bots';
import {code, decode, displayName, newId, rankedOpponent} from '../toy/game';
import {inRankRange, placements, rankedLimit, rankRange, tier, titleFor, type Lobby, type Stand} from '../toy/ladder';
import './web-league.css';

const fmt=(score:number)=>score.toLocaleString('zh-CN',{maximumFractionDigits:2});

function Crest({index}:{index:number}) {
  return <svg aria-hidden="true" viewBox="0 0 80 84" className="leagueCrest">
    <path d="M40 3 70 17 70 52Q63 67 40 81Q17 67 10 52V17Z" fill="#153c38" stroke="#d5a858" strokeWidth="2"/>
    <path d="M40 8 65 20V51Q58 64 40 75Q22 64 15 51V20Z" fill="none" stroke="#f4d497" strokeWidth=".8"/>
    <path d="M4 20 8 29V55L2 45M76 20 72 29V55L78 45" fill="#e7c587"/>
    {[0,1].map(i=><g key={i} transform={i?'translate(80 0) scale(-1 1)':''}>
      <path d="m21 18 9 5 22 24-4 4-22-24Z" fill="#ffedbc" stroke="#b68a4b"/>
      <path d="m44 54 11-11m-5 6 9 9" stroke="#e6b468" strokeWidth="3"/>
      <circle cx="59" cy="58" r="2.2" fill="#fce4b3"/>
    </g>)}
    <path d="M40 13l3 5-3 5-3-5Z" fill="#f7d38a"/>
    {Array.from({length:index+1},(_,i)=><path key={i} transform={'translate('+(40+(i-index/2)*5)+' 62)'} d="M0 -3 2 0 0 3 -2 0Z" fill="#ffe3a4"/>)}
  </svg>;
}

function Summary({lobby}:{lobby:Lobby}) {
  const {rating,games,wins,sky}=lobby,division=tier(rating),placing=games<placements;
  const place=sky.find(row=>row.mine)?.place;
  const rules=useRef<HTMLDialogElement>(null);
  return <>
    <div className="leagueBanner">
      <div className="leagueRank">
        <Crest index={placing?0:division.index}/>
        <div className="leagueTitle">
          <small>{placing?'主动出战 '+games+' / '+placements:'赛季段位'}</small>
          <b>{placing?'定段赛':titleFor(rating,lobby.place[0])}</b>
          <div><i style={{width:(placing?games/placements*100:division.progress)+'%'}}/></div>
        </div>
        <div className="leagueScore"><small>论剑分 <button aria-label="论剑规则" onClick={()=>rules.current?.showModal()}>?</button></small>
          <b>{fmt(rating)}</b></div>
      </div>
      <div className="leagueStats">
        <div><small>真人排名</small><b>{place?'第 '+place+' 名':placing?'定段中':'未守擂'}</b></div>
        <div><small>赛季主动战绩</small><b>{games?games+' 战 '+wins+' 胜':'暂无对局'}</b></div>
        <div><small>胜率</small><b>{games?Math.round(wins/games*100)+'%':'—'}</b></div>
      </div>
    </div>
    <dialog ref={rules} className="leagueRules" aria-label="论剑规则">
      <h2>论剑规则</h2>
      <p><b>论剑分</b>　新手从 1,200 分起步，主动出战三场定段。胜强者多加分，负弱者多扣分。每赛季 28 天，换季时与 1,200 分的差距减半。</p>
      <p><b>战力</b>　按侠客六维估算，取气血、攻击×4、防御×3、速度×3、暴击×6、闪避×6 之和。排名看守将，换出战侠客不影响守擂。</p>
      <p><b>排位</b>　每天可主动挑战 {rankedLimit} 场，同一对手每天只计一次。分差不超过 {rankRange} 分，真人优先。人机也计分发奖，不占真人榜名次。</p>
      <p><b>守擂</b>　首次确认挑战后公开守将七天，也可主动摆擂。撤擂或更换守将后旧码失效，成绩保留。每日前五场防守计分，失利扣分减半。</p>
      <p><b>积分</b>　每日主动排位首胜额外 +20。每周主动排位，下周按段位领 20 至 80 积分。北京时间周一零点结算。</p>
      <button className="primary" onClick={()=>rules.current?.close()}>知道了</button>
    </dialog>
  </>;
}

function Guard({client,lobby,hero,heroes}:Pick<LeagueProps,'client'|'lobby'|'hero'|'heroes'>) {
  const {busy,send,setTab}=client;
  const self=lobby.stand;
  const [guard,setGuard]=useState(self?.card);
  const [leaving,leave]=useState(false);
  useEffect(()=>{setGuard(self?.card);leave(false);},[self?.ticket]);
  if (!self) return <div className="leagueHost">
    <span>只想邀好友？公开守擂 7 天，生成六位码。</span>
    <button disabled={busy} onClick={()=>send({op:'publish',card:code(hero)})}>摆下擂台</button>
  </div>;
  const chosen=guard??self.card;
  return <details className="arenaDetails leagueGuard">
    <summary>守擂中 · {displayName(heroes.find(h=>code(h)===self.card)??decode(self.card)!)} <span>换将或撤擂</span></summary>
    <div className="guardPicker">
      <Name card={heroes.find(h=>code(h)===chosen)??decode(chosen)!}/>
      <label>选守将⌄<select aria-label="选择守擂侠客" value={chosen} disabled={busy} onChange={e=>{setGuard(e.target.value);leave(false);}}>
        {!heroes.some(h=>code(h)===self.card) && <option value={self.card}>当前守擂快照</option>}
        {heroes.map((h,i)=><option key={i} value={code(h)}>{displayName(h)}</option>)}
      </select></label>
    </div>
    {chosen!==self.card ? <>
      <p>更换守将后，旧码失效，重新守擂七天。</p>
      <div className="actions">
        <button disabled={busy} onClick={()=>send({op:'publish',card:chosen})}>确认更换守将</button>
        <button disabled={busy} onClick={()=>setGuard(self.card)}>取消</button>
      </div></> : leaving ? <>
      <p>撤擂后，六位码失效并暂时下榜，成绩与战报保留。</p>
      <div className="actions">
        <button disabled={busy} onClick={()=>send({op:'withdraw'})}>确认撤擂</button>
        <button disabled={busy} onClick={()=>leave(false)}>取消</button>
      </div></> :
      <div className="guardFooter">
        <button disabled={busy} onClick={()=>setTab('战书')}>战书 {self.ticket} ›</button>
        <button disabled={busy} onClick={()=>leave(true)}>撤下擂台</button>
      </div>}
  </details>;
}

export function WebLeague({client,lobby,hero,heroes,play,simulate}:LeagueProps) {
  const {send,busy,tab,setTab,setError}=client;
  const {weekly,remaining,completed,sky,lists,stand,rating,games}=lobby;
  const [power,setPower]=useState(false);
  const [batch,setBatch]=useState(0);
  const [limit,show]=useState(20);
  const [target,select]=useState<string>();
  const card=code(hero),ranking=tab==='排位';
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  useEffect(()=>{select(undefined);},[card]);
  const opponents=useMemo(()=>remaining?fillOpponents(lobby.nearby??lobby.opponents,rating,lobby.playedBots,batch):[],
    [lobby,rating,remaining,batch]);
  const division=tier(rating);
  const board=power?lists[5]:sky;
  function choose(row?:Stand) {
    setError('');
    select(row?.ticket);
  }
  function refresh() {
    choose();setBatch(n=>n+1);void send({op:'lobby'});
  }
  async function challenge(row:Stand) {
    if (busy) return;
    let ticket=stand?.ticket;
    if (!ticket) {
      ticket=(await send({op:'publish',card}))?.lobby?.stand?.ticket;
      if (!ticket || !mounted.current) return;
    }
    const result=await send({op:'rank',ticket,target:row.ticket,card,request:newId()});
    if (!mounted.current) return;
    if (result?.match) play(result.match,false);
    else {
      select(undefined);
      void send({op:'lobby'},true);
    }
  }
  function entry(row:Stand,place?:number,score=row.rating) {
    const mine=stand?.ticket===row.ticket;
    const active=!!remaining && row.eligible && !mine;
    const opponent=(mine && heroes.find(h=>code(h)===row.card)) || rankedOpponent(row.card)!;
    const opened=target===row.ticket;
    return <div key={row.ticket} className={ranking?'rankCandidate':'leagueEntry'} data-mine={mine} data-bot={!!row.bot}>
      <div className="rankRow">
        {place && <i data-place={place}>{place}</i>}
        <Name card={opponent}/>
        <strong>{fmt(score)}<small className="rankId">{ranking?row.bot?'人机':'真人':power?'战力':'论剑分'}</small></strong>
        {mine?<span>我</span>:<button className="leagueDuel" data-active={active} aria-expanded={opened}
          disabled={busy} onClick={()=>choose(opened?undefined:row)}>{active?'挑战':'模拟'}</button>}
      </div>
      {opened && !mine && <>
        {!active && <small>{!remaining?'今日排位次数已用完':!inRankRange(row.rating,rating)?'超出排位分差':'今日已交手'} · 可模拟切磋</small>}
        <Confirm row={row} lobby={lobby} busy={busy} mode={active?'rank':'simulate'} joining={active && !stand}
          cancel={()=>choose()} confirm={()=>active?challenge(row):simulate(opponent)}/>
      </>}
    </div>;
  }
  return <div className="webLeague">
    <Summary lobby={lobby}/>
    <div className="leagueMeta">
      <span>{games<placements?'再战 '+(placements-games)+' 场定段':division.next?'晋升'+titleFor(division.next).split(' ')[0]+' 还差 '+fmt(division.next-rating)+' 分':'已达最高段位'}</span>
      <button disabled={busy} onClick={refresh}><span aria-hidden="true">↻</span>{ranking?'刷新对手':'刷新榜单'}</button>
    </div>
    {ranking ? <>
      <div className="leaguePrizes">
        <span>{completed.includes('win')?'今日首胜已领':'首胜 +20 积分'}</span>
        {weekly && <span>{weekly.played?'本周预计 +'+weekly.projected:'每周段位奖 +20～80'}</span>}
      </div>
      <div className="leagueActions">
        <button className="leagueFind" disabled={busy||!opponents.length} onClick={()=>choose(opponents[0])}>寻找对手</button>
        <span>今日可战 <b>{remaining}</b> / {rankedLimit}</span>
      </div>
      <div className="leagueRows">
        <div className="leagueHeading"><b>推荐对手</b><span>真人优先 · 人机补位</span></div>
        {!remaining?<p>今日排位已满，明日零点再来。</p>:opponents.length?opponents.map(row=>entry(row)):<p>暂无相近分数的对手，可刷新或去英雄榜模拟切磋。</p>}
      </div>
      <Guard {...{client,lobby,hero,heroes}}/>
      <Rewards lobby={lobby}/>
    </> : <>
      <div className="leagueTabs">{['论剑榜','战力榜'].map((name,i)=>
        <button key={name} aria-pressed={power===!!i} disabled={busy} onClick={()=>{setPower(!!i);show(20);choose();}}>{name}</button>)}</div>
      <div className="leagueRows">
        <div className="leagueHeading">
          <b>{power?'真人守将 · 前 30':'本赛季 · 真人'}</b>
          <span>{power?lobby.place[5]?'我排第 '+lobby.place[5]+' 名':'按守将战力排序':'主动三场定段上榜'}</span>
        </div>
        {board.slice(0,limit).map(row=>entry(row,row.place,row.value))}
        {board.length>limit && <button className="link" onClick={()=>show(limit+20)}>查看更多</button>}
        {!board.length && <p>{power?'尚无人守擂，快来占个席位。':'尚无人定段，先去排位一试身手。'}</p>}
      </div>
      <button className="link" disabled={busy} onClick={()=>setTab('排位')}>去排位寻找对手 ›</button>
    </>}
  </div>;
}
