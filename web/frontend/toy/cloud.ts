// The slot lives in this player's Toy cloud. Never restore a device backup
// until the SDK has confirmed the same slot and cloud revision.
import { newId } from './game.ts';
import { fresh, parseSave, type Save } from './progress.ts';

export const cloudKey='namefight_v3';
export const slotKey='namefight_slot';
type Store={
  getCloudStorage:(keys:string[])=>Promise<Record<string,string>>;
  setCloudStorage:(data:Record<string,string>)=>Promise<void>;
};
type Checkpoint={base:string; sending?:string; text:string};
type Status=(message:string)=>void;
const slotPattern=/^[\da-f-]{36}$/i;
const pause=(failures:number,limited:boolean)=>Math.min(60000,(limited?10000:1500)*2**Math.min(6,failures-1));

export function timed<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SDK 超时')), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export async function openCloud(sdk:Store) {
  const data=await timed(sdk.getCloudStorage([cloudKey,slotKey]),3500);
  let save=data[cloudKey]?parseSave(data[cloudKey]):fresh();
  let slot=save.cloudSlot || data[slotKey];
  let initializing=false;
  if (!slot || !slotPattern.test(slot)) {
    slot=newId();
    // Establish an account-scoped key without touching an existing save.
    try { await timed(sdk.setCloudStorage({[slotKey]:slot}),3500); }
    catch { initializing=true; }
  }
  const key='name-fight:toy:pending:'+slot;
  let base=save.cloudRevision??'', pending:Save|undefined, sending:string|undefined;
  let warning=initializing?'云存档已读取，首次同步待重试，请勿关闭页面':'', failures=0, busy=false, conflict=false, recheck=false;
  let status:Status=()=>{};
  let timer:ReturnType<typeof setTimeout>|undefined;
  function backup() {
    try {
      if(pending) localStorage.setItem(key,JSON.stringify({base,sending,text:JSON.stringify(pending)}));
      else localStorage.removeItem(key);
      return true;
    } catch { return false; }
  }
  try {
    const raw=localStorage.getItem(key);
    if(raw) {
      const cached:Checkpoint=JSON.parse(raw);
      const recovered=parseSave(cached.text);
      if(recovered.cloudSlot===slot && recovered.cloudRevision===base) backup();
      else if(recovered.cloudSlot===slot && (cached.base===base || cached.sending===base)) {
        save=pending=recovered;
        warning='已恢复上次未同步的进度，正在重试';
      } else warning='其他设备已有新进度，已使用云端版本';
    }
  } catch { warning='无法读取本机备份，已使用云端进度'; }
  function schedule(ms:number) {
    if(timer || busy || conflict || !pending) return;
    timer=setTimeout(()=>{timer=undefined; void flush();},ms);
  }
  async function flush() {
    if (busy || !pending || conflict) return;
    busy=true;
    try {
      if(recheck) {
        const next=await timed(sdk.getCloudStorage([cloudKey,slotKey]),3500);
        const remote=next[cloudKey]?JSON.parse(next[cloudKey]):{};
        const revision=remote.cloudRevision??'';
        const remoteSlot=remote.cloudSlot || next[slotKey];
        // On first use, a throttled slot write must not hide an existing save.
        const unchanged=initializing && !remoteSlot && next[cloudKey]===data[cloudKey];
        if((remoteSlot!==slot && !unchanged) || (revision!==base && revision!==sending)) {
          conflict=true;
          status('账号或云端进度已变化，已暂停同步，请重新打开游戏');
          return;
        }
        base=revision;
        recheck=false;
        if(base===pending.cloudRevision) {
          pending=undefined; failures=0; backup(); status(''); return;
        }
      }
      const snapshot=pending;
      sending=snapshot.cloudRevision;
      backup();
      await timed(sdk.setCloudStorage({[cloudKey]:JSON.stringify(snapshot)}),6000);
      initializing=false;
      base=sending!;
      sending=undefined;
      if(pending===snapshot) pending=undefined;
      failures=0;
      backup();
      status('');
    } catch(error) {
      failures++;
      recheck=true;
      const limited=(error as {code?:number})?.code===307044;
      status((limited?'云端保存过于频繁':'云端暂不可用')+(backup() && !initializing?'，已在本机备份，将自动重试':'，备份失败，请勿关闭页面'));
      timer=setTimeout(()=>{timer=undefined; void flush();},pause(failures,limited));
    } finally {
      busy=false;
      schedule(400);
    }
  }
  function write(next:Save, report:Status) {
    status=report;
    pending={...next,cloudSlot:slot,cloudRevision:newId()};
    if(!backup()) status('无法在本机备份，正在同步云端');
    schedule(250);
  }
  function drain() {
    if(failures || !pending) return;
    clearTimeout(timer);timer=undefined;
    void flush();
  }
  function resume(report:Status) {
    status=report;
    if(initializing) {
      failures=1;
      recheck=true;
      pending??={...save,cloudSlot:slot,cloudRevision:newId()};
      clearTimeout(timer);
      timer=undefined;
      schedule(10000);
    } else schedule(0);
  }
  function visible() { recheck=true; }
  return {save,warning,write,drain,resume,visible};
}
