import { ShowBattleFps, useFpsPreference } from './battleFps';
import { audio, preferences, type Mix } from '../src/audio/player';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { editions, fivePoints, code, duel, battleVersion, newBattleSeed, replayDuel, fighter, displayName, type Card, type Hero } from './game';
import { identifyRoster, type PackMode, consumeSummon, canOpen, packModes, packLevels, type Commit, type Save, forge, sign, visit, breakthroughLevel, duelLimit, storeForged, refresh, levelCost, bonus, packPrice, openPack, recruitSummon, beginNaming, slots, settleDuel, creditArena, needsCredit } from './progress';
import { challenge, dailyTrainingXP, leadTeam, nextStage, stages, unlocked } from './pve';
import { Roster, Training, Mirror, Journey, Team, Shop, Identity, type Destination } from './Panels';
import { Pack, PackOdds, Reveal } from './Opening';
import { burst, watchBursts } from './drawBursts';
import { useArena, deltaText } from './arenaClient';
import type { RecordLine } from './ladder';
import { challengeText, ownsLetter, readLetter, reportText } from './letters';
import { useWeekly } from './WeeklyBoard';
import { useHuman } from './useHuman';
import { HumanDialog,HumanEnd,invitedTag } from './HumanArena';
import type { Report } from './Battle';
import './toy.css';
import './effects.css';
import './forge.css';
import './shop.css';
import { TriadSwitch } from './TriadPanel';
import { biliTriad } from './triadBili';
import Arena, { Newcomer } from './Arena';
import { Forge, Result } from './Forge';
import { conflictMessage } from './cloud';
import { boot, resumeCloud, persist, canResetPreview, resetPreview, backupLevel, followSafeArea, isToyPreview } from './platform';
import { useScenery } from './artwork';
import './mobile.css';

const Battle = lazy(() => import('./Battle'));
const Exhibition = lazy(() => import('./Battle').then(m=>({default:m.Exhibition})));
const icons = {
  pack: 'M5 3h14v18H5z M5 6h14 M5 18h14 M12 8l3 4-3 4-3-4z',
  hero: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M4 21v-2a8 6 0 0 1 16 0v2H4 M9 14l3 4 3-4',
  duel: 'M3 3l4 1 12 13-2 2L4 7z M14 20l6-6 M18 18l3 3 M14 9l4-5 3-1-1 4-4 4 M9 14l-6 7 M4 14l6 6',
  journey: 'M2 20l8-15 5 9 3-5 5 11H2 M7 11l3 2 3-2',
  shop: 'M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 M5 13v7h14v-7 M10 20v-5h4v5',
  settings: 'M3 7h9m6 0h3M3 17h3m6 0h9M18 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M12 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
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
  const [manual,setManual]=useState('');
  const p = hero.title ?? hero.imprint;
  const f = fighter(hero);
  const recipe = p?.nickname ? p.final_name.replace(p.nickname,'本名') : f.name;
  const message = '《名战江湖》我给' + f.stars + '星侠客取名「' + recipe + '」，一手' + f.martialArt.name + '，谁能破招？';
  const text = challengeText(hero);
  const localText = message + '擂台码【' + ticket + '】';
  async function copy(short=false) {
    setManual('');
    try {
      await navigator.clipboard.writeText(short ? localText : text);
      setStatus(short ? '已复制，六位码仅限同一擂台' : '已复制，去评论区下战书吧');
    } catch { setManual(short?localText:text); setStatus('请长按选中文字，手动复制'); }
  }
  return <>
    <Identity hero={hero} />
    <p className="copyText">{manual || <>{message}<span>{ticket?'擂台码':'擂台挑战码'} <strong>{ticket || code(hero)}</strong></span></>}</p>
    <button className="primary" onClick={()=>copy(!!ticket)}>{ticket?'复制擂台码 · '+ticket:'复制战书'}</button>
    {ticket ? <button className="link" onClick={()=>copy()}>复制离线长码</button> :
      openArena && <button className="link" onClick={openArena}>摆擂生成六位码</button>}
    <p role="status">{status || (ticket?'六位码可收到守擂战报，换守将后失效':'好友粘贴整段战书即可切磋，战报需手动回传')}</p>
  </>;
}

const tabs = ['pack','hero','journey','duel','shop'] as const;
type Screen = typeof tabs[number] | 'choose' | 'name' | 'battle' | 'forge' | 'result' | 'admitted';
const titles = { path:'初入江湖', mix: '设置', odds:'开包概率', demo: '演武回放', restore: '恢复试玩存档', reset: '清除本地试玩存档', rules: '江湖玩法', share: '江湖战书', replace: '替换侠客', train: '培养侠客', mirror: '易容镜',
  team: '出战顺序', discard: '放弃本包', abandon: '放弃特殊召唤', release: '放弃侠客', level: '等级提升' };
type Dialog = keyof typeof titles | '';
function App({ initial, warning }: { initial: Save; warning: string }) {
  const [save, setSave] = useState(initial);
  const { heroes, active } = save, hero = heroes[active];
  const launch = useRef<{x: number; y: number}>();
  const [screen, setScreen] = useState<Screen>(save.forged ? 'result' : save.pending?.selected !== undefined ? 'forge' : hero ? 'hero' : 'pack');
  const [modal, setModal] = useState<Dialog>('');
  const [storageWarning, setStorageWarning] = useState(warning);
  const [syncLabel,setSyncLabel] = useState('');
  function storageStatus(message:string) {
    setStorageWarning(message==='正在保存' ? '' : message);
    setSyncLabel(message ? (message==='正在保存'?message:'') : '已保存');
  }
  useEffect(()=>resumeCloud(storageStatus),[]);
  useEffect(()=>{
    if(syncLabel!=='已保存') return;
    const timer=setTimeout(()=>setSyncLabel(''),2200);
    return ()=>clearTimeout(timer);
  },[syncLabel]);
  const conflict=storageWarning.startsWith(conflictMessage);
  const preview=isToyPreview() && storageWarning.startsWith('B 站预览');
  useLayoutEffect(watchBursts,[screen,conflict]);
  useEffect(followSafeArea,[]);
  useScenery(screen!=='pack' || !!save.pending || !!modal);
  const [afterReplace,setAfterReplace] = useState<Destination>('hero');
  const [mix,setMix] = useState(preferences);
  const [showFps,setShowFps] = useFpsPreference();
  const sound = !mix.muted && mix.effects>0;
  function adjust(change:Partial<Mix>) {
    const value = {...mix,...change};
    setMix(value);
    audio.configure(value);
  }
  useEffect(()=>audio.listen(),[]);
  const lobby = screen!=='battle' && modal!=='demo';
  useEffect(()=>{ if (lobby) audio.scene('home'); },[lobby]);
  const [edition, setEdition] = useState<PackMode>('trio');
  const [returnPack,setReturnPack] = useState<PackMode>();
  const [rewardPack,setRewardPack] = useState<PackMode>('trio');
  const [special, setSpecial] = useState(false);
  const [chosen, setChosen] = useState<number | undefined>(save.pending?.selected);
  const [invitation,setInvitation]=useState(()=>readLetter(new URLSearchParams(location.search).get('challenge') || '') || save.invitation || '');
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
  useEffect(()=>{
    if (screen==='forge' && candidate) {
      // Start the selected fighter's ink while the player chooses a name.
      void import('./Battle').then(m=>m.prepareCandidate(candidate)).catch(()=>{});
    }
  },[screen,candidate]);
  const commit: Commit = fn => {
    if (conflict) return;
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
      setRewardPack(opened.includes('ten') ? 'ten' : opened.includes('five') ? 'five' : returnPack ?? 'trio');
      if (opened.length) extras.push('新解锁 · ' + opened.map(k => k === 'special' ? '特殊召唤' : editions[k].name + (k === 'focus' ? '召唤' : '包')).join('、'));
      const focus = Math.floor(next.level/packLevels.focus) - Math.floor(save.level/packLevels.focus);
      if (focus) extras.push('定向召唤令 ×' + focus);
      if (save.level < packLevels.special && next.level >= packLevels.special) extras.push('特殊召唤令 ×1');
      if (next.fatePacks > save.fatePacks) extras.push('天命包 ×' + (next.fatePacks-save.fatePacks));
      setGifts(extras);
      setAwarded(total);
    }
    const before = save.heroes[save.active], after = next.heroes[save.active];
    if (before && after && before.seed===after.seed && modal==='train') {
      if (before.rating!==after.rating) void audio.play('legend');
      else if (before.art!==after.art || before.inner!==after.inner || before.step!==after.step) void audio.play('draw');
      else if (before.exp!==after.exp) void audio.play('heal');
    } else if (next.coins>save.coins && !['journey','duel'].includes(screen)) void audio.play('reward');
    setSave(next);
    persist(next,storageStatus);
  };
  const weekly=useWeekly(heroes,conflict);
  const arena = useArena(!!hero,screen==='duel',save,commit);
  const human=useHuman(hero,screen==='duel',conflict||arena.online,r=>{
    setReport(r);
    if(r.human?.fresh)arena.setTab('恩怨录');
    go('battle');
  });
  const watchLetter=(body:string)=>human.watch({author:'',target:'',body,returning:false});
  function openDuel(){
    if(human.enabled&&!invitation)arena.setTab(human.unread.length?'恩怨录':'排位');
    go('duel');
  }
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
      void audio.play('level');
      setModal('level');
      burst(5);
    }
  }, [awarded, screen]);

  useEffect(()=>{
    const totals = arena.lobby;
    if (!arena.online || !totals) return;
    if (needsCredit(save,totals)) commit(s=>{
      const msg=creditArena(s,totals);
      if (screen!=='battle') return msg;
    });
  },[arena.lobby]);
  useEffect(()=>{
    if (!invitation) {
      if(hero && human.enabled && /^[0-9a-f]{12}$/.test(invitedTag) && !save.forged && !save.pending)openDuel();
      return;
    }
    if (hero) {
      arena.setTab('战书');
      go('duel');
      if (save.invitation) commit(s=>{delete s.invitation;});
    } else if (save.invitation!==invitation) go('duel');
  },[!!hero]);
  function playMatch(r: RecordLine,replay: boolean,received=false) {
    if (received) {
      const body=readLetter(reportText(r));
      const shared=new URLSearchParams(location.search);
      const posts=human.page?.posts.filter(p=>p.body===body);
      // Never infer a viewer's identity from a matching hero build.
      if(posts?.length===1){human.watch(posts[0]);return;}
      if(shared.get('watch')==='1' && shared.get('challenge')===body){watchLetter(body);return;}
    }
    if (received && ownsLetter(save,r.a)) r={...r,side:'a'};
    const mine = r.side==='a'?r.a:r.b;
    let match;
    try {
      match=replayDuel(r);
      if (match.victor!==r.victor) throw Error();
    } catch {
      setNotice('战报不完整或版本不兼容，请刷新重试');
      return;
    }
    if (received) {
      const attacking=r.side==='a';
      setReport({rounds:[match],side:r.side,title:'好友战报 · '+(attacking?'攻方':'守方')+'视角',
        text:'离线回放 · 不计战绩，不发奖励',challenge:attacking?r.b:r.a});
      go('battle');
      return;
    }
    // Online and solo ranking reports store only the original combat code.
    const own = heroes.find(h => code(h) === mine);
    const side = r.side === 'a' ? match.attacker : match.defender;
    if (!r.draft && !r.offline && own?.portraitId && side.card) side.card = { ...side.card, portraitId: own.portraitId };
    const ticket = arena.online?arena.lobby?.stand:undefined;
    const invite = r.draft?'明日同包再见！':ticket?.card===mine ? '擂台码【'+ticket.ticket+'】' : '擂台挑战码 '+mine;
    const reply = r.offline ? reportText(r) : '《名战江湖》'+match.attacker.name+' 对阵 '+match.defender.name+'，'+
      (r.victor===null?'平分秋色':r.victor===r.side?'我赢了':'我输了')+'！再战一场？'+invite;
    setReport({rounds:[match],music:r.ranked || r.bot ? 'rank':'duel',side:r.side,promotion:replay?undefined:r.promotion,title:(replay?'回放 · ':'')+(r.bot?'排位 · 人机':r.draft?'同包论剑':r.offline?'离线切磋':r.ranked?'排位论剑':r.revenge?'江湖复仇':'战书约战'),
      arenaReply:reply,text:[deltaText(r),replay?'历史战报':r.coins?'积分 +'+r.coins+' · 阅历 +'+r.xp:r.draft?'不消耗侠客包':'今日已领过奖励',...(!replay?r.gifts??[]:[])].join(' · ')});
    go('battle');
  }
  function go(s: Screen) {
    setScreen(s); setModal('');
    if (s === 'pack') {
      setSpecial(false); setChosen(undefined); setEdition(returnPack ?? 'trio'); setReturnPack(undefined);
    }
    window.scrollTo(0, 0);
  }
  function depart(destination: Destination) {
    if (destination==='duel') {
      arena.setTab(arena.lobby?.unread||human.unread.length?'恩怨录':human.enabled||arena.lobby?.stand?'排位':window.toy?.getRankList?'英雄榜':'战书');
      arena.setError('');
    }
    go(destination);
  }
  function join(slot: number, destination: Destination) {
    if (save.choice?.slot === slot) return;
    let joined = false;
    commit(s=>{
      const error = screen==='result' ? storeForged(s,slot) : recruitSummon(s,slot);
      if (error) return error;
      if (destination==='journey') leadTeam(s,slot);
      joined = true;
    });
    if (joined) depart(destination);
  }
  function store(destination: Destination) {
    if (heroes.length === slots) {
      setAfterReplace(destination); setReplace(active); setModal('replace');
    } else join(heroes.length,destination);
  }
  function simulate(opponent: Card) {
    // A board snapshot is a local exhibition, with no settlement or saved report.
    setReport({rounds:[duel(hero,opponent,battleVersion,newBattleSeed())],title:'英雄榜模拟战',
      simulation:true,text:'模拟结束 · 不计分、不记战绩、不发奖励'});
    go('battle');
  }
  function start(opponent: Card, practice=false) {
    const seed=newBattleSeed(), result=duel(hero,opponent,battleVersion,seed);
    commit(s => {
      const training=practice || ownsLetter(s,opponent);
      const text = training ? '自我练习 · 不计战绩，不消耗奖励次数' : settleDuel(s,result.victor === 'a');
      const at=Date.now();
      const record:RecordLine={id:-at,at,seed,rules:battleVersion,a:code(hero),b:code(opponent),side:'a',
        victor:result.victor,offline:true,practice:training,localHero:hero,ranked:false,coins:0,xp:0,delta:0,revenge:false};
      s.offlineReports=[record,...s.offlineReports??[]].slice(0,10);
      setReport({ rounds: [result], title: training?'自我练习':'战书切磋', text, shared:reportText(record) });
    });
    go('battle');
  }
  function run(tactic: number, sweep: boolean) {
    commit(s => {
      const r = challenge(s,stage,tactic,sweep);
      if (!r) return '请检查体力和出战队伍';
      if (sweep) return r.text;
      const kind = stages[stage].kind;
      setReport({...r,music:kind==='boss'?'boss':kind==='elite'?'rank':'duel'});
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
    resumeSummon();
  }
  function resumeSummon() {
    setNotice('');
    setSpecial(true);
    launch.current=undefined;
    setChosen(save.summon?.title ? 0 : undefined);
    go(save.summon?.title ? 'name' : 'choose');
  }
  function leaveSummon() {
    go('pack');
    setEdition('special');
  }
  const shop = () => go('shop');
  const train = () => setModal('train');
  const mirror = () => { setNotice(''); setModal('mirror'); };
  const share = () => setModal('share');
  const shareHero = screen === 'result' ? save.forged! : hero;
  const props = { save, commit };
  const summonActions=special && save.summon && <div className="summonActions">
    <button className="link" onClick={()=>{
      setNotice('已保留候选，未扣令。下次可继续查看');
      leaveSummon();
    }}>{heroes.length===slots?'暂不替换':'稍后再选'}</button>
    <button className="link" onClick={()=>{setNotice('');setModal('abandon');}}>放弃此侠客</button>
  </div>;
  const ranked=!!(save.soloRank?.recent.length || save.soloRank?.games || arena.lobby?.games);
  const milestones = [
    {label:'初入江湖', tip:'开包取名，招募第一位侠客', done:!!hero},
    {label:'初试锋芒', tip:'完成一次历练，胜负都算', done:!!(save.firstJourney || save.trainedToday || Object.keys(save.stars).length)},
    {label:'小有名气', tip:'升到 '+packLevels.five+' 级，解锁五连', done:canOpen(save,'five')},
    {label:'集结群侠', tip:'升到 '+packLevels.ten+' 级，解锁十连', done:canOpen(save,'ten')},
    {label:'名动江湖', tip:'摆下擂台，完成首次排位', done:ranked},
  ];
  const goal=milestones.findIndex(m=>!m.done);
  function followPath() {
    if(goal===0) go('pack');
    else if(goal===4) { arena.setTab('排位'); go('duel'); }
    else if(goal>0) chooseDestination('journey');
    else close();
  }
  if(conflict) return <div className="shell"><main className="cloudConflict" role="alert">
    <h2>云端进度已变化</h2><p>{storageWarning}</p>
    <p>请先确认另一台设备或窗口已保存。重新载入会使用云端进度。</p>
    <button className="primary" onClick={()=>location.reload()}>重新载入云存档</button>
  </main></div>;
  return <div className="shell" data-screen={screen} onClickCapture={e=>{
    const button = (e.target as Element).closest('button');
    if (!button || button.disabled || button.closest('.bundle,.reveal,.forge,.mixer,.exhibition')) return;
    const id = button.closest('nav') ? 'nav' : button.matches('.close,.link') ? 'back' :
      button.matches('.primary') ? 'stamp' : 'tap';
    void audio.play(id,id==='stamp' ? .31 : .25);
  }}>
    <ShowBattleFps.Provider value={showFps}>
    <header>
      <div className="brand"><span className="brandMark" aria-hidden="true" /><div>名战江湖<small className={syncLabel?'syncLabel':''} role="status">
        <span className="signature">{syncLabel||'NAME FIGHT'}</span>
        {preview && <span className="previewNote" aria-label={storageWarning}>预览 · 仅存本机</span>}
      </small></div></div>
      <button className="rules sound" onClick={() => setModal('mix')}><Icon id="settings" />设置</button>
      <button className="rules" onClick={() => setModal('rules')}><Icon id="help" />玩法</button>
    </header>
    <div className="resources">
      <span><b>Lv.{save.level}</b>　{save.xp}/{levelCost(save.level)}<i style={{width: save.xp * 100 / levelCost(save.level) + '%'}} /></span>
      <button disabled={screen === 'battle'} onClick={shop}>积分 <b>{save.coins}</b></button>
      <button disabled={screen === 'battle'} onClick={() => go('journey')}>体力 <b>{save.energy}</b>/100</button>
    </div>
    {storageWarning && <small role="alert" className={preview?'previewWide':undefined}>{storageWarning}</small>}
    {notice && !modal && <div className="toast" role="status">{notice}</div>}
    {goal>=0 && save.level<5 && ['pack','hero','journey','admitted'].includes(screen) &&
      <button className="pathHint" onClick={()=>setModal('path')}>
        <b>{milestones[goal].label}</b><span>{milestones[goal].tip}</span><i>›</i>
      </button>}
    <main key={screen}>
      {screen === 'pack' && <Pack save={save} sound={sound} initial={edition} checkIn={()=>commit(sign)} guide={()=>setModal('odds')}
        energyCost={stages[stage].energy_cost} rankedLeft={arena.lobby?.remaining}
        earn={(where,kind)=>{
          setReturnPack(kind);
          if (where==='duel') { arena.setError(''); arena.setTab('排位'); }
          go(where);
        }}
        open={(kind,focus) => {
          setSpecial(kind==='special');
          commit(s => openPack(s,kind,focus));
        }} done={kind => {
        if (kind==='special') return resumeSummon();
        setSpecial(false);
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
        summonActions={summonActions} discard={hero || save.packs ? () => setModal('discard') : undefined} />}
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
        full={heroes.length===slots} rename={()=>go('forge')} summonActions={summonActions}/>}
      {screen === 'hero' && hero && <Roster {...props} open={() => go('pack')} choose={chooseDestination} share={share} train={train} />}
      {screen === 'duel' && !hero && <Newcomer watch={watchLetter} reconnect={arena.reconnect} online={arena.online && !!arena.lobby} invitation={invitation} recruit={ticket=>{
        setInvitation(ticket);commit(s=>{s.invitation=ticket;});go('pack');
      }}/>}
      {screen === 'duel' && hero && <TriadSwitch heroes={heroes} active={active} friendly transport={action=>biliTriad(action,save.cloudSlot)}>
        <Arena weekly={weekly} human={human} heroes={heroes} vault={save.vault} active={active} client={arena}
        offline={save.offlineReports} invitation={invitation} clearInvitation={()=>setInvitation('')}
        select={i=>commit(s=>{s.active=i;})} start={start} simulate={simulate} share={share} play={playMatch} /></TriadSwitch>}
      {screen === 'journey' && <Journey {...props} stage={stage} select={setStage} start={run} summon={summon}
        team={() => setModal('team')} recruit={() => go('pack')} />}
      {screen === 'shop' && <Shop {...props} train={train} mirror={mirror} open={(kind='trio') => { go('pack'); setEdition(kind); }} summon={summon} />}
      {screen === 'battle' && report && <Suspense fallback={<p>擂台准备中…</p>}><Battle key={report.human?.post.body} report={report}
        footer={report.human&&<HumanEnd h={human} report={report}/>} challenge={digits=>{
        setInvitation(digits);arena.setTab('战书');go('duel');
      }} back={() => {
        if (report.stars && unlocked(save,stage+1)) setStage(stage+1);
        go(report.simulation || report.arenaReply || report.challenge ? 'duel' : report.stars !== undefined ? 'journey' : 'hero');
      }} share={report.human?()=>human.open({type:'share',payload:report.human!.post.body}):share} /></Suspense>}
    </main>
    {screen !== 'battle' && <nav>{tabs.map((s,i) =>
      <button key={s} disabled={!hero && s === 'hero'}
        aria-current={(s === screen || s==='hero' && screen==='admitted' || (i === 0 && ['choose','name','forge','result'].includes(screen))) ? 'page' : undefined}
        onClick={() => s==='duel'?openDuel():go(s)}><Icon id={s} />{s==='duel' && !!(arena.lobby?.unread||human.unread.length) && <i aria-hidden className="duelDot"/>}{['开卡包','侠客录','历练','擂台','商店'][i]}</button>)}</nav>}
    {human.panel&&<HumanDialog key={human.panel.type} h={human} heroes={heroes} active={active}/>}
    {modal && <Modal key={modal} title={titles[modal]} close={close}>
      {notice && <div role="status" className="feedback">{notice}</div>}
      {modal === 'level' && <div className="promotion"><strong>Lv.{save.level}</strong>
        <div className="gift"/><p>升级奖励 · 侠客包 ×{awarded} 已到账</p>
        {gifts.map(gift=><p key={gift}>{gift}</p>)}
        <button className="primary" onClick={close}>收下</button>
        {!save.pending && !save.forged && !save.hand && <button className="link" onClick={()=>{close();go('pack');setEdition(rewardPack);}}>
          {rewardPack==='ten' ? '去开十连' : rewardPack==='five' ? '去开五连' : '返回开包'} ›
        </button>}</div>}
      {modal === 'mix' && <div className="mixer">
        {(['music','effects'] as const).map(key=><label key={key}>
          <span>{key==='music'?'音乐':'音效'}</span>
          <input type="range" min="0" max="100" value={mix[key]} aria-label={key==='music'?'音乐音量':'音效音量'}
            onChange={e=>adjust({[key]:e.target.valueAsNumber,muted:false})}
            onPointerUp={()=>{ if(key==='effects') void audio.play('heal',.55); }}/>
          <output>{mix[key]}%</output>
        </label>)}
        <button className="primary" aria-pressed={mix.muted} onClick={()=>adjust({muted:!mix.muted})}>
          {mix.muted?'恢复声音':'全部静音'}
        </button>
        <label className="fpsSetting">
          <span>显示战斗帧率</span>
          <input type="checkbox" role="switch" checked={showFps} onChange={e=>setShowFps(e.target.checked)}/>
        </label>
      </div>}
      {modal === 'odds' && <PackOdds save={save}/>}
      {modal === 'demo' && <Suspense fallback={<p>演武准备中…</p>}><Exhibition /></Suspense>}
      {modal === 'path' && <div className="pathGuide">
        <ol>{milestones.map((m,i)=><li key={m.label} aria-current={goal===i?'step':undefined}>
          <i>{m.done?'✓':i+1}</i><div><b>{m.label}</b><span>{m.tip}</span></div>
        </li>)}</ol>
        <p>每日首场历练额外获得 {dailyTrainingXP} 阅历。{arena.online?'':human.enabled?'擂台可与真人论剑，本地排位可获阅历。':'本地排位对战人机，好友可凭长码切磋。'}</p>
        <button className="primary" onClick={followPath}>{goal<0?'已完成':goal===0?'前往开包':goal===4?'前往排位':'前往历练'}</button>
      </div>}
      {modal === 'rules' && <div className="guide">
        <button className="link" disabled={screen==='battle'} onClick={()=>setModal('path')}>初入江湖 · 查看成长目标 ›</button>
        <button className="demoLink" disabled={screen==='battle'} onClick={()=>setModal('demo')}>
          <b>观看演武</b> 降龙十八掌 · 白蟒软鞭 · 神照经
        </button>
        <p><b>开包</b>　开局 10 包，普通包三选一。{packLevels.five} 级开放五连，{packLevels.ten} 级开放十连，{packLevels.focus} 级开放定向，{packLevels.special} 级开放特殊召唤（首通 1-6 可提前开放），{packLevels.fate} 级开放天命包。五连消耗 1 包和 {fivePoints} 积分，十连消耗 3 包。每次只留一位。五连保底三星半，十连保底四星。若全低于保底，末张升至保底星级。取名即入侠客录，满员时选择替换。取名不改变属性。</p>
        <button className="link" onClick={()=>setModal('odds')}>查看开包概率和升星规则 ›</button>
        <p><b>升级</b>　开包每消耗一包获 5 阅历，定向和天命各 5。每级送 {bonus(2)} 包，逢五级送 {bonus(5)} 包。商店 {packPrice} 积分一包，每日签到送 2 包和 50 积分。</p>
        <p><b>历练</b>　五个位置，可选一至三人。首通 1-6 送特殊召唤令，使用可得一名五星侠客。点「去历练」让当前侠客领队，最多三人轮流上阵，胜者保留血量。按存活人数评星，每章集星领宝箱，三星关卡可以扫荡。体力每 6 分钟回复 1 点。每日首场历练额外获得 {dailyTrainingXP} 阅历，扫荡或落败也能领。</p>
        <p><b>培养</b>　用星尘丹逐级提升半星，达到 {breakthroughLevel} 级后，五星用破境丹升六星。六维的白、绿、蓝、紫、金、红表示每项属性的强弱。点击属性图上方的功法名可查看招式和加成。</p>
        <p><b>战书</b>　{arena.online?'可复制六位擂台码到评论区，约战后双方都能看战报。':'当前可将侠客长码发到评论区，好友粘贴即可切磋。'}粘贴战书可还原好友分享时的阵容。结算或恩怨录中可复制战报，好友粘贴后可回看并约战。每天前 {duelLimit} 场可领切磋奖励。练习不计战绩和奖励。本名对手匿名显示。平台外进度保存在本机。</p>
        <p><b>行动条</b>　血条下方的金条显示行动进度。速度越高，蓄势越快。行动值达到 100 即可出手，每次消耗 100，多出的部分保留到下一次。</p>
        <p><b>英雄榜</b>　天榜按赛季排位分排序。摆擂并主动完成三场定段后上榜。榜上模拟不限次数，不计分、不记战绩、不发奖励。计分挑战请到排位页，双方分差最多 100 分。</p>
        {arena.online ? <p><b>论剑</b>　独立选择出战和守擂侠客。联机摆擂七天，优先推荐分差 50 以内的真人，其次是分差 100 以内的真人，同一范围优先同段。人选不足时由相近分数的人机补位。人机与真人同上天榜，挑战人机正常计分和发奖，人机分数固定。排位先选对手再确认，初始 1200 分，主动出战前三场定段，K 为 64，之后为 40。每天主动排位 10 次，双方每天只计分一次。守擂不扣主动次数，每日前五场守擂排位计分，失利扣分减半。周榜连胜每天每对玩家只统计首次交手。约战、复仇和同包论剑不改 Elo。每 28 天赛季更新，分数向 1200 回调一半。守擂胜奖 5 积分、5 阅历，每天最多 20 次。每次新战重新判定，恩怨录可回放原局。</p> : <>
          <p><b>本地排位</b>　选好守将，摆下擂台，从千名人机中选择对手。出战与守擂侠客可以不同。初始 1200 分，前三场定段，每天最多 10 场，同一对手每天限一次。每 28 天更新赛季，积分和战报记在自己的存档中。</p>
          {human.enabled&&<p><b>真人论剑</b>　在排位页确认本周守将，出战可换人。每日先后挑战两位不同擂主，各记一场，胜 3、平 2、负 1 分。复仇共用这两次机会，重复挑战只切磋。独立计分，不扣排位次数，不发奖励。守将和计分战报随榜单公开，周榜和日榜各读取前 100 人。恩怨录可查看当日在榜战报、复仇或回敬，未读标记只存本机。同步需几秒，可手动刷新。北京时间零点换日，周一换将。</p>}
          <p><b>好友切磋</b>　通过战书长码挑战好友的侠客。长码切磋的战报需手动分享。</p>
          {window.toy?.getRankList && <p><b>战力周榜</b>　在英雄榜查看本周最高战力，周榜成绩与本地排位分开计算。</p>}
        </>}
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
      {modal === 'train' && <Training {...props} shop={shop} mirror={mirror} />}
      {modal === 'mirror' && <Mirror {...props} close={close} />}
      {modal === 'team' && <Team {...props}/>}
      {modal === 'share' && <Share hero={shareHero}
        ticket={arena.online && arena.lobby?.stand?.card===code(shareHero) ? arena.lobby.stand.ticket : undefined}
        openArena={arena.online && arena.lobby && screen==='hero' ? ()=>{arena.setTab('排位');go('duel');} : undefined} />}
      {modal === 'abandon' && save.summon && <>
        <p>确定放弃{save.summon.title ? '「'+displayName(save.summon)+'」' : '这位习得「'+fighter(save.summon).martialArt.name+'」的侠客'}？</p>
        <p>将消耗 1 枚特殊召唤令，候选无法找回。侠客录和出战队伍保持不变。</p>
        <p>特殊召唤令　{save.bag.special_summon_token} → {save.bag.special_summon_token-1}</p>
        <button className="primary" disabled={!save.bag.special_summon_token} onClick={()=>{
          commit(s=>consumeSummon(s) ? '已放弃候选，消耗 1 枚特殊召唤令' : undefined);
          leaveSummon();
        }}>确认放弃 · 扣 1 令</button>
        <button className="link" onClick={close}>取消</button>
      </>}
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
        {screen==='name' && summonActions}
      </>}
    </Modal>}
    </ShowBattleFps.Provider>
  </div>;
}

const root = createRoot(document.getElementById('root')!);
if(/BiliApp/i.test(navigator.userAgent)) document.documentElement.dataset.toyApp='true';
// First decoded sample of the copied UI clip in the original 32 kHz bank.
audio.prepareLobby(new URL('./lobby.mp3',import.meta.url),31.122);
root.render(<div className="inkWait startup" role="status">正在展开江湖绘卷</div>);
void boot().then(({save,warning}) => {
  if(save.heroes.some(h=>!h.heroId)) {
    identifyRoster(save);
    persist(save,message=>{warning=message;});
  }
  root.render(<App initial={save} warning={warning}/>);
});
