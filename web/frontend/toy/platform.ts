import { openCloud, timed } from './cloud.ts';
import { safeAvatar, type Profile } from './names.ts';
import { fresh, parseSave, readSave, storageKey, oldStorageKey, type Save, type SupportTask } from './progress.ts';

export type ToyRank = { rank: number; score: number; nickname?: string; scoreNote?: string };
type ContainerState={safeArea?:Partial<Record<'top'|'right'|'bottom'|'left',number>>};
type Video = {bvid:string; title:string; publishTime:number};
interface Toy {
  getAuthorVideoRange?(range:{start:number;end:number}): Promise<{items:Video[];hasMore:boolean}>;
  getAuthorRelation?(): Promise<{status:string;data?:{isFollowing:boolean}}>;
  getVideoUserActions?(req:{videos:{bvid:string}[]}): Promise<{items:{status:string;bvid:string;liked:boolean;coinCount:number}[]}>;
  navigate?(req:{type:'video';id:string}):Promise<unknown>;
  getContainerState?():Promise<ContainerState>;
  onContainerChange?(listener:(s:ContainerState)=>void):()=>void;
  getRankList?(options: { board: number; period: 'week'|'day'; limit?: number; withScoreNote?: boolean }): Promise<ToyRank[]>;
  getRankInfo?(options: { board:number; period:'day'|'week'; limit?:number; withScoreNote?:boolean }):Promise<{list:ToyRank[];total:number}>;
  getMyRank?(options: { board: number; period: 'week'|'day'; withScoreNote?: boolean }): Promise<ToyRank & {ranked:boolean}>;
  submitScore?(options: { board: number; score: number; scoreNote: string }): Promise<{score:number}>;
  checkInputSafety?(request:{text:string;scene:string}):Promise<{passed:boolean;status:string}>;
  share?(request:{path:string}):Promise<void>;
  getQrCode?(request:{path:string}):Promise<{base64:string;url:string}>;
  getIdentityToken?(): Promise<{token:string; expiresAt:number}>;
  getUserProfile?(): Promise<Profile>;
  getCloudStorage?(keys: string[]): Promise<Record<string,string>>;
  setCloudStorage?(data: Record<string,string>): Promise<void>;
}
declare global { interface Window { toy?: Toy } }

// App insets already include the capsule and are expressed in CSS pixels.
// A late initial read must not undo a newer orientation change.
export function followSafeArea() {
  const sdk=window.toy;
  let version=0, closed=false, off:(()=>void)|undefined;
  function apply(state:ContainerState) {
    if(closed || !state?.safeArea) return;
    version++;
    for(const edge of ['top','right','bottom','left'] as const) {
      const px=state.safeArea[edge];
      if(typeof px==='number' && Number.isFinite(px) && px>=0)
        document.documentElement.style.setProperty('--toy-'+edge,px+'px');
    }
  }
  async function refresh() {
    if(!sdk?.getContainerState) return;
    const request=++version;
    try {
      const state=await sdk.getContainerState();
      if(request===version) apply(state);
    } catch { /* Web and older App hosts use the stylesheet fallback. */ }
  }
  try { off=sdk?.onContainerChange?.(apply); } catch { /* Read on resize instead. */ }
  void refresh();
  if(sdk?.getContainerState && !off) window.addEventListener('resize',refresh);
  return ()=>{closed=true;window.removeEventListener('resize',refresh);off?.();};
}

let cloud:Awaited<ReturnType<typeof openCloud>>|undefined;
const guestKey='name-fight:toy:offline-guest';
let guestOnly=false;

// The official SDK rejects setCloudStorage and submitScore on author previews.
export function isToyPreview() {
  return /^\/toy\/preview(?:\/|$)/.test(location.pathname);
}

// Never display raw SDK messages, which may contain URLs or account details.
export function toyErrorReason(error:unknown) {
  const {type,code}=(error??{}) as {type?:string;code?:number};
  if(Number(code)===307044) return '请求频繁，请稍后重试';
  if(type==='not_logged_in') return '请先登录 B 站';
  if(type==='user_denied') return '未获授权';
  if(type==='unsupported') return '当前环境不支持';
  if(type==='timeout' || (error instanceof Error && error.message==='SDK 超时')) return '请求超时';
  if(type==='invalid_param') return '请求参数有误';
  if(type==='http_error') return '平台请求失败';
  if(type==='jsb_error') return '平台通信失败';
  return isToyPreview()?'预览暂不可用':'暂不可用，请稍后重试';
}

export function resumeCloud(status:(text:string)=>void) {
  if(!cloud) return;
  const sync=cloud;
  sync.resume(status);
  const visibility=()=>document.hidden?sync.drain():sync.visible();
  window.addEventListener('pagehide',sync.drain);
  document.addEventListener('visibilitychange',visibility);
  return ()=>{
    window.removeEventListener('pagehide',sync.drain);
    document.removeEventListener('visibilitychange',visibility);
  };
}

// The author preview runs inside a bilibilitoy.com iframe, even on desktop.
function hosted() {
  return /(^|\.)(bilibilitoy|bilibili|hdslb|biligame)\.com$/i.test(location.hostname) || /BiliApp/i.test(navigator.userAgent);
}

let loading: Promise<void> | undefined;
function loadSdk() {
  if (!loading) {
    loading = timed(new Promise<void>((resolve,reject) => {
      const script = document.createElement('script');
      script.src = 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
      script.onload = () => resolve();
      script.onerror = reject;
      document.head.append(script);
    }),2500).finally(()=>{ loading=undefined; });
  }
  return loading;
}

export async function boot() {
  let reason='当前环境不支持';
  try {
    if (!window.toy && hosted()) await loadSdk();
    const sdk = window.toy;
    if (!isToyPreview() && sdk?.getCloudStorage && sdk.setCloudStorage) {
      cloud=await openCloud({getCloudStorage:sdk.getCloudStorage.bind(sdk),setCloudStorage:sdk.setCloudStorage.bind(sdk)});
      return {save:cloud.save,warning:cloud.warning};
    }
    if (!hosted()) return { save: readSave(), warning: '' };
  } catch(error) { reason=toyErrorReason(error); }
  guestOnly=true;
  let save=fresh();
  try { const local=localStorage.getItem(guestKey); if(local) save=parseSave(local); } catch { /* independent guest */ }
  return { save, warning:isToyPreview()?'B 站预览 · 进度仅存本机，不写入云档':
    '云存档 · '+reason+'。当前为独立游客档，进度仅保存在本机。' };
}

export function persist(save: Save, status: (text: string) => void) {
  if (cloud) return cloud.write(save,status);
  try { localStorage.setItem(guestOnly?guestKey:storageKey,JSON.stringify(save)); }
  catch { status('浏览器无法存档，关闭页面后进度会丢失'); }
}

// Only expose known SDK categories, never a raw error, URL, nickname or account id.
export function sdkIssue(error:unknown) {
  const {type,code,message}=(error??{}) as {type?:string;code?:number;message?:unknown};
  const preview=isToyPreview();
  // The host relays a plain Error without an SDK category for unassigned Toy IDs.
  if (preview && typeof message==='string') {
    if (/toy id (?:is )?not available/i.test(message)) return '作者预览尚无作品 ID';
    if (message.includes('data consent decision')) return '作者预览无法保存新授权';
  }
  const reason=type==='unsupported' && preview ? '当前预览不支持此操作' :
    type==='no_permission' ? '暂无访问权限' : toyErrorReason(error);
  if (!preview) return reason;
  const kind=type && ['unsupported','not_logged_in','user_denied','no_permission','invalid_param','http_error','jsb_error','timeout'].includes(type)
    ? type : reason==='请求超时' ? 'timeout' : '';
  return reason+(kind?' · '+kind:'')+(Number.isInteger(code) ? ' '+code : '');
}

export async function requestProfile():Promise<Profile | {error:string}> {
  if (!window.toy && hosted()) await loadSdk().catch(()=>{});
  if (!window.toy) return {error:hosted() ? 'B 站组件加载失败' : '请在哔哩哔哩中打开'};
  if (!window.toy.getUserProfile) return {error:'当前版本缺少昵称接口'};
  try {
    const info = await timed(window.toy.getUserProfile(), 15000);
    if (typeof info?.nickname !== 'string' || !info.nickname.trim()) return {error:'B 站未返回昵称'};
    return { nickname:info.nickname, avatar:safeAvatar(info.avatar) };
  } catch (error) { return {error:sdkIssue(error)}; }
}

export function allowArenaSession() { return !guestOnly; }

// The promo has no BV id before publication. Keep the search anchored to launch,
// not the latest upload or an untrusted query parameter.
const launch = Date.parse('2026-12-27T00:00:00+08:00')/1000;
export async function launchVideo() {
  const sdk=window.toy;
  if (!sdk?.getAuthorVideoRange) throw {type:'unsupported'};
  const end=Math.min(Math.floor(Date.now()/1000),launch+365*86400);
  let start=launch;
  while (start<end) {
    const {items,hasMore}=await timed(sdk.getAuthorVideoRange({start,end}),6000);
    const video=items.find(v=>v.publishTime>=launch && v.publishTime<=end &&
      /^BV[0-9A-Za-z]{10}$/.test(v.bvid) && v.title.includes('名战江湖'));
    if (video) return video;
    if (!hasMore) return;
    // Range boundaries are inclusive and the SDK repeats the last item.
    const next=items[items.length-1]?.publishTime;
    if (!(next>start)) throw {type:'http_error'};
    start=next;
  }
}

export async function checkSupport(task:SupportTask, bvid?:string) {
  const sdk=window.toy;
  if (task==='follow') {
    if (!sdk?.getAuthorRelation) throw {type:'unsupported'};
    const result=await timed(sdk.getAuthorRelation(),15000);
    if (result.status==='ok' && typeof result.data?.isFollowing==='boolean') return result.data.isFollowing;
    throw {type:result.status==='unauthorized'?'not_logged_in':result.status==='denied'?'user_denied':
      result.status==='unsupported' || result.status==='toy_context_unavailable'?'unsupported':'http_error'};
  }
  if (!sdk?.getVideoUserActions || !bvid) throw {type:'unsupported'};
  const result=await timed(sdk.getVideoUserActions({videos:[{bvid}]}),8000);
  const item=result.items.find(v=>v.bvid===bvid);
  if (item?.status!=='ok') throw {type:item?.status==='unauthorized'?'not_logged_in':'http_error'};
  if (task==='like' && typeof item.liked==='boolean') return item.liked;
  if (task==='coin' && Number.isSafeInteger(item.coinCount) && item.coinCount>=0) return item.coinCount>0;
  throw {type:'http_error'};
}

export async function visitVideo(bvid:string) {
  if (!window.toy?.navigate) throw {type:'unsupported'};
  await window.toy.navigate({type:'video',id:bvid});
}

export function canResetPreview() {
  return !cloud && !window.toy && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
}

// Keep one reversible checkpoint in this browser, outside the active save.
const checkpointKey = 'name-fight:toy:preview-backup';
export const localArenaKey = 'name-fight:arena:local';
const saveKeys = [oldStorageKey,storageKey,localArenaKey];
function checkpoint() {
  const saved = localStorage.getItem(checkpointKey);
  if (!saved) return;
  const copy = JSON.parse(saved) as (string|null)[];
  if (Array.isArray(copy) && [2,3].includes(copy.length) && copy.some(Boolean)
      && copy.every(entry => entry === null || typeof entry === 'string')) return [...copy, null].slice(0,3);
}

export function backupLevel() {
  if (!canResetPreview()) return;
  try {
    const copy = checkpoint();
    if (copy) return parseSave(copy[1] || copy[0]!, !copy[1]).level;
  } catch { return; }
}

export function resetPreview(restore = false) {
  if (!canResetPreview()) return false;
  try {
    const target = restore ? checkpoint() : [null,null,null];
    if (!target) return false;
    const current = saveKeys.map(k => localStorage.getItem(k));
    if (current.some(Boolean)) {
      const copy = JSON.stringify(current);
      localStorage.setItem(checkpointKey,copy);
      if (localStorage.getItem(checkpointKey) !== copy) return false;
    }
    saveKeys.forEach((key,i) => {
      const item = target[i];
      if (item == null) localStorage.removeItem(key);
      else localStorage.setItem(key,item);
    });
    location.reload();
    return true;
  } catch { return false; }
}
