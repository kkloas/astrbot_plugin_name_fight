import { soloLobby, playSolo } from './soloRank';
import type { Commit, Save } from './progress';
import { dateIndex } from './ladder';
import { useMemo, useCallback, useEffect, useRef, useState } from 'react';
import { timed } from './cloud';
import { code } from './game';
import { allowArenaSession, canResetPreview, localArenaKey } from './platform';
import type { Action, Lobby, RecordLine, Stand } from './ladder';

type Reply = { history?:RecordLine[]; lobby?: Lobby; match?: RecordLine; target?: Stand; error?: string };
export const arenaTabs = ['战书','排位','英雄榜','恩怨录'] as const;

// Only a configured backend can verify a platform token or a host session.
// A nickname, avatar or preview token is never a production identity.
declare global { interface Window { nameFightSession?: ()=>Promise<string> } }
const endpoint=import.meta.env.VITE_ARENA_URL as string|undefined;
export function useArena(ready: boolean, inArena: boolean, save:Save, commit?:Commit,webId?:string,visit?:{id:string;source:string}) {
  const [lobby,setLobby] = useState<Lobby>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [tab,setTab] = useState<typeof arenaTabs[number]>('战书');
  const local = !webId && import.meta.env.MODE!=='publish' && canResetPreview() && ['4199','5173'].includes(location.port);
  const remote=!!webId || !!(allowArenaSession() && endpoint?.startsWith('https://') &&
    (window.nameFightSession || window.toy?.getIdentityToken));
  const [offline,setOffline]=useState(false);
  const online=!!webId || ((local || remote) && !offline);
  const identity=useRef<{token:string;until:number}>();
  const roster=useRef(save.heroes);
  roster.current=save.heroes;
  const retry=useRef<{key:string;request:string}>();
  const working = useRef(false);
  const pending = useRef<AbortController>();
  const send = useCallback(async (action: Action, quiet=false, signal?:AbortSignal) => {
    if (signal?.aborted || !(remote || local) || working.current || (quiet && pending.current)) return;
    pending.current?.abort();
    const controller = new AbortController();
    const cancel=()=>controller.abort();
    signal?.addEventListener('abort',cancel,{once:true});
    pending.current = controller;
    if (!quiet) { working.current = true; setBusy(true); setError(''); }
    const timer = setTimeout(()=>controller.abort(),5000);
    try {
      let token, url=endpoint;
      if(webId) url='/api/v1/arena';
      else if (import.meta.env.MODE!=='publish' && local) {
        token=localStorage.getItem(localArenaKey);
        if (!token) { token=crypto.randomUUID(); localStorage.setItem(localArenaKey,token); }
        url='http://127.0.0.1:4201/arena';
      } else if(window.nameFightSession) token=await timed(window.nameFightSession(),4000);
      else {
        if (!identity.current || Date.now()>=identity.current.until) {
          const session=await timed(window.toy!.getIdentityToken!(),4000);
          const expires=session.expiresAt<1e12 ? session.expiresAt*1000 : session.expiresAt;
          identity.current={token:session.token,until:Math.min(Date.now()+60000,expires-10000)||0};
        }
        token=identity.current.token;
      }
      if ((!webId && !token) || !url) throw Error();
      if ('request' in action) {
        const key=JSON.stringify({...action,request:undefined});
        if (retry.current?.key===key) action={...action,request:retry.current.request};
        retry.current={key,request:action.request};
      }
      const sentCard='card' in action ? action.card : undefined;
      const heroId=sentCard ? roster.current.find(h=>code(h)===sentCard)?.heroId : undefined;
      const res = await fetch(url,{
        redirect:'error',
        method:'POST', signal:controller.signal,
        headers:{'Content-Type':'application/json',...(webId?{}:{Authorization:'Bearer '+token})},
        body:JSON.stringify(webId?{account:webId,visit,arenaVersion:2,action:{...action,heroId}}:{...action,heroId})
      });
      const data: Reply = await res.json();
      if (signal?.aborted) return;
      if ('request' in action && res.status<500) retry.current=undefined;
      if (!res.ok || data.error) {
        if (action.op==='lobby') setOffline(true);
        if (res.status===401 || res.status===403 || action.op==='lobby') identity.current=undefined;
        if (!quiet) setError(data.error || '擂台暂不可用');
        return;
      }
      if (data.lobby && pending.current===controller) {
        setLobby(data.lobby);
        setOffline(false);
      }
      return data;
    } catch {
      if (!signal?.aborted && pending.current===controller) {
        if (action.op==='lobby') setOffline(true);
        if (!quiet) setError('未连上擂台，请重试或使用长码切磋');
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      if (!quiet) { working.current = false; setBusy(false); }
      if (pending.current===controller) pending.current = undefined;
    }
  },[remote,local,webId,visit]);
  useEffect(()=>{
    if ((!ready && !inArena) || !online) return;
    const refresh = () => {
      if (document.hidden) identity.current=undefined;
      else void send({op:'lobby'},true);
    };
    refresh();
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    const timer = inArena ? setInterval(refresh,20000) : undefined;
    return ()=>{
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
      clearInterval(timer);
    };
  },[ready,online,inArena,send]);
  const day=dateIndex(Date.now());
  const solo=useMemo(()=>ready && !online?soloLobby(save.soloRank,day):undefined,[ready,online,save.soloRank,day]);
  const localSend=async (action:Action):Promise<Reply|undefined>=>{
    if (action.op==='lobby') return {lobby:solo};
    setError('');
    const result:Reply={};
    try {
      commit?.(s=>{result.match=playSolo(s,action);});
      return result;
    } catch (e) { setError(e instanceof Error?e.message:'排位暂不可用'); }
  };
  return {reconnect:(local || remote) && offline ? ()=>send({op:'lobby'}) : undefined,lobby:online?lobby:solo,busy,error,setError,send:online?send:localSend,tab,setTab,online,local};
}
export type ArenaClient = ReturnType<typeof useArena>;

export function resultText(r: RecordLine) {
  return r.victor===null ? '平局' : r.victor===r.side ? '胜' : '负';
}

export function deltaText(r: RecordLine) {
  if(r.practice) return '练习 · 无奖励';
  if(r.side==='b' && r.protectedDefense) return '守擂保护 · 不计分';
  return r.ranked ? 'Elo ' + (r.delta>0?'+':'') + r.delta : '切磋不计分';
}
