import { useDuelSound } from '../src/audio/useDuelSound';
import { audio } from '../src/audio/player';
import { battleCues } from '../src/audio/battleCues';
import type { TriadMatch } from './triad';
import { Portrait } from './CardView';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { InkStage, poseAt } from '../src/battle/InkStage';
import { stateAt, initiativeAt, statusLabels, useBattlePlayback, victoryLabels } from '../src/battle/replay';
import { decode, duel, fighter, type Card } from './game';
import { playbackBattle } from '../../../web_animation/battle/replayTiming.js';
import { waitForBattleAssets } from '../../../web_animation/battle/InkStage';

import { battleTitle, direction, extraDistance, framing, lifeTrail, recap } from './battleView';
import { inkFighter } from './inkFighter';
import { refinePose } from './inkPose';
import { stance } from './stance';
import { defense } from './defense';
import { useBattleFps } from './battleFps';
import './battle.css';

export function prepareCandidate(card:Card) {
  return waitForBattleAssets({attacker:fighter(card)});
}

type Match = ReturnType<typeof duel>;
const prepareSounds=(battle:Parameters<typeof battleCues>[0])=>audio.prepareBattle(battleCues(battle).map(c=>c.id));
// Optional ink paintings can finish decoding over the fallback strokes.
const useToyPlayback=(match:Match)=>useBattlePlayback(match,false,prepareSounds,650);
type Track = 'duel'|'rank'|'boss';
export type Report = { triad?:TriadMatch; human?:{post:import('./jianghu').Post;watch:boolean;fresh:boolean}; simulation?:boolean; music?:Track; rounds: Match[]; text: string; title: string; stars?: number; arenaReply?: string; shared?:string; challenge?:string; side?: "a"|"b"; promotion?: string };

export default function Battle({ report, back, share, challenge, footer, onFinished }: { onFinished?:(done:boolean)=>void; footer?:React.ReactNode; challenge:(digits:string)=>void; report: Report; back: () => void; share: () => void }) {
  const [copied,setCopied] = useState('');
  const [speed,setSpeed] = useState(1);
  const [at, setAt] = useState(0);
  const [review,setReview] = useState<number>();
  const [finished, setFinished] = useState(false);
  useEffect(()=>onFinished?.(finished),[finished,onFinished]);
  const pve = report.stars !== undefined;
  const message=report.shared || report.arenaReply;
  const match = playbackBattle(report.rounds[at]);
  const advance = () => {
    if (at + 1 < report.rounds.length) setAt(at + 1);
    else setFinished(true);
  };
  const outcome = report.triad ? (!report.triad.victor?'平局':report.triad.victor===report.side?'胜':'负') : report.human?.watch && match.victor ? (match.victor==='a'?'攻胜':'守胜') : pve ? (report.stars ? '通关' : '惜败') : match.victor === (report.side ?? 'a') ? '胜' : match.victor ? '负' : '平局';
  useEffect(()=>{
    if (!finished) return;
    audio.scene(outcome==='平局'||report.human?.watch ? undefined : outcome==='通关'||outcome==='胜' ? 'win':'loss');
  },[finished,outcome]);
  if (review!==undefined) return <Moment match={playbackBattle(report.rounds[review])} music={report.music} close={()=>{ audio.scene(); setReview(undefined); }}/>;
  if (finished) return <section className="results" data-outcome={outcome}>
    <small>{report.title}</small>
    {report.triad ? <TriadResult game={report.triad} outcome={outcome} side={report.side??'a'}/> : <Verdict match={report.rounds[report.rounds.length-1]} outcome={outcome}/>}
    {pve && <strong className="earnedStars" aria-label={report.stars+' 星'}>{[1,2,3].map(i=>
      <span key={i} aria-hidden>{i<=report.stars!?'★':'☆'}</span>)}</strong>}
    {report.promotion && <b className="rankPromotion">段位 · {report.promotion}</b>}
    <p>{report.text}</p>
    <div className="rounds">{report.rounds.map((r,i) => {
      const item=recap(r);
      return <button className="recapRow" key={i} onClick={()=>setReview(i)} aria-label={'回看第'+(i+1)+'场关键回合'}>
        <span>{r.attacker.name}</span><b>{!r.victor ? '平' : r.victor === (report.side ?? 'a') ? '胜' : '负'}</b><span>{r.defender.name}</span>
        <small>{item.action ? '第 '+item.action+' 手 · ' : ''}{item.label}</small>
        <i>回看 ›</i>
      </button>;
    })}</div>
    {footer}
    <button className="primary" onClick={back}>{report.triad || report.simulation || report.arenaReply || report.challenge ? '返回擂台' : pve ? '返回历练' : '回侠客录培养'}</button>
    <div className="actions"><button onClick={() => { setSpeed(1); setAt(0); setFinished(false); }}>重看比试</button>
      {report.human ? <button onClick={share}>分享战报</button> : report.challenge ? <button onClick={()=>challenge(report.challenge!)}>{report.side==='b' && match.victor==='a'?'发起复仇':'再约一战'}</button> :
        message ? <button onClick={async ()=>{
          try {await navigator.clipboard.writeText(message); setCopied('已复制，发给好友即可');}
          catch {setCopied(message);}
        }}>复制战报</button> : !pve && !report.triad && <button onClick={share}>分享战书</button>}</div>
    {copied && <p role="status" className="letterCopy">{copied}</p>}
  </section>;
  return <section className="battle">
    <h2>{report.title}</h2>
    {report.triad && <div className="triadStrip" key={'line'+at}>
      {(['a','b'] as const).map(side=><div key={side}>
        {report.triad!.teams[side].map((unit,i)=><span key={i} className={i===report.triad!.starts[at][side]?'in':i<report.triad!.starts[at][side]?'out':''}>
          <Portrait card={unit.card}/>
        </span>)}
      </div>)}
      <b>第 {at+1} / {report.rounds.length} 场</b>
    </div>}
    {pve && <small>第 {at+1} 场 · 共 {report.rounds.length} 场</small>}
    <Round finale={at===report.rounds.length-1 ? report : undefined} music={report.music} key={at} match={match} speed={speed} cycle={()=>setSpeed(speed===4 ? 1 : speed*2)} advance={advance} pve={pve||!!report.triad} skip={() => setFinished(true)} />
  </section>;
}

function TriadResult({game,outcome,side}:{game:TriadMatch;outcome:string;side:'a'|'b'}){
  const sides=[side,side==='a'?'b':'a'] as const
  const fighters=sides.flatMap(s=>game.teams[s].map((unit,i)=>({unit,side:s,kills:game.kills[s][i]})))
  const best=fighters.slice().sort((a,b)=>b.kills-a.kills||b.unit.currentHp-a.unit.currentHp)[0]
  return <div className="triadResult">
    <div className="triadVerdict" role="heading" aria-level={1}>{outcome==='胜'?'旗开得胜':outcome==='负'?'惜败':'平分秋色'}</div>
    {best.kills>0 && <strong>全场最佳 · {best.side===side?'我方':'对方'} {best.unit.name} · 击败 {best.kills} 人</strong>}
    {sides.map(s=><div key={s}><b>{s===side?'我方':'对方'}</b>
      {fighters.filter(x=>x.side===s).map(({unit,kills},i)=><span key={i}>
        <b>{unit.name}</b><small>{kills} 破 · {unit.currentHp?unit.currentHp+' 血':'退场'}</small>
      </span>)}
    </div>)}
  </div>
}

// Continue the last round's survivor beside the seal. This is only a visual
// sample of the replay and never starts a new round or awards anything.
function Verdict({match,outcome}:{match:Match;outcome:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const side=match.victor;
  const end=match.events.find(e=>e.type==='victory_start');
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d');
    if(!ctx || !side || !end) return;
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fighter=side==='a'?match.attacker:match.defender;
    const start=performance.now();
    let raf=0,last=-Infinity;
    function paint(now:number) {
      if(!reduce) raf=requestAnimationFrame(paint);
      if(!ctx || !side || !end || now-last<32) return;
      last=now;
      const t=end.time+1800+(reduce?0:now-start);
      const frame=poseAt(match,side,t,600,undefined,'mixed',true,refinePose,stance,reduce);
      ctx.setTransform(2,0,0,2,0,0);
      ctx.clearRect(0,0,560,204);
      ctx.translate(side==='a'?129:431,183);
      const scale=frame.weapon==='whip' ? .75 : frame.weapon==='spear' ? .86 : 1;
      ctx.scale(scale,scale);ctx.translate(0,-324);
      inkFighter(ctx,0,side,frame.pose,t,frame.weapon,1,0,frame.sheathed,fighter.martialArt.id||'');
    }
    paint(start);
    return ()=>cancelAnimationFrame(raf);
  },[match,side,end]);
  return <div className="verdict" data-winner={side??'draw'}>
    {side && <canvas ref={canvas} aria-hidden width={1120} height={408}/>}
    <h1>{outcome}</h1>
    {side && <small title={match.winner??''}>胜者 · {match.winner}</small>}
    <em>{side==='b'&&end?.action?'交手 '+end.action+' 回':victoryLabels[end?.victoryKind??(side?'standard':'draw')]}</em>
  </div>;
}

// A paused animation follows the replay clock, including speed changes and skips.
function EndTitle({word,elapsed}: {word:string; elapsed:number}) {
  return <div className="endInk" role="img" aria-label={word} style={{'--ink-delay': -elapsed+'ms'} as CSSProperties}>
    <div className="endScript" aria-hidden>
      <span>{word[0]}</span><span>{word[1]}</span>
      <i className="endSeal" />
    </div>
  </div>;
}

function Round({ finale, match, speed, cycle, advance, pve, skip, music }: { finale?:Report; music?:Track; match: Match; speed: number; cycle: ()=>void; advance: () => void; pve: boolean; skip: () => void }) {
  const play = useDuelSound(match,useToyPlayback(match),music);
  useEffect(() => { play.setSpeed(speed); }, [play.setSpeed,speed]);
  const title=useMemo(()=>finale && battleTitle(match,finale.side,finale.stars),[match,finale]);
  const ended=play.time>=play.duration;
  useEffect(() => { if (ended) advance(); }, [ended]);
  return <>
    <DuelView match={match} time={play.time} title={title} ready={play.assetsReady} playing={play.playing}/>
    <div className="actions">
      <button onClick={cycle}>{speed} 倍速</button>
      {pve && <button onClick={advance}>下一场</button>}
      <button onClick={skip}>跳过动画</button>
    </div>
  </>;
}

// A reproducible match, with no calls to the reward or ladder APIs.
export function Exhibition() {
  const [swordBrush,setSwordBrush]=useState(false);
  // This pair naturally lands all eight brush moves in one recorded duel.
  const match = playbackBattle(useMemo(()=>swordBrush
    ? duel(decode('2325131800234499')!,decode('6966571200235936')!,2)
    : duel(decode('208525831837')!,decode('572872332227')!,2),[swordBrush]));
  const play = useDuelSound(match,useToyPlayback(match));
  const brushHits = useMemo(()=>swordBrush ? match.defender.martialArt.moves.map(move=>
    match.events.find(e=>e.type==='attack' && e.actor==='b' && e.move===move.name &&
      match.events.some(hit=>hit.action===e.action && hit.cause==='strike' && (hit.amount??0)>0))
  ).filter(e=>e!==undefined) : [],[match,swordBrush]);
  const cues = swordBrush ? [
    ['一笔勾销',brushHits.find(e=>e.move==='一笔勾销')],
    ['有凤来仪',match.events.find(e=>e.move==='有凤来仪')],
  ] as const : [
    ['亢龙有悔',match.events.find(e=>e.move==='绝技·亢龙有悔')],
    ['白蟒索命',match.events.find(e=>e.move==='绝技·白蟒索命')],
    ['神照护心',match.events.find(e=>e.cause==='fatal_block')],
  ] as const;
  return <div className="exhibition">
    <DuelView match={match} time={play.time} ready={play.assetsReady} playing={play.playing}/>
    <input aria-label="演武进度" type="range" min={0} max={play.duration} step={1}
      value={Math.round(play.time)} onChange={e=>play.seek(e.target.valueAsNumber)}/>
    <div className="showCues">
      {swordBrush && <button onClick={()=>{play.setPlaying(false);play.seek(1550);}}>起势定格</button>}
      {cues.map(([label,event])=>event &&
      <button key={label} onClick={()=>{play.seek(event.time-(event.cause?1050:550));play.setPlaying(true);}}>{label}</button>)}
      {swordBrush && <select aria-label="判官笔选招" value="" onChange={e=>{
        play.seek(Number(e.target.value)-550); play.setPlaying(true);
      }}>
        <option disabled value="">八式</option>
        {brushHits.map(e=><option key={e.time} value={e.time}>{e.move}</option>)}
      </select>}
    </div>
    <div className="actions"><button onClick={play.replay}>从头播放</button>
      <button onClick={()=>setSwordBrush(!swordBrush)}>{swordBrush?'掌鞭对招':'剑笔对招'}</button>
      <button onClick={()=>play.time>=play.duration?play.replay():play.setPlaying(!play.playing)}>
        {play.playing?'暂停':play.time>=play.duration?'重播':'继续'}</button></div>
  </div>;
}

function DuelView({match,time,title,ready,playing}:{match:Match;time:number;ready:boolean;playing:boolean;title?:ReturnType<typeof battleTitle>}) {
  const {enabled,painted,label}=useBattleFps(match,ready && playing);
  const state=stateAt(match,time);
  const {hp,turn,logs,states,speeds}=state;
  const tracked=useMemo(()=>match.events.some(e=>e.gauge),[match]);
  const gauge=initiativeAt(match,time,state);
  const turnEnd=turn && match.events.find(e=>e.type==='turn_end' && e.action===turn.action);
  const skipped=turn && match.events.some(e=>e.type==='turn_skip' && e.action===turn.action && e.time<=time);
  const cue=direction(match,time,turn);
  const intro=turn===undefined;
  const focus=turn?.actor==='a'?62:38;
  return <>
    <div className="duelists showPair">
      {(['a','b'] as const).map(side=>{
        const f=side==='a'?match.attacker:match.defender;
        const value=Math.min(100,Math.max(0,gauge[side]));
        const acting=turn?.actor===side && time<(turnEnd?.time ?? 0);
        const phase=hp[side]<=0?'退场':state.ended || cue.finish?'收势':
          acting?(skipped?'受阻':'出招'):value>=100?'待发':'蓄势';
        const ratio=hp[side]/f.stats.hp;
        const trail=lifeTrail(match,side,time,hp[side])/f.stats.hp;
        return <div key={side} data-side={side}>
          <div className="fighterLabel">
            {f.card?<Portrait card={f.card}/>:<span className="enemySeal">{Array.from(f.name)[0]}</span>}
            <div><strong title={f.name}>{f.name}</strong><small title={f.martialArt.name}>{f.martialArt.name}</small></div>
          </div>
          <div className="vitality" role="meter" aria-label={f.name+'气血'} aria-valuemin={0} aria-valuemax={f.stats.hp} aria-valuenow={hp[side]}>
            <i style={{transform:'scaleX('+trail+')'}}/><i style={{transform:'scaleX('+ratio+')'}}/>
          </div>
          <div className="duelVitals">
            <b>{hp[side]}<span> / {f.stats.hp}</span></b>
            <small>速度 {Math.round(speeds[side] * 100) / 100}</small>
          </div>
          {tracked ? <div className="initiative" data-phase={phase}>
            <div className="actionTrack" role="progressbar" aria-label={f.name+'行动条'}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(value)}
              aria-valuetext={phase+'，行动值 '+Math.floor(gauge[side])}>
              <i style={{transform:'scaleX('+value/100+')'}}/>
            </div>
            <span>{phase} {Math.floor(gauge[side])}</span>
          </div> : <small className="noInitiative">行动值未记录</small>}
        </div>;
      })}
      <span className="crossing" aria-hidden>战</span>
    </div>
    <div className="arenaInk" data-fps={enabled || undefined}>
      <div className="arenaShot" style={cue.drain ? {filter:`grayscale(${cue.drain})`} : undefined}>
        <div className="mistBank"/>
        {!ready && <span className="inkLoading" role="status">正在铺墨 · 加载本场招式</span>}
        <InkStage battle={match} time={time} painted={painted} sceneTheme="classic"
          motionMode={turn && (turn.actor==='a'?match.attacker:match.defender).martialArt.id==='short_panguanbi'?'current':'mixed'}
          presentation={{figure:inkFighter,refinePose,stance,defense,extraDistance,
            frameScene(ctx,frames,width,reduced) {
              const {scale,offset}=framing(frames,width,reduced?0:cue.zoom,reduced ? .5 : focus/100);
              ctx.translate(offset,324*(1-scale));ctx.scale(scale,scale);
            }}}/>
      </div>
      {title && time>=title.at ? <EndTitle word={title.word} elapsed={time-title.at}/> :
        <div className="callout" data-side={cue.side} data-finish={cue.finish}>
          {cue.title&&<span>{cue.title}</span>}
        </div>}
      {painted && <span className="battleFps" ref={label} aria-hidden="true"/>}
      <div className="statusRail">{(['a','b'] as const).map(side=><span key={side}>
        {states[side].slice(-3).map(s=><i key={s}>{statusLabels[s]||s}</i>)}
      </span>)}</div>
    </div>
    <p className="battleLine">
      <span>{cue.finish?'终局':intro?'开场':'第 '+turn.action+' 手'}</span>
      {cue.finish && match.winner && match.winner+' · '}
      {cue.finish?victoryLabels[match.events.find(e=>e.type==='victory_start')?.victoryKind||'standard']:logs[logs.length-1]||'双方抱拳，准备出招'}
    </p>
  </>;
}

// Viewing a decisive exchange never calls the original settlement hooks.
function Moment({match,close,music}:{match:Match;close:()=>void;music?:Track}) {
  const play=useDuelSound(match,useToyPlayback(match),music);
  const moment=useMemo(()=>recap(match),[match]);
  useEffect(()=>{ play.seek(moment.at); },[moment]);
  return <section className="battle moment">
    <h2>关键回合</h2>
    <DuelView match={match} time={play.time} ready={play.assetsReady} playing={play.playing}/>
    <div className="actions"><button onClick={()=>{play.seek(moment.at);play.setPlaying(true);}}>再看一次</button>
      <button onClick={close}>返回战报</button></div>
  </section>;
}
