import { useEffect, useRef } from 'react';
import { fighter, type Card } from './game';
import { Portrait, Stars } from './CardView';
import './rare.css';

// The two halves use the same foil as the special pack. Only the sixth star breaks the seal.
export function RareReveal({ card, reveal, done }: { card: Card; reveal: () => void; done: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const f = fighter(card);
  const six = f.stars === 6;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const timer = window.setTimeout(done, six ? 3580 : 2820);
    return () => { clearTimeout(timer); el.close(); };
  }, [done, six]);

  return <dialog ref={dialog} className={'spot grade' + f.stars} aria-label="侠客现身" onCancel={done}>
    <div className="rareScene">
      <div className="rareSky" aria-hidden/>
      <div className="rareStage">
        <svg className="rareMoon" viewBox="0 0 400 400" fill="none" stroke="currentColor" aria-hidden>
          <circle cx="200" cy="200" r="178" strokeWidth=".7"/>
          <circle cx="200" cy="200" r="174" strokeDasharray="2 6" opacity=".7"/>
          {[0,90,180,270].map(a => <g key={a} transform={'rotate('+a+' 200 200)'}>
            <path d="M68 68 A187 187 0 0 1 332 68 A188 188 0 0 0 68 68" stroke="none" fill="currentColor"/>
            <path d="M169 22 Q195 22 200 6 Q205 22 231 22 Q205 22 200 38 Q195 22 169 22Z" fill="#392818"/>
            <path d="M197 22l3-6 3 6-3 6Z" fill="currentColor"/>
          </g>)}
        </svg>
        <div className="rareLeaves" aria-hidden>{Array.from({length:32},(_,i) =>
          <i key={i} style={{rotate:(i*137)+'deg', animationDelay:(i%8)*51+'ms',
            '--reach':(46 + (i*13)%38)+'cqw'} as React.CSSProperties}/>)}</div>
        <div className="rareSeal" aria-hidden>
          <i className="rarePhoenix"/>{six && <><i className="rarePhoenix split"/><i className="rareDragon"/></>}
        </div>
        {six && <i className="rareSlash" aria-hidden/>}
        <div className="rareFace" onAnimationStart={e => { if (e.animationName === 'rareTurn') reveal(); }}>
          <Portrait card={card}/>
          <div className="rarePlaque">
            <strong>{f.martialArt.name}</strong>
            <span>{f.neigong.name}　·　{f.qinggong.name}</span>
          </div>
          {[0,1,2,3].map(i => <svg className="rareCorner" key={i} viewBox="0 0 40 40" aria-hidden>
            <path d="M1 39V1H39M5 32V5H32M1 18H18V1M5 14H14V9H9V14M1 24H8V18M24 1V8H18" stroke="currentColor" fill="none" strokeWidth="1.8"/>
          </svg>)}
        </div>
        <i className="rareWave" aria-hidden/>
        <div className="rareCrown"><Stars value={f.stars}/></div>
        <div className="rareTitle">{six ? '天生六星' : '五星传奇'}</div>
      </div>
    </div>
    <button className="rareSkip" onClick={done}>跳过动画 <span aria-hidden>»</span></button>
  </dialog>;
}
