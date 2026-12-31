// The slot lives in this player's Toy cloud. Never restore a device backup
// until the SDK has confirmed the same slot and cloud revision.
import { newId } from './game.ts';
import { fresh, parseSave, type Save } from './progress.ts';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';

export const cloudKey='namefight_v3';
export const slotKey='namefight_slot';
type Store={
  getCloudStorage:(keys:string[])=>Promise<Record<string,string>>;
  setCloudStorage:(data:Record<string,string>)=>Promise<void>;
};
type Checkpoint={owner?:string; base:string; sending?:string; text:string};
type Status=(message:string)=>void;
// Serialize a complete read/compare/write, never just the network write.
// Different devices still need the cloud revision check inside the lock.
const queues=new Map<string,Promise<void>>();
async function serialized(key:string, work:()=>Promise<void>):Promise<void> {
  if(globalThis.navigator?.locks) {
    await navigator.locks.request(key,work);
    return;
  }
  const previous=queues.get(key) ?? Promise.resolve();
  const task=previous.catch(()=>{}).then(work);
  queues.set(key,task);
  return task.finally(()=>{if(queues.get(key)===task) queues.delete(key);});
}
export const conflictMessage='账号或云端进度已变化，已暂停同步';
const slotPattern=/^[\da-f-]{36}$/i;
const pause=(failures:number,limited:boolean)=>Math.min(60000,(limited?10000:1500)*2**Math.min(6,failures-1));

// Toy allows 128 keys, each holding at most 1024 UTF-8 bytes. Alternate two
// bounded sets of keys so a partial upload cannot damage the current parts.
const maxParts=63;
const partPrefix=cloudKey+'_part_';
const partKey=(bank:number,i:number)=>partPrefix+bank+'_'+i;
function packCloud(snapshot:Save, previousBank?:number) {
  const text=JSON.stringify(snapshot);
  const encoder=new TextEncoder(), buffer=new Uint8Array(1024);
  const bank=previousBank===0?1:0;
  const items:Record<string,string>={};
  let parts=0, offset=0;
  while(offset<text.length) {
    if(parts===maxParts) return;
    const {read}=encoder.encodeInto(text.slice(offset),buffer);
    if(read===text.length) return {[cloudKey]:text};
    items[partKey(bank,parts++)]=text.slice(offset,offset+read);
    offset+=read;
  }
  const {cloudSlot,cloudRevision}=snapshot;
  items[cloudKey]=JSON.stringify({cloudSlot,cloudRevision,bank,parts,digest:bytesToHex(sha256(text))});
  return items;
}

export function unpackCloud(data:Record<string,string>) {
  const raw=data[cloudKey];
  if(raw===undefined) {
    if(Object.keys(data).some(k=>k.startsWith(partPrefix))) throw Error('云存档缺少索引');
    return;
  }
  const header=JSON.parse(raw);
  if(header.parts===undefined) return raw; // Original single-key save.
  const {bank,parts,digest,cloudSlot,cloudRevision}=header;
  if((bank!==0 && bank!==1) || !Number.isInteger(parts) || parts<2 || parts>maxParts
    || !slotPattern.test(cloudSlot) || !slotPattern.test(cloudRevision)) throw Error('云存档索引错误');
  let text='';
  for(let i=0;i<parts;i++) {
    const part=data[partKey(bank,i)];
    if(!part) throw Error('云存档缺少分块');
    text+=part;
  }
  if(bytesToHex(sha256(text))!==digest) throw Error('云存档分块校验失败');
  const saved=JSON.parse(text);
  if(saved.cloudSlot!==cloudSlot || saved.cloudRevision!==cloudRevision) throw Error('云存档版本不一致');
  return text;
}

export function timed<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SDK 超时')), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export async function openCloud(sdk:Store) {
  const owner=newId();
  // An empty list requests the complete Toy store in one SDK call.
  const data=await timed(sdk.getCloudStorage([]),3500);
  const rawSave=unpackCloud(data);
  let save=rawSave===undefined?fresh():parseSave(rawSave);
  if(save.cloudSlot && data[slotKey] && save.cloudSlot!==data[slotKey]) throw Error('云存档标识不一致');
  let slot=save.cloudSlot || data[slotKey];
  let initializing=false;
  if (!slot || !slotPattern.test(slot)) {
    slot=newId();
    // Establish an account-scoped key without touching an existing save.
    try { await timed(sdk.setCloudStorage({[slotKey]:slot}),3500); }
    catch { initializing=true; }
  }
  const key='name-fight:toy:pending:'+slot;
  const recovery='name-fight:toy:conflict:'+slot;
  let base=save.cloudRevision??'', pending:Save|undefined, sending:string|undefined;
  let warning=initializing?'云存档已读取，首次同步待重试，请勿关闭页面':'', failures=0, busy=false, conflict=false;
  let inherited:string|undefined;
  let status:Status=()=>{};
  let timer:ReturnType<typeof setTimeout>|undefined;
  function backup() {
    try {
      const raw=localStorage.getItem(key);
      const own=!raw || raw===inherited || JSON.parse(raw).owner===owner;
      if(pending) {
        const copy=JSON.stringify({owner,base,sending,text:JSON.stringify(pending)});
        if(conflict || !own) localStorage.setItem(recovery+':'+owner,copy);
        if(own && !conflict) localStorage.setItem(key,copy);
        if(own && conflict) localStorage.removeItem(key);
      } else {
        if(own) localStorage.removeItem(key);
        localStorage.removeItem(recovery+':'+owner);
      }
      inherited=undefined;
      return true;
    } catch { return false; }
  }
  try {
    const raw=localStorage.getItem(key);
    if(raw) {
      inherited=raw;
      const cached:Checkpoint=JSON.parse(raw);
      const recovered=parseSave(cached.text);
      if(recovered.cloudSlot===slot && recovered.cloudRevision===base) backup();
      else if(recovered.cloudSlot===slot && (cached.base===base || cached.sending===base)) {
        save=pending=recovered;
        warning='已恢复上次未同步的进度，正在重试';
      } else {
        localStorage.setItem(recovery+':'+newId(),raw);
        inherited=undefined;
        localStorage.removeItem(key);
        warning='其他设备已有新进度，已使用云端版本';
      }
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
      await serialized(key,async()=>{
        if(!pending) return;
        const next=await timed(sdk.getCloudStorage([]),3500);
        unpackCloud(next);
        const remote=next[cloudKey]===undefined?{}:JSON.parse(next[cloudKey]);
        const revision=remote.cloudRevision??'';
        const remoteSlot=remote.cloudSlot || next[slotKey];
        // On first use, a throttled slot write must not hide an existing save.
        const unchanged=initializing && !remoteSlot && next[cloudKey]===data[cloudKey];
        if((remoteSlot!==slot && !unchanged) || (next[slotKey] && next[slotKey]!==slot)
          || (revision!==base && revision!==sending)) {
          conflict=true;
          status(conflictMessage+(backup()?'。本机已保留未同步副本。':'。本机备份失败，请勿关闭页面。'));
          return;
        }
        base=revision;
        if(base===pending.cloudRevision) {
          pending=undefined; failures=0; backup(); status(''); return;
        }
        const snapshot=pending;
        const items=packCloud(snapshot,remote.bank);
        if(!items) {
          conflict=true;
          status('存档超出云端容量，已暂停同步。'+(backup()?'本机已保留未同步副本。':'备份失败，请勿关闭页面。'));
          return;
        }
        if(initializing) items[slotKey]=slot;
        sending=snapshot.cloudRevision;
        backup();
        await timed(sdk.setCloudStorage(items),6000);
        initializing=false;
        base=sending!;
        sending=undefined;
        if(pending===snapshot) pending=undefined;
        failures=0;
        backup();
        status(pending?'正在保存':'');
      });
    } catch(error) {
      failures++;
      const limited=(error as {code?:number})?.code===307044;
      status((limited?'云端保存过于频繁':'云端暂不可用')+(backup() && !initializing?'，已在本机备份，将自动重试':'，备份失败，请勿关闭页面'));
      timer=setTimeout(()=>{timer=undefined; void flush();},pause(failures,limited));
    } finally {
      busy=false;
      schedule(400);
    }
  }
  function write(next:Save, report:Status) {
    if(conflict) return;
    status=report;
    if(!failures) status('正在保存');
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
      pending??={...save,cloudSlot:slot,cloudRevision:newId()};
      clearTimeout(timer);
      timer=undefined;
      schedule(10000);
    } else schedule(0);
  }
  function visible() { if(!failures) schedule(0); }
  // Local match history needs this account boundary before the first save write.
  return {save:{...save,cloudSlot:slot},warning,write,drain,resume,visible};
}
