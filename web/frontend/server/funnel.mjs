import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const hour=3600_000
const stages=['short_found','short_accept','short_done','long_found','long_accept','long_done']
const file=dir=>join(dir,'visits.sqlite')
const digest=id=>createHash('sha256').update(id).digest('hex')

// Observations only. Never invalidate an already committed match on a metrics failure.
export function funnel(directory,clock=Date.now){
 let db,cleanup=0,warned=false
 try{
  db=new DatabaseSync(file(directory))
  db.exec(`CREATE TABLE IF NOT EXISTS visits(
    visitor TEXT PRIMARY KEY,source TEXT,landed INTEGER,guest INTEGER DEFAULT 0,entered INTEGER DEFAULT 0,
    opened INTEGER DEFAULT 0,first_kind TEXT,first_match TEXT,again INTEGER DEFAULT 0,copied INTEGER DEFAULT 0);
    CREATE INDEX IF NOT EXISTS by_time ON visits(landed)`)
  // Add flags without rewriting historical cohorts. Old ranked matches have unknown opponents.
  const columns=new Set(db.prepare('PRAGMA table_info(visits)').all().map(c=>c.name))
  for(const name of [...stages,'first_bot']){
   if(!columns.has(name))db.exec('ALTER TABLE visits ADD COLUMN '+name+' INTEGER')
  }
 }catch{db?.close();db=undefined;console.warn('无法初始化匿名试玩统计')}
 function record(route,{visit,command,action,letter:interaction},result){
  if(!db || typeof visit?.id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(visit.id))return
  try{
   const now=clock(),key=digest(visit.id)
   if(route==='session'){
    if(now>=cleanup){
     db.prepare('DELETE FROM visits WHERE landed<?').run(now-30*24*hour)
     cleanup=now+hour
    }
    const src=typeof visit.source==='string'&&/^(direct|(?:bili|nga|tieba|github|exp|hupu|share)[0-9]{0,4})$/.test(visit.source)?visit.source:'direct'
    db.prepare(`INSERT INTO visits(visitor,source,landed,entered) VALUES(?,?,?,?)
      ON CONFLICT(visitor) DO UPDATE SET entered=1
      WHERE excluded.entered=1 AND entered=0 AND visits.landed>=?`).run(key,src,now,Number(!!result.account),now-72*hour)
    return
   }
   const update=(fields,...values)=>db.prepare('UPDATE visits SET '+fields+' WHERE visitor=? AND landed>=?').run(...values,key,now-72*hour)
   // A guest can be created even if the browser refuses the session cookie.
   if(route==='guest')update('guest=1')
   if(route==='share'){
    if(interaction===undefined)update('copied=1')
    else if(['short','long'].includes(interaction?.kind)&&['found','accept'].includes(interaction.step)){
     const field=interaction.kind+'_'+interaction.step
     update(field+'=1')
    }
   }
   if(route==='command' && command?.[0]==='open')update('opened=1')
   const letter=route==='command' && command?.[0]==='letter' && result.save?.offlineReports?.[0]
   const triad=route==='triad' && action?.op==='fight' && result.result?.side==='a'
   const match=triad?result.result:route==='arena'?result.match:letter
   if(match && !match.practice && match.id!=null){
    const kind=triad?'triad':match.ranked?'rank':match.draft?'draft':'friend'
    const id=digest((triad?'triad:':letter?'letter:':'arena:')+match.id)
    if(letter)update('long_done=1')
    if(route==='arena'&&action?.op==='challenge'&&kind==='friend')update('short_done=1')
    update(`first_bot=CASE WHEN first_kind IS NULL THEN ? ELSE first_bot END,
      first_kind=coalesce(first_kind,?), first_match=coalesce(first_match,?),
      again=CASE WHEN first_match<>? THEN 1 ELSE again END`,match.ranked&&typeof match.bot==='boolean'?Number(match.bot):null,kind,id,id)
   }
  }catch{
   if(!warned)console.warn('匿名试玩统计写入失败，游戏继续运行')
   warned=true
  }
 }
 return {record,close:()=>db?.close()}
}

export function report(directory,hours=72,now=Date.now()){
 const db=new DatabaseSync(file(directory),{readOnly:true})
 try{
  return db.prepare(`SELECT source, count(*) AS visits, sum(guest) AS guests, sum(entered) AS entered,
   sum(opened) AS opened, count(first_kind) AS first, count(*) FILTER(WHERE first_kind='rank') AS ranked,
   count(*) FILTER(WHERE first_kind='friend') AS friends, count(*) FILTER(WHERE first_kind='draft') AS drafts,
   count(*) FILTER(WHERE first_kind='triad') AS triads,
   sum(again) AS second, sum(copied) AS copied,
   count(*) FILTER(WHERE first_kind='rank' AND first_bot=0) AS human_rank,
   count(*) FILTER(WHERE first_kind='rank' AND first_bot=1) AS bot_rank,
   ${stages.map(field=>'count('+field+') AS '+field).join(', ')}
   FROM visits WHERE landed BETWEEN ? AND ? GROUP BY source ORDER BY visits DESC`).all(now-hours*hour,now)
 }finally{db.close()}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const hours=Number(process.argv[2]??72)
 if(!Number.isFinite(hours)||hours<=0||hours>720)throw Error('统计范围为 0 至 720 小时')
 console.table(report(process.env.NFIGHT_WORLD_DIR,hours))
}
