import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { type Card, type Hero, fighter } from './game';
import { compose, ID, handSize, shortID, validTiles, type Profile } from './names';
import { requestProfile } from './platform';
import { Portrait, Stars, Stats } from './CardView';
import { Identity, NextFight, type Destination } from './Panels';
import { audio } from '../src/audio/player';
import { Face } from './Figure';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
type Point = {x: number; y: number};

// Stagger the rows so the ink leans and clusters but tap targets stay distinct.
const resting = [
  [16,2.06,-15], [39,2.22,13], [61,2.04,-8], [83,2.17,17],
  [10,1.03,12], [30,1.12,-12], [50,1.03,9], [70,1.15,-17], [90,1.02,-10],
  [8.4,.02,-7], [25,.08,17], [41.67,.01,-9], [58.33,.06,-15], [75,.01,10], [91.6,.06,4]
];
function position(c: string, i: number) {
  const [x, y, angle] = resting[i], n = c.charCodeAt(0);
  return {
    left: (x - 100/12) + '%',
    bottom: 'calc(var(--size) * ' + (y + (n % 4) * .025) + ')',
    '--lean': (angle + n % 11 - 5) + 'deg',
    '--scale': .95 + (n % 9) * .017,
  } as CSSProperties;
}

function throwGlyph(el: HTMLElement, origin: Point, i: number) {
  const box = el.getBoundingClientRect();
  const dx = origin.x - box.left - box.width / 2;
  const dy = origin.y - box.top - box.height / 2;
  const direction = dx > 0 ? -1 : 1;
  const lift = Math.min(98, innerHeight * .10) * (.75 + (i * 7 % 5) * .16);
  const spin = direction * (53 + i * 13);
  const frames: Keyframe[] = [];
  // A ballistic arc ends at the assigned resting point. Land, recoil, settle.
  for (let k = 0; k <= 24; k++) {
    const t = k / 24;
    const x = dx * (1 - t) + direction * (i % 2 ? 48 : 9) * Math.sin(Math.PI * t);
    const y = dy * (1 - t * t) - 4 * lift * t * (1 - t);
    const scale = .16 + .84 * Math.min(1, t * 4) + .25 * Math.sin(Math.PI * t);
    frames.push({ offset: .77*t, opacity: Math.min(1, t * 7),
      transform: 'translate('+x+'px,'+y+'px) rotate('+(-spin*(1-t))+'deg) scale('+scale+')' });
  }
  frames.push({offset:.8,transform:'translateY(3px) scale(1.08,.90)'},
    {offset:.88,transform:'translateY(-12px) rotate('+(direction*8)+'deg)'},
    {offset:.97,transform:'translateY(1px)'}, {offset:1,transform:'none'});
  const delay = ((i * 7) % handSize) * 42;
  const duration = 810 + (i % 3) * 46;
  const flight = el.animate(frames, { duration, delay, fill:'backwards' });
  const impact = delay + duration * .77;
  const trail = el.querySelector('.streak')!.animate([
    {opacity:0}, {opacity:.38,offset:.5}, {opacity:0}
  ], {delay: delay + duration * .36, duration:duration * .44});
  return { flight, trail, impact };
}

function SlotFrame() {
  return <svg className="slotFrame" viewBox="0 0 100 100" aria-hidden>
    <path d="M3 3 Q20 3 48 2.5 L97 3.1 97.5 59 96.7 97 41 97.6 3 97 2.7 64 3 2"/>
    <path d="M1 4 L54 3.5 98 4 M96 1 L96 28 98 92 M98 96 Q83 98 33 96.5 L2 96 M4 98 L3.7 16 4 3"/>
  </svg>;
}

function InkTrace() {
  return <svg className="inkTrace" viewBox="0 0 100 100" aria-hidden>
    <g className="streak">
      <path d="M14 68 L9 -42 19 25 20 12 24 71Z M28 36 L23 -27 31 4Z M34 36 L35 69 31 22Z"/>
    </g>
    <circle cx="8" cy="62" r="1.6"/><circle cx="2" cy="68" r=".8"/><circle cx="10" cy="71" r=".6"/>
    <path d="M14 77q-8 -7 -5 1t5 -1 M80 25l12 -12 -9 13"/>
  </svg>;
}

function Tile({ value, profile }: { value: string; profile?: Profile }) {
  if (value !== ID) return <b>{value}</b>;
  return profile?.avatar ? <Face glyph={profile.nickname} avatar={profile.avatar}/> : <b>本名</b>;
}

export function Forge({ hand, sound, confirm, origin, chosen, back, webName }: {
  webName?:string;
  chosen: Card; back: () => void;
  origin?: Point;
  hand: string[]; sound: boolean; confirm: (parts: string[], profile?: Profile) => void;
}) {
  const f = fighter(chosen);
  const [parts,setParts] = useState<string[]>([]);
  const [profile, setProfile] = useState<Profile>();
  const [waiting, setWaiting] = useState(false);
  const [falling,setFalling] = useState(() => !!origin && !reduced());
  const [issue, setIssue] = useState('');
  const board = useRef<HTMLDivElement>(null);
  const before = useRef(new Map<string,DOMRect>());
  const mounted = useRef(true);
  const hasId = parts.includes(ID);
  const valid = validTiles(parts, hand) && (!hasId || !!profile);
  const label = !parts.length ? '请先拾字' : !valid ? '再选一字' : '确认取名';
  useLayoutEffect(() => {
    mounted.current = true;
    const tiles = Array.from(board.current!.querySelectorAll<HTMLElement>('.loose'));
    if (!falling || !origin || !tiles[0]?.animate) {
      setFalling(false);
      return () => { mounted.current = false; };
    }
    const throws = tiles.map((el,i) => throwGlyph(el,origin,i));
    const sounds = sound ? throws.map(({impact},i) => window.setTimeout(() =>
      void audio.play('tile',.27,.9+(i%5)*.07), impact)) : [];
    Promise.all(throws.map(t => t.flight.finished)).then(() => {
      if (mounted.current) setFalling(false);
    }).catch(() => {});
    return () => {
      mounted.current = false;
      throws.forEach(t => { t.flight.cancel(); t.trail.cancel(); });
      sounds.forEach(clearTimeout);
    };
  }, []);
  function tiles() {
    return Array.from(board.current!.querySelectorAll<HTMLButtonElement>('[data-active]'));
  }
  useLayoutEffect(() => {
    if (!before.current.size || reduced()) return;
    for (const el of tiles()) {
      const prev = before.current.get(el.dataset.active!);
      if (!prev || !el.animate) continue;
      const next = el.getBoundingClientRect();
      const x = prev.x-next.x, y = prev.y-next.y;
      if (!x && !y) continue;
      el.animate([
        { transformOrigin:'0 0', transform:'translate('+x+'px,'+y+'px) scale('+prev.width/next.width+','+prev.height/next.height+') rotate(-7deg)', zIndex:9 },
        { transformOrigin:'0 0', transform:'none', zIndex:9 }
      ], { duration: 340, easing: 'cubic-bezier(.2,.8,.25,1.08)' });
    }
    before.current.clear();
  }, [parts]);
  async function move(c: string) {
    if (waiting) return;
    const remove = parts.includes(c);
    setIssue('');
    if (!remove && c === ID && !profile) {
      setWaiting(true);
      const info = webName ? {nickname:webName} : await requestProfile();
      if (!mounted.current) return;
      setWaiting(false);
      if ('error' in info) { setIssue(info.error); return; }
      setProfile(info);
    }
    before.current = new Map(tiles().map(el => [el.dataset.active!,el.getBoundingClientRect()]));
    setParts(remove ? parts.filter(k => k !== c) : [...parts,c]);
    if (sound) void audio.play(remove ? 'back':'tile',.49,.92+parts.length*.08);
  }
  return <section className="forge">
    <div className="selectedHero">
      <Portrait card={chosen}/>
      <div><b>{f.martialArt.name}</b> <Stars value={f.stars}/>
        <small>{webName?'取名不改变武学和属性':'已保留 · 取名不改变属性'}</small></div>
      <button className="link" onClick={back}>返回选卡</button>
    </div>
    <div className="board" ref={board}>
      <div className="sockets">{[0,1,2].map(i => {
        const c = parts[i];
        return c ? <button className={c === ID ? 'tile destiny' : 'tile'} key={c} data-active={c}
          disabled={waiting} aria-label={'取回' + (c === ID ? '本名' : c)} onClick={() => move(c)}>
          <SlotFrame/><Tile value={c} profile={profile}/></button> :
          <div className="vacant" key={i}><SlotFrame/></div>;
      })}</div>
      <div className="recipe" aria-live="polite" aria-busy={waiting} title={compose(parts,profile?.nickname ?? '')}>
        {waiting ? '正在读取昵称…' : parts.length ? compose(parts,shortID(profile?.nickname ?? '')) : webName ? '点本名，或选两到三字' : '拾字入框，点框退回'}
      </div>
      <div className={'hand' + (falling ? ' falling' : '')}>
        <svg className="birds" viewBox="0 0 140 90" aria-hidden>
          <path d="M26 28q14 -3 25 6 10 -11 26 -9 -13 0 -25 15Q39 29 26 28M92 10q11 0 17 6 8 -8 20 -6 -12 1 -19 10Q101 13 92 10M8 61q9 0 16 5 7 -6 17 -5 -11 1 -17 9Q18 64 8 61"/>
        </svg>
        <button className="tile destiny" aria-pressed={hasId} aria-label="本名"
          data-active={hasId ? undefined : ID} disabled={waiting || falling || hasId || parts.length === 3}
          onClick={() => move(ID)}><b>本名</b></button>
        {hand.map((c,i) => {
          const used = parts.includes(c);
          return <button key={c} className="tile loose" style={position(c,i)}
            data-active={used ? undefined : c} aria-pressed={used} aria-label={'选字' + c}
            disabled={waiting || falling || used || parts.length === 3} onClick={() => move(c)}>
            <InkTrace/><Tile value={c} profile={profile}/>
          </button>;
        })}
      </div>
    </div>
    {issue ? <div className="profileIssue" role="alert">
      <span>{issue}</span>
      <button onClick={()=>move(ID)}>重新获取</button>
    </div> : <p className="hint">{hasId ? '可再选字搭配，点框退回' : webName ? '「本名」使用江湖名，点框可退回' : '点「本名」读取昵称，或直接选两三个字'}</p>}
    <button className="primary" disabled={!valid || waiting} onClick={() => confirm(parts,profile)}>{label}</button>
    <small>确认即入侠客录，满员时可选择替换</small>
  </section>;
}

export function Result({ hero, store, share, discard, rename, full, summonActions }: {
  hero: Hero; store: (destination:Destination) => void; share?: () => void;
  discard?: () => void; rename?: () => void; full?: boolean; summonActions?: React.ReactNode;
}) {
  const saved = full === undefined;
  return <section className="forged">
    <h1>取名成功</h1>
    <Identity hero={hero}/>
    <Stats card={hero}/>
    <p className="nextHint">{saved ? '已入侠客录 · 去历练时由这位侠客领队' : full ? '侠客录已满，可替换或暂不入库' : '上次取名的侠客尚未入库'}{summonActions && ' · 暂存不扣令'}</p>
    <NextFight choose={store}/>
    <div className="resultLinks">
      <button className="link" onClick={()=>store('hero')}>{saved ? '查看侠客录' : full ? '选择替换位置' : '收入仓库'}</button>
      {rename && <button className="link" onClick={rename}>重新取名</button>}
      {share && <button className="link" onClick={share}>分享战书</button>}
      {discard && <button className="link" onClick={discard}>放弃此侠客</button>}
    </div>
    {summonActions}
  </section>;
}
