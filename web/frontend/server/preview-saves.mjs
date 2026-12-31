import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openRoster,seedRoster} from './qq-roster.mjs'
import {accounts} from './accounts.mjs'
import {fresh} from '../toy/progress.ts'
import {newId,draw} from '../toy/game.ts'
import {start} from './web.mjs'

// Every run is isolated. No path, identity or cookie supplied by the browser
// can select a real user, backend, or database.
export async function demo(){
 const directory=mkdtempSync(join(tmpdir(),'nf-reunion-'))
 const identity={userId:'900000001',displayName:'江南听雨'}
 const file=join(directory,'qq-demo.db')
 seedRoster(file,identity.userId)
 // Reproduce the old setup: verified QQ link, empty Web roster, 50 Web points.
 const world=accounts(directory)
 const group=await world.request('qq','',{},async()=>identity)
 await world.request('command',group.cookie,{account:group.id,rev:0,command:['sign']})
 world.close()
 const roster=openRoster(file)
 roster.guest=()=>({...fresh(),level:3,coins:20,team:[0],heroes:[
   {...draw(4,()=>0.341),heroId:newId(),fights:3,wins:2,portraitId:12,
    title:{hasUserId:true,nickname:'云小舟',final_name:'云小舟'}}]})
 const page=readFileSync(new URL('./group-preview.html',import.meta.url))
 return {directory,preview:{identity,roster,group,page}}
}
if(process.argv[1]===fileURLToPath(import.meta.url))start({port:8461,...await demo()})
