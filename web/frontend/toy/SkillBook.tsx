import { useEffect, useRef, useState } from 'react';
import { fighter, type Card, type Skill } from './game';
import { manual, names, schools } from './manual';

export function SkillBook({card,initial,previous,close}:{
  card: Card; initial: Skill; previous?: Card; close: ()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [school,setSchool]=useState<Skill>(initial);
  const {name,description,changes,moves,effects,guards}=manual(card,school,previous);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog ref={dialog} className="skillBook" aria-label="功法详解" onCancel={close}>
    <div className="bookTop">
      <button className="close" aria-label="关闭功法详解" onClick={close}>×</button>
      {previous ? <strong>洗练预览 · {names[school]}</strong> :
        schools.map(s=><button key={s} aria-pressed={s===school} onClick={()=>setSchool(s)}>{names[s]}</button>)}
    </div>
    <div className="bookPage" key={school}>
      <h2>{name}</h2>
      <p>{description}</p>
      {effects.map(text=><p className="bookPassive" key={text}><b>特殊能力</b>{text}</p>)}
      {previous && <p className="bookTip">将替换「{manual(previous,school).name}」，下表已计入原功法移除后的变化。</p>}
      <h3>{previous?'替换后的六维':'功法加成'}</h3>
      <table><thead><tr><th>属性</th><th>本门加成</th><th>{previous?'当前':'未装备'}</th><th>{previous?'替换后':'已装备'}</th></tr></thead>
        <tbody>{changes.map(c=><tr key={c.label}>
          <th>{c.label}</th><td>{c.effect}</td><td>{c.from}</td><td data-sign={Math.sign(c.delta)}>{c.to}</td>
        </tr>)}</tbody></table>
      {school==='art' ? <>
        <h3>招式 · 共 {moves.length} 式</h3>
        <p className="bookTip">等概率出招。命中部位影响伤害，扣除防御的 50% 后计算护体，暴击造成双倍伤害。</p>
        <div className="moveList">{moves.map(m=><div key={m.name}><b>{m.name}</b><span>{m.power}</span>
          {m.effects.map(text=><small key={text}>{text}</small>)}</div>)}</div>
      </> : school==='inner' ? <>
        <h3>护体效果</h3>
        {guards.length ? <>
          <p className="bookTip">不同部位受击时的伤害变化，红色为罩门。</p>
          <div className="guardList">{guards.map(g=><span key={g.name}>{g.name} <b data-weak={g.weak}>{g.change}</b></span>)}</div>
        </> : <p>各部位受击时无额外增减伤。</p>}
      </> : <>
        <h3>身法效果</h3>
        <p>速度越快，出手间隔越短。闪避成功可躲过整次攻击。轻功给的闪避直接加在闪避率上。</p>
      </>}
    </div>
  </dialog>;
}

export function SkillStrip({card}: {card:Card}) {
  const [open,setOpen]=useState<Skill>();
  const f=fighter(card);
  const equipped={art:f.martialArt,inner:f.neigong,step:f.qinggong};
  return <>
    <div className="skills">{schools.map(s=><button key={s} onClick={()=>setOpen(s)}
      aria-label={'查看'+names[s]+'·'+equipped[s].name} aria-haspopup="dialog">
      <small>{names[s]} <i aria-hidden>›</i></small><span>{equipped[s].name}</span>
    </button>)}</div>
    {open && <SkillBook card={card} initial={open} close={()=>setOpen(undefined)}/>}
  </>;
}

export function CompareSkill({hero,school,index}:{hero:Card;school:Skill;index:number}) {
  const [open,setOpen]=useState(false);
  return <>
    <button className="compareSkill" aria-haspopup="dialog" onClick={()=>setOpen(true)}>看变化</button>
    {open && <SkillBook card={{...hero,[school]:index}} previous={hero} initial={school} close={()=>setOpen(false)}/>}
  </>;
}
