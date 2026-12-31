import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {apply,Refusal,requireRule as check} from './actions.mjs'
import {mergeSaves,restoreFormation,settled} from './save-merge.mjs'
import {displayName} from '../toy/game.ts'

const union=(a,b)=>[...new Set([...a,...b])]
const nonce=()=>randomBytes(24).toString('hex')
const count=s=>s.heroes.length+(s.vault?.length??0)
function summary(row,s=JSON.parse(row.state)){
 return {id:row.id,name:row.name,platform:row.home,rev:row.rev,level:s.level,heroes:count(s),lineup:s.heroes.length,
   coins:s.coins,items:Object.values(s.bag).reduce((n,q)=>n+q,0),
   active:s.heroes[s.active]?displayName(s.heroes[s.active]):''}
}

// The owner is supplied by the authenticated server, never the request body.
export function saveCenter({owner,seeds,now=Date.now,live,proofs=new Map()}){
 return ({db,one,run,create,current,session,hash})=>{
  const rows=(sql,...args)=>db.prepare(sql).all(...args)
  function atomic(fn){
   if(db.isTransaction)return fn()
   db.exec('BEGIN IMMEDIATE')
   try{const result=fn();db.exec('COMMIT');return result}
   catch(e){db.exec('ROLLBACK');throw e}
  }
  if(!live?.initialized)db.exec(`
   CREATE TABLE IF NOT EXISTS nf_keys(owner TEXT PRIMARY KEY,secret BLOB NOT NULL);
   CREATE TABLE IF NOT EXISTS nf_slots(id TEXT PRIMARY KEY,owner TEXT NOT NULL,home TEXT NOT NULL,merged TEXT,UNIQUE(owner,home));
   CREATE TABLE IF NOT EXISTS nf_platforms(owner TEXT,platform TEXT,selected TEXT,arena TEXT,ledger TEXT,PRIMARY KEY(owner,platform));
   CREATE TABLE IF NOT EXISTS nf_library(owner TEXT,platform TEXT,id TEXT,PRIMARY KEY(owner,platform,id));
   CREATE TABLE IF NOT EXISTS nf_sessions(ticket TEXT PRIMARY KEY,owner TEXT,platform TEXT);
   CREATE TABLE IF NOT EXISTS nf_history(key INTEGER PRIMARY KEY,owner TEXT,target TEXT,id TEXT,rev INTEGER,at INTEGER,reason TEXT,state TEXT);
   CREATE INDEX IF NOT EXISTS nf_history_target ON nf_history(owner,target,key);
   CREATE TABLE IF NOT EXISTS nf_codes(ticket TEXT PRIMARY KEY,owner TEXT,id TEXT,rev INTEGER,expires INTEGER);
   CREATE TABLE IF NOT EXISTS nf_imports(key INTEGER PRIMARY KEY,source TEXT UNIQUE,target TEXT,at INTEGER,sourceRev INTEGER,targetRev INTEGER);
  `)
  function remember(platform,id){
   run('INSERT OR IGNORE INTO nf_library VALUES(?,?,?)',owner,platform,id)
  }
  atomic(()=>{
   run('INSERT OR IGNORE INTO nf_keys VALUES(?,?)',owner,randomBytes(32))
   for(const [platform,build] of Object.entries(seeds)){
    if(one('SELECT 1 FROM nf_slots WHERE owner=? AND home=?',owner,platform))continue
    const {name,state}=build()
    const {id}=create(name)
    run('UPDATE users SET state=? WHERE id=?',JSON.stringify(state),id)
    run('INSERT INTO nf_slots VALUES(?,?,?,NULL)',id,owner,platform)
    run('INSERT INTO nf_platforms VALUES(?,?,?,?,NULL)',owner,platform,id,id)
    remember(platform,id)
   }
  })
  const secret=one('SELECT secret FROM nf_keys WHERE owner=?',owner).secret
  const sign=value=>createHmac('sha256',secret).update('namefight/save/v1\n').update(value).digest()
  function pack(row){
   const payload=JSON.stringify({schema:1,id:row.id,name:row.name,platform:row.home,rev:row.rev,at:now(),save:JSON.parse(row.state)})
   const file=JSON.stringify({format:'NameFight',payload,signature:sign(payload).toString('hex')})
   check(Buffer.byteLength(file)<=1048576,'存档超过文件上限，请改用迁移码')
   return file
  }
  function unpack(file){
   check(typeof file==='string'&&Buffer.byteLength(file)<=1048576,'请选择 1 MB 以内的 .nfight 文件')
   let data
   try{data=JSON.parse(file)}catch{throw new Refusal('无法读取存档文件')}
   check(data?.format==='NameFight'&&typeof data.payload==='string'&&typeof data.signature==='string'&&
    /^[a-f0-9]{64}$/.test(data.signature)&&timingSafeEqual(sign(data.payload),Buffer.from(data.signature,'hex')),
    '文件未通过签名验证，请使用本人在此存档中心导出的原文件',403)
   const content=JSON.parse(data.payload)
   check(content.schema===1,'暂不支持此版本的存档')
   return content
  }
  function slot(id){
   check(typeof id==='string','请选择存档')
   const row=one('SELECT u.id,u.name,u.rev,u.state,s.home,s.merged FROM users u JOIN nf_slots s ON u.id=s.id WHERE u.id=? AND s.owner=?',id,owner)
   check(row,'该存档不属于当前玩家',403)
   check(!row.merged,'这份进度已合并，请导出合并后的最新存档',409)
   return row
  }
  function device(token){
   if(live)return one('SELECT * FROM nf_platforms WHERE owner=? AND platform=?',owner,live.platform)
   const d=one(`SELECT p.* FROM nf_sessions n JOIN nf_platforms p USING(owner,platform)
    JOIN sessions s ON s.ticket=n.ticket AND s.owner=p.selected
    WHERE n.owner=? AND n.ticket=? AND s.expires>?`,owner,hash(token),now())
   check(d,'当前端已切换存档，请重新进入',401)
   return d
  }
  function login(platform,token){
   check(typeof platform==='string'&&Object.hasOwn(seeds,platform),'未知模拟端')
   const target=one('SELECT selected FROM nf_platforms WHERE owner=? AND platform=?',owner,platform)
   const result=session(slot(target.selected),token)
   run('DELETE FROM nf_sessions WHERE NOT EXISTS (SELECT 1 FROM sessions WHERE ticket=nf_sessions.ticket)')
   run('INSERT INTO nf_sessions VALUES(?,?,?)',hash(result.cookie),owner,platform)
   return result
  }
  function backup(row,reason,target=row.id){
   run('INSERT INTO nf_history(owner,target,id,rev,at,reason,state) VALUES(?,?,?,?,?,?,?)',owner,target,row.id,row.rev,now(),reason,row.state)
  }
  function history(key,target){
   check(Number.isSafeInteger(key),'请选择备份')
   const record=one(`SELECT h.*,u.name,s.home FROM nf_history h JOIN users u ON h.id=u.id JOIN nf_slots s ON s.id=h.id
     WHERE h.owner=? AND h.key=? AND h.target=?`,owner,key,target)
   check(record,'找不到本存档的备份',404)
   return record
  }
  function write(row,s){
   const result=run('UPDATE users SET state=?,rev=rev+1 WHERE id=? AND rev=?',JSON.stringify(s),row.id,row.rev)
   check(result.changes===1,'存档已更新，请重新核对',409)
  }
  function preview(input,d,row,token){
   const t=now()
   let source,ticket,warning='',restore=false,other,merged
   check(['file','code','key','id'].filter(k=>input[k]!==undefined).length===1,'请选择一种导入方式')
   if(input.key!==undefined){
    source=history(input.key,row.id)
    restore=true
   }else if(input.file!==undefined){
    const file=unpack(input.file)
    source=slot(file.id)
    if(file.id===row.id){
     source={...source,rev:file.rev,state:JSON.stringify(file.save)}
     restore=true
    }else if(file.rev!==source.rev){
     warning='文件版本较早，仅可接入该档最新进度，不能用旧余额合并。'
    }
   }else if(input.code!==undefined){
    check(typeof input.code==='string'&&input.code.length<=48,'迁移码格式错误')
    ticket=hash(input.code.toUpperCase().replace(/[\s-]/g,''))
    const code=one('SELECT * FROM nf_codes WHERE ticket=? AND owner=? AND expires>?',ticket,owner,t)
    check(code,'迁移码无效、已使用或已过期',409)
    source=slot(code.id)
    check(source.rev===code.rev,'来源进度已变化，请重新导出',409)
   }else{
    check(typeof input.id==='string'&&one('SELECT 1 FROM nf_library WHERE owner=? AND platform=? AND id=?',owner,d.platform,input.id),'尚未收录该存档',403)
    source=slot(input.id)
   }
   const save=JSON.parse(row.state),incoming=JSON.parse(source.state)
   if(restore){
    other=restoreFormation(save,incoming)
    warning='仅恢复仍持有侠客的阵容、出战顺序和可用称号。养成、消耗、领取记录和当前余额保持不变。'
   }else{
    check(row.id!==source.id,'已在使用这份存档，无需重复导入',409)
    if(live&&d.platform==='qq'){
     settled(save)
     settled(incoming)
    }
    if(!warning)try{
     other=mergeSaves(save,incoming)
     other.origins=union(save.origins??[row.id],incoming.origins??[source.id])
     if(incoming.realmHistory)other.realmHistory={...incoming.realmHistory,...save.realmHistory}
     merged=summary(row,other)
    }catch(e){
     if(!(e instanceof Refusal))throw e
     warning=e.message+'。仍可分别保留或切换。'
    }
   }
   const modes=restore?['restore']:merged?['use','keep','merge']:['use','keep']
   for(const [k,v] of proofs)if(v.expires<=t)proofs.delete(k)
   check(proofs.size<128,'待确认的操作过多，请稍后再试',429)
   const proof=nonce()
   proofs.set(proof,{tokenHash:hash(token),id:row.id,rev:row.rev,source:source.id,sourceRev:source.rev,
     expires:t+180000,modes,ticket,other})
   return {proof,source:summary(source),merged,modes,warning}
  }
  function commit(input,d,row,token){
   const p=proofs.get(input.proof)
   check(p&&p.tokenHash===hash(token)&&p.id===row.id&&p.rev===row.rev&&p.expires>now()&&p.modes.includes(input.mode),'确认已失效，请重新核对两份存档',409)
   proofs.delete(input.proof)
   if(input.mode==='restore'){
    backup(row,'恢复前自动备份')
    write(row,p.other)
    return {ok:true}
   }
   const source=slot(p.source)
   check(source.rev===p.sourceRev,'来源存档已更新，请重新导入',409)
   if(p.ticket)check(run('DELETE FROM nf_codes WHERE owner=? AND ticket=? AND expires>?',owner,p.ticket,now()).changes===1,'迁移码已使用或过期',409)
   if(input.mode==='keep'){
    remember(d.platform,source.id)
    return {ok:true}
   }
   if(input.mode==='use'){
    backup(row,'切换前自动备份')
    remember(d.platform,source.id)
    run('UPDATE nf_platforms SET selected=? WHERE owner=? AND platform=?',source.id,owner,d.platform)
    if(live){
     run('UPDATE users SET rev=max(rev,?)+1 WHERE id=?',row.rev,source.id)
     return {ok:true}
    }
    run('DELETE FROM sessions WHERE ticket IN (SELECT ticket FROM nf_sessions WHERE owner=? AND platform=?)',owner,d.platform)
    return login(d.platform,token)
   }
   backup(row,'合并前 · 当前存档')
   backup(source,'合并前 · 来源存档',row.id)
   write(row,p.other)
   run('INSERT INTO nf_imports(source,target,at,sourceRev,targetRev) VALUES(?,?,?,?,?)',source.id,row.id,now(),source.rev,row.rev)
   run('UPDATE nf_slots SET merged=? WHERE id=?',row.id,source.id)
   run('UPDATE nf_platforms SET selected=? WHERE selected=? AND owner=?',row.id,source.id,owner)
   run('INSERT OR IGNORE INTO nf_library SELECT owner,platform,? FROM nf_library WHERE owner=? AND id=?',row.id,owner,source.id)
   run('DELETE FROM nf_library WHERE owner=? AND id=?',owner,source.id)
   if(live)run('UPDATE users SET rev=max(rev,?)+1 WHERE id=?',source.rev,row.id)
   else run('DELETE FROM sessions WHERE owner=?',source.id)
   run('DELETE FROM nf_codes WHERE id=?',source.id)
   return {ok:true}
  }
  function request(path,token,input){
   return atomic(()=>{
    const u=current(token)
    check(!live||path!=='save-login','未知存档操作',404)
    if(!live&&path==='save-login'&&!u){
     check(!input.account,'会话已更新，请刷新',409)
     return login(input.platform,token)
    }
    const d=device(token)
    const row=slot(d.selected)
    check(input.account===(live?owner:d.selected)&&input.rev===row.rev,'存档已更新，请刷新后继续',409)
    switch(path){
     case 'save-status':return summary(row)
     case 'save-login':return login(input.platform,token)
     case 'save-backup':backup(row,'手动备份');return {ok:true}
     case 'save-list':{
      const others=rows('SELECT id FROM nf_library WHERE owner=? AND platform=? AND id<>?',owner,d.platform,row.id).map(r=>summary(slot(r.id)))
      const records=rows('SELECT key FROM nf_history WHERE owner=? AND target=? ORDER BY key DESC LIMIT 40',owner,row.id)
      return {others,history:records.map(({key})=>{
       const r=history(key,row.id)
       return {...summary(r),key,at:r.at,reason:r.reason}
      })}
     }
     case 'save-export':{
      if(input.kind==='file')return {file:pack(row)}
      check(input.kind==='code','未知导出方式')
      const text=randomBytes(8).toString('hex').toUpperCase(),expires=now()+600000
      run('DELETE FROM nf_codes WHERE expires<=? OR id=?',now(),row.id)
      run('INSERT INTO nf_codes VALUES(?,?,?,?,?)',hash(text),owner,row.id,row.rev,expires)
      return {code:text.match(/.{4}/g).join('-'),expires}
     }
     case 'save-inspect':return preview(input,d,row,token)
     case 'save-apply':return commit(input,d,row,token)
     default:throw new Refusal('未知存档操作',404)
    }
   })
  }
  // Arena claims belong to the platform, even after switching active saves.
  function decorate(token,world){
   const d=device(token)
   Object.assign(world,{portable:true})
   Object.assign(world.account,{platform:d.platform,portable:true,preview:true,guest:false,qqHistory:world.save.realmHistory?.qq?.history})
   if(d.ledger)world.save.arenaLedger=JSON.parse(d.ledger)
  }
  function command(token,u,command,arena){
   return atomic(()=>{
    const d=device(token),s=JSON.parse(u.state)
    if(d.ledger)s.arenaLedger=JSON.parse(d.ledger)
    const result=apply(u,s,command,()=>arena.totals('verified:'+d.arena))
    const {arenaLedger,...state}=s
    write(live?{...u,id:d.selected}:u,state)
    if(arenaLedger)run('UPDATE nf_platforms SET ledger=? WHERE owner=? AND platform=?',JSON.stringify(arenaLedger),owner,d.platform)
    return {rev:u.rev+1,save:s,...result}
   })
  }
  return {request,decorate,command,arenaId:token=>device(token).arena}
 }
}
