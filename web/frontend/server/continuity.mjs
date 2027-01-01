import {createHash,randomBytes} from 'node:crypto'
import {fresh,hasNamesake,identifyRoster,slots} from '../toy/progress.ts'
import {fillLineup} from './save-merge.mjs'
import {requireRule as check} from './actions.mjs'

// An import is a cutover, never a recurring balance top-up. The original
// source stays read-only. Web and the local group simulator use one ledger.
function importSave(web,old){
 check(!web.choice&&!web.summon,'请先处理待选武学或特殊召唤，再接入群存档',409)
 delete web.mirrorPreview
 identifyRoster(web)
 const all=[...old.heroes,...web.heroes,...web.vault??[]]
 check(all.every(h=>h.heroId)&&new Set(all.map(h=>h.heroId)).size===all.length,'侠客记录冲突，未改动存档',409)
 check(old.heroes.length<=slots,'旧队伍超出栏位，请先核对存档',409)
 const stars={...web.stars}
 for(const [key,n] of Object.entries(old.stars))stars[key]=Math.max(n,stars[key]||0)
 const {heroes,vault}=old.heroes.length?fillLineup(old.heroes,web.heroes):{heroes:web.heroes,vault:[]}
 return {...web,heroes,vault:[...vault,...web.vault??[]],stars,
   active:old.heroes.length?old.active:web.active,team:old.heroes.length?old.team:web.team,
   coins:old.coins,bag:{...fresh().bag,...old.bag},
   chests:[...new Set([...web.chests,...old.chests])],
   signed:[web.signed,old.signed||''].sort().at(-1),energy:old.energy,last:old.last}
}

export function continuity({db,one,run,links,user,current,create,link,session,roster,live}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS guest_saves(guest TEXT PRIMARY KEY,owner TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS by_holder ON guest_saves(owner);
 CREATE TABLE IF NOT EXISTS cutovers(owner TEXT PRIMARY KEY,at INTEGER NOT NULL,revision INTEGER NOT NULL,
   previous TEXT NOT NULL,original TEXT NOT NULL,history TEXT NOT NULL);`)
 const proofs=new Map()
 const guest=u=>u&&!u.login&&!links(u.id).length
 const holder=id=>one('SELECT owner FROM guest_saves WHERE guest=?',id)?.owner
 const binding=subject=>one("SELECT owner FROM links WHERE provider='qq' AND subject=?",subject)?.owner
 function atomic(fn){
   if(db.isTransaction)return fn()
   db.exec('BEGIN IMMEDIATE')
   try{const result=fn();db.exec('COMMIT');return result}
   catch(e){db.exec('ROLLBACK');throw e}
 }
 function save(u,s){
   const result=run('UPDATE users SET state=?,rev=rev+1 WHERE id=? AND rev=?',JSON.stringify(s),u.saveId??u.id,u.rev)
   check(result.changes===1,'存档已更新，请刷新后继续',409)
 }
 function details(id){
   const archives=db.prepare('SELECT id,name,state,rev FROM users JOIN guest_saves ON id=guest WHERE owner=?').all(id).map(u=>{
     const {heroes,vault=[],coins,level}=JSON.parse(u.state)
     return {id:u.id,name:u.name,heroes:[...heroes,...vault],coins,level,rev:u.rev}
   })
   const row=one('SELECT history FROM cutovers WHERE owner=?',id)
   return {archives,parked:!!holder(id),qqHistory:row?JSON.parse(row.history):undefined,preview:!!roster}
 }
 function qq(path,token,input,q){
   check(q?.userId,'请先完成 QQ 群验证',401)
   return atomic(()=>{
     const u=current(token)
     check(input.confirm===u?.id,'当前登录已变化，请刷新',409)
     const subject=String(q.userId),bound=binding(subject)
     const old=roster&&!(bound&&one('SELECT 1 FROM cutovers WHERE owner=?',bound))?roster.read(subject):null
     const incoming=live?.loginInfo(subject,bound)
     const canBind=u&&!(guest(u)&&(old||incoming?.group))&&!links(u.id).includes('qq')
     const target=bound?user(bound):canBind?u:null
     const source=u&&JSON.parse(u.state)
     const web=target?JSON.parse(target.state):fresh()
     const switching=!!u&&target?.id!==u.id
     const name=target?.name||q.displayName?.slice(0,18)||'江湖客'
     // Full stamina refreshes its clock on a read. The Bot fingerprint ignores
     // that clock, but still covers roster, rewards, equipment and progress.
     const digest=createHash('sha256').update(JSON.stringify([token,u?.rev,subject,target?.id,target?.rev,bound,name,old,
       incoming?.state?.qqStamp,incoming?.rev])).digest('hex')
     const now=Date.now()
     if(path==='qq-preview'){
       for(const [key,p] of proofs)if(p.until<=now)proofs.delete(key)
       check(proofs.size<4096,'登录请求过多，请稍后再试',429)
       const proof=randomBytes(24).toString('hex')
       proofs.set(proof,{digest,until:now+180000})
       const shown=incoming?.state??web
       return {proof,name,linked:!!bound,switching,heroes:shown.heroes.length+(shown.vault?.length??0)+(old?.heroes.length??0),
        webCoins:old?web.coins:undefined,coins:old?.coins??shown.coins,
        guestHeroes:(source?.heroes.length??0)+(source?.vault?.length??0),guestCoins:source?.coins??0}
     }
     if(input.proof!==undefined||roster||switching||u&&holder(u.id)){
       const p=proofs.get(input.proof)
       check(p?.until>now&&p.digest===digest,'存档已变化或确认已过期，请重新预览。该身份可能已绑定其他江湖号',409)
       proofs.delete(input.proof)
     }
     const player=target||create(name)
     if(u&&holder(u.id))check(holder(u.id)===player.id,'此游客档已托管，只能返回原主账号',409)
     link('qq',subject,player.id)
     if(old){
       const history={...old.history,webCoins:web.coins,webItems:Object.values(web.bag).reduce((a,n)=>a+n,0)}
       run('INSERT INTO cutovers VALUES(?,?,?,?,?,?)',player.id,now,player.rev,player.state,JSON.stringify(old),JSON.stringify(history))
       save(player,importSave(web,old))
     }
     if(switching&&guest(u)){
       run('INSERT OR IGNORE INTO guest_saves VALUES(?,?)',u.id,player.id)
       run('DELETE FROM sessions WHERE owner=?',u.id)
       // Invalidate other devices' archive summaries, even for a returning guest.
       run('UPDATE users SET rev=rev+1 WHERE id=?',player.id)
     }
     return session(player,token)
   })
 }
 function manage(path,token,input,selected){
   return atomic(()=>{
     const u=selected??current(token)
     check(u&&input.account===u.id&&input.rev===u.rev,'存档已更新，请刷新后继续',409)
     const s=JSON.parse(u.state)
     if(path==='swap'){
       const {slot,heroId}=input
       const i=s.vault?.findIndex(h=>h.heroId===heroId)??-1
       check(typeof heroId==='string'&&i>=0&&Number.isInteger(slot)&&slot>=0&&slot<slots&&slot<=s.heroes.length,'请选择有效的侠客和栏位')
       check(!s.choice,'请先处理待选武学')
       check(!hasNamesake(s.heroes,s.vault[i],slot),'同名侠客不能同时出战，请调换同名侠客')
       delete s.mirrorPreview
       const prior=s.heroes[slot]
       s.heroes[slot]=s.vault.splice(i,1)[0]
       if(prior)s.vault.push(prior)
       else if(s.team.length<3)s.team.push(slot)
     }else{
       check(typeof input.source==='string'&&holder(input.source)===u.id,'未找到该游客存档',403)
       const from=user(input.source)
       check(input.sourceRev===from.rev,'游客进度已更新，请刷新后重新确认',409)
       check(guest(from),'游客身份已变化',409)
       if(path==='restore'){
         run('DELETE FROM sessions WHERE owner=?',from.id)
         run('UPDATE users SET rev=rev+1 WHERE id=?',u.id)
         return session(from,token)
       }
       const src=JSON.parse(from.state)
       check(!src.choice,'请先切回游客档处理待选武学')
       delete src.mirrorPreview
       identifyRoster(s)
       identifyRoster(src)
       const incoming=[...src.heroes,...src.vault??[]]
       check(incoming.length,'没有可收入收藏的侠客')
       const ids=[...s.heroes,...s.vault??[],...incoming].map(h=>h.heroId)
       check(ids.every(Boolean)&&new Set(ids).size===ids.length,'侠客记录冲突，未改动存档',409)
       s.vault=[...s.vault??[],...incoming]
       src.heroes=[];src.active=0;src.team=[];src.vault=[]
       save(from,src)
       run('DELETE FROM sessions WHERE owner=?',from.id)
     }
     save(u,s)
     return {ok:true}
   })
 }
 return {details,qq,manage,holder}
}
