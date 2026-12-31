// Browser preview only. Always creates new temporary accounts, no production files.
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {accounts} from './accounts.mjs'
import {start} from './web.mjs'
import {code,draw,newId} from '../toy/game.ts'
import {fresh} from '../toy/progress.ts'

const directory=mkdtempSync(join(tmpdir(),'nf-triad-preview-'))
const world=accounts(directory)
const db=new DatabaseSync(join(directory,'accounts.sqlite'))
try{
 for(const [offset,name] of ['云客甲','云客乙'].entries()){
   const {cookie,id}=await world.request('register','',{name,password:'triad-demo'})
   const s=fresh()
   s.heroes=[4,5,5.5,4.5,6].map((rating,i)=>({
     ...draw(rating,()=>.17+offset*.32+i*.065),heroId:newId(),fights:0,wins:0,portraitId:i+offset*8
   }))
   s.team=[0,1,2]
   db.prepare('UPDATE users SET state=? WHERE id=?').run(JSON.stringify(s),id)
   const heroes=s.heroes.slice(0,3)
   const {me}=await world.request('triad',cookie,{account:id,action:{
     op:'stand',cards:heroes.map(code),heroIds:heroes.map(h=>h.heroId)
   }})
   console.log(name,'三侠队码',me.ticket)
 }
}finally{db.close();world.close()}
start({port:Number(process.argv[2]??8473),directory,preview:{}})
