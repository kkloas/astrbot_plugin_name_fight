import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {fighter,fullName,validHero} from '../toy/game.ts'
import {fresh,itemKeys,maxEnergy,reconcileSkillChoice,slots} from '../toy/progress.ts'
import {chapters,stages} from '../toy/pve.ts'
import {requireRule as check} from './actions.mjs'
import {rosterSnapshot} from './qq-roster.mjs'

const stats=['hp','atk','def','spd','crt','eva']
const statValues=s=>stats.map(k=>s[k])
const isCount=n=>Number.isSafeInteger(n)&&n>=0
const allCards=s=>[...s.heroes,...(s.vault??[])]
const stale='群内进度已更新，请重新读取存档'
const unauthorized='侠客归属冲突，未切换存档'
const stageIds=new Set(stages.map(s=>s.id))

// The bot updates energy_updated_at on every read at full stamina.
// An observation alone must not invalidate an outstanding transfer.
function stamp(q){
 return createHash('sha256').update(JSON.stringify({...q,last:q.energy===maxEnergy?0:q.last})).digest('hex')
}

// Reproduce the six raw rolls from game.ts for subsequent Bot training.
// Legacy cards without these rolls use the Bot's own raw-stat fallback.
function baseRolls(h){
 if(h.imprint)return statValues(h.imprint.raw)
 if(h.legacy||h.rating===undefined)return stats.map(()=>null)
 let x=h.seed+1
 const roll=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
 for(let i=0;i<5;i++)roll()
 return [[110,190],[42,96],[32,88],[22,64],[6,26],[6,24]].map(([a,b])=>a+Math.floor(roll()*(b-a+1)))
}

function portraitKey({portrait,portraitRevision}){
 return portrait&&portrait+'@'+(portraitRevision??'missing')
}

function combine(h,known,native){
 if(!known)return h
 // A Web mirror selects built-in art without deleting the user's original
 // Bot image. Only suppress that exact image until the next avatar change.
 const current=portraitKey(h.qqFighter)
 if(known.hiddenAvatar&&(known.hiddenAvatar===current||known.hiddenAvatar===h.qqFighter.portrait)){
  // Upgrade a legacy filename-only marker on the first read.
  h.hiddenAvatar=current
  delete h.qqFighter.portrait
 }
 if(native)return {...h,portraitId:known.portraitId??h.portraitId}
 // A Web seed, name and portrait are not reproducible from a Bot row alone.
 const card={...known,fights:h.fights,wins:h.wins,exp:h.exp}
 const f=fighter(known),actual=fighter(h)
 delete card.qqFighter
 if(h.hiddenAvatar)card.hiddenAvatar=h.hiddenAvatar
 else delete card.hiddenAvatar
 if(f.stars!==h.rating||!!known.ascended!==h.ascended){
  if(known.rating===undefined)card.legacy=true
  card.rating=h.rating
  card.ascended=h.ascended
 }
 if(f.martialArt.id!==actual.martialArt.id)card.art=h.art
 if(f.neigong.id!==actual.neigong.id)card.inner=h.inner
 if(f.qinggong.id!==actual.qinggong.id)card.step=h.step
 if(!isDeepStrictEqual(fighter(card).stats,h.qqFighter.stats)||h.qqFighter.portrait){
  // A training operation may have changed the rolls or rounding. Preserve
  // the authoritative six values, and don't issue an inaccurate PvP code.
  card.qqFighter={...h.qqFighter,art:card.art,inner:card.inner,step:card.step}
 }
 return card
}

// db is accounts.sqlite with the bot's fighters.db attached as "bot".
// The caller guards the complete operation with BEGIN IMMEDIATE and persists
// the normalized Web state before COMMIT. All SQL explicitly names its schema.
export function qqLive(db){
 const one=(sql,...args)=>db.prepare(sql).get(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 db.exec(`CREATE TABLE IF NOT EXISTS main.nf_qq_cards(
   fighter INTEGER PRIMARY KEY,subject TEXT NOT NULL,hero TEXT NOT NULL UNIQUE,card TEXT)`)
 const owner=(id)=>one('SELECT * FROM main.nf_qq_cards WHERE fighter=?',id)
 function read(subject,prior){
  const q=rosterSnapshot(db,subject,true)
  if(!q){
   check(!prior?.qqStamp,stale,409)
   return prior?structuredClone(prior):null
  }
  const base=fresh()
  const previous=new Map(allCards(prior??base).map(h=>[h.heroId,h]))
  const s={...base,...prior,qqStamp:stamp(q),coins:q.coins,signed:q.signed,energy:q.energy,
   last:q.energy===maxEnergy&&prior?.energy===maxEnergy?prior.last:q.last,
   team:q.team,active:q.active,stars:q.stars,chests:q.chests,bag:{...base.bag,...q.bag},
   realmHistory:{...prior?.realmHistory,qq:{history:q.history,legacy:q.legacy}}}
  if(q.qqPending)s.qqPending=q.qqPending
  else delete s.qqPending
  s.heroes=q.heroes.map(h=>{
   const link=owner(h.qqFighter.id)
   check(!link||link.subject===subject,unauthorized,409)
   const native=!link||link.hero===h.heroId
   if(link)h.heroId=link.hero
   return combine(h,previous.get(h.heroId)??(link?.card&&JSON.parse(link.card)),native)
  })
  const ids=new Set(s.heroes.map(h=>h.heroId))
  if(s.vault)s.vault=s.vault.filter(h=>!ids.has(h.heroId))
  // A retired offer stays spent, just like one dropped by the player.
  reconcileSkillChoice(s,prior)
  return JSON.parse(JSON.stringify(s))
 }
 function mapCard(subject,id,h){
  const existing=owner(id)
  check(!existing||existing.subject===subject&&existing.hero===h.heroId,unauthorized,409)
  run(`INSERT INTO main.nf_qq_cards(fighter,subject,hero,card) VALUES(?,?,?,?)
   ON CONFLICT(fighter) DO UPDATE SET card=excluded.card`,id,subject,h.heroId,h.qqFighter&&!existing?.card?null:JSON.stringify(h))
 }
 function storeCard(subject,h){
  const f=fighter(h)
  const link=one('SELECT * FROM main.nf_qq_cards WHERE hero=?',h.heroId)
  const values=[...statValues(f.stats),f.martialArt.id,f.neigong.id,f.qinggong.id,
   f.stars,h.exp??0,Number(!!h.ascended),h.fights,h.wins]
  check(values.slice(0,6).every(n=>n>0&&Number.isFinite(n))&&isCount(h.fights)&&isCount(h.wins)&&h.wins<=h.fights&&isCount(h.exp??0),'侠客属性或战绩异常',409)
  if(link){
   check(link.subject===subject&&(!h.qqFighter||String(link.fighter)===h.qqFighter.id),unauthorized,409)
   const row=one(`SELECT f.id,f.name,u.user_id,f.martial_art_id FROM bot.fighters f
     LEFT JOIN bot.user_fighters u ON u.fighter_name=f.name WHERE f.id=?`,link.fighter)
   check(row&&(row.user_id===null||row.user_id===subject),unauthorized,409)
   run(`UPDATE bot.fighters SET hp=?,atk=?,def=?,spd=?,crt=?,eva=?,martial_art_id=?,neigong_id=?,qinggong_id=?,
     star_rating=?,star_exp=?,breakthrough_stage=?,battles=?,wins=?,
     martial_reroll_count=martial_reroll_count+? WHERE id=?`,...values,Number(f.martialArt.id!==row.martial_art_id),row.id)
   mapCard(subject,row.id,h)
   return row.name
  }
  check(!h.qqFighter&&validHero(h),unauthorized,409)
  const name=fullName(h)
  check(name&&name.trim()&&!one('SELECT 1 FROM bot.fighters WHERE name=?',name),'群内已有同名侠客，请保留原档并调整阵容',409)
  const result=run(`INSERT INTO bot.fighters(name,hp,atk,def,spd,crt,eva,martial_art_id,neigong_id,qinggong_id,
    star_rating,star_exp,breakthrough_stage,battles,wins,base_star_rating,raw_hp,raw_atk,raw_def,raw_spd,raw_crt,raw_eva)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,name,...values,h.ascended?5:f.stars,...baseRolls(h))
  mapCard(subject,result.lastInsertRowid,h)
  return name
 }
 function syncRoster(subject,q,s){
  const ids=allCards(s).map(h=>h.heroId)
  check(s.heroes.length<=slots&&ids.every(id=>typeof id==='string'&&id)&&ids.length===new Set(ids).size&&
    isCount(s.active)&&s.active<Math.max(1,s.heroes.length)&&s.team.length<=3&&new Set(s.team).size===s.team.length&&
    s.team.every(i=>isCount(i)&&s.heroes[i]),'出战阵容或侠客标识异常',409)
  const previous=q?.heroes??[]
  for(const h of previous)if(!owner(h.qqFighter.id))mapCard(subject,Number(h.qqFighter.id),h)
  const names=s.heroes.map(h=>storeCard(subject,h))
  const old=previous.map(h=>h.qqFighter)
  // Preserve any gaps in physical slot numbers when not changing formation.
  const unchanged=old.length===names.length&&old.every((x,i)=>x.name===names[i])
  const positions=names.map((_,i)=>unchanged?old[i].slot:i+1)
  if(!unchanged){
   // The Python repository revives this legacy table when the last active
   // roster disappears. A detached hero must not silently return on restart.
   if(!names.length)run('DELETE FROM bot.user_profiles WHERE user_id=?',subject)
   else run('UPDATE bot.user_profiles SET fighter_name=? WHERE user_id=?',names[s.active],subject)
   for(const x of old)if(!names.includes(x.name)){
    // Detach only the ownership slot. The original fighter, avatar, name
    // reservation, scores and mapping remain for the vault or another save.
    run('DELETE FROM bot.user_fighters WHERE user_id=? AND fighter_name=?',subject,x.name)
   }
   run('UPDATE bot.user_fighters SET slot_index=-slot_index WHERE user_id=?',subject)
  }
  names.forEach((name,i)=>{
   const active=Number(s.active===i)
   if(old.some(x=>x.name===name)){
    run('UPDATE bot.user_fighters SET slot_index=?,is_active=? WHERE user_id=? AND fighter_name=?',positions[i],active,subject,name)
   }else run('INSERT INTO bot.user_fighters(user_id,fighter_name,slot_index,is_active) VALUES(?,?,?,?)',subject,name,positions[i],active)
  })
  return s.team.map(i=>positions[i])
 }
 function write(subject,before,after){
  check(db.isTransaction,'同步存档需要事务',409)
  const q=rosterSnapshot(db,subject,true)
  check(!q?.qqPending,q?.qqPending,409)
  check(q?before?.qqStamp===stamp(q):!before?.qqStamp,stale,409)
  check(isCount(after.coins)&&isCount(after.energy)&&after.energy<=maxEnergy&&isCount(after.last)&&
   itemKeys.every(k=>isCount(after.bag[k])),'积分、物品或体力异常',409)
  for(const h of after.heroes){
   const old=before?.heroes.find(hero=>hero.heroId===h.heroId)
   if(old?.qqFighter?.portrait&&!h.qqFighter?.portrait&&old.portraitId!==h.portraitId)
     h.hiddenAvatar=portraitKey(old.qqFighter)
  }
  const team=syncRoster(subject,q,after)
  run(`INSERT INTO bot.user_wallets(user_id,points,last_signin_date) VALUES(?,?,?)
   ON CONFLICT(user_id) DO UPDATE SET points=excluded.points,last_signin_date=excluded.last_signin_date`,
   subject,after.coins,[q?.signed??'',after.signed??''].sort().at(-1))
  for(const id of itemKeys){
   if((q?.bag[id]??0)===after.bag[id])continue
   run(`INSERT INTO bot.user_items(user_id,item_id,quantity) VALUES(?,?,?)
    ON CONFLICT(user_id,item_id) DO UPDATE SET quantity=excluded.quantity`,subject,id,after.bag[id])
  }
  run(`INSERT INTO bot.pve_profiles(user_id,energy,energy_updated_at,team_slot1,team_slot2,team_slot3) VALUES(?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET energy=excluded.energy,energy_updated_at=excluded.energy_updated_at,
    team_slot1=excluded.team_slot1,team_slot2=excluded.team_slot2,team_slot3=excluded.team_slot3`,
    subject,after.energy,Math.floor(after.last/1000),team[0]??null,team[1]??null,team[2]??null)
  const time=Math.floor(Date.now()/1000)
  for(const [stage,n] of Object.entries(after.stars)){
   check(stageIds.has(stage)&&isCount(n)&&n<=3,'未识别的历练记录',409)
   if((q?.stars[stage]??0)>=n)continue
   run(`INSERT INTO bot.pve_stage_progress(user_id,stage_id,best_stars,clear_count,first_cleared_at,last_cleared_at)
     VALUES(?,?,?,1,?,?) ON CONFLICT(user_id,stage_id) DO UPDATE SET best_stars=excluded.best_stars,
     clear_count=clear_count+1,last_cleared_at=excluded.last_cleared_at`,subject,stage,n,time,time)
  }
  for(const key of after.chests){
   const [index,n]=key.split('-').map(Number),chapter=chapters[index]
   check(chapter?.chests.some(c=>c.stars===n),'未识别的章节奖励',409)
   run('INSERT OR IGNORE INTO bot.pve_chapter_rewards(user_id,chapter_id,star_threshold,claimed_at) VALUES(?,?,?,?)',subject,chapter.id,n,time)
  }
  const normalized=read(subject,after)
  delete after.qqPending
  delete after.choice
  Object.assign(after,normalized)
  return after
 }
 return {read,write}
}
