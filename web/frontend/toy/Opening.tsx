import { useEffect, useRef, useState } from 'react';
import { RareReveal } from './RareReveal';
import confetti from 'canvas-confetti';
import { editions, fivePoints, focusLabels, starRates, innateChance, fighter, type Card, type Stats as Values, type Edition } from './game';
import { packModes, packLevels, canOpen, type PackMode, type Save, day, bonus, levelCost, breakthroughLevel, firstBoss, firstFateLevel, fateInterval } from './progress';
import { grade, Portrait, Stats, Stars, tiers } from './CardView';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let audio: AudioContext | undefined;
export function chime(notes: number[], delay = .075) {
  if (!window.AudioContext) return;
  try { audio ??= new AudioContext(); } catch { return; }
  if (audio.state === 'suspended') void audio.resume().catch(() => {});
  const ctx = audio;
  notes.forEach((hz, i) => {
    const at = ctx.currentTime + i * delay;
    const wave = ctx.createOscillator(), volume = ctx.createGain();
    wave.frequency.value = hz;
    volume.gain.setValueAtTime(.001, at);
    volume.gain.exponentialRampToValueAtTime(.065, at + .012);
    volume.gain.exponentialRampToValueAtTime(.001, at + .6);
    wave.connect(volume).connect(ctx.destination);
    wave.start(at);
    wave.stop(at + .65);
  });
}

const inks = ['', '#e6e2d0', '#50dc99', '#70d9ff', '#d3a4ff', '#ffb729', '#fc4936'];
export function burst(tier: number, x = .5, y = .4) {
  if (reduced()) return;
  const colors = [inks[tier], '#fff2c6', tier === 6 ? '#ffc343' : inks[tier]];
  void confetti({ particleCount: tier * 8 + (tier > 4 ? 36 : 0), colors, origin: { x, y },
    spread: 360, startVelocity: 10 + tier * 4, scalar: .75, gravity: .8, ticks: 75,
    shapes: tier > 3 ? ['star', 'circle', 'square'] : ['circle', 'square'], disableForReducedMotion: true });
}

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
      {packLevels.special} 级或首通 1-6 开放，各送一枚。开放后可用 800 积分兑换。</p>
    <p><b>天命包 · 三选一</b><br/>
      {firstFateLevel} 级首送，此后每 {fateInterval} 级送一包。每张五星 {(1-innateChance)*100}%，六星 {innateChance*100}%，整包抽到六星约 {((1-(1-innateChance)**editions.fate.size)*100).toFixed(3)}%。</p>
    <small>Lv.{save.level}　·　{breakthroughLevel} 级可用破境丹升六星</small>
  </div>;
}

export function Pack({ save, open, done, sound, shop, initial, guide, checkIn, journey }: {
  save: Save; open: (kind: PackMode, focus: keyof Values) => void; done: () => void;
  sound: boolean; shop: () => void; initial: Edition; guide: () => void;
  checkIn: () => void; journey: () => void;
}) {
  const [kind,setKind] = useState<PackMode>(save.pending?.kind ?? (canOpen(save,initial) ? initial : 'trio'));
  const [focus,setFocus] = useState<keyof Values>(save.pending?.focus ?? 'atk');
  const [tearing, setTearing] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const cancel = useRef(false);
  const timeout = useRef<number>();
  const packRef = useRef<HTMLButtonElement>(null);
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
  const needPoints = kind==='five' && save.coins < fivePoints;
  const freeSupply = needPoints && save.signed < day();
  const description = {
    trio: '三侠选一 · 选定属性后再取名',
    five: '1 包 + ' + fivePoints + ' 积分 · 五选一，保底三星半',
    ten: '十选一 · 至少一位四星或以上',
    focus: '三侠选一 · 所选属性取三次最高值',
    special: save.summon ? '上次召唤已保存，入库才扣令' : '首通 1-6、升至 10 级各送一令',
    fate: '三选一 · 每张五星起，天生六星 ' + (innateChance * 100) + '%',
  }[kind];
  function rip() {
    if (tearing) return;
    if (pending) return done();
    if (locked || !visible.includes(kind)) return;
    if (needPoints && !freeSupply && !short && save.heroes.length) return journey();
    if (short || needPoints) return shop();
    open(kind,focus);
    setTearing(true);
    if (sound) chime([196, 294, 392, 587, 784]);
    const box = packRef.current!.getBoundingClientRect();
    burst(5, (box.x + box.width * .5) / innerWidth, (box.y + 30) / innerHeight);
    timeout.current = window.setTimeout(done, reduced() ? 0 : 980);
  }
  return <section className={'opening' + (tearing ? ' tearing' : '')}>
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
      <span className="back left" /><span className="back right" />
      <span className="foil"><span className="top" /><span className="bottom" />
        <span className="edition">{title}<small>{kind==='special' || kind==='focus' ? name+'召唤令' : name+'包'}　·　{['','壹','','叁','','伍'][size] ?? '拾'}</small></span></span>
      <span className="seam" /><span className="spark" /><span className="packLight" />
      {tearing && [0,1,2].map(i => <span key={i} className={'launch l' + i} />)}

    </button>
    {kind==='focus' && <div className="focusKinds">{(Object.keys(focusLabels) as (keyof Values)[]).map(k =>
      <button key={k} disabled={pending || tearing} onClick={()=>setFocus(k)} aria-pressed={focus===k}>{focusLabels[k]}</button>)}</div>}
    <button className="primary openAction" disabled={tearing || !pending && locked} onClick={freeSupply && !pending ? checkIn : rip}>
      {tearing ? '开封中' : save.forged ? '查看侠客' : save.pending?.selected !== undefined ? '继续取名' : pending ? '继续选卡' :
        locked ? save.nextFateLevel + ' 级赠送天命包' :
        freeSupply ? '签到领 50 积分和 2 包' : short ? '去商店补充' + (cost ? '侠客包' : '召唤令') :
        needPoints ? save.heroes.length ? '积分不足 · 去历练' : '积分不足 · 去商店' : kind==='special' && save.summon ? '看预览' :
        kind==='trio' ? '抽卡开包' : kind==='five' ? '五连 · 1 包 + '+fivePoints+' 积分' : cost ? name+'开包 · 消耗 '+cost+' 包' : kind==='fate' ? '开启天命包' : name+'召唤 · 用一令'}
    </button>
    <small>{cost ? '剩余 '+count+' 包　·　再得 '+(levelCost(save.level)-save.xp)+' 阅历送 '+bonus(save.level+1)+' 包' :
      kind==='fate' ? '天命包 ×'+count+'　·　每张六星概率 '+(innateChance*100)+'%' :
      name+'召唤令 ×'+count+'　·　'+(kind==='focus' ? '每 5 级赠一令，也可积分兑换' : '五星专属 · 入库消耗一令')}</small>
    <button className="packGuide" aria-label="查看开包概率" onClick={guide}>
      {!canOpen(save,'five') ? '去历练升级 · 解锁更多卡包' : !save.stars[firstBoss] ? '十连保底四星 · 首通 1-6 送五星' : save.level<10 ? '10 级再领一枚特殊召唤令' : '五星、六星均可直出'}　·　开包概率 ›</button>
  </section>;
}

export function Reveal({ cards, special, sound, take, discard, rewards, selected }: {
  cards: Card[]; special: boolean; sound: boolean; take: (i: number) => void; discard?: () => void;
  rewards?: Save['pending']; selected?: number;
}) {
  const [shown, setShown] = useState<number[]>(selected === undefined ? [] : cards.map((_,i) => i));
  const [current, setCurrent] = useState(selected ?? 0);
  const [spot, setSpot] = useState<{card: Card; reveal: () => void; done: () => void}>();
  const [busy, setBusy] = useState(false);
  const timers = useRef<number[]>([]);
  const all = shown.length === cards.length;
  const after = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function turn(indices: number[]) {
    if (busy) return;
    setBusy(true);
    timers.current = [];
    if (sound) chime([262]);
    const stars = cards.map(c => fighter(c).stars);
    const best = (list: number[]) => list.reduce((a,b) => stars[a] >= stars[b] ? a : b);
    const show = () => {
      setShown([...shown, ...indices]);
      setCurrent(indices.length > 1 ? best([...shown,...indices]) : indices[0]);
    };
    const finish = () => {
      show();
      setSpot(undefined);
      setBusy(false);
    };
    if (reduced()) return finish();

    // Hold the rare cards face down. A batch plays one scene for its highest new draw.
    const ordinary = indices.filter(i => stars[i] < 5);
    const rare = indices.filter(i => stars[i] >= 5);
    const pace = cards.length >= 5 ? 245 : 460;
    ordinary.forEach((i,n) => {
      const tier = grade(stars[i]);
      after(() => {
        setShown(prev => [...prev, i]);
        setCurrent(i);
        if (sound) chime([330, 415, 494, 659, 831, 988, 1319].slice(0, tier + 1));
      }, n * pace);
      after(() => {
        const box = document.getElementById('card-' + i)?.getBoundingClientRect();
        if (box) burst(tier, (box.x + box.width/2) / innerWidth, (box.y + box.height/2) / innerHeight);
      }, n * pace + 260);
    });
    const delay = ordinary.length ? (ordinary.length - 1) * pace + 540 : 0;
    if (rare.length) {
      const i = best(rare);
      const reveal = () => {
        show();
        if (sound) chime(stars[i] === 6 ? [196,392,587,784,1175,1568] : [392,494,659,988]);
      };
      after(() => setSpot({card: cards[i], reveal, done: finish}), delay);
    } else after(finish, delay);
  }
  return <section className="reveal">
    <h1>{special ? '特殊召唤' : rewards?.kind === 'fate' ? '天命三选一' : rewards?.focus ? focusLabels[rewards.focus] + ' · 三选一' : cards.length===10 ? '十侠选一' : cards.length===5 ? '五侠选一' : '三侠选一'}</h1>
    <p>{special ? '取名入库后扣令，预览自动保留' : all ? '点选卡牌比较六维，选一位保留' : '轻点卡背，揭晓侠客的星级和武学'}</p>
    <div className={'cards' + (special ? ' single' : cards.length>=5 ? ' multi' : '')}>
      {cards.map((c,i) => {
        const hero = fighter(c), flipped = shown.includes(i);
        return <button key={i} id={'card-' + i} className={'flip' + (flipped ? ' flipped grade' + grade(hero.stars) : '')}
          aria-label={flipped ? hero.stars + '星 ' + hero.martialArt.name : '翻开第' + (i + 1) + '张'}
          aria-pressed={flipped && current === i} disabled={busy}
          onClick={() => flipped ? setCurrent(i) : turn([i])}>
          <span className="turn">
            <span className="reverse" aria-hidden/>
            <span className="face" aria-hidden={!flipped}><Portrait card={c}/><em>{tiers[grade(hero.stars)]}</em>
              <Stars value={hero.stars}/><strong>{hero.martialArt.name}</strong>
              <small>{hero.stars.toFixed(1)} 星</small></span>
          </span>
        </button>;
      })}
    </div>
    {shown.length > 0 && <Stats card={cards[current]} />}
    {!all && <button className="primary" disabled={busy} onClick={() => turn(cards.map((_,i) => i).filter(i => !shown.includes(i)))}>
      {special ? '揭晓侠客' : '全部翻开'}</button>}
    {all && <>
      {rewards && <small className="reward">阅历 +{rewards.xp}{rewards.bonus > 0 && '　升级获赠 ' + rewards.bonus + ' 包'}</small>}
      <button className="primary" disabled={busy} onClick={() => take(current)}>保留这位，去取名</button>
      {!special && discard && <button className="link" disabled={busy} onClick={discard}>放弃本包</button>}
    </>}
    {spot && <RareReveal {...spot} />}
  </section>;
}
