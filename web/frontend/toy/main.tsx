import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { type Edition, editions, fivePoints, code, decode, duel, fighter, displayName, type Card, type Hero } from './game';
import { canOpen, packModes, packLevels, type Commit, type Save, forge, sign, visit, breakthroughLevel, duelLimit, storeForged, refresh, levelCost, bonus, packPrice, openPack, recruitSummon, beginNaming, slots, settleDuel, creditArena, needsCredit } from './progress';
import { challenge, dailyTrainingXP, leadTeam, nextStage, stages, unlocked } from './pve';
import { Roster, Training, Journey, Team, Shop, Identity, type Destination } from './Panels';
import { Pack, PackOdds, Reveal, burst } from './Opening';
import { useArena, deltaText } from './arenaClient';
import type { RecordLine } from './ladder';
import type { Report } from './Battle';
import './toy.css';
import './effects.css';
import './forge.css';
import Arena from './Arena';
import { Forge, Result } from './Forge';
import { boot, persist, canResetPreview, resetPreview, backupLevel } from './platform';

const Battle = lazy(() => import('./Battle'));
const Exhibition = lazy(() => import('./Battle').then(m=>({default:m.Exhibition})));
const icons = {
  pack: 'M5 3h14v18H5z M5 6h14 M5 18h14 M12 8l3 4-3 4-3-4z',
  hero: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M4 21v-2a8 6 0 0 1 16 0v2H4 M9 14l3 4 3-4',
  duel: 'M3 3l4 1 12 13-2 2L4 7z M14 20l6-6 M18 18l3 3 M14 9l4-5 3-1-1 4-4 4 M9 14l-6 7 M4 14l6 6',
  journey: 'M2 20l8-15 5 9 3-5 5 11H2 M7 11l3 2 3-2',
  shop: 'M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 M5 13v7h14v-7 M10 20v-5h4v5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2 M12 17v.2',
  refresh: 'M4 8a9 9 0 0 1 16 0l1 2m0-6v6h-6 M20 16a9 9 0 0 1-16 0l-1-2m0 6v-6h6',
};
function Icon({ id }: { id: keyof typeof icons }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icons[id]} /></svg>;
}

function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onCancel={close}>
    <button className="close" aria-label="关闭" onClick={close}>×</button>
    <h2>{title}</h2>{children}
  </dialog>;
}

function Share({ hero, openArena, ticket }: { hero: Hero; openArena?: ()=>void; ticket?: string }) {
  const [status, setStatus] = useState('');
  const f = fighter(hero);
  const p = hero.title ?? hero.imprint;
  const recipe = p?.nickname ? p.final_name.replace(p.nickname,'本名') : f.name;
  const message = '《名战江湖》我给' + f.stars + '星侠客取名「' + recipe + '」，一手' + f.martialArt.name + '，谁能破招？';
  const text = message + '擂台挑战码 ' + code(hero);
  const localText = message + '擂台码【' + ticket + '】';
  async function copy(short=false) {
    try {
      await navigator.clipboard.writeText(short ? localText : text);
      setStatus(short ? '已复制，六位码仅限本机擂台' : '已复制，去评论区下战书吧');
    } catch { setStatus('请长按选中文字，手动复制'); }
  }
  return <>
    <Identity hero={hero} />
    <p className="copyText">{message}<span>擂台挑战码 <strong>{code(hero)}</strong></span></p>
    <button className="primary" onClick={()=>copy()}>复制战书</button>
    {ticket ? <button className="link" onClick={()=>copy(true)}>复制本机擂台码 · {ticket}</button> :
      openArena && <button className="link" onClick={openArena}>摆擂生成六位码</button>}
    <p role="status">{status || '长码可跨设备切磋，不产生守擂战报'}</p>
  </>;
}

const tabs = ['pack','hero','journey','duel','shop'] as const;
type Screen = typeof tabs[number] | 'choose' | 'name' | 'battle' | 'forge' | 'result' | 'admitted';
const titles = { odds:'开包概率', demo: '演武回放', restore: '恢复试玩存档', reset: '清除本地试玩存档', rules: '江湖玩法', share: '江湖战书', replace: '替换侠客', train: '培养侠客',
  team: '出战顺序', discard: '放弃本包', release: '放弃侠客', level: '等级提升' };
type Dialog = keyof typeof titles | '';
function App({ initial, warning }: { initial: Save; warning: string }) {
  const [save, setSave] = useState(initial);
  const { heroes, active } = save, hero = heroes[active];
  const launch = useRef<{x: number; y: number}>();
  const [screen, setScreen] = useState<Screen>(save.forged ? 'result' : save.pending?.selected !== undefined ? 'forge' : hero ? 'hero' : 'pack');
  const [modal, setModal] = useState<Dialog>('');
  const [storageWarning, setStorageWarning] = useState(warning);
  const [afterReplace,setAfterReplace] = useState<Destination>('hero');
  const [sound, setSound] = useState(true);
  const [edition, setEdition] = useState<Edition>('trio');
  const [special, setSpecial] = useState(false);
  const [chosen, setChosen] = useState<number | undefined>(save.pending?.selected);
  const arena = useArena(!!hero,screen==='duel');
  const [report, setReport] = useState<Report>();
  const [replace, setReplace] = useState(0);
  const [stage, setStage] = useState(() => {
    const next = nextStage(save);
    return next < 0 ? stages.length - 1 : unlocked(save,next) ? next : next - 1;
  });
  const [notice, setNotice] = useState('');
  const [awarded, setAwarded] = useState(0);
  const [gifts,setGifts] = useState<string[]>([]);
  const cards = special ? save.summon && [save.summon] : save.pending?.cards;
  const candidate = chosen === undefined ? undefined : cards?.[chosen];
  const hand = special ? save.summonHand : save.hand;
  const commit: Commit = fn => {
    const next = structuredClone(save);
    refresh(next);
    visit(next);
    const message = fn(next);
    if (message) setNotice(message);
    if (next.level > save.level) {
      let total = 0;
      for (let lv = save.level+1; lv <= next.level; lv++) total += bonus(lv);
      const extras = [];
      const opened = packModes.filter(k => canOpen(next,k) && !canOpen(save,k));
      if (opened.length) extras.push('新解锁 · ' + opened.map(k => k === 'special' ? '特殊召唤' : editions[k].name + (k === 'focus' ? '召唤' : '包')).join('、'));
      const focus = Math.floor(next.level/packLevels.focus) - Math.floor(save.level/packLevels.focus);
      if (focus) extras.push('定向召唤令 ×' + focus);
      if (save.level < packLevels.special && next.level >= packLevels.special) extras.push('特殊召唤令 ×1');
      if (next.fatePacks > save.fatePacks) extras.push('天命包 ×' + (next.fatePacks-save.fatePacks));
      setGifts(extras);
      setAwarded(total);
    }
    setSave(next);
    persist(next,setStorageWarning);
  };
  useEffect(() => {
    const timer = setInterval(() => setSave(s => { const copy = { ...s }; refresh(copy); visit(copy); return copy; }), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''),2600);
    return () => clearTimeout(t);
  }, [notice, save]);
  useEffect(() => {
    if (awarded && !['battle','pack','result','forge'].includes(screen)) {
      setModal('level');
      burst(5);
    }
  }, [awarded, screen]);

  useEffect(()=>{
    const totals = arena.lobby;
    if (!totals) return;
    if (needsCredit(save,totals)) commit(s=>{
      const msg=creditArena(s,totals);
      if (screen!=='battle') return msg;
    });
  },[arena.lobby]);
  function playMatch(r: RecordLine,replay: boolean) {
    const mine = r.side==='a'?r.a:r.b;
    const opponent = r.side==='a'?r.b:r.a;
    const match = duel(decode(mine)!,decode(opponent)!,r.rules ?? 1);
    const ticket = arena.lobby?.stand;
    const invite = ticket?.card===mine ? '擂台码【'+ticket.ticket+'】' : '擂台挑战码 '+mine;
    const reply = '《名战江湖》'+match.attacker.name+' 对阵 '+match.defender.name+'，'+
      (r.victor===null?'平分秋色':r.victor===r.side?'我赢了':'我输了')+'！再战一场？'+invite;
    setReport({rounds:[match],title:(replay?'回放 · ':'')+(r.ranked?'排位论剑':r.revenge?'江湖复仇':'战书约战'),
      arenaReply:reply,text:deltaText(r)+(replay?' · 历史战报':r.coins?' · 积分 +'+r.coins+' · 阅历 +'+r.xp:' · 今日已领过奖励')});
    go('battle');
  }
  function go(s: Screen) {
    setScreen(s); setModal('');
    if (s === 'pack') { setSpecial(false); setChosen(undefined); setEdition('trio'); }
    window.scrollTo(0, 0);
  }
  function depart(destination: Destination) {
    if (destination==='duel') {
      arena.setTab(window.toy?.getRankList || arena.lobby?.lists[0].some(r=>!r.mine) ? '英雄榜' : '战书');
      arena.setError('');
    }
    go(destination);
  }
  function join(slot: number, destination: Destination) {
    if (save.choice?.slot === slot) return;
    commit(s=>{
      if (screen==='result') storeForged(s,slot);
      else recruitSummon(s,slot);
      if (destination==='journey') leadTeam(s,slot);
    });
    depart(destination);
  }
  function store(destination: Destination) {
    if (heroes.length === slots) {
      setAfterReplace(destination); setReplace(active); setModal('replace');
    } else join(heroes.length,destination);
  }
  function start(opponent: Card) {
    const result = duel(hero,opponent);
    commit(s => {
      const text = settleDuel(s,result.victor === 'a');
      setReport({ rounds: [result], title: '战书切磋', text });
    });
    go('battle');
  }
  function run(tactic: number, sweep: boolean) {
    commit(s => {
      const r = challenge(s,stage,tactic,sweep);
      if (!r) return '请检查体力和出战队伍';
      if (sweep) return r.text;
      setReport(r);
      go('battle');
    });
  }
  function close() {
    if (modal === 'level') setAwarded(0);
    setModal('');
  }
  function chooseDestination(destination: Destination) {
    if (destination==='journey') commit(s=>leadTeam(s,active));
    depart(destination);
  }
  function summon() {
    if (!save.bag.special_summon_token || (!save.summon && !canOpen(save,'special'))) return;
    commit(s => openPack(s,'special'));
    setSpecial(true);
    setChosen(undefined);
    go('choose');
  }
  const shop = () => go('shop');
  const train = () => setModal('train');
  const share = () => setModal('share');
  const shareHero = screen === 'result' ? save.forged! : hero;
  const props = { save, commit };
  return <div className="shell">
    <header>
      <div className="brand"><span className="seal">名</span><div>名战江湖<small>NAME FIGHT</small></div></div>
      <button className="rules sound" onClick={() => setSound(!sound)}>音效{sound ? '开' : '关'}</button>
      <button className="rules" onClick={() => setModal('rules')}><Icon id="help" />玩法</button>
    </header>
    <div className="resources">
      <span><b>Lv.{save.level}</b>　{save.xp}/{levelCost(save.level)}<i style={{width: save.xp * 100 / levelCost(save.level) + '%'}} /></span>
      <button disabled={screen === 'battle'} onClick={shop}>积分 <b>{save.coins}</b></button>
      <button disabled={screen === 'battle'} onClick={() => go('journey')}>体力 <b>{save.energy}</b>/100</button>
    </div>
    {storageWarning && <small role="alert">{storageWarning}</small>}
    {notice && !modal && <div className="toast" role="status">{notice}</div>}
    <main key={screen}>
      {screen === 'pack' && <Pack save={save} sound={sound} initial={edition} checkIn={()=>commit(sign)} journey={()=>go('journey')} guide={()=>setModal('odds')}
        open={(kind,focus) => {
          setSpecial(kind==='special');
          commit(s => openPack(s,kind,focus));
        }} done={() => {
        launch.current = undefined;
        setChosen(save.pending?.selected);
        go(save.forged ? 'result' : save.pending?.selected !== undefined ? 'forge' : 'choose');
      }} shop={shop}/>}
      {screen === 'choose' && cards && <Reveal cards={cards} special={special} selected={chosen} rewards={special ? undefined : save.pending}
        sound={sound} take={i => {
          commit(s => beginNaming(s,i,special));
          setChosen(i);
          launch.current = { x: innerWidth / 2, y: innerHeight * .44 };
          go('forge');
        }}
        discard={hero || save.packs ? () => setModal('discard') : undefined} />}
      {screen === 'forge' && hand && candidate && <Forge origin={launch.current} hand={hand}
        chosen={candidate} sound={sound} back={() => go('choose')} confirm={(parts,profile) =>
          commit(s => {
            const error = forge(s,parts,profile,special);
            if (error) return error;
            setNotice('');
            go(heroes.length < slots ? 'admitted' : special ? 'name' : 'result');
          })}/>}
      {screen === 'admitted' && hero && <Result hero={hero} store={chooseDestination} share={share} />}
      {screen === 'result' && save.forged && <Result hero={save.forged} store={store} share={share}
        full={heroes.length===slots} discard={hero || save.packs ? () => setModal('release') : undefined}/>}
      {screen === 'name' && candidate && <Result hero={{...candidate,fights:0,wins:0}} store={store}
        full={heroes.length===slots} rename={()=>go('forge')}/>}
      {screen === 'hero' && hero && <Roster {...props} open={() => go('pack')} choose={chooseDestination} share={share} train={train} />}
      {screen === 'duel' && hero && <Arena heroes={heroes} active={active} client={arena}
        select={i=>commit(s=>{s.active=i;})} start={start} share={share} play={playMatch} />}
      {screen === 'journey' && <Journey {...props} stage={stage} select={setStage} start={run} summon={summon}
        team={() => setModal('team')} recruit={() => go('pack')} />}
      {screen === 'shop' && <Shop {...props} train={train} open={(kind='trio') => { go('pack'); setEdition(kind); }} summon={summon} />}
      {screen === 'battle' && report && <Suspense fallback={<p>擂台准备中…</p>}><Battle report={report} back={() => {
        if (report.stars && unlocked(save,stage+1)) setStage(stage+1);
        go(report.arenaReply ? 'duel' : report.stars !== undefined ? 'journey' : 'hero');
      }} share={share} /></Suspense>}
    </main>
    {screen !== 'battle' && <nav>{tabs.map((s,i) =>
      <button key={s} disabled={!hero && (s === 'hero' || s === 'duel')}
        aria-current={(s === screen || s==='hero' && screen==='admitted' || (i === 0 && ['choose','name','forge','result'].includes(screen))) ? 'page' : undefined}
        onClick={() => go(s)}><Icon id={s} />{s==='duel' && !!arena.lobby?.unread && <i aria-hidden className="duelDot"/>}{['开卡包','侠客录','历练','擂台','商店'][i]}</button>)}</nav>}
    {modal && <Modal key={modal} title={titles[modal]} close={close}>
      {notice && <div role="status" className="feedback">{notice}</div>}
      {modal === 'level' && <div className="promotion"><strong>Lv.{save.level}</strong>
        <div className="gift"/><p>升级奖励 · 侠客包 ×{awarded} 已到账</p>
        {gifts.map(gift=><p key={gift}>{gift}</p>)}
        <button className="primary" onClick={close}>收下</button></div>}
      {modal === 'odds' && <PackOdds save={save}/>}
      {modal === 'demo' && <Suspense fallback={<p>演武准备中…</p>}><Exhibition /></Suspense>}
      {modal === 'rules' && <div className="guide">
        <button className="demoLink" disabled={screen==='battle'} onClick={()=>setModal('demo')}>
          <b>观看演武</b> 降龙十八掌 · 白蟒软鞭 · 神照经
        </button>
        <p><b>开包</b>　开局 10 包，普通包三选一。{packLevels.five} 级开放五连，{packLevels.ten} 级开放十连，{packLevels.focus} 级开放定向，{packLevels.special} 级开放特殊召唤（首通 1-6 可提前开放），{packLevels.fate} 级开放天命包。五连消耗 1 包和 {fivePoints} 积分，十连消耗 3 包。每次只留一位。五连保底三星半，十连保底四星。若全低于保底，末张升至保底星级。取名即入侠客录，满员时选择替换。取名不改变属性。</p>
        <button className="link" onClick={()=>setModal('odds')}>查看开包概率和升星规则 ›</button>
        <p><b>升级</b>　开包每消耗一包获 5 阅历，定向和天命各 5。每级送 {bonus(2)} 包，逢五级送 {bonus(5)} 包。商店 {packPrice} 积分一包，每日签到送 2 包和 50 积分。</p>
        <p><b>历练</b>　五个位置，可选一至三人。首通 1-6 送特殊召唤令，使用可得一名五星侠客。点「去历练」让当前侠客领队，最多三人轮流上阵，胜者保留血量。按存活人数评星，每章集星领宝箱，三星关卡可以扫荡。体力每 6 分钟回复 1 点。每日首场历练额外获得 {dailyTrainingXP} 阅历，扫荡或落败也能领。</p>
        <p><b>培养</b>　用星尘丹逐级提升半星，达到 {breakthroughLevel} 级后，五星用破境丹升六星。六维的白、绿、蓝、紫、金、红表示每项属性的强弱。点击属性图上方的功法名可查看招式和加成。</p>
        <p><b>战书</b>　六位码用来约战，复制后可发在评论区。长码在本地还原侠客，无法通知对方，每天前 {duelLimit} 场可领切磋奖励。本名对手匿名显示。平台外进度保存在本机。</p>
        <p><b>论剑</b>　连接擂台后，摆擂七天。排位先选对手再确认，初始 1200 分，前三场 K 为 112，之后为 80。双方共用各自每日 10 场限额，战书、英雄榜约战和复仇不改 Elo。守擂胜奖 5 积分、5 阅历，每天最多 20 次。战报在恩怨录查看。</p>
        {canResetPreview() && <>
          <button className="link resetLocal" onClick={() => setModal('reset')}>清除本地试玩存档</button>
          {backupLevel() && <button className="link" onClick={() => setModal('restore')}>恢复上次试玩 · Lv.{backupLevel()}</button>}
        </>}
      </div>}
      {modal === 'reset' && <div>
        <p>清除当前试玩进度，回到初始 10 包。旧进度会备份到本机，可在玩法中恢复。只保留最近一次备份。</p>
        <button className="primary" onClick={() => {
          if (!resetPreview()) setNotice('无法清除本地存档，请检查浏览器权限');
        }}>确认清除并重开</button>
        <button className="link" onClick={close}>取消</button>
      </div>}
      {modal === 'restore' && <div>
        <p>恢复本机 Lv.{backupLevel()} 进度，当前进度会转为备份。</p>
        <button className="primary" onClick={() => {
          if (!resetPreview(true)) setNotice('恢复失败，请检查浏览器存档');
        }}>确认恢复</button>
        <button className="link" onClick={close}>取消</button>
      </div>}
      {modal === 'train' && <Training {...props} shop={shop} />}
      {modal === 'team' && <Team {...props}/>}
      {modal === 'share' && <Share hero={shareHero}
        ticket={arena.lobby?.stand?.card===code(shareHero) ? arena.lobby.stand.ticket : undefined}
        openArena={arena.lobby && screen==='hero' ? ()=>{arena.setTab('排位');go('duel');} : undefined} />}
      {modal === 'release' && <>
        <p>放弃后无法找回该侠客，已得阅历保留。</p>
        <button className="primary" onClick={() => {
          commit(s => { delete s.forged; });
          go('pack');
        }}>确认放弃</button>
      </>}
      {modal === 'discard' && <>
        <p>放弃后无法找回这 {save.pending?.cards.length} 张卡，已得阅历保留。</p>
        <button className="primary" onClick={() => {
          commit(s => { delete s.pending; delete s.hand; });
          go('pack');
        }}>确认放弃</button>
      </>}
      {modal === 'replace' && <>
        <p>位置已满，选择要离队的侠客</p>
        {heroes.map((h,i) => <button className="replace" key={i} disabled={save.choice?.slot === i} aria-pressed={replace === i} onClick={() => setReplace(i)}>
          {displayName(h)} · {fighter(h).martialArt.name} · {fighter(h).stars} 星</button>)}
        <p>离队无法恢复{save.choice && '，请先处理待选残卷再替换对应角色'}</p>
        <button className="primary" disabled={save.choice?.slot === replace} onClick={() => join(replace,afterReplace)}>确认替换{displayName(heroes[replace])}</button>
      </>}
    </Modal>}
  </div>;
}

const root = createRoot(document.getElementById('root')!);
root.render(<p>正在展开江湖绘卷…</p>);
void boot().then(({save,warning}) => root.render(<App initial={save} warning={warning}/>));
