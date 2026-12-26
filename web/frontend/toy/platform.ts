import { openCloud, timed } from './cloud.ts';
import { guest, safeAvatar, type Profile } from './names.ts';
import { fresh, parseSave, readSave, storageKey, oldStorageKey, type Save } from './progress.ts';

export type ToyRank = { rank: number; score: number; nickname?: string; scoreNote?: string };
interface Toy {
  getRankList?(options: { board: number; period: 'week'; limit: number; withScoreNote: boolean }): Promise<ToyRank[]>;
  getMyRank?(options: { board: number; period: 'week' }): Promise<{ranked: boolean; rank: number}>;
  submitScore?(options: { board: number; score: number; scoreNote: string }): Promise<unknown>;
  getIdentityToken?(): Promise<{token:string; expiresAt:number}>;
  getUserProfile?(): Promise<Profile>;
  getCloudStorage?(keys: string[]): Promise<Record<string,string>>;
  setCloudStorage?(data: Record<string,string>): Promise<void>;
}
declare global { interface Window { toy?: Toy } }

let cloud:Awaited<ReturnType<typeof openCloud>>|undefined;
let cached: Profile | undefined;
const guestKey='name-fight:toy:offline-guest';
let guestOnly=false;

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

export async function boot() {
  const hosted = /(^|\.)(bilibili|hdslb|biligame)\.com$/.test(location.hostname) || /BiliApp/i.test(navigator.userAgent);
  try {
    if (!window.toy && hosted) {
      await timed(new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
        script.onload = () => resolve();
        script.onerror = reject;
        document.head.append(script);
      }), 2500);
    }
    const sdk = window.toy;
    if (sdk?.getCloudStorage && sdk.setCloudStorage) {
      cloud=await openCloud({getCloudStorage:sdk.getCloudStorage.bind(sdk),setCloudStorage:sdk.setCloudStorage.bind(sdk)});
      return {save:cloud.save,warning:cloud.warning};
    }
    if (!hosted) return { save: readSave(), warning: '' };
  } catch { /* A failed read must never replace the remote save. */ }
  guestOnly=true;
  let save=fresh();
  try { const local=localStorage.getItem(guestKey); if(local) save=parseSave(local); } catch { /* independent guest */ }
  return { save, warning:'云存档读取失败，当前为独立游客存档。重新打开可重试' };
}

export function persist(save: Save, status: (text: string) => void) {
  if (cloud) return cloud.write(save,status);
  try { localStorage.setItem(guestOnly?guestKey:storageKey,JSON.stringify(save)); }
  catch { status('浏览器无法存档，关闭页面后进度会丢失'); }
}

export function currentProfile() { return cached || guest; }
export function needsProfile() { return !cached && !!window.toy?.getUserProfile; }
export async function requestProfile() {
  if (!needsProfile()) return currentProfile();
  try {
    const info = await timed(window.toy!.getUserProfile!(), 9000);
    if (typeof info.nickname === 'string' && info.nickname.trim()) {
      cached = { nickname: info.nickname, avatar: safeAvatar(info.avatar) };
    }
  } catch { /* Guests and declined authorization can still play. */ }
  return currentProfile();
}

export function allowArenaSession() { return !guestOnly; }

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
