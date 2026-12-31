import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {fresh,refresh,visit} from '../toy/progress.ts'
import {code} from '../toy/game.ts'
import {createArena,verifiedArena} from '../toy/arena-service.mjs'
import {apply,initHonor,requireRule as check,Refusal} from './actions.mjs'
import {continuity} from './continuity.mjs'
import {linkedSaves} from './linked-saves.mjs'
import {createTriad} from './triad.mjs'
const derive=promisify(scrypt)
const random=()=>randomBytes(32).toString('base64url')
const hash=value=>createHash('sha256').update(value).digest('hex')
const providers=['bilibili','hupu']
export const lifetime=7*86400
export function accounts(directory,adapters={},roster,saveCenter,botFile){
 const db=new DatabaseSync(directory+'/accounts.sqlite')
 check(!(botFile&&(roster||saveCenter)),'模拟存档不能接入真实数据库')
 const arena=createArena(directory+'/arena.sqlite',undefined,undefined,{web:true})
 db.exec(`PRAGMA busy_timeout=4000; PRAGMA journal_mode=${botFile?'DELETE':'WAL'};
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, login TEXT UNIQUE, salt TEXT, secret BLOB, rev INTEGER DEFAULT 0, state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(ticket TEXT PRIMARY KEY,owner TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS links(provider TEXT,subject TEXT,owner TEXT,PRIMARY KEY(provider,subject),UNIQUE(owner,provider));
 CREATE TABLE IF NOT EXISTS pairs(ticket TEXT PRIMARY KEY,provider TEXT,owner TEXT,expires INTEGER);`)
 const one=(sql,...args)=>db.prepare(sql).get(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 const user=id=>one('SELECT * FROM users WHERE id=?',id)
 const links=id=>db.prepare('SELECT provider FROM links WHERE owner=?').all(id).map(r=>r.provider)
 const current=token=>one('SELECT users.* FROM users JOIN sessions ON users.id=sessions.owner WHERE ticket=? AND expires>?',hash(token),Date.now())
 const live=botFile?linkedSaves({db,one,run,user,create,current,session,hash},botFile):null
 const saves=continuity({db,one,run,links,user,current,create,link,session,roster,live})
 const center=saveCenter?.({db,one,run,user,create,current,session,hash})
 const triad=createTriad(db)
 const verified=verifiedArena(arena,token=>{
   const u=live?live.player(token):current(token)
   check(u,'请重新登录',401)
   return {subject:center?.arenaId(token)??u.id,roster:JSON.parse(u.state).heroes.map(h=>({heroId:h.heroId,card:code(h)}))}
 })
 function create(name,login=null,salt=null,secret=null){
   const id='NF'+randomBytes(6).toString('hex').toUpperCase()
   run('INSERT INTO users(id,name,login,salt,secret,state) VALUES(?,?,?,?,?,?)',id,name||'江湖客'+id.slice(-4),login,salt,secret,JSON.stringify(fresh()))
   return user(id)
 }
 function session(u,old){
   const token=random()
   run('DELETE FROM sessions WHERE expires<=? OR ticket=?',Date.now(),hash(old))
   run('INSERT INTO sessions VALUES(?,?,?)',hash(token),u.id,Date.now()+lifetime*1000)
   return {cookie:token,id:u.id}
 }
 function link(provider,subject,id){
   const existing=one('SELECT owner FROM links WHERE provider=? AND subject=?',provider,subject)
   check(!existing||existing.owner===id,'该身份已绑定其他江湖号，原存档保持不变',409)
   check(existing||!links(id).includes(provider),'已关联同平台的其他账号',409)
   run('INSERT OR IGNORE INTO links VALUES(?,?,?)',provider,subject,id)
 }
 function snapshot(u){
   const save=JSON.parse(u.state)
   refresh(save);visit(save);initHonor(save)
   const linked=links(u.id)
   return {account:{...saves.details(u.id),id:u.id,name:u.name,password:!!u.login,linked,guest:!u.login&&!linked.length,
     enabled:providers.filter(p=>typeof adapters[p]==='function')},rev:u.rev,save}
 }
 async function request(path,token,input,qqIdentity){
   const u=current(token)
   if(path==='session'){
     if(!u)return roster||center?{account:null,preview:!!roster,portable:!!center}:{account:null}
     if(live)return live.snapshot(token,snapshot)
     const world=snapshot(u)
     if(center)center.decorate(token,world)
     return world
   }
   if(live&&path.startsWith('save-'))return live.request(token,path,input)
   if(live&&['collect','swap','restore'].includes(path))return live.manage(token,path,input,saves)
   if(center){
     if(path.startsWith('save-'))return center.request(path,token,input)
     check(['logout','swap','share','arena','triad','command'].includes(path),'本机模拟仅支持存档操作和游戏指令',404)
   }
   if(path==='logout'){
     check(!u||input.account===u.id,'当前账号已切换，请刷新',409)
     run('DELETE FROM sessions WHERE ticket=?',hash(token));return {cookie:''}}
   if(path==='guest'){
     check(!u,'请先退出当前账号')
     const g=create()
     if(roster?.guest)run('UPDATE users SET state=? WHERE id=?',JSON.stringify(roster.guest()),g.id)
     return session(g,token)
   }
   if(path==='register'||path==='login'){
     check(input.account===u?.id,'当前登录已变化，请刷新',409)
     const {name,password}=input
     check(typeof name==='string'&&/^[\p{L}\p{N}_-]{2,18}$/u.test(name),'江湖名限 2 至 18 个字，可用中英文、数字、横线和下划线')
     check(typeof password==='string'&&password.length>=8&&password.length<=100,'密码长度须为 8 至 100 位')
     const login=name.normalize('NFKC').toLowerCase()
     const found=one('SELECT * FROM users WHERE login=?',login)
     const salt=found?.salt??random()
     const secret=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
     if(path==='login'){
       check(!u,'请先退出当前账号')
       check(found&&timingSafeEqual(secret,found.secret),'江湖名或密码不正确',401)
       return session(found,token)
     }
     check(!one('SELECT id FROM users WHERE login=?',login),'江湖名已被使用',409)
     if(u){
       check(!saves.holder(u.id),'该游客进度已由江湖主档保管，请用 QQ 返回主档',409)
       check(current(token)?.id===u.id&&!user(u.id).login,'当前登录已变化',409)
       run('UPDATE users SET name=?,login=?,salt=?,secret=? WHERE id=?',name,login,salt,secret,u.id)
       return session(u,token)
     }
     return session(create(name,login,salt,secret),token)
   }
   if(path==='qq'||path==='qq-preview'){
     check(input.confirm===u?.id,'当前登录已变化，请刷新',409)
     return saves.qq(path,token,input,await qqIdentity())
   }
   if(['collect','swap','restore'].includes(path))return saves.manage(path,token,input)
   if(path==='exchange'||path==='pair'){
     const provider=input.provider
     check(providers.includes(provider)&&typeof adapters[provider]==='function','该平台尚未开通可信身份验证',503)
     if(path==='pair'){
       check(u?.login||u&&links(u.id).length,'请先绑定账号',401)
       check(input.account===u.id,'当前账号已切换，请刷新',409)
       const key=randomBytes(8).toString('hex')
       run('DELETE FROM pairs WHERE expires<=? OR (owner=? AND provider=?)',Date.now(),u.id,provider)
       run('INSERT INTO pairs VALUES(?,?,?,?)',hash(key),provider,u.id,Date.now()+300000)
       return {key}
     }
     check(!u,'请在目标平台会话中兑换')
     const subject=await adapters[provider](input.proof)
     check(typeof subject==='string'&&subject.length>0,'平台验证失败',401)
     if(input.key){
       const pair=one('SELECT * FROM pairs WHERE ticket=? AND expires>? AND provider=?',hash(input.key),Date.now(),provider)
       check(pair,'绑定码无效或已过期',409)
       link(provider,subject,pair.owner)
       run('DELETE FROM pairs WHERE ticket=?',pair.ticket)
     }
     const record=one('SELECT owner FROM links WHERE provider=? AND subject=?',provider,subject)
     check(record,'请在 Web 账号页生成绑定码',403)
     return session(user(record.owner),token)
   }
   check(u,'登录已过期，请重新登录',401)
   if(path==='share')return {ok:true}
   check(input.account===u.id,'当前账号已切换，请刷新',409)
   if(path==='triad'){
     const play=p=>triad(center?.arenaId(token)??p.id,JSON.parse(p.state).heroes,input.action)
     return live?live.player(token,play):play(u)
   }
   if(path==='arena'){
     try{return await verified(token,input.action)}
     catch(e){
       if(e instanceof Refusal)throw e
       if(e?.constructor?.name==='RuleError')throw new Refusal(e.message)
       throw e
     }
   }
   if(path==='command'){
     if(live)return live.command(token,input,arena)
     check(input.rev===u.rev,'存档已更新，请刷新后继续',409)
     if(center)return center.command(token,u,input.command,arena)
     const s=JSON.parse(u.state)
     const result=apply(u,s,input.command,()=>arena.totals('verified:'+u.id))
     const write=run('UPDATE users SET state=?,rev=rev+1 WHERE id=? AND rev=?',JSON.stringify(s),u.id,u.rev)
     check(write.changes===1,'存档已更新，请刷新后继续',409)
     return {rev:u.rev+1,save:s,...result}
   }
   throw new Refusal('无效接口',404)
 }
 return {request,bot:live?.bot,lockSubject:live?.lockSubject,close(){arena.close();db.close();roster?.close()}}
}
