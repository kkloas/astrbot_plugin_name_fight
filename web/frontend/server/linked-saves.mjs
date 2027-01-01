import {statSync} from 'node:fs'
import {isAbsolute} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {saveCenter} from './save-center.mjs'
import {qqLive} from './qq-live.mjs'
import {identifyRoster} from '../toy/progress.ts'
import {requireRule as check} from './actions.mjs'

// Login and arena identities remain stable. The selected game slot may change.
// The bot's existing tables are authoritative for the active group slot.
export function linkedSaves(ctx,file){
 const {db,one,run,user,create,current}=ctx
 check(isAbsolute(file)&&statSync(file).isFile(),'需要现有的群侠客数据库')
 db.prepare('ATTACH DATABASE ? AS bot').run(file)
 check(one("SELECT 1 FROM bot.sqlite_master WHERE type='table' AND name='user_fighters'"),'群数据库未初始化')
 check(['delete','persist','truncate'].includes(one('PRAGMA bot.journal_mode').journal_mode),
   '共享存档需要群库使用回滚日志模式，未改动原库')
 const bridge=qqLive(db)
 const proofs=new Map()
 let initialized=false
 const select=(owner,platform)=>one('SELECT * FROM nf_platforms WHERE owner=? AND platform=?',owner,platform)
 const subjectOf=owner=>one("SELECT subject FROM links WHERE owner=? AND provider='qq'",owner)?.subject
 function transaction(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const value=fn();db.exec('COMMIT');initialized=true;return value}
  catch(e){db.exec('ROLLBACK');throw e}
 }
 function centerFor(owner,platform){
  return saveCenter({owner,seeds:{},proofs,live:{platform,initialized}})(ctx)
 }
 function addSlot(owner,platform,id,ledger=null){
  run('INSERT INTO nf_slots VALUES(?,?,?,NULL)',id,owner,platform)
  run('INSERT INTO nf_platforms VALUES(?,?,?,?,?)',owner,platform,id,owner,ledger)
  run('INSERT OR IGNORE INTO nf_library VALUES(?,?,?)',owner,platform,id)
 }
 function advance(id,rev){
  run('UPDATE users SET rev=max(rev,?)+1 WHERE id=?',rev,id)
 }
 function sync(owner,subject){
  if(!select(owner,'web')){
   const web=JSON.parse(user(owner).state)
   addSlot(owner,'web',owner,web.arenaLedger?JSON.stringify(web.arenaLedger):null)
   if(web.arenaLedger||web.heroes.some(h=>h.heroId==null)){
    identifyRoster(web)
    delete web.arenaLedger
    run('UPDATE users SET state=? WHERE id=?',JSON.stringify(web),owner)
   }
  }
  if(!subject)return
  const group=select(owner,'qq')
  if(!group){
   const initial=bridge.read(subject,null)
   const web=user(owner)
   const prior=JSON.parse(web.state)
   const unused=s=>!s||(!s.heroes.length&&!s.vault?.length&&!s.coins&&s.level===1&&!s.xp&&
    s.packs===10&&!s.signed&&!s.pending&&!s.summon&&!s.forged&&!s.choice&&!s.qqPending&&
    !s.honor&&!s.chests.length&&!Object.keys(s.stars).length&&!Object.values(s.bag).some(Boolean))
   if(unused(initial)&&unused(prior)){
    // The first character should immediately appear at both entrances.
    run("INSERT INTO nf_platforms VALUES(?,'qq',?,?,NULL)",owner,owner,owner)
    run("INSERT INTO nf_library VALUES(?,'qq',?)",owner,owner)
    if(initial){
     const connected=bridge.read(subject,prior)
     run('UPDATE users SET state=? WHERE id=?',JSON.stringify(connected),owner)
    }
    return {id:owner,state:initial,original:user(owner).state}
   }
   const copy=create(web.name)
   if(initial)run('UPDATE users SET state=? WHERE id=?',JSON.stringify(initial),copy.id)
   addSlot(owner,'qq',copy.id)
   run("INSERT INTO nf_library VALUES(?,'web',?)",owner,copy.id)
   run("INSERT INTO nf_library VALUES(?,'qq',?)",owner,owner)
   // A brand new group profile does not replace an existing Web adventure.
   if(initial?.heroes.length){
    run("UPDATE nf_platforms SET selected=? WHERE owner=? AND platform='web'",copy.id,owner)
    advance(copy.id,web.rev)
   }
   return {id:copy.id,state:initial,original:user(copy.id).state}
  }
  const prior=user(group.selected)
  const state=JSON.parse(prior.state)
  const latest=bridge.read(subject,state)
  check(latest,'群存档暂时不可用，请稍后重试',409)
  if(!isDeepStrictEqual(state,JSON.parse(JSON.stringify(latest)))){
   run('UPDATE users SET state=?,rev=rev+1 WHERE id=?',JSON.stringify(latest),prior.id)
  }
  return {id:prior.id,state:latest,original:user(prior.id).state}
 }
 function flush(owner,subject,before){
  if(!subject)return
  const dest=user(select(owner,'qq').selected)
  if(dest.id===before.id&&dest.state===before.original)return
  const state=JSON.parse(dest.state)
  check(!before.state?.qqPending&&!state.qqPending,'请先完成群里的待选操作或历练',409)
  bridge.write(subject,before.state,state)
  run('UPDATE users SET state=? WHERE id=?',JSON.stringify(state),dest.id)
 }
 function open(actor,platform,fn){
  check(actor,'请先登录江湖号',401)
  const owner=actor.id
  return transaction(()=>{
   const center=centerFor(owner,platform)
   const subject=subjectOf(owner)
   const before=sync(owner,subject)
   const d=select(owner,platform)
   const row=user(d.selected)
   const player={...actor,saveId:row.id,rev:row.rev,state:row.state}
   const out=fn(player,center,d)
   flush(owner,subject,before)
   if(out?.save&&out.rev>player.rev&&subject&&select(owner,'qq').selected===player.saveId){
    const latest=JSON.parse(user(player.saveId).state)
    if(out.save.arenaLedger)latest.arenaLedger=out.save.arenaLedger
    out.save=latest
   }
   return out
  })
 }
 function loginInfo(subject,bound){
  if(bound){
   centerFor(bound,'web')
   sync(bound,subject)
   const row=user(select(bound,'web').selected)
   return {group:true,state:JSON.parse(row.state),rev:row.rev}
  }
  const state=bridge.read(subject,null)
  return state?.heroes.length?{group:true,state}:null
 }
 function snapshot(token,render){
  return open(current(token),'web',(player,center,d)=>{
   const result=render(player)
   if(d.ledger)result.save.arenaLedger=JSON.parse(d.ledger)
   const home=one('SELECT home FROM nf_slots WHERE id=?',d.selected).home
   Object.assign(result.account,{saveId:d.selected,unified:true,platform:home,botActive:select(player.id,'qq')?.selected===d.selected,
     qqHistory:result.save.realmHistory?.qq?.history})
   return result
  })
 }
 function bot(input){
  const {subject,action}=input
  check(typeof subject==='string'&&/^\d{5,15}$/.test(subject),'请使用本人 QQ 私聊',403)
  check(['status','list','backup','export','inspect','apply'].includes(action),'不支持此指令')
  const binding=one("SELECT owner FROM links WHERE provider='qq' AND subject=?",subject)
  check(binding,'请先在网页版用本人的 QQ 完成群验证',403)
  const actor=user(binding.owner)
  return open(actor,'qq',(p,c)=>{
   const {id,code,key,mode,proof}=input
   return c.request('save-'+action,'bot:'+actor.id,{account:p.id,rev:p.rev,id,code,key,mode,proof,kind:'code'})
  })
 }
 return {loginInfo,snapshot,bot,
  lockSubject:token=>{
   const actor=current(token)
   return actor&&subjectOf(actor.id)
  },
  player:(token,read=p=>p)=>open(current(token),'web',read),
  manage:(token,path,input,saves)=>open(current(token),'web',p=>saves.manage(path,token,input,p)),
  request:(token,path,input)=>open(current(token),'web',(_,c)=>c.request(path,token,input)),
  command:(token,input,arena)=>{
   // Commit the authoritative QQ refresh (including retired offers) even
   // when its newer revision prevents the Web command from running.
   const result=open(current(token),'web',(p,c)=>
    p.rev===input.rev?c.command(token,p,input.command,arena):null)
   check(result,'存档已更新，请刷新后继续',409)
   return result
  }}
}
