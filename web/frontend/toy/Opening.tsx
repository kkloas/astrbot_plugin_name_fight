import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../src/audio/player';
import { RareReveal } from './RareReveal';
import { burst, burstEpoch } from './drawBursts';
import { editions, fivePoints, focusLabels, starRates, innateChance, fighter, type Card, type Stats as Values } from './game';
import { packModes, packLevels, canOpen, type PackMode, type Save, day, bonus, levelCost, breakthroughLevel, firstBoss, firstFateLevel, fateInterval } from './progress';
import { dailyTrainingXP } from './pve';
import { grade, Portrait, portraitSrc, Stats, Stars, tiers } from './CardView';
import { cover, prepareImage, seal, useArtwork, useCardBack } from './artwork';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const packs = { ...editions, special: { name:'特殊', size:1, cost:0, title:'群英拜会' } };

export function PackOdds({save}: {save:Save}) {
  return <div className="packOdds">
    <strong>首包就有机会抽到五星、六星</strong>
    <div className="packPath">{packModes.map(k =>
      <span key={k} className={canOpen(save,k) ? 'available' : ''}>
        <b>{packs[k].name}</b>{canOpen(save,k) ? '已开' : packLevels[k]+' 级'}
      </span>)}</div>
    <p>侠客、五连、十连、定向 · 单卡基础概率</p>
    <div className="oddsGrid">{starRates.map(([stars,weight])=>
      <span key={stars} className={'grade'+Math.floor(stars)}>{stars} 星<b>{weight/100}%</b></span>)}</div>
    <p>五连保底三星半，十连保底四星。未达标则末张补足。每 {packLevels.focus} 级送定向令，同星同功法取三份六维中偏好项最高的一份。</p>
    <p><b>特殊召唤令 · 必得五星</b><br/>
      {packLevels.special} 级或首通 1-6 开放，各送一枚。开放后可用 800 积分兑换。暂存保留同一位侠客，入库或确认放弃消耗一枚令。</p>
    <p><b>天命包 · 三选一</b><br/>
      {firstFateLevel} 级首送，此后每 {fateInterval} 级送一包。每张五星 {(1-innateChance)*100}%，六星 {innateChance*100}%，整包抽到六星约 {((1-(1-innateChance)**editions.fate.size)*100).toFixed(3)}%。</p>
    <small>Lv.{save.level}　·　{breakthroughLevel} 级可用破境丹升六星</small>
  </div>;
}

export function Pack({ save, open, done, sound, shop, initial, guide, checkIn, earn, energyCost, rankedLeft }: {
  save: Save; open: (kind: PackMode, focus: keyof Values) => void | Promise<boolean>; done: (kind: PackMode) => void;
  sound: boolean; shop: () => void; initial: PackMode; guide: () => void;
  checkIn: () => void; earn: (where:'journey'|'duel',kind:PackMode) => void;
  energyCost: number; rankedLeft?: number;
}) {
  const [kind,setKind] = useState<PackMode>(save.pending?.kind ?? (canOpen(save,initial) || (initial==='special' && save.summon) ? initial : 'trio'));
  const [focus,setFocus] = useState<keyof Values>(save.pending?.focus ?? 'atk');
  const [tearing, setTearing] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const cancel = useRef(false);
  const timeout = useRef<number>();
  const packRef = useRef<HTMLButtonElement>(null);
  const foil=useArtwork(cover(kind==='trio'),'high');
  const back=useCardBack(packRef);
  useEffect(()=>{
    const cards=kind==='special' ? (save.summon ? [save.summon] : []) : save.pending?.cards;
    if(!cards) return;
    const heroes=cards.map(c=>fighter(c));
    if (heroes.some(h=>h.stars>=5)) void prepareImage(seal(),'high').catch(()=>{});
    for(const hero of heroes) void prepareImage(portraitSrc(hero.portrait),hero.stars>=5?'high':'auto').catch(()=>{});
  },[kind,save.pending,save.summon]);
  useEffect(() => () => clearTimeout(timeout.current), []);
  const pending = !!(save.pending || save.hand || save.forged);
  const {name, cost, size, title} = packs[kind];
  const counts = {focus:save.bag.focus_token, special:save.bag.special_summon_token, fate:save.fatePacks};
  const count = kind==='trio' || kind==='five' || kind==='ten' ? save.packs : counts[kind];
  // A draw already paid for on an older version can always be finished.
  const visible = packModes.filter(k => canOpen(save,k) || k === save.pending?.kind || (k === 'special' && save.summon));
  const next = packModes.find(k => !visible.includes(k));
  const locked = kind === 'fate' && !count;
  const short = count < (cost || 1);
  const missingPoints = kind==='five' ? Math.max(0,fivePoints-save.coins) : 0;
  const supply = !pending && cost>0 && (short || missingPoints>0);
  const freeSupply = supply && save.signed < day();
  const rankFirst = save.energy<energyCost && rankedLeft!==0;
  const need = short && missingPoints ? (cost-count)+'包和'+missingPoints+'积分' :
    short ? (cost-count)+' 包' : missingPoints+' 积分';
  const unlock = next && packLevels[next]===save.level+1 ? packs[next].name : '';
  const canSwitch = !save.heroes.length && save.packs>0;
  const shortage = short ? missingPoints ? '包和积分不足' : '卡包不足' : '积分不足';
  const supplyLabel = freeSupply ? '签到领 50 积分和 2 包' :
    !save.heroes.length ? canSwitch ? '改开三连' : '去商店补充侠客包' :
    shortage + (rankFirst ? ' · 打擂台' : ' · 去历练');
  const rankHint = rankedLeft===0 ? '今日排位已用完' : '排位得积分和阅历';
  const earningHint = rankFirst ? rankHint : save.energy<energyCost ? '体力不足' :
    save.trainedToday ? '通关得积分和阅历' : '今日首练额外 +'+dailyTrainingXP+' 阅历';
  // Tapping the cover and swiping the seam must follow the same primary action.
  function replenish() {
    if (freeSupply) return checkIn();
    if (!save.heroes.length) return canSwitch ? setKind('trio') : shop();
    earn(rankFirst ? 'duel' : 'journey',kind);
  }
  const description = {
    trio: '三侠选一 · 选定属性后再取名',
    five: '1 包 + ' + fivePoints + ' 积分 · 五选一，保底三星半',
    ten: '十选一 · 至少一位四星或以上',
    focus: '三侠选一 · 所选属性取三次最高值',
    special: save.summon ? '已保留上次候选，暂未扣令' : '首通 1-6、升至 10 级各送一令',
    fate: '三选一 · 每张五星起，天生六星 ' + (innateChance * 100) + '%',
  }[kind];
  async function rip() {
    if (tearing) return;
    if (pending || (kind==='special' && save.summon)) return done(kind);
    if (locked || !visible.includes(kind)) return;
    if (supply) return replenish();
    if (short) return shop();
    const opened=open(kind,focus);
    if(opened && !(await opened))return;
    if(!packRef.current)return;
    setTearing(true);
    if (sound) void audio.play('pack',.74);
    const box = packRef.current!.getBoundingClientRect();
    burst(5, (box.x + box.width * .5) / innerWidth, (box.y + 30) / innerHeight);
    timeout.current = window.setTimeout(()=>done(kind), reduced() ? 0 : 980);
  }
  return <section className={'opening' + (tearing ? ' tearing' : '')}
    style={{'--crane':back||'none','--foil':foil||'none'} as React.CSSProperties}>
    <h1>开包入江湖</h1>
    <div className="packKinds">{visible.map(k =>
      <button key={k} aria-pressed={kind===k} disabled={tearing || pending && kind!==k}
        onClick={()=>setKind(k)}>{visible.length === 1 ? '侠客 · 三连' : packs[k].name}
        {(k==='focus' || k==='special' || k==='fate') && counts[k]>0 && <i aria-hidden/>}</button>)}
      {next && <button className="packNext" onClick={guide} disabled={tearing} aria-label={'查看解锁进度，'+packLevels[next]+' 级开放'+packs[next].name}>
        <small>{packLevels[next]} 级{visible.length < 4 && '解锁'}</small>{packs[next].name} ›</button>}</div>
    <p>{pending && !tearing ? save.forged ? '侠客已取名，等待入库' : '本包已保存，继续完成招募' : description}</p>
    <button ref={packRef} className={'bundle ' + kind} aria-label={'拆开' + name + '包'} disabled={tearing || !pending && locked}
      style={{ '--drag': drag } as React.CSSProperties}
      onPointerDown={e => {
        start.current = e.clientX;
        cancel.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (start.current === null) return;
        const n = (e.clientX - start.current) / e.currentTarget.clientWidth;
        setDrag(Math.min(1, Math.max(0,n / .6)));
        if (Math.abs(n) > .05) cancel.current = true;
      }}
      onPointerUp={e => {
        if (start.current !== null && e.clientX - start.current > e.currentTarget.clientWidth * .46) rip();
        start.current = null; setDrag(0);
      }}
      onPointerCancel={() => { start.current = null; setDrag(0); }}
      onClick={e => { if (!cancel.current || !e.detail) rip(); cancel.current = false; }}>
      {back && <><span className="back left" /><span className="back right" /></>}
      <span className="foil" aria-busy={!foil}><span className="top" /><span className="bottom" />
        {!foil && <span className="inkWait" role="status">正在铺墨</span>}
        <span className="edition">{title}<small>{kind==='special' || kind==='focus' ? name+'召唤令' : name+'包'}　·　{['','壹','','叁','','伍'][size] ?? '拾'}</small></span></span>
      <span className="seam" /><span className="spark" /><span className="packLight" />
      {tearing && back && [0,1,2].map(i => <span key={i} className={'launch l' + i} />)}

    </button>
    {kind==='focus' && <div className="focusKinds">{(Object.keys(focusLabels) as (keyof Values)[]).map(k =>
      <button key={k} disabled={pending || tearing} onClick={()=>setFocus(k)} aria-pressed={focus===k}>{focusLabels[k]}</button>)}</div>}
    <button className="primary openAction" disabled={tearing || !pending && locked} onClick={rip}
      title={supply && !freeSupply && save.heroes.length ? earningHint : undefined}>
      {tearing ? '开封中' : save.forged ? '查看侠客' : save.pending?.selected !== undefined ? '继续取名' : pending ? '继续选卡' :
        locked ? save.nextFateLevel + ' 级赠送天命包' : supply ? supplyLabel :
        kind==='special' && save.summon ? '看预览' : short ? '去商店补充召唤令' :
        kind==='trio' ? '抽卡开包' : kind==='five' ? '五连 · 1 包 + '+fivePoints+' 积分' : cost ? name+'开包 · 消耗 '+cost+' 包' : kind==='fate' ? '开启天命包' : name+'召唤 · 用一令'}
    </button>
    <small role="status" className={supply ? 'supply' : undefined}>
      {supply ? <><strong>还差 {need}</strong> · 再得{levelCost(save.level)-save.xp}阅历升{save.level+1}级领{bonus(save.level+1)}包{unlock && <span> · 解锁{unlock}</span>}</> :
        cost ? '剩余 '+count+' 包　·　再得 '+(levelCost(save.level)-save.xp)+' 阅历送 '+bonus(save.level+1)+' 包' :
        kind==='fate' ? '天命包 ×'+count+'　·　每张六星概率 '+(innateChance*100)+'%' :
        name+'召唤令 ×'+count+'　·　'+(kind==='focus' ? '每 5 级赠一令，也可积分兑换' : '入库或确认放弃扣一令')}
    </small>
    <div className="packGuide">
      {supply && save.heroes.length>0 && <button onClick={()=>earn(rankFirst?'journey':'duel',kind)}
        title={rankFirst ? '体力不足' : rankHint}>{rankFirst ? '去历练' : '打擂台'}</button>}
      {supply && (freeSupply || save.heroes.length>0 || canSwitch) && <button onClick={shop}>前往商店</button>}
      <button aria-label="查看开包概率" onClick={guide}>
        {!supply && (!canOpen(save,'five') ? '去历练升级 · 解锁更多卡包' : !save.stars[firstBoss] ? '十连保底四星 · 首通 1-6 送五星' : save.level<10 ? '10 级再领一枚特殊召唤令' : '五星、六星均可直出')+'　·　'}开包概率 ›
      </button>
    </div>
  </section>;
}

// The two sides don't change while a card is turning. Only the outer
// button needs to update when another card flips or the selection changes.
const CardSides=memo(function CardSides({card,hero,flipped}:{
  card:Card;hero:ReturnType<typeof fighter>;flipped:boolean;
}) {
  return <span className="turn">
    <span className="reverse" aria-hidden/>
    <span className="face" aria-hidden={!flipped}><Portrait card={card}/><em>{tiers[grade(hero.stars)]}</em>
      <Stars value={hero.stars}/><strong>{hero.martialArt.name}</strong>
      <small>{hero.stars.toFixed(1)} 星</small></span>
  </span>;
});
const HandStats=memo(Stats);

export function Reveal({ cards, special, sound, take, discard, rewards, selected, summonActions }: {
  cards: Card[]; special: boolean; sound: boolean; take: (i: number) => void; discard?: () => void;
  rewards?: Save['pending']; selected?: number; summonActions?: React.ReactNode;
}) {
  const [shown, setShown] = useState<number[]>(selected === undefined ? [] : cards.map((_,i) => i));
  const [current, setCurrent] = useState(selected ?? 0);
  const [spot, setSpot] = useState<{card: Card; reveal: () => void; done: () => void}>();
  const [turning, setTurning] = useState<'one'|'batch'>();
  const busy=!!turning, batch=turning==='batch';
  const heroes=useMemo(()=>cards.map(c=>fighter(c)),[cards]);
  const strongest=heroes.reduce((best,h,i)=>h.stars>heroes[best].stars?i:best,0);
  const faceDown=!shown.length || batch;
  const back=useCardBack();
  const rareFoil=useArtwork(heroes.some(h=>h.stars>=5) ? seal() : '','high');
  const timers = useRef<number[]>([]);
  const all = !busy && shown.length === cards.length;
  const after = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function turn(indices: number[]) {
    if (busy) return;
    const multiple=indices.length>1 && cards.length>=5;
    setTurning(multiple?'batch':'one');
    timers.current = [];
    if (sound) void audio.play('flip',.54);
    const stars = heroes.map(c => c.stars);
    const best = (list: number[]) => list.reduce((a,b) => stars[a] >= stars[b] ? a : b);
    const show = () => {
      setShown([...shown, ...indices]);
      setCurrent(indices.length > 1 ? best([...shown,...indices]) : indices[0]);
    };
    const finish = () => {
      show();
      setSpot(undefined);
      setTurning(undefined);
    };
    if (reduced()) return finish();

    // Hold the rare cards face down. A batch plays one scene for its highest new draw.
    const ordinary = indices.filter(i => stars[i] < 5);
    const rare = indices.filter(i => stars[i] >= 5);
    const pace = cards.length >= 5 ? 245 : 460;
    const epoch = burstEpoch;
    ordinary.forEach((i,n) => {
      const tier = grade(stars[i]);
      after(() => {
        setShown(prev => [...prev, i]);
        if (!multiple) setCurrent(indices.length>1 && n===ordinary.length-1 && !rare.length ? strongest : i);
        if (sound) void audio.play('reveal',.42,.88+tier*.07);
      }, n * pace);
      after(() => {
        if (epoch !== burstEpoch) return;
        const box = document.getElementById('card-' + i)?.getBoundingClientRect();
        if (box) burst(tier, (box.x + box.width/2) / innerWidth, (box.y + box.height/2) / innerHeight);
      }, n * pace + 260);
    });
    const delay = ordinary.length ? (ordinary.length - 1) * pace + (multiple ? 640 : 540) : 0;
    if (rare.length) {
      const i = best(rare);
      const reveal = () => {
        show();
        if (sound) void audio.play(stars[i]===6 ? 'legend':'rare',.8,1,true);
      };
      after(() => setSpot({card: cards[i], reveal, done: finish}), delay);
    } else after(finish, delay);
  }
  const waiting=!back && !shown.length;
  return <section className={'reveal'+(faceDown?' faceDown':'')+(cards.length>=5?' largeHand':'')+(back==='none'?' inkFallback':'')}
    style={{'--crane':back||'none','--rare-foil':rareFoil||'none'} as React.CSSProperties}>
    <h1>{special ? '特殊召唤' : rewards?.kind === 'fate' ? '天命三选一' : rewards?.focus ? focusLabels[rewards.focus] + ' · 三选一' : cards.length===10 ? '十侠选一' : cards.length===5 ? '五侠选一' : '三侠选一'}</h1>
    <p>{special ? '入库或确认放弃扣一令，暂存不扣令' : all ? '点选卡牌比较六维，选一位保留' : '轻点卡背，揭晓侠客的星级和武学'}</p>
    {waiting ? <div role="status" className="inkWait">正在铺墨</div> : <>
    <div className={'cards' + (special ? ' single' : cards.length>=5 ? ' multi' : '')}>
      {cards.map((c,i) => {
        const hero = heroes[i], flipped = shown.includes(i);
        return <button key={i} id={'card-' + i} className={'flip' + (flipped ? ' flipped grade' + grade(hero.stars) : '')}
          aria-label={flipped ? hero.stars + '星 ' + hero.martialArt.name : '翻开第' + (i + 1) + '张'}
          aria-pressed={!batch && flipped && current === i} disabled={busy}
          onClick={() => flipped ? setCurrent(i) : turn([i])}>
          <CardSides card={c} hero={hero} flipped={flipped}/>
        </button>;
      })}
    </div>
    {/* Lay out the comparison once while dealing, hidden until the final flip.
        A single-card choice still shows that specific fighter immediately. */}
    {(cards.length>=5 || shown.length>0) && <HandStats card={cards[faceDown?strongest:current]}/>}
    {!all && <button className="primary" disabled={busy} onClick={() => turn(cards.map((_,i) => i).filter(i => !shown.includes(i)))}>
      {special ? '揭晓侠客' : '全部翻开'}</button>}
    {all && <>
      {rewards && <small className="reward">阅历 +{rewards.xp}{rewards.bonus > 0 && '　升级获赠 ' + rewards.bonus + ' 包'}</small>}
      <button className="primary" disabled={busy} onClick={() => take(current)}>保留这位，去取名</button>
      {special ? !busy && summonActions : discard && <button className="link" disabled={busy} onClick={discard}>放弃本包</button>}
    </>}
    {spot && <RareReveal {...spot} />}
    </>}
  </section>;
}
