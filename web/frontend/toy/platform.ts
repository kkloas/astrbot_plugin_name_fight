import { guest, safeAvatar, type Profile } from './names.ts';
import { fresh, parseSave, readSave, storageKey, oldStorageKey, type Save } from './progress.ts';

export type ToyRank = { rank: number; score: number; nickname?: string; scoreNote?: string };
interface Toy {
  getRankList?(options: { board: number; period: 'week'; limit: number; withScoreNote: boolean }): Promise<ToyRank[]>;
  getMyRank?(options: { board: number; period: 'week' }): Promise<{ranked: boolean; rank: number}>;
  submitScore?(options: { board: number; score: number; scoreNote: string }): Promise<unknown>;
  getUserProfile?(): Promise<Profile>;
  getCloudStorage?(keys: string[]): Promise<Record<string,string>>;
  setCloudStorage?(data: Record<string,string>): Promise<void>;
}
declare global { interface Window { toy?: Toy } }

const cloudKey = 'namefight_v3';
let cloud: Toy | undefined;
let pendingWrite: string | undefined;
let saving = false;
let throttled = false;
let cached: Profile | undefined;

function timed<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SDK 超时')), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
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
      const data = await timed(sdk.getCloudStorage([cloudKey]), 3500);
      const save = data[cloudKey] ? parseSave(data[cloudKey]) : fresh();
      cloud = sdk;
      return { save, warning: '' };
    }
    if (!hosted) return { save: readSave(), warning: '' };
  } catch { /* A failed read must never replace the remote save. */ }
  return { save: readSave(), warning: '云存档暂不可用，本次仅保存在本机' };
}

async function flush(sdk: Toy, status: (text: string) => void) {
  if (saving || throttled) return;
  saving = true;
  try {
    while (pendingWrite) {
      const snapshot = pendingWrite;
      pendingWrite = undefined;
      // Keep at most one pending snapshot while the preceding write is in flight.
      await sdk.setCloudStorage!({ [cloudKey]: snapshot });
      status('');
    }
  } catch (error) {
    throttled = (error as {code?: number})?.code === 307044;
    status(throttled ? '云端保存过于频繁，稍后重试' : '云端写入失败，请稍后再操作一次以重试');
    if (throttled) window.setTimeout(() => { throttled = false; }, 10000);
  } finally { saving = false; }
}

export function persist(save: Save, status: (text: string) => void) {
  const text = JSON.stringify(save);
  if (cloud) {
    pendingWrite = text;
    void flush(cloud,status);
    return;
  }
  try { localStorage.setItem(storageKey, text); }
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
