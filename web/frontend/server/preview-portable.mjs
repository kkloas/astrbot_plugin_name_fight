import {existsSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {saveCenter} from './save-center.mjs'
import {fresh} from '../toy/progress.ts'
import {draw,newId} from '../toy/game.ts'
import {openRoster,seedRoster} from './qq-roster.mjs'
import {start} from './web.mjs'

function sample(name,level,coins,names,offset){
 const s=fresh()
 s.level=level
 s.coins=coins
 s.xp=12
 s.heroes=names.map((nickname,i)=>({
  ...draw(4+i*.5,()=>0.125+offset/100+i/20),heroId:newId(),fights:10+i,wins:3+i,
  title:{hasUserId:true,nickname,final_name:nickname},portraitId:offset+i
 }))
 s.team=names.map((_,i)=>i)
 s.bag.energy_pill=names.length
 s.stars={'1-1':names.length}
 return {name,state:s}
}
export function portableDemo(directory){
 mkdirSync(directory,{recursive:true})
 const seeds={
  web:()=>sample('云水客',3,20,['云小舟'],12),
  hupu:()=>sample('长街听风',9,1200,['燕归来','楚南星','江听澜'],35),
  bili:()=>sample('月下客',6,600,['唐照影','温清秋'],60),
  qq:()=>{
   const file=join(directory,'original-qq.db'),subject='mock-owner'
   if(!existsSync(file))seedRoster(file,subject)
   const reader=openRoster(file)
   try{
    const original=reader.read(subject)
    const {legacy,history,bag,...progress}=original
    const base=fresh()
    return {name:'江南听雨',state:{...base,...progress,level:12,bag:{...base.bag,...bag},realmHistory:{qq:{legacy,history}}}}
   }finally{reader.close()}
  }
 }
 return {directory,preview:{saveCenter:saveCenter({owner:'local-demo',seeds})}}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const directory=fileURLToPath(new URL('../../../local-data/unified-preview-v1/',import.meta.url))
 start({port:8462,...portableDemo(directory)})
}
