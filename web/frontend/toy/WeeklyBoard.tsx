import { useEffect, useMemo, useRef, useState } from 'react';
import { code, decode, power, validCard, type Card } from './game';
import { dateIndex } from './ladder';
import { allowArenaSession, isToyPreview, toyErrorReason, type ToyRank } from './platform';
import { timed } from './cloud';
import { Stats } from './CardView';

const board = 1;
const period = 'week';

// Keep this at app level: opening another tab or switching the attack hero
// must not submit the same snapshot again. The platform owns the weekly best.
export function useWeekly(heroes:Card[], conflict:boolean) {
  const sdk=window.toy;
  const writable=!conflict && !isToyPreview() && allowArenaSession() && !!sdk?.submitScore && !!sdk.getRankList;
  const week=Math.floor((dateIndex(Date.now())+3)/7);
  const best=useMemo(()=>{
    let score=0, note='';
    for (const h of heroes) {
      const n=power(h);
      if (n>score) { score=n; note='NF1-'+code(h); }
    }
    return {score,note};
  },[heroes]);
  const [sent,setSent]=useState({week,score:0,at:0});
  const [error,setError]=useState('');
  useEffect(()=>setError(''),[week,best.score]);
  const [busy,setBusy]=useState(false);
  const current=useRef({writable,week});
  current.current={writable,week};
  const needed=writable && best.score>(sent.week===week?sent.score:0);
  useEffect(()=>{
    if (!needed || busy || error) return;
    const timer=setTimeout(async()=>{
      if (!sdk?.submitScore) return;
      setBusy(true);
      setError('');
      try {
        // A reload must not repost an already-recorded weekly high. Some
        // older SDKs only return a rank, in which case submitScore keeps max.
        if ((sent.week!==week || !sent.score) && sdk.getMyRank) {
          const me=await timed(sdk.getMyRank({board,period}),3500).catch(e=>{
            if(e?.type!=='unsupported') throw e;
          });
          if (me?.ranked && typeof me.score==='number' && Number.isFinite(me.score) && me.score>=best.score) {
            setSent({week,score:me.score,at:0});
            return;
          }
        }
        if (!current.current.writable || current.current.week!==week) return;
        await timed(sdk.submitScore({board,score:best.score,scoreNote:best.note}),5000);
        setSent({week,score:best.score,at:Date.now()});
      } catch(e) { if(current.current.week===week) setError(toyErrorReason(e)); }
      finally { setBusy(false); }
    },600);
    return ()=>clearTimeout(timer);
  },[needed,week,best.score,best.note,sdk,sent,busy,error]);
  useEffect(()=>{
    if (!error || !needed) return;
    const again=()=>setError('');
    window.addEventListener('online',again);
    return ()=>window.removeEventListener('online',again);
  },[error,needed]);
  return {week,score:best.score,sent:sent.week===week?sent.at:0,writable,needed,busy,error,retry:()=>setError('')};
}

export function WeeklyBoard({weekly,simulate}:{weekly:ReturnType<typeof useWeekly>;simulate:(card:Card)=>void}) {
  const sdk=window.toy;
  const [rows,setRows]=useState<ToyRank[]>([]);
  const [myRank,setMyRank]=useState<number>();
  const [status,setStatus]=useState('');
  const [loading,setLoading]=useState(false);
  const [selected,select]=useState<number>();
  const [request,refresh]=useState(0);
  const [lastRead,setLastRead]=useState(0);
  const last=useRef(0);
  const details=useRef<HTMLDivElement>(null);
  useEffect(()=>{details.current?.scrollIntoView({block:'nearest'});},[selected]);
  const reload=()=>refresh(n=>n+1);
  useEffect(()=>{setRows([]);setMyRank(undefined);setStatus('');setLastRead(0);},[weekly.week]);
  useEffect(()=>{
    if (!sdk?.getRankList) return;
    let live=true;
    async function read() {
      if (!sdk?.getRankList || document.hidden) return;
      last.current=Date.now();
      select(undefined);
      setLoading(true);
      try {
        const list=await timed(sdk.getRankList({board,period,limit:20,withScoreNote:true}),5000);
        if(!Array.isArray(list)) throw Error('榜单格式错误');
        if(!live) return;
        let me;
        try { if (sdk.getMyRank) me=await timed(sdk.getMyRank({board,period}),3500); } catch { /* no rewards without identity */ }
        if (!live) return;
        const rank=me?.ranked===false?0:me?.ranked && Number.isInteger(me.rank) && me.rank>0?me.rank:undefined;
        setRows(list.filter(r=>r && Number.isInteger(r.rank) && r.rank>0 && Number.isFinite(r.score)));
        select(undefined);
        setMyRank(rank);
        setLastRead(Date.now());
        setStatus(rank===undefined?'个人名次暂不可用，仅可练习':rank?'本周第 '+rank+' 名':'本周暂无个人名次');
      } catch(e) {
        if (!live) return;
        setRows([]);setMyRank(undefined);setLastRead(0);
        setStatus('战力周榜 · '+toyErrorReason(e));
      } finally { if(live) setLoading(false); }
    }
    void read();
    const visible=()=>{if(!document.hidden && Date.now()-last.current>=5000) reload();};
    document.addEventListener('visibilitychange',visible);
    // A just-submitted score can take a few seconds to reach the read cache.
    const delay=weekly.sent+5500-Date.now();
    const timer=delay>0?setTimeout(visible,delay):undefined;
    return ()=>{live=false;clearTimeout(timer);document.removeEventListener('visibilitychange',visible);};
  },[sdk,weekly.sent,weekly.week,request]);
  if (!sdk?.getRankList) return <p>请在 B 站 Toy 内打开战力周榜。</p>;
  return <div className="boardSheet weeklyBoard">
    <h2>真人战力周榜</h2>
    <p>{isToyPreview()?'预览仅可查榜，不上报战力。':!weekly.writable?'当前仅可查榜，未上报战力。':
      '自动提交侠客录最高战力 · '+weekly.score+'，每周保留最高分。'}</p>
    {weekly.writable && weekly.needed && (weekly.error && !weekly.busy ?
      <button className="link" onClick={weekly.retry}>上报失败 · {weekly.error} · 重试</button> : <small>正在同步战力…</small>)}
    <div className="ticketHeading"><span role="status">{loading?'正在揭榜…':status}</span>
      <button disabled={loading} onClick={reload}>刷新榜单</button></div>
    {!loading && !!lastRead && !rows.length && <p>本周还没有玩家上榜</p>}
    {!loading && rows.map(row=>{
      const note=typeof row.scoreNote==='string' && /^NF1-\d{9,26}$/.test(row.scoreNote) ? row.scoreNote.slice(4) : '';
      const card=decode(note);
      const mine=row.rank===myRank;
      const available=card && validCard(card) && power(card)===row.score;
      return <div key={row.rank}><div className="rankRow platformRow"><i>{row.rank}</i>
        <b>{mine?'我 · ':''}{typeof row.nickname==='string' && row.nickname || '无名侠客'}</b><strong>{row.score}</strong>
        {available ? <button aria-expanded={selected===row.rank} onClick={()=>select(selected===row.rank?undefined:row.rank)}>
          {selected===row.rank?'收起':'模拟'}</button> : <small>无快照</small>}</div>
        {available && selected===row.rank && <div className="weeklyOpponent" ref={details}>
          <Stats card={card}/>
          <button className="primary" onClick={()=>simulate(card)}>开始模拟</button>
        </div>}</div>;
    })}
    <p>仅展示 B 站本周前 20 名。模拟不计分、不记战绩、不发奖励。</p>
  </div>;
}
