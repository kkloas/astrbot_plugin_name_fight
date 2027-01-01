/// <reference types="vite/client" />
import { useEffect, useMemo, useRef, useState } from 'react';
import { AvatarEditor } from './AvatarEditor';
import { BattleView } from './battle/BattleView';
import type { ReplayBattle } from './battle/replay';
import { useWebBattlePlayback } from './audio/useWebBattlePlayback';
import { audio } from './audio/player';
import { BossView } from './boss/BossView';
import { PveView } from './pve/PveView';
import { LoginView } from './auth/LoginView';
import { api } from './api';
import { ShowcaseView } from './showcase/ShowcaseView';

type Stats = {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crt: number;
  eva: number;
};

type Entry = {
  id: string;
  name: string;
  type?: string;
  description?: string;
  combat_summary?: string;
  stat_modifiers?: Record<string, number>;
  hp_multiplier?: number | null;
  def_multiplier?: number | null;
  spd_multiplier?: number | null;
  eva_bonus?: number | null;
  moves?: { name?: string }[];
};

const statNames: Record<string, string> = { hp: '气血', atk: '攻击', def: '防御', spd: '速度', crt: '暴击', eva: '闪避' };

function EntryDetails({ entry, label }: { entry: Entry; label?: string }) {
  const modifiers: [string, number][] = Object.entries(entry.stat_modifiers || {});
  for (const [key, value] of [['hp', entry.hp_multiplier], ['def', entry.def_multiplier], ['spd', entry.spd_multiplier]] as const) {
    if (typeof value === 'number') modifiers.push([key, value]);
  }
  const stats = modifiers.map(([key, value]) => `${statNames[key] || key} ${value >= 1 ? '+' : ''}${Number(((value - 1) * 100).toFixed(1))}%`);
  if (typeof entry.eva_bonus === 'number' && entry.eva_bonus !== 0) stats.push(`闪避 +${entry.eva_bonus} 点`);
  const moves = (entry.moves || []).map((move) => move.name).filter(Boolean);
  return <div className="entry-details">
    {label && <strong>{label}：{entry.name}</strong>}
    {entry.description && <p>{entry.description}</p>}
    {entry.combat_summary && <p><b>实战特点：</b>{entry.combat_summary}</p>}
    {stats.length > 0 && <p><b>属性影响：</b>{stats.join('、')}</p>}
    {moves.length > 0 && <p><b>招式：</b>{moves.join('、')}</p>}
  </div>;
}

type Fighter = {
  id?: number;
  name: string;
  slotIndex?: number;
  isActive: boolean;
  starRating: number;
  baseStarRating: number;
  starExp: number;
  breakthroughStage: number;
  nextStarExp?: number | null;
  wins: number;
  battles: number;
  stats: Stats;
  martialArt: Entry;
  neigong: Entry;
  qinggong: Entry;
  cardUrl?: string;
  avatarPath?: string | null;
};

type Item = {
  item_id: string;
  itemId?: string;
  name: string;
  price: number;
  quantity?: number;
  category: string;
  description?: string;
  energy_restore?: number;
  star_exp?: number;
};

type PendingChoice = {
  offer_id: string;
  fighter_name: string;
  category: string;
  target_label: string;
  old_entry: Entry;
  options: Entry[];
};

type LeaderboardEntry = {
  fighter_name: string;
  elo_rating: number;
  wins: number;
  battles: number;
  win_rate: number;
};


type GameState = {
  session: { userId: string; groupId: string; maxFighters: number; displayName: string; isAdmin: boolean };
  fighters: Fighter[];
  activeFighter: Fighter | null;
  wallet: { points: number; last_signin_date: string };
  items: Item[];
  pendingChoice: PendingChoice | null;
  pendingSummon: (Fighter & { previewId: string }) | null;
  shop: Item[];
  leaderboard: LeaderboardEntry[];
  worldBoss: any;
  pveSummary: {
    profile: { energy: number; maximum_energy: number };
    nextStageId: string;
    hasRequiredRoster: boolean;
    chapterStars: Record<string, number>;
  };
  needsFirstFighter: boolean;
};

type View = 'jianghu' | 'fighters' | 'pve' | 'showcase' | 'shop' | 'leaderboard' | 'boss';

const itemLabels: Record<string, string> = {
  star_exp_pill_s: '小星尘丹',
  star_exp_pill_m: '中星尘丹',
  breakthrough_pill: '破境丹',
  martial_token_basic: '洗髓符',
  martial_token_type: '换宗令',
  martial_token_choice: '天机残卷',
  energy_pill: '行气丹',
  special_summon_token: '特殊召唤令',
};


// 与 render_profile.get_stat_color + text_resources.stat_comment 严格对齐：
// 白(0) / 绿(1) / 蓝(2) / 紫(3) / 橙(4)
const STAT_TIER_THRESHOLDS: Record<keyof Stats, number[]> = {
  hp: [384, 427, 465, 509, 553],
  atk: [73, 87, 99, 113, 125],
  def: [60, 75, 87, 100, 112],
  spd: [46, 58, 69, 81, 93],
  crt: [15, 21, 26, 31, 35],
  eva: [20, 26, 31, 36, 41],
};

const STAT_TIER_LABELS: Record<keyof Stats, string[]> = {
  hp: ['\u6c14\u606f\u865a\u6d6e', '\u672c\u5143\u7a0d\u6b20', '\u5185\u606f\u8fde\u7ef5', '\u6839\u57fa\u6df1\u539a', '\u6c14\u8840\u5982\u8679', '\u5317\u51a5\u5316\u751f'],
  atk: ['\u529b\u9053\u672a\u6210', '\u5b88\u62d9\u6c42\u7a33', '\u84c4\u52bf\u6210\u52b2', '\u950b\u8292\u6bd5\u9732', '\u6240\u5411\u62ab\u9761', '\u648c\u5929\u52a8\u5730'],
  def: ['\u4e0d\u582a\u4e00\u51fb', '\u8f7b\u7532\u8584\u9635', '\u4e25\u9635\u4ee5\u5f85', '\u5b88\u52bf\u6c89\u96c4', '\u4e0d\u52a8\u5982\u5c71', '\u82cd\u5c71\u8d1f\u96ea'],
  spd: ['\u8eab\u5f62\u8fdf\u6ede', '\u6b65\u5c65\u6c89\u7a33', '\u8fdb\u9000\u6709\u5ea6', '\u8eab\u8f7b\u5982\u71d5', '\u8ffd\u98ce\u9010\u7535', '\u6d6e\u5149\u63a0\u5f71'],
  crt: ['\u950b\u8292\u672a\u663e', '\u7a33\u4e2d\u6c42\u80dc', '\u5076\u9732\u5ce5\u5d58', '\u5947\u950b\u6697\u85cf', '\u6740\u673a\u70bd\u76db', '\u767d\u8679\u8d2f\u65e5'],
  eva: ['\u6b65\u6cd5\u751f\u758f', '\u820d\u907f\u5c31\u6321', '\u8f6c\u570e\u81ea\u5982', '\u95ea\u8f6c\u817e\u632a', '\u98d8\u6e3a\u96be\u6d4b', '\u7fe9\u82e5\u60ca\u9e3f'],
};

const STAT_ICON_CLASS: Record<keyof Stats, string> = {
  hp: 'hp-gourd',
  atk: 'atk-sword',
  def: 'def-shield',
  spd: 'spd-runner',
  crt: 'crit-burst',
  eva: 'eva-cloud',
};

function statTier(key: keyof Stats, value: number): number {
  const t = STAT_TIER_THRESHOLDS[key];
  if (!t) return 0;
  for (let i = t.length - 1; i >= 0; i -= 1) {
    if (value >= t[i]) return i + 1;
  }
  return 0;
}

function statTierLabel(key: keyof Stats, value: number): string {
  const list = STAT_TIER_LABELS[key];
  if (!list) return '';
  return list[statTier(key, value)] || '';
}

function stableIndex(text: string, modulo: number): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return modulo > 0 ? hash % modulo : 0;
}

const portraits=Object.values(import.meta.glob<string>('../toy/portraits/ink-*.webp',{eager:true,query:'?url',import:'default'}));

function displayItem(item: Item): string {
  const id = item.item_id || item.itemId || '';
  return itemLabels[id] || item.name || id;
}

function stars(value: number): string {
  return value >= 6 ? '★★★★★★' : '★★★★★'.slice(0, Math.floor(value)) + (value % 1 ? '☆' : '');
}

function hpPercent(hp: number, maxHp: number): string {
  if (!maxHp) return '0%';
  return `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
}

export function App() {
  useEffect(()=>audio.listen(),[]);
  const [game, setGame] = useState<GameState | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [view, setView] = useState<View>(new URLSearchParams(location.search).get('view')==='boss'?'boss':'jianghu');
  useEffect(() => { window.scrollTo(0, 0); }, [view]);
  const [shopTab, setShopTab] = useState<'bag' | 'shop'>('bag');
  const [selectedName, setSelectedName] = useState<string>('');
  const [editing,setEditing]=useState('');
  const [newName, setNewName] = useState('');
  const [replaceMode, setReplaceMode] = useState(false);
  const [notice, setNotice] = useState('');
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [abandonOffer, setAbandonOffer] = useState<string | null>(null);
  const pendingChoice = game?.pendingChoice;
  const [summonOpen, setSummonOpen] = useState(false);
  const [summonRename, setSummonRename] = useState('');
  const [summonTarget, setSummonTarget] = useState<{ slot: number; id: number } | null>(null);
  const summonPreviewId = game?.pendingSummon?.previewId;
  const summonReplaceSlot = summonTarget && game?.fighters.some(f =>
    f.slotIndex === summonTarget.slot && f.id === summonTarget.id
  ) ? summonTarget.slot : null;
  useEffect(() => setSummonTarget(null), [summonPreviewId]);
  const summonActionLock = useRef(false);
  const [summonBusy, setSummonBusy] = useState(false);
  const [itemUse, setItemUse] = useState<{ itemId: string; fighterName: string } | null>(null);
  const choiceActionLock = useRef(false);
  const [choiceBusy, setChoiceBusy] = useState(false);

  useEffect(() => {
    function expireSession() {
      setGame(null);
      setAuthRequired(true);
      setSelectedName('');
      setEditing('');
      setChoiceOpen(false);
      setAbandonOffer(null);
      setSummonOpen(false);
      setSummonRename('');
      setSummonTarget(null);
      summonActionLock.current = false;
      setItemUse(null);
    }
    window.addEventListener('nfight-session-expired', expireSession);
    refresh().catch((error) => setNotice(error instanceof Error ? error.message : String(error)));
    return () => window.removeEventListener('nfight-session-expired', expireSession);
  }, []);

  useEffect(() => {
    if (!game) return;
    function reloadOnReturn() {
      if (document.visibilityState === 'visible') {
        refresh().catch((error) => setNotice(error instanceof Error ? error.message : String(error)));
      }
    }
    document.addEventListener('visibilitychange', reloadOnReturn);
    return () => document.removeEventListener('visibilitychange', reloadOnReturn);
  }, [game?.session.userId]);


  // 提示自动消失
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const selected = useMemo(() => {
    if (!game) return null;
    return game.fighters.find((fighter) => fighter.name === selectedName) || game.activeFighter || game.fighters[0] || null;
  }, [game, selectedName]);


  async function refresh() {
    const state = await api<GameState>('/api/session/bootstrap');
    setGame(state);
    if (authRequired) setNotice('');
    setAuthRequired(false);
    if (state.pendingChoice) setChoiceOpen(true);
    else if (state.pendingSummon) setSummonOpen(true);
    if (!selectedName && state.activeFighter) setSelectedName(state.activeFighter.name);
  }

  async function mutate<T>(action: () => Promise<T>, success: string) {
    try {
      setNotice('');
      const result: any = await action();
      if (result.state) setGame(result.state);
      if (result.snapshot) setGame(result.snapshot);
      setNotice(success);
      return result;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
      return null;
    }
  }

  async function createFighter(slot?: number) {
    if (!newName.trim()) {
      setNotice('请输入角色名');
      return;
    }
    const result = await mutate(
      () =>
        api('/api/fighters', {
          method: 'POST',
          body: JSON.stringify({
            name: newName.trim(), replaceSlot: slot,
            replaceFighterId: slot ? game?.fighters.find(f => f.slotIndex === slot)?.id : undefined,
          }),
        }),
      slot ? '旧命格已替换' : '角色已入江湖',
    );
    if (result) {
      setNewName('');
      setReplaceMode(false);
      setSelectedName(result.fighter.name);
      setView('fighters');
    } else if (game && game.fighters.length >= game.session.maxFighters) {
      setReplaceMode(true);
    }
  }

  async function useOwnedItem(itemId: string, fighterName: string, category: string, quantity: number, summonName = ''): Promise<boolean> {
    const target = encodeURIComponent(fighterName);
    let result: any = null;
    if (itemId === 'energy_pill') {
      result = await mutate(() => api('/api/items/use', { method: 'POST', body: JSON.stringify({ itemId }) }), '历练体力已恢复');
    } else if (itemId === 'star_exp_pill_s' || itemId === 'star_exp_pill_m') {
      result = await mutate(() => api(`/api/fighters/${target}/feed`, {
        method: 'POST', body: JSON.stringify({ itemId, quantity }),
      }), '培养完成');
    } else if (itemId === 'breakthrough_pill') {
      result = await mutate(() => api(`/api/fighters/${target}/breakthrough`, { method: 'POST' }), '突破完成');
    } else if (itemId === 'martial_token_basic' || itemId === 'martial_token_type') {
      result = await mutate(() => api(`/api/fighters/${target}/reroll`, {
        method: 'POST', body: JSON.stringify({ itemId, category }),
      }), '功法已更换');
    } else if (itemId === 'martial_token_choice') {
      result = await mutate(() => api(`/api/fighters/${target}/choices`, {
        method: 'POST', body: JSON.stringify({ itemId, category }),
      }), '天机候选已生成');
    } else if (itemId === 'special_summon_token') {
      result = await mutate(() => api('/api/summon/preview', {
        method: 'POST', body: JSON.stringify({ name: summonName.trim() }),
      }), '召唤预览已生成, 确认入队时才消耗召唤令');
    }
    if (result) {
      setItemUse(null);
      if (itemId === 'martial_token_choice') { choiceActionLock.current = false; setChoiceOpen(true); }
      if (itemId === 'special_summon_token') { summonActionLock.current = false; setSummonRename(''); setSummonOpen(true); }
    }
    return !!result;
  }

  async function finishChoice(offer: PendingChoice, option?: Entry) {
    if (choiceActionLock.current) return;
    choiceActionLock.current = true;
    setChoiceBusy(true);
    try {
      const result = await mutate(() => option
        ? api(`/api/fighters/${encodeURIComponent(offer.fighter_name)}/choices/apply`, {
            method: 'POST',
            body: JSON.stringify({ offerId: offer.offer_id, category: offer.category, choiceId: option.id }),
          })
        : api('/api/fighters/choices/abandon', {
            method: 'POST', body: JSON.stringify({ offerId: offer.offer_id }),
          }),
        option ? `已选择 ${option.name}` : '已放弃候选',
      );
      if (result) setChoiceOpen(false);
    } finally {
      choiceActionLock.current = false;
      setChoiceBusy(false);
      setAbandonOffer(null);
    }
  }

  async function logout() {
    const result = await mutate(() => api('/api/auth/logout', { method: 'POST' }), '已退出登录');
    if (result) {
      window.dispatchEvent(new Event('nfight-session-expired'));
      setView('jianghu');
    }
  }

  if (authRequired) return <LoginView onAuthenticated={refresh} />;
  if (!game) {
    return <div className="loading"><p>{notice || '正在铺开江湖卷轴...'}</p><button onClick={() => refresh().catch((error) => setNotice(String(error)))}>重新连接</button></div>;
  }

  const hasSummonToken = game.items.some(item => item.item_id === 'special_summon_token' && (item.quantity ?? 0) > 0);
  return (
    <>
    <div data-screen={view} className={`app-shell${view === 'pve' || view==='leaderboard' || view==='showcase' || view==='boss' ? ' battle-page' : ''}`}>
      {editing && <AvatarEditor name={editing} current={game.fighters.find(f=>f.name===editing)?.avatarPath}
        close={()=>setEditing('')} saved={async()=>{await refresh();setNotice('头像已同步');}}/>}
      <header className="topbar">
        <div className="brand">
          <span className="brandMark" aria-hidden="true" /><div><span className="brand-main">名战江湖</span><small>NAME FIGHT</small></div>
        </div>
        <nav>
          {[
            ['jianghu', '总览'],
            ['fighters', '人物'],
            ['pve', '江湖历练'],
            ...(game.session.isAdmin ? [['showcase', '演武堂']] : []),
            ['shop', '背包'],
            ['leaderboard', '排行'],
            ['boss', '世界BOSS'],
          ].map(([key, label]) => (
            <button key={key} aria-label={label} aria-current={view===key?'page':undefined} className={view === key ? 'active' : ''} onClick={() => {
              if (key === 'shop') setShopTab('bag');
              setView(key as View);
            }}>
              <NavMark id={key}/><span>{{jianghu:'江湖',fighters:'侠客录',pve:'历练',leaderboard:'擂台',shop:'商铺',boss:'世界首领'}[key] || label}</span>
            </button>
          ))}
        </nav>
        <div className="resource-strip">
          <span className="account-label" title={`QQ ${game.session.userId}, 群 ${game.session.groupId}`}>{game.session.displayName}</span>
          <button onClick={() => refresh().catch((error) => setNotice(String(error)))}>刷新存档</button>
          <button onClick={()=>location.assign('/')}>新版江湖</button>
          <button onClick={logout}>退出登录</button>
          <span>积分 <b>{game.wallet.points}</b></span><span>体力 <b>{game.pveSummary.profile.energy}</b>/{game.pveSummary.profile.maximum_energy}</span>
          <button onClick={() => mutate(() => api('/api/signin', { method: 'POST' }), '今日签到完成')}>签到</button>
        </div>
      </header>

      <main className={`game-grid${view === 'pve' || view === 'leaderboard' || view === 'showcase' || view === 'boss' ? ' battle-focused' : ''}`}>
        <aside className="side-panel">
          <h2>角色信息</h2>
          {game.activeFighter ? <HeroCard fighter={game.activeFighter} compact /> : <p>尚无出战角色</p>}
          <DailyPanel game={game} />
        </aside>

        <section className="main-panel">
          {notice && <div className="notice" key={notice}>{notice}</div>}
          <div className="view-stage" key={view}>
          {view === 'jianghu' && (
            <JianghuView
              game={game}
              newName={newName}
              setNewName={setNewName}
              createFighter={() => createFighter()}
              setView={setView}
            />
          )}
          {view === 'fighters' && (
            <FightersView
              editAvatar={setEditing}
              game={game}
              selected={selected}
              selectedName={selectedName}
              setSelectedName={setSelectedName}
              newName={newName}
              setNewName={setNewName}
              replaceMode={replaceMode}
              setReplaceMode={setReplaceMode}
              createFighter={createFighter}
              setActive={(name: string) =>
                mutate(
                  () =>
                    api('/api/fighters/active', {
                      method: 'POST',
                      body: JSON.stringify({ name }),
                    }),
                  '已设为当前出战',
                )
              }
              openItem={(itemId: string, fighterName: string) => setItemUse({ itemId, fighterName })}
            />
          )}
          {view === 'pve' && <PveView
            fighters={game.fighters}
            request={api}
            onRefreshGame={refresh}
            onNotice={setNotice}
            openFighters={() => setView('fighters')}
          />}
          {view === 'showcase' && game.session.isAdmin && <ShowcaseView request={api} />}
          {view === 'shop' && (
            <ShopView
              game={game}
              tab={shopTab}
              setTab={setShopTab}
              buy={(id, quantity) => mutate(() => api('/api/shop/buy', { method: 'POST', body: JSON.stringify({ itemId: id, quantity }) }), '购买成功')}
              openItem={(itemId) => setItemUse({ itemId, fighterName: selected?.name || '' })}
            />
          )}
          {view === 'leaderboard' && <LeaderboardView entries={game.leaderboard} active={game.activeFighter}/>}
          {view === 'boss' && <BossView initialBoss={game.worldBoss} fighters={game.fighters} request={api} identityKey={`${game.session.groupId}:${game.session.userId}`} onRefreshGame={refresh} onNotice={setNotice} />}
          </div>
        </section>

        <aside className="right-panel">
          <h2>江湖册</h2>
          {selected ? <DetailPanel fighter={selected} breakthroughPills={game.items.find((item) => item.item_id === 'breakthrough_pill')?.quantity || 0} /> : <p>选择一个角色查看详情。</p>}
          {game.pendingChoice && (
            <div className="choice-box">
              <h3>待选天机候选</h3>
              <p>{game.pendingChoice.fighter_name} - {game.pendingChoice.target_label}</p>
              <button onClick={() => setChoiceOpen(true)}>继续选择</button>
            </div>
          )}
          {game.pendingSummon && (
            <div className="choice-box">
              <h3>待确认特殊召唤</h3>
              <p>{game.pendingSummon.name} - {game.pendingSummon.starRating.toFixed(1)} 星</p>
              <button onClick={() => setSummonOpen(true)}>查看预览</button>
            </div>
          )}
        </aside>
      </main>
    </div>
      {itemUse && <ItemUseDialog
        key={`${itemUse.itemId}:${itemUse.fighterName}`}
        game={game}
        notice={notice}
        itemId={itemUse.itemId}
        initialFighterName={itemUse.fighterName}
        close={() => setItemUse(null)}
        confirm={useOwnedItem}
        showPending={() => { setItemUse(null); setChoiceOpen(true); }}
        showPendingSummon={() => { setItemUse(null); setSummonOpen(true); }}
        openShop={() => { setItemUse(null); setShopTab('shop'); setView('shop'); }}
      />}
      {summonOpen && game.pendingSummon && (
        <div className="item-modal-backdrop" role="presentation">
          <div className="item-modal" role="dialog" aria-modal="true" aria-label="特殊召唤预览">
            <h2>特殊召唤预览</h2>
            {notice && <p className="item-feedback" role="alert">{notice}</p>}
            <HeroCard fighter={game.pendingSummon} />
            <p>武功 {game.pendingSummon.martialArt.name} / 内功 {game.pendingSummon.neigong.name} / 轻功 {game.pendingSummon.qinggong.name}</p>
            {hasSummonToken ? <>
              <p className="item-effect">已预留 1 枚特殊召唤令，确认后扣除并将新角色设为出战。关闭后保留预览，确认前不能重抽。</p>
              <details>
                <summary>名字被占用？保留属性重新取名</summary>
                <label>新角色名
                  <input maxLength={32} value={summonRename} disabled={summonBusy}
                    onChange={event => setSummonRename(event.target.value)} />
                </label>
                <button disabled={summonBusy || !summonRename.trim()} onClick={async () => {
                  if (summonActionLock.current) return;
                  summonActionLock.current = true;
                  setSummonBusy(true);
                  try {
                    const result = await mutate(() => api('/api/summon/preview', {
                      method: 'POST', body: JSON.stringify({ name: summonRename.trim(), previewId: summonPreviewId }),
                    }), '已更新角色名，原召唤属性已保留');
                    if (result) setSummonRename('');
                  } finally {
                    summonActionLock.current = false;
                    setSummonBusy(false);
                  }
                }}>更换被占用的名字</button>
              </details>
              {game.fighters.length >= game.session.maxFighters && <>
                <label>选择要替换的角色
                  <select value={summonReplaceSlot || ''} disabled={summonBusy} onChange={(event) => {
                    const slot = Number(event.target.value);
                    const id = game.fighters.find(f => f.slotIndex === slot)?.id;
                    setSummonTarget(id == null ? null : { slot, id });
                  }}>
                    <option value="">请选择角色栏位</option>
                    {game.fighters.map((fighter) => <option key={fighter.name} value={fighter.slotIndex}>{fighter.slotIndex}. {fighter.name} - {fighter.starRating.toFixed(1)} 星</option>)}
                  </select>
                </label>
                {summonReplaceSlot && <p className="item-warning">确认后将永久删除 {game.fighters.find((fighter) => fighter.slotIndex === summonReplaceSlot)?.name} 及其战绩。</p>}
              </>}
            </> : <p className="item-warning">旧预览缺少召唤令。可关闭预览，补齐 1 枚后刷新继续确认。也可放弃本次预览，解除联动存档限制。放弃后无法找回此候选。</p>}
            <div className="item-modal-actions">
              <button disabled={summonBusy || (hasSummonToken && game.fighters.length >= game.session.maxFighters && !summonReplaceSlot)} onClick={async () => {
                if (summonActionLock.current) return;
                if (!hasSummonToken && !window.confirm('确定放弃此候选？放弃后无法恢复。')) return;
                summonActionLock.current = true;
                setSummonBusy(true);
                try {
                  const result = hasSummonToken
                    ? await mutate(() => api('/api/summon/confirm', {
                        method: 'POST', body: JSON.stringify({
                          previewId: summonPreviewId,
                          replaceSlot: game.fighters.length >= game.session.maxFighters ? summonReplaceSlot : null,
                          replaceFighterId: summonReplaceSlot ? summonTarget?.id : undefined,
                        }),
                      }), '特殊召唤已完成')
                    : await mutate(() => api('/api/summon/dismiss-unfunded', {
                        method: 'POST', body: JSON.stringify({ previewId: summonPreviewId }),
                      }), '已放弃缺少召唤令的旧预览');
                  if (!result) return;
                  if (hasSummonToken) {
                    setSelectedName(result.fighter.name);
                    setView('fighters');
                  }
                  setSummonOpen(false);
                  setSummonRename('');
                  setSummonTarget(null);
                } finally {
                  summonActionLock.current = false;
                  setSummonBusy(false);
                }
              }}>{summonBusy ? '处理中...' : hasSummonToken ? '确认召唤' : '放弃旧预览'}</button>
              <button disabled={summonBusy} onClick={() => setSummonOpen(false)}>关闭预览, 保留结果</button>
              <button disabled={summonBusy} onClick={() => {
                setSummonTarget(null);
                setSummonRename('');
                setNotice('');
                refresh().catch(error => setNotice(String(error)));
              }}>刷新预览</button>
            </div>
          </div>
        </div>
      )}
      {choiceOpen && pendingChoice && (
        <div key={pendingChoice.offer_id} className="item-modal-backdrop" role="presentation">
          <div className="item-modal" role="dialog" aria-modal="true" aria-label="天机候选">
            <h2>天机候选</h2>
            {notice && <p className="item-feedback" role="alert">{notice}</p>}
            <p>{pendingChoice.fighter_name} 的{pendingChoice.target_label}</p>
            <details className="entry-disclosure"><summary>查看当前功法：{pendingChoice.old_entry.name}</summary><EntryDetails entry={pendingChoice.old_entry} /></details>
            <div className="choice-options">
              {pendingChoice.options.map((option) => (
                <div className="choice-option" key={option.id}>
                <details className="entry-disclosure" open><summary>{option.name}</summary><EntryDetails entry={option} /></details>
                <button disabled={choiceBusy} onClick={() => finishChoice(pendingChoice, option)}>
                  选择 {option.name}
                </button>
                </div>
              ))}
            </div>
            {abandonOffer === pendingChoice.offer_id ? (
              <div className="item-modal-actions">
                <span>放弃后残卷不退还</span>
                <button disabled={choiceBusy} onClick={() => finishChoice(pendingChoice)}>确认放弃</button>
                <button disabled={choiceBusy} onClick={() => setAbandonOffer(null)}>返回</button>
              </div>
            ) : (
              <div className="item-modal-actions">
                <button disabled={choiceBusy} onClick={() => setChoiceOpen(false)}>稍后选择</button>
                <button disabled={choiceBusy} onClick={() => setAbandonOffer(pendingChoice.offer_id)}>放弃候选</button>
                <button disabled={choiceBusy} onClick={() => {
                  setNotice('');
                  refresh().catch(error => setNotice(String(error)));
                }}>刷新候选</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function HeroCard({ fighter, compact = false }: { fighter: Fighter; compact?: boolean }) {
  return (
    <div className={`hero-card ${compact ? 'compact' : ''}`}>
      <FighterPortrait fighter={fighter} />
      <div className="hero-meta">
        <h3>{fighter.name}</h3>
        <p className="star-line"><span className="star-symbols">{stars(fighter.starRating)}</span><span className="star-num">{fighter.starRating.toFixed(1)}星</span></p>
        <p className="style-line">{fighter.martialArt.name}</p>
        <StatBars stats={fighter.stats} />
      </div>
    </div>
  );
}

function FighterPortrait({ fighter, size = 'normal' }: { fighter: Fighter; size?: 'normal' | 'large' | 'arena' }) {
  const [failed, setFailed] = useState(false);
  const rating = fighter.starRating || 0;
  const breakthrough = fighter.breakthroughStage || 0;
  const tierClass = rating >= 6 || breakthrough > 0 ? 'tier-6' : rating >= 5 ? 'tier-5' : rating >= 4 ? 'tier-4' : 'tier-3';
  useEffect(() => setFailed(false), [fighter.avatarPath]);
  if (fighter.avatarPath && !failed) {
    return <div className={`portrait portrait-avatar ${tierClass} size-${size}`}>
      <img src={fighter.avatarPath} alt={`${fighter.name} avatar`} onError={() => setFailed(true)} />
    </div>;
  }
  return <div className={`portrait portrait-avatar ${tierClass} size-${size}`}>
    <img src={portraits[stableIndex(fighter.name,portraits.length)]} alt={fighter.name+'立绘'}/>
    <span className="ink-seal">{rating>=6 || breakthrough>0?'绝':rating>=5?'传':rating>=4?'上':'中'}</span>
  </div>;
}

function StatBars({ stats }: { stats: Stats }) {
  // 把所有六维都展示出来，颜色与档位严格对齐原版
  const rows: Array<[keyof Stats, string, number, boolean]> = [
    ['hp',  '气血', 900, false],
    ['atk', '攻击', 180, false],
    ['def', '防御', 160, false],
    ['spd', '速度', 130, false],
    ['crt', '暴击', 50,  true],
    ['eva', '闪避', 50,  true],
  ];
  return (
    <div className="stat-bars">
      {rows.map(([key, label, max, isPercent]) => {
        const value = Number(stats[key]);
        const tier = statTier(key, value);
        const pct = hpPercent(value, max);
        const tierLabel = statTierLabel(key, value);
        return (
          <div className={`stat-row tier-${tier} stat-${STAT_ICON_CLASS[key]}`} key={key} title={`${label} ${isPercent ? value.toFixed(1) + '%' : value.toFixed(0)} · ${tierLabel}`}>
            <span className="stat-icon" aria-hidden="true" />
            <span className="stat-label">{label}</span>
            <div className="stat-track"><i style={{ width: pct }} /></div>
            <b className="stat-value">{isPercent ? value.toFixed(1) + '%' : value.toFixed(0)}</b>
          </div>
        );
      })}
    </div>
  );
}

function DailyPanel({ game }: { game: GameState }) {
  const activeBoss = game.worldBoss?.activity;
  return (
    <div className="paper-section">
      <h3>日常</h3>
      <p>角色仓库 {game.fighters.length}/{game.session.maxFighters}</p>
      <p>背包物品 {game.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)}</p>
      <p>历练体力 {game.pveSummary.profile.energy}/{game.pveSummary.profile.maximum_energy}</p>
      <p>世界BOSS {activeBoss ? `${activeBoss.phase2_current_hp}/${activeBoss.phase2_max_hp}` : '未开启'}</p>
    </div>
  );
}

function NavMark({id}:{id:string}) {
  const paths:Record<string,string>={
    jianghu:'M3 6h18M6 6v14h12V6M4 10h16M9 17l3-4 3 4M9 3h6',
    fighters:'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21v-2a8 6 0 0 1 16 0v2H4M9 14l3 4 3-4',
    pve:'M2 20l8-15 5 9 3-5 5 11H2M7 11l3 2 3-2',
    leaderboard:'M3 3l4 1 12 13-2 2L4 7zM14 20l6-6M18 18l3 3M14 9l4-5 3-1-1 4M4 14l6 6M3 21l6-6',
    shop:'M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 13v7h14v-7M10 20v-5h4v5',
    boss:'M3 4l5 4h8l5-4-2 9-7 8-7-8zM7 11l3 2m4 0 3-2',
    showcase:'M4 19h16M6 16l5-12 3 5-3 5-5 2zM14 9l5 6'
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[id]}/></svg>;
}

function JianghuView({game,newName,setNewName,createFighter,setView}:any) {
  const active:Fighter|null=game.activeFighter;
  const full=game.fighters.length>=game.session.maxFighters;
  return <div className="ink-home">
    <section className="scroll-hero">
      <div className="hero-illustration">{active?<FighterPortrait fighter={active} size="large"/>:<div className="crane-back"/>}</div>
      <div className="hero-heading">
        <small>{active?'当值侠客':'初入江湖'}</small>
        <h1>{active?.name || '以名入江湖'}</h1>
        {active ? <>
          <strong>{stars(active.starRating)}　{active.starRating.toFixed(1)} 星</strong>
          <div className="school-strip">{[active.martialArt,active.neigong,active.qinggong].map((entry,i)=>
            <span key={entry.id}><small>{['外功','内功','轻功'][i]}</small>{entry.name}</span>)}</div>
          <button className="cinnabar" onClick={()=>setView('pve')}>进入历练</button>
        </>:<p>为第一位侠客取名，揭晓武学与六维。</p>}
      </div>
    </section>
    {full?<button className="roster-full" onClick={()=>setView('fighters')}>侠客已满 · 前往侠客录管理栏位 ›</button>:
      <CreateBox {...{newName,setNewName,createFighter}}/>}
    <div className="ink-routes">
      {([['fighters','侠客录',game.fighters.length+' / '+game.session.maxFighters+' 位侠客'],
        ['leaderboard','擂台','切磋 · 排行'],['boss','世界首领',game.worldBoss?.activity?.boss_name || '暂未开启'],
        ['shop','商铺','道具 · 背包']] as const).map(([id,title,note])=>
        <button key={id} onClick={()=>setView(id)}><NavMark id={id}/><b>{title}</b><small>{note}</small></button>)}
    </div>
  </div>;
}

function CreateBox({ newName, setNewName, createFighter }: any) {
  return (
    <div className="create-box">
      <h2>招募侠客</h2>
      <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="输入角色名" />
      <button className="cinnabar" onClick={createFighter}>创建</button>
    </div>
  );
}

function FightersView(props: any) {
  const { game, selectedName, setSelectedName, newName, setNewName, replaceMode, setReplaceMode, createFighter, setActive, openItem } = props;
  return (
    <div className="fighters-view">
      <div className="ink-title"><h2>侠客录</h2><span>{game.fighters.length} / {game.session.maxFighters} 席</span></div>
      {props.selected && <div className="selected-hero">
        <FighterPortrait fighter={props.selected}/><div><h3>{props.selected.name}</h3><span>{props.selected.martialArt.name} · {props.selected.neigong.name} · {props.selected.qinggong.name}</span></div>
        <button onClick={()=>props.editAvatar(props.selected.name)}>自定义头像</button>
      </div>}
      <div className="toolbar">
        <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="新角色名" />
        <button onClick={() => createFighter()}>创建</button>
        <button onClick={() => setReplaceMode(!replaceMode)}>替换栏位</button>
      </div>
      {replaceMode && (
        <div className="replace-strip">
          {game.fighters.map((fighter: Fighter) => (
            <button key={fighter.name} onClick={() => createFighter(fighter.slotIndex)}>
              替换 {fighter.slotIndex}. {fighter.name}
            </button>
          ))}
        </div>
      )}
      <div className="card-grid">
        {game.fighters.map((fighter: Fighter) => (
          <button key={fighter.name} className={`fighter-card ${selectedName === fighter.name ? 'selected' : ''}`} onClick={() => setSelectedName(fighter.name)}>
            <HeroCard fighter={fighter} />
          </button>
        ))}
      </div>
      {props.selected && (
        <div className="operation-panel">
          <button onClick={() => setActive(props.selected.name)}>设为出战</button>
          <button onClick={() => openItem('star_exp_pill_s', props.selected.name)}>小丹培养</button>
          <button onClick={() => openItem('star_exp_pill_m', props.selected.name)}>中丹培养</button>
          <button onClick={() => openItem('breakthrough_pill', props.selected.name)}>突破</button>
          <button onClick={() => openItem('martial_token_basic', props.selected.name)}>洗武学</button>
          <button onClick={() => openItem('martial_token_type', props.selected.name)}>换功法</button>
          <button onClick={() => openItem('martial_token_choice', props.selected.name)}>天机候选</button>
        </div>
      )}
    </div>
  );
}

function DetailPanel({ fighter, breakthroughPills }: { fighter: Fighter; breakthroughPills: number }) {
  const rows: Array<[keyof Stats, string, boolean]> = [
    ['hp', '气血', false],
    ['atk', '攻击', false],
    ['def', '防御', false],
    ['spd', '速度', false],
    ['crt', '暴击', true],
    ['eva', '闪避', true],
  ];
  return (
    <div className="detail-panel">
      <h3>{fighter.name}</h3>
      <p>战绩 {fighter.wins}/{fighter.battles}</p>
      <p>资质 {fighter.starRating.toFixed(1)} 星</p>
      {fighter.nextStarExp === undefined ? (
        <p className="star-progress-note">经验门槛尚未同步, 请重启 Web 后端</p>
      ) : fighter.nextStarExp ? (
        <div className="star-progress">
          <span>星尘经验 {fighter.starExp}/{fighter.nextStarExp}</span>
          <div className="star-progress-track"><i style={{ width: hpPercent(fighter.starExp, fighter.nextStarExp) }} /></div>
          <small>距离 {Math.min(5, fighter.starRating + 0.5).toFixed(1)} 星还需 {Math.max(0, fighter.nextStarExp - fighter.starExp)} 点</small>
        </div>
      ) : (
        <p className="star-progress-note">{fighter.starRating < 6 ? `星尘已满, 持有破境丹 ${breakthroughPills} 个, 使用后可突破至 6 星` : '已达到当前资质上限'}</p>
      )}
      <p>武学 {fighter.martialArt.name}</p>
      <p>内功 {fighter.neigong.name}</p>
      <p>轻功 {fighter.qinggong.name}</p>
      <div className="tier-grid">
        {rows.map(([key, label, isPercent]) => {
          const value = Number(fighter.stats[key]);
          const tier = statTier(key, value);
          const comment = statTierLabel(key, value);
          const valText = isPercent ? `${value.toFixed(1)}%` : value.toFixed(0);
          return (
            <div className={`tier-chip tier-${tier} stat-${STAT_ICON_CLASS[key]}`} key={key} title={`${label} ${valText} · ${comment}`}>
              <span className="chip-icon" aria-hidden="true" />
              <span className="chip-label">{label}</span>
              <span className="chip-value">{valText}</span>
              <span className="chip-comment">{comment}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}


function ShopView({
  game,
  tab,
  setTab,
  buy,
  openItem,
}: {
  game: GameState;
  tab: 'bag' | 'shop';
  setTab: (tab: 'bag' | 'shop') => void;
  buy: (id: string, quantity: number) => Promise<any>;
  openItem: (id: string) => void;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [purchase, setPurchase] = useState<{ itemId: string; quantity: number } | null>(null);
  const purchaseLock = useRef(false);
  const [buying, setBuying] = useState(false);
  const energyIsFull = game.pveSummary.profile.energy >= game.pveSummary.profile.maximum_energy;
  const purchaseItem = game.shop.find((item) => item.item_id === purchase?.itemId);
  return (
    <div className="shop-view">
      <div className="shop-tabs">
        <button className={tab === 'bag' ? 'active' : ''} onClick={() => setTab('bag')}>背包</button>
        <button className={tab === 'shop' ? 'active' : ''} onClick={() => setTab('shop')}>商店</button>
      </div>
      {tab === 'shop' && <section>
        <h2>商店</h2>
        <p>当前积分 {game.wallet.points}</p>
        <div className="shop-grid">
          {game.shop.map((item) => {
            const quantity = quantities[item.item_id] || 1;
            const owned = game.items.find((ownedItem) => ownedItem.item_id === item.item_id)?.quantity || 0;
            return (
            <div className="shop-card" key={item.item_id}>
              <h3>{displayItem(item)}</h3>
              <p>{item.item_id === 'special_summon_token' ? '五星概率 90%, 六星概率 10%; 预览保留, 确认入队时消耗道具' : item.description || '暂无说明'}</p>
              <p>单价 {item.price} 积分 | 已有 {owned}</p>
              <label className="shop-quantity">数量
                <input type="number" min={1} step={1} value={quantity} onChange={(event) => {
                  const next = Math.max(1, Math.floor(Number(event.target.value) || 1));
                  setQuantities((current) => ({ ...current, [item.item_id]: next }));
                }} />
              </label>
              <button onClick={() => { purchaseLock.current = false; setPurchase({ itemId: item.item_id, quantity }); }}>购买 {quantity} 个</button>
            </div>
          ); })}
        </div>
        {purchase && purchaseItem && (
          <div className="purchase-confirm">
            <h3>确认购买</h3>
            <p>{displayItem(purchaseItem)} x{purchase.quantity}</p>
            <p>{purchaseItem.price} x {purchase.quantity} = {purchaseItem.price * purchase.quantity} 积分</p>
            <p>{game.wallet.points >= purchaseItem.price * purchase.quantity
              ? `购买后剩余 ${game.wallet.points - purchaseItem.price * purchase.quantity} 积分`
              : `还差 ${purchaseItem.price * purchase.quantity - game.wallet.points} 积分`}</p>
            <div className="item-modal-actions">
              <button disabled={buying || game.wallet.points < purchaseItem.price * purchase.quantity} onClick={async () => {
                if (purchaseLock.current) return;
                purchaseLock.current = true;
                setBuying(true);
                const result = await buy(purchase.itemId, purchase.quantity);
                if (result) setPurchase(null);
                else purchaseLock.current = false;
                setBuying(false);
              }}>{buying ? '购买中...' : game.wallet.points < purchaseItem.price * purchase.quantity ? '积分不足' : '确认购买'}</button>
              <button disabled={buying} onClick={() => setPurchase(null)}>取消</button>
            </div>
          </div>
        )}
      </section>}
      {tab === 'bag' && <section>
        <h2>背包</h2>
        <div className="bag-list">
          {game.items.length ? game.items.map((item) => (
            <div className="bag-item" key={item.item_id}>
              <div><strong>{displayItem(item)} x{item.quantity}</strong><small>{item.category === 'summon' ? '输入名字生成预览, 确认后消耗' : item.description}</small></div>
              <button disabled={item.category === 'energy' && energyIsFull} onClick={() => openItem(item.item_id)}>
                {item.category === 'energy' && energyIsFull ? '体力已满' : '使用'}
              </button>
            </div>
          )) : <p>背包空空。</p>}
        </div>
      </section>}
    </div>
  );
}

function ItemUseDialog({ game, notice, itemId, initialFighterName, close, confirm, showPending, showPendingSummon, openShop }: {
  game: GameState;
  notice: string;
  itemId: string;
  initialFighterName: string;
  close: () => void;
  confirm: (itemId: string, fighterName: string, category: string, quantity: number, summonName?: string) => Promise<boolean>;
  showPending: () => void;
  showPendingSummon: () => void;
  openShop: () => void;
}) {
  const item = game.items.find((entry) => entry.item_id === itemId);
  const [fighterName, setFighterName] = useState(initialFighterName || game.activeFighter?.name || game.fighters[0]?.name || '');
  const [category, setCategory] = useState(itemId === 'martial_token_type' ? 'neigong' : 'martial_art');
  const [quantity, setQuantity] = useState(1);
  const [summonName, setSummonName] = useState('');
  const useLock = useRef(false);
  const [usingItem, setUsingItem] = useState(false);
  const fighter = game.fighters.find((entry) => entry.name === fighterName);
  const needsFighter = itemId !== 'energy_pill' && itemId !== 'special_summon_token';
  const isGrowth = itemId === 'star_exp_pill_s' || itemId === 'star_exp_pill_m';
  const energyMissing = game.pveSummary.profile.maximum_energy - game.pveSummary.profile.energy;
  const ineligible = (isGrowth && !!fighter && fighter.starRating >= 5)
    || (itemId === 'breakthrough_pill' && !!fighter && fighter.starRating !== 5);
  const canUse = !!item && (!needsFighter || !!fighter) && !ineligible && (itemId !== 'energy_pill' || energyMissing > 0)
    && (itemId !== 'martial_token_choice' || !game.pendingChoice)
    && (itemId !== 'special_summon_token' || (!!summonName.trim() && !game.pendingSummon));
  let effect = item?.description || '';
  if (isGrowth && fighter && item) {
    const gain = quantity * (item.star_exp || 0);
    const next = fighter.nextStarExp || 0;
    const preview = fighter.starExp + gain < next
      ? `预计变为 ${fighter.starExp + gain}/${next}`
      : `预计至少达到 ${Math.min(5, fighter.starRating + 0.5).toFixed(1)} 星`;
    effect = `本次最多增加 ${gain} 点星尘经验, ${preview}; 达到 5 星后停止消耗`;
  }
  if (itemId === 'breakthrough_pill' && fighter) effect = `${fighter.name} 从 5.0 星突破至 6.0 星, 消耗 1 个破境丹`;
  if (itemId === 'energy_pill' && item) effect = `当前体力 ${game.pveSummary.profile.energy}/${game.pveSummary.profile.maximum_energy}, 本次恢复 ${Math.min(item.energy_restore || 0, energyMissing)} 点`;
  if (itemId === 'martial_token_basic' && fighter) effect = `随机更换 ${fighter.martialArt.name}, 结果确认后不可撤回`;
  if (itemId === 'martial_token_type' && fighter) effect = `随机更换${category === 'neigong' ? '内功' : '轻功'}, 结果确认后不可撤回`;
  if (itemId === 'martial_token_choice') effect = '消耗 1 个残卷后生成 3 个候选, 刷新后可继续选择; 放弃不退还残卷';
  if (itemId === 'special_summon_token') effect = '五星概率 90%, 六星概率 10%; 输入新角色名后生成预览, 结果会保留且不能重抽, 确认入队时才消耗 1 枚召唤令';
  return (
    <div className="item-modal-backdrop" role="presentation">
      <div className="item-modal" role="dialog" aria-modal="true" aria-label="使用道具">
        <h2>使用 {item ? displayItem(item) : displayItem(game.shop.find((entry) => entry.item_id === itemId) || { item_id: itemId, name: itemId, price: 0, category: '' })}</h2>
        {notice && <p className="item-feedback" role="alert">{notice}</p>}
        {!item ? (
          <><p>背包中没有这个道具。</p><div className="item-modal-actions"><button onClick={openShop}>前往商店</button><button onClick={close}>关闭</button></div></>
        ) : (
          <>
            <p>当前持有 {item.quantity} 个</p>
            {itemId === 'special_summon_token' && <label>新角色名
              <input value={summonName} maxLength={32} onChange={(event) => setSummonName(event.target.value)} placeholder="输入新角色名" />
            </label>}
            {needsFighter && <label>目标角色
              <select value={fighterName} onChange={(event) => setFighterName(event.target.value)}>
                {game.fighters.map((entry) => <option key={entry.name} value={entry.name}>{entry.name} - {entry.starRating.toFixed(1)} 星</option>)}
              </select>
            </label>}
            {itemId === 'martial_token_type' && <label>更换部位
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="neigong">内功</option><option value="qinggong">轻功</option>
              </select>
            </label>}
            {itemId === 'martial_token_choice' && <label>候选部位
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="martial_art">武功</option><option value="neigong">内功</option><option value="qinggong">轻功</option>
              </select>
            </label>}
            {isGrowth && <label>使用数量
              <input type="number" min={1} max={item.quantity} step={1} value={quantity} onChange={(event) => {
                setQuantity(Math.min(item.quantity || 1, Math.max(1, Math.floor(Number(event.target.value) || 1))));
              }} />
            </label>}
            {fighter && ['martial_token_basic', 'martial_token_type', 'martial_token_choice'].includes(itemId) && <details className="entry-disclosure">
              <summary>查看当前{category === 'neigong' ? '内功' : category === 'qinggong' ? '轻功' : '武功'}详情</summary>
              <EntryDetails entry={category === 'neigong' ? fighter.neigong : category === 'qinggong' ? fighter.qinggong : fighter.martialArt} />
            </details>}
            <p className="item-effect">{effect}</p>
            {ineligible && <p className="item-warning">{isGrowth ? '角色已达到 5 星' : '仅 5 星且未突破的角色可使用'}</p>}
            {itemId === 'martial_token_choice' && game.pendingChoice && <button onClick={showPending}>先完成已有候选</button>}
            {itemId === 'special_summon_token' && game.pendingSummon && <button onClick={showPendingSummon}>先处理已有召唤预览</button>}
            <div className="item-modal-actions">
              <button disabled={!canUse || usingItem} onClick={async () => {
                if (useLock.current) return;
                useLock.current = true;
                setUsingItem(true);
                if (!await confirm(itemId, fighterName, category, quantity, summonName)) {
                  useLock.current = false;
                  setUsingItem(false);
                }
              }}>{usingItem ? '处理中...' : itemId === 'special_summon_token' ? '生成预览' : '确认使用'}</button>
              <button disabled={usingItem} onClick={close}>取消</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function LeaderboardView({ entries,active }: { entries: LeaderboardEntry[]; active?:Fighter|null }) {
  const [name,setName]=useState('');
  const [battle,setBattle]=useState<ReplayBattle|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const playback=useWebBattlePlayback(battle);
  async function challenge(target:string) {
    if(!active || busy) return;
    setBusy(true);setError('');
    try {
      const result=await api<ReplayBattle>('/api/battles/duel',{method:'POST',
        body:JSON.stringify({attackerName:active.name,defenderName:target.trim()||null})});
      setBattle(result);
      window.scrollTo(0, 0);
    } catch(e) {setError(e instanceof Error?e.message:'切磋失败');}
    finally {setBusy(false);}
  }
  if(battle) return <div className="web-ring">
    <button onClick={()=>setBattle(null)}>‹ 返回擂台</button>
    <BattleView battle={battle} playback={playback} startBattle={()=>void challenge(name)}/>
  </div>;
  return (
    <div className="leaderboard">
      <section className="web-challenge">
        <h2>擂台切磋</h2>
        <p>{active?'出战 · '+active.name+'　切磋不计排位分':'请先招募一位出战侠客'}</p>
        <form onSubmit={e=>{e.preventDefault();void challenge(name);}}>
          <input placeholder="输入好友侠客名，留空挑战影身" aria-label="对手侠客名" value={name} onChange={e=>setName(e.target.value)}/>
          <button className="cinnabar" disabled={busy||!active}>{busy?'准备中':'切磋'}</button>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>
      <h2>巅峰排行</h2>
      <p>点选侠客名切磋　·　右侧为积分与胜场 / 场次</p>
      {entries.length ? entries.map((entry, index) => (
        <div className="rank-row" key={entry.fighter_name}>
          <b>{index + 1}</b>
          <button disabled={busy||!active} onClick={()=>{setName(entry.fighter_name);void challenge(entry.fighter_name);}}>{entry.fighter_name}</button>
          <i>{entry.elo_rating}</i>
          <em>{entry.wins}/{entry.battles}</em>
        </div>
      )) : <p>本群暂时没有排位战绩。</p>}
    </div>
  );
}
