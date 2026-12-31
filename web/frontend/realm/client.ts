import type {Save} from '../toy/progress'
import type {Hero} from '../toy/game'
import type {Report} from '../toy/Battle'
export type Archive={id:string;name:string;heroes:Hero[];coins:number;level:number;rev:number}
export type QQPreview={name:string;heroes:number;coins:number;webCoins?:number;guestHeroes:number;guestCoins:number;switching:boolean;proof:string;linked:boolean}
export type Platform='web'|'qq'|'hupu'|'bili'
export type Identity={
 id:string;name:string;guest:boolean;password:boolean;linked:string[];enabled:string[]
 portable?:boolean;platform?:Platform
 unified?:boolean;saveId?:string;botActive?:boolean
 preview?:boolean;parked?:boolean;archives?:Archive[]
 qqHistory?:{fights:number;wins:number;stages:number;boss:string;items:number;points:number;webCoins?:number;webItems?:number}
}
export type World={account:Identity;save:Save;rev:number;preview?:boolean;portable?:boolean}
export type Outcome={save:Save;rev:number;message?:string;report?:Report}
export type Commit=(op:string,...args:unknown[])=>Promise<boolean>
export class RemoteError extends Error{
  status:number
  constructor(text:string,status:number){super(text);this.status=status}
}
// One anonymous 72-hour cohort per browser. Never send the invitation or referrer.
function startVisit(){
 try{
  const key='nf-visit-v1', now=Date.now()
  const params=new URLSearchParams(location.search)
  const src=params.get('src')?.toLowerCase()
  const source=src && /^(bili|nga|tieba|github|exp|hupu|share)[0-9]{0,4}$/.test(src) ? src : params.has('challenge')?'share':'direct'
  const prior=localStorage.getItem(key)
  if(prior){
   const v=JSON.parse(prior)
   if(v?.until>now && typeof v.id==='string' && typeof v.source==='string')return {id:v.id,source:v.source}
  }
  const visit={id:crypto.randomUUID(),source}
  localStorage.setItem(key,JSON.stringify({...visit,until:now+72*3600_000}))
  return visit
 }catch{return undefined}
}
export const visitInfo=startVisit()
export async function call<T=unknown>(route:string,body:unknown={}):Promise<T>{
 const r=await fetch('/api/v1/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body as object,visit:visitInfo}),signal:AbortSignal.timeout(15000)})
 const data=await r.json()
 if(!r.ok)throw new RemoteError(data.error||'暂时无法连接江湖',r.status)
 return data
}

// Only the interaction and the invitation format are needed. No ticket or account ID.
export function trackLetter(step:'found'|'accept',kind:'short'|'long'){
 if(visitInfo)void call('share',{letter:{step,kind}}).catch(()=>{})
}
