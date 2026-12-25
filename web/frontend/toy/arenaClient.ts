import { useCallback, useEffect, useRef, useState } from 'react';
import { canResetPreview, localArenaKey } from './platform';
import type { Action, Lobby, RecordLine, Stand } from './ladder';

type Reply = { lobby?: Lobby; match?: RecordLine; target?: Stand; error?: string };
export const arenaTabs = ['战书','排位','英雄榜','恩怨录'] as const;

export function useArena(ready: boolean, inArena: boolean) {
  const [lobby,setLobby] = useState<Lobby>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [tab,setTab] = useState<typeof arenaTabs[number]>('战书');
  const online = import.meta.env.MODE!=='publish' && canResetPreview() && ['4199','5173'].includes(location.port);
  const working = useRef(false);
  const pending = useRef<AbortController>();
  const send = useCallback(async (action: Action, quiet=false) => {
    if (!online || working.current || (quiet && pending.current)) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    if (!quiet) { working.current = true; setBusy(true); setError(''); }
    const timer = setTimeout(()=>controller.abort(),5000);
    try {
      let token = localStorage.getItem(localArenaKey);
      if (!token) { token = crypto.randomUUID(); localStorage.setItem(localArenaKey,token); }
      if (import.meta.env.MODE==='publish') return;
      const res = await fetch('http://127.0.0.1:4201/arena',{
        method:'POST', signal:controller.signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify(action)
      });
      const data: Reply = await res.json();
      if (!res.ok || data.error) {
        if (!quiet) setError(data.error || '擂台暂不可用');
        return;
      }
      if (data.lobby && pending.current===controller) setLobby(data.lobby);
      return data;
    } catch {
      if (pending.current===controller) {
        if (quiet) setLobby(undefined);
        else setError('未连上本机擂台，仍可用长码切磋');
      }
    } finally {
      clearTimeout(timer);
      if (!quiet) { working.current = false; setBusy(false); }
      if (pending.current===controller) pending.current = undefined;
    }
  },[online]);
  useEffect(()=>{
    if (!ready || !online) return;
    const refresh = () => { if (!document.hidden) void send({op:'lobby'},true); };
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
  return {lobby,busy,error,setError,send,tab,setTab,online};
}
export type ArenaClient = ReturnType<typeof useArena>;

export function resultText(r: RecordLine) {
  return r.victor===null ? '平局' : r.victor===r.side ? '胜' : '负';
}

export function deltaText(r: RecordLine) {
  return r.ranked ? 'Elo ' + (r.delta>0?'+':'') + r.delta : '切磋不计分';
}
