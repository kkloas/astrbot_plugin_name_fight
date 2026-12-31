import type {Save} from '../toy/progress'
import type {Report} from '../toy/Battle'
export type Identity={id:string;name:string;guest:boolean;password:boolean;linked:string[];enabled:string[]}
export type World={account:Identity;save:Save;rev:number}
export type Outcome={save:Save;rev:number;message?:string;report?:Report}
export type Commit=(op:string,...args:unknown[])=>Promise<boolean>
export class RemoteError extends Error{
  status:number
  constructor(text:string,status:number){super(text);this.status=status}
}
export async function call<T=unknown>(route:string,body:unknown={}):Promise<T>{
 const r=await fetch('/api/v1/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
 const data=await r.json()
 if(!r.ok)throw new RemoteError(data.error||'暂时无法连接江湖',r.status)
 return data
}
