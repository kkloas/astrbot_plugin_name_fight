import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { checkSupport, isToyPreview, launchVideo, sdkIssue, visitVideo } from './platform';
import { claimSupport, supportPacks, supportTasks, type SupportTask } from './progress';
import { CompareSkill, SkillStrip } from './SkillBook';
import { catalogs, fighter, displayName, fullName, type Edition, type Hero } from './game';
import { canOpen, tokenLevel, breakthrough, breakthroughLevel, firstBoss, buy, buyPack, packPrice, chooseSkill, day, feed, itemKeys, items, mirrorOffer, need, reroll, restore, sign, slots, useMirror, type Commit, type Item, type Save } from './progress';
import { chapterStars, firstClearReward, dailyTrainingXP, chapters, claim, describe, stages, tactics, unlocked } from './pve';
import { grade, power, Portrait, portraitSrc, Stats, Stars, tiers } from './CardView';

type Props = { save: Save; commit: Commit };

export function Identity({ hero }: { hero: Hero }) {
  const f = fighter(hero);
  return <div className={'identity scrollCard grade' + grade(f.stars)}>
    <Portrait card={hero}/>
    <div className="inscription">
      <div className="rank"><em>{hero.ascended ? '破境' : tiers[grade(f.stars)]}</em>
        <Stars value={f.stars}/></div>
      <b title={fullName(hero)} className={[...f.name].length > 5 ? 'longName' : ''}>{f.name}</b>
      <div className="strength">战力 <strong>{power(hero)}</strong><small>{f.stars.toFixed(1)} 星</small></div>
      <p>{hero.fights ? hero.fights + ' 战 ' + hero.wins + ' 胜' : f.martialArt.name}</p>
    </div>
  </div>;
}

export type Destination = 'hero' | 'duel' | 'journey';
export function NextFight({ choose }: { choose: (destination: Destination)=>void }) {
  return <div className="decide">
    <button onClick={()=>choose('duel')}>去打擂台</button>
    <button className="primary" onClick={()=>choose('journey')}>去历练</button>
  </div>;
}

export function Roster({ save, commit, open, choose, share, train }: Props & {
  open: () => void; choose: (destination: Destination) => void; share: () => void; train: () => void;
}) {
  const hero = save.heroes[save.active];
  const stars = fighter(hero).stars;
  return <section className="roster">
    <div className="slots">{Array.from({ length: slots }, (_,i) => <button key={i} aria-pressed={i === save.active}
      onClick={() => save.heroes[i] ? commit(s => { s.active = i; }) : open()}>
      {save.heroes[i] ? <><Portrait card={save.heroes[i]} /><span>{displayName(save.heroes[i])}</span></> : <><b>＋</b>开包</>}</button>)}</div>
    <Identity hero={hero} />
    <Stats card={hero}/>
    <button className="grow" onClick={train}>
      <b>培养 · 背包</b><span>{stars < 5 ? '星尘 ' + (hero.exp || 0) + ' / ' + need(stars) : stars === 5 ? save.level >= breakthroughLevel ? '可用破境丹突破' : breakthroughLevel + ' 级可破境' : '星级已满'}　›</span>
      {stars < 5 && <i style={{ width: 100 * (hero.exp || 0) / need(stars) + '%' }} />}
    </button>
    <NextFight choose={choose}/>
    <button className="link" onClick={share}>分享战书</button>
  </section>;
}

// Cell order in items.webp is independent of shop order, unlocks and prices.
const itemCells: Record<Item, number> = {
  special_summon_token: 0, star_exp_pill_s: 1, star_exp_pill_m: 2, breakthrough_pill: 3, energy_pill: 4,
  martial_token_basic: 5, martial_token_type: 6, martial_token_choice: 7, focus_token: 8, portrait_mirror: 9,
};

function ItemIcon({ id }: { id: Item }) {
  const cell = itemCells[id];
  return <i className="itemArt" aria-hidden style={{ backgroundPosition: (cell % 5) * 25 + '% ' + (cell < 5 ? 0 : 100) + '%' }}/>;
}

export function Mirror({save, commit, close}: Props & {close: () => void}) {
  const [offer, setOffer] = useState(() => mirrorOffer(save, save.active));
  const [choice, setChoice] = useState(0);
  if (!offer) return <p>请先招募侠客并取得易容镜</p>;
  const selected = offer.options[choice];
  return <section className="mirror">
    <div className="mirrorHero">
      <select aria-label="易容侠客" value={offer.slot} onChange={e => {
        setOffer(mirrorOffer(save, Number(e.target.value)));
        setChoice(0);
      }}>
        {save.heroes.map((h,i) => <option key={i} value={i}>{i+1} · {displayName(h)}</option>)}
      </select>
      <span><ItemIcon id="portrait_mirror"/> ×{save.bag.portrait_mirror}</span>
    </div>
    <div className="mirrorCompare">
      <figure><img src={portraitSrc(offer.current)} alt="当前立绘"/><figcaption>当前</figcaption></figure>
      <b aria-hidden>→</b>
      <figure><img src={portraitSrc(selected)} alt="易容预览"/><figcaption>易容后</figcaption></figure>
    </div>
    <div className="mirrorOptions" role="group" aria-label="选择新立绘">
      {offer.options.map((id,i) => <button key={id} onClick={() => setChoice(i)}
        aria-pressed={choice === i} aria-label={'选择第' + (i+1) + '张立绘'}>
        <img src={portraitSrc(id)} alt=""/>
      </button>)}
    </div>
    <p>只换立绘，属性和武学不变</p>
    <small>仅在自己的存档中显示，战书仍使用原立绘</small>
    <button className="primary" onClick={() => {
      commit(s => useMirror(s, offer, selected));
      close();
    }}>确认易容 · 消耗 1 面</button>
    <button className="link" onClick={close}>取消，不消耗</button>
  </section>;
}

export function Training({ save, commit, shop, mirror }: Props & { shop: () => void; mirror: () => void }) {
  const { bag, choice, heroes, active } = save;
  const h = heroes[active], f = fighter(h), stars = f.stars;
  return <section className="trainingPanel">
    <div className="pair">
      <select aria-label="培养角色" value={active} onChange={e => commit(s => { s.active = Number(e.target.value); })}>
        {heroes.map((hero,i) => <option key={i} value={i}>{i+1} · {displayName(hero)} · {fighter(hero).stars} 星</option>)}
      </select>
      <span>{stars === 6 ? '已达六星' : stars === 5 ? save.level >= breakthroughLevel ? '可突破至六星' : '五星' : '星尘 ' + (h.exp || 0) + ' / ' + need(stars)}</span></div>
    <div className="pair"><ItemIcon id="portrait_mirror"/><span>易容镜 ×{bag.portrait_mirror}</span>
      <button disabled={!bag.portrait_mirror} onClick={mirror}>更换立绘</button></div>
    {stars===5 && save.level < breakthroughLevel && <p>{breakthroughLevel} 级可使用破境丹</p>}
    {stars < 5 && (['star_exp_pill_s','star_exp_pill_m'] as const).map(id =>
      <div className="pair" key={id}>
        <ItemIcon id={id}/><div>{items[id].name} ×{bag[id]}<small>每颗 +{items[id].star_exp} 经验</small></div>
        <button disabled={!bag[id]} onClick={() => commit(s => feed(s,id))}>服用</button>
        <button disabled={!bag[id]} onClick={() => commit(s => feed(s,id,true))}>用至升星</button>
      </div>)}
    {stars === 5 && <div className="pair"><ItemIcon id="breakthrough_pill"/><span>破境丹 ×{bag.breakthrough_pill}</span>
      <button disabled={save.level < breakthroughLevel || !bag.breakthrough_pill} onClick={() => commit(breakthrough)}>突破六星</button></div>}
    <h3>洗练武学</h3>
    <SkillStrip card={choice ? heroes[choice.slot] : h}/>
    {choice ? <>
      <p>{displayName(heroes[choice.slot])} 的天机残卷 · 选定后替换</p>
      {choice.options.map(i => <div className="optionSkill" key={i}>
        <button className="replace" onClick={() => commit(s => chooseSkill(s,i))}>换成{catalogs[choice.skill][i].name}</button>
        <CompareSkill hero={heroes[choice.slot]} school={choice.skill} index={i}/>
      </div>)}
      <button className="link" onClick={() => commit(s => { delete s.choice; return '已放弃，残卷不退还'; })}>放弃候选，不退残卷</button>
    </> : <>
      <div className="pair"><ItemIcon id="martial_token_basic"/><span>洗髓符 ×{bag.martial_token_basic}<small>武学 · {f.martialArt.name}</small></span>
        <button disabled={!bag.martial_token_basic} onClick={() => commit(s => reroll(s,'art'))}>随机换武学</button></div>
      <div className="pair"><ItemIcon id="martial_token_type"/><span>换宗令 ×{bag.martial_token_type}<small>{f.neigong.name} / {f.qinggong.name}</small></span>
        <button disabled={!bag.martial_token_type} onClick={() => commit(s => reroll(s,'inner'))}>换内功</button>
        <button disabled={!bag.martial_token_type} onClick={() => commit(s => reroll(s,'step'))}>换轻功</button></div>
      <div className="pair"><ItemIcon id="martial_token_choice"/><span>天机残卷 ×{bag.martial_token_choice}<small>指定一类，三选一</small></span>
        {(['art','inner','step'] as const).map((key,i) => <button key={key} disabled={!bag.martial_token_choice}
          onClick={() => commit(s => reroll(s,key,true))}>{['武学','内功','轻功'][i]}</button>)}</div>
    </>}
    <button className="link" onClick={shop}>前往商店补给 ›</button>
  </section>;
}

const tasks=Object.keys(supportTasks) as SupportTask[];
function SupportGifts({save, commit}:Props) {
  const [video,setVideo]=useState<Awaited<ReturnType<typeof launchVideo>>>();
  const [status,setStatus]=useState('');
  const [refresh,setRefresh]=useState(0);
  const [busy,setBusy]=useState<SupportTask>();
  const [message,setMessage]=useState('');
  // A check-in or another save update may finish before the SDK replies.
  const latest=useRef<Commit>();
  useLayoutEffect(()=>{
    latest.current=commit;
    return ()=>{latest.current=undefined;};
  },[commit]);
  useEffect(()=>{
    let active=true;
    setStatus('');
    launchVideo().then(v=>{
      if (!active) return;
      setVideo(v);
      setStatus(v?.title || '《名战江湖》视频待发布');
    },error=>{
      if (active) setStatus(sdkIssue(error));
    });
    return ()=>{active=false;};
  },[refresh]);

  async function claim(task:SupportTask) {
    if (busy || save.supportClaimed?.[task]) return;
    setBusy(task);
    setMessage('');
    try {
      if (await checkSupport(task,video?.bvid)) latest.current?.(s=>claimSupport(s,task));
      else setMessage('暂未查到「'+supportTasks[task]+'」，已完成可稍后重试');
    } catch (error) { setMessage(supportTasks[task]+' · '+sdkIssue(error)); }
    finally { setBusy(undefined); }
  }
  const count=tasks.filter(t=>save.supportClaimed?.[t]).length;
  return <>
    <div className="items supportGifts">
      <div className="pair promo">
        <div><small>活动视频</small><div aria-live="polite">{status || '正在查找活动视频…'}</div></div>
        {video ? <button onClick={()=>visitVideo(video.bvid).catch(e=>setMessage('打开视频失败 · '+sdkIssue(e)))}>去看视频</button> :
          <button disabled={!status} onClick={()=>setRefresh(n=>n+1)}>刷新视频</button>}
      </div>
      {tasks.map(task=>{
        const claimed=save.supportClaimed?.[task], unavailable=task!=='follow' && !video;
        return <div key={task} className="pair">
          <i className="item packIcon" aria-hidden/>
          <div><b>{supportTasks[task]}</b><small>侠客包 ×{supportPacks}</small></div>
          <button disabled={!!busy || claimed || unavailable} aria-label={supportTasks[task]+(claimed?'已领取':'核验领取')}
            onClick={()=>claim(task)}>{claimed?'已领取':busy===task?'核验中…':unavailable?'待开放':'核验领取'}</button>
        </div>;
      })}
      <div className="giftHelp" role="status">{message || (count===tasks.length ? '三份好礼已收下，去开包吧。' : '在 B 站完成互动后，回到这里核验。每项限领一次，投一枚币即可。')}</div>
      {isToyPreview() && <small>预览可能缺少作者信息，奖励仅存本机</small>}
    </div>
    <small>已领取 {count} / 3 项　·　现有侠客包 ×{save.packs}</small>
  </>;
}

export function Shop({ save, commit, summon, train, mirror, open }: Props & { mirror: () => void; open: (kind?: Edition) => void; summon: () => void; train: () => void }) {
  const [tab,setTab]=useState('积分商店');
  const bag=tab==='我的背包';
  const signed = save.signed === day();
  return <section className="shop">
    <div className="pair checkin"><span><b>每日签到</b><small>50 积分 · 侠客包 ×2</small></span>
      <button disabled={signed} onClick={() => commit(sign)}>{signed ? '今日已领' : '领取补给'}</button></div>
    <div className="switch">{['积分商店','我的背包','互动有礼'].map(label=>
      <button key={label} aria-pressed={tab===label} onClick={()=>setTab(label)}>{label}</button>)}</div>
    {tab==='互动有礼' ? <SupportGifts save={save} commit={commit}/> : <>
    <div className="items" key={tab}>
      <div className="pair">
        <i className="item packIcon" aria-hidden/>
        <div><b>侠客包</b> <small>×{save.packs}</small>
          <small>{canOpen(save,'ten') ? '可开三选一、五连或十连' : '普通三选一 · 2 级五连，3 级十连'}</small>
        </div>
        {bag ? <button onClick={()=>open()} disabled={!(save.packs || save.hand || save.pending || save.forged)}>去开包</button>
          : <button aria-label="购买侠客包" disabled={save.coins < packPrice} onClick={() => commit(buyPack)}>{packPrice} 积分</button>}
      </div>
      {itemKeys.map(id => {
      const item = items[id], count = save.bag[id], special = id === 'special_summon_token';
      const focus = id === 'focus_token';
      const level = tokenLevel(save,id);
      return <div className="pair" key={id}>
        <ItemIcon id={id}/>
        <div><b>{item.name}</b> <small>×{count}</small>
          <small>{'description' in item ? item.description.replace('用于角色培养, ','').replace('使用后恢复 30 点历练体力, 最高恢复至 100','体力 +30，上限 100') : '必得五星 · 入库或放弃扣令'}</small>
        </div>
        {level && !(bag && special && save.summon) ? <button disabled>{level} 级开放</button> :
        bag && id === 'portrait_mirror' ? <button disabled={!count || !save.heroes.length} onClick={mirror}>更换立绘</button> :
        bag ? <button disabled={!count || (!save.heroes.length && !special && !focus && id !== 'energy_pill')}
          onClick={special ? summon : focus ? () => open('focus') : id === 'energy_pill' ? () => commit(restore) : train}>
          {special ? save.summon ? '看预览' : '召唤' : focus ? '去定向' : id === 'energy_pill' ? '服用' : '去培养'}</button>
          : <button aria-label={'购买' + item.name} disabled={item.price > save.coins} onClick={() => commit(s => buy(s,id))}>{item.price} 积分</button>}
      </div>;
    })}</div>
    <small>{bag && save.heroes.length ? '当前培养 · ' + displayName(save.heroes[save.active]) : '切磋与历练都能获得积分'}</small>
    </>}
  </section>;
}

export function Journey({ save, commit, stage, select, start, team, recruit, summon }: Props & {
  stage: number; select: (i: number) => void; start: (tactic: number, sweep: boolean) => void;
  team: () => void; recruit: () => void; summon: () => void;
}) {
  const [tactic, setTactic] = useState(0);
  const chapter = Math.floor(stage / 6), c = chapters[chapter], level = stages[stage];
  const total = chapterStars(save,chapter), enough = save.energy >= level.energy_cost;
  const best = save.stars[level.id] || 0;
  return <section className="journey">
    <div className="chapter">
      <button aria-label="上一章" disabled={!chapter} onClick={() => select(chapter*6-6)}>‹</button>
      <div><small>第{'一二三四五'[chapter]}章 · ★ {total} / 18</small><h2>{c.name}</h2></div>
      <button aria-label="下一章" disabled={chapter === 4 || !unlocked(save,chapter*6+6)} onClick={() => select(chapter*6+6)}>›</button>
    </div>
    {save.bag.special_summon_token > 0 && (save.summon || canOpen(save,'special')) ?
      <button className="summonPrize" onClick={summon}>特殊召唤令 ×{save.bag.special_summon_token}　·　{save.summon ? '继续召唤' : '召唤五星'} ›</button> :
      <p>{chapter === 0 && !save.stars[firstBoss] ? <b>首通 1-6 送特殊召唤令 · 必得五星</b> : c.description}</p>}
    <div className="levels">{c.stages.map((l,i) => <button key={l.id} disabled={!unlocked(save,chapter*6+i)}
      aria-pressed={l.id === level.id} onClick={() => select(chapter*6+i)}>
      <b>{l.kind === 'boss' ? '首领' : l.kind === 'elite' ? '精英' : l.id}</b>
      <small>{'★'.repeat(save.stars[l.id] || 0) + '☆'.repeat(3-(save.stars[l.id] || 0))}</small>
    </button>)}</div>
    <div className="chests">{c.chests.map(chest => {
      const claimed = save.chests.includes(chapter+'-'+chest.stars);
      return <button key={chest.stars} title={describe(chest)} disabled={total < chest.stars || claimed}
        onClick={() => commit(s => claim(s,chapter,chest.stars))}>
        {chest.stars}★ {claimed ? '已领' : total >= chest.stars ? '领宝箱' : '宝箱'}</button>;
    })}</div>
    <div className="stage">
      <div className="pair"><b>{level.id}　{level.name}</b><span>推荐 {level.recommended_stars} 星</span></div>
      <p>{level.enemies.length} 人守关 · {level.enemies.map(e => e.name).join('、')}</p>
      {stage < 12 ? <p>{level.trait.description}</p> :
        <div className="switch">{tactics.map((t,i) => <button key={i} aria-pressed={i===tactic} onClick={() => setTactic(i)}>{t.split(' · ')[0]}</button>)}</div>}
      {stage >= 12 && <p>{tactics[tactic]}</p>}
      <p className="loot">{best ? '再战 · 积分与随机掉落 · 阅历 +20' : '首通 · ' + describe(firstClearReward(level)) + ' · 阅历 +60'}{!save.trainedToday && <b>　今日首练 +{dailyTrainingXP} 阅历</b>}</p>
    </div>
    <button className="lineup" onClick={team}>{save.team.map(slot => <Portrait card={save.heroes[slot]} key={slot}/>)}<span>调整出战 {save.team.length}/3　›</span></button>
    {!save.heroes.length ? <button className="primary" onClick={recruit}>去开包招募侠客</button> :
      !save.team.length ? <button className="primary" onClick={team}>选择出战侠客</button> :
      <button className="primary" disabled={!enough || !unlocked(save,stage)} onClick={() => start(tactic,false)}>挑战 · {level.energy_cost} 体力</button>}
    {!enough ? <button className="link" disabled={!save.bag.energy_pill} onClick={() => commit(restore)}>
      体力不足 · 行气丹 ×{save.bag.energy_pill} · 每 6 分钟恢复 1 点</button> :
      best === 3 && save.team.length === 3 ? <button className="link" onClick={() => start(tactic,true)}>扫荡一次 · {level.energy_cost} 体力</button> :
      <small>{save.team.length>0 && save.team.length<3 ? '当前最多 '+save.team.length+' 星 · 三人出战有机会拿三星' : '按存活人数评星 · 三星解锁扫荡'}</small>}
  </section>;
}

export function Team({ save, commit }: Props) {
  return <>
    <p>按点选顺序接力出战，再点一次移出队伍。</p>
    {save.heroes.map((h,i) => {
      const f = fighter(h), index = save.team.indexOf(i);
      return <button key={i} className="replace" aria-pressed={index >= 0} disabled={index < 0 && save.team.length === 3}
        onClick={() => commit(s => { if (index >= 0) s.team.splice(index, 1); else s.team.push(i); })}>
        {index >= 0 ? index+1+' · ' : '＋ '}{f.name} · {f.stars} 星 · {f.martialArt.name}</button>;
    })}
    <p>{save.team.map(slot => displayName(save.heroes[slot])).join(' → ')}</p>
  </>;
}
