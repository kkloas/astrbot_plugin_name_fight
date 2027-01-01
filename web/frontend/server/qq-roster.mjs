import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {lstatSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {dirname,resolve} from 'node:path'
import {catalogs,portraitCount,validHero} from '../toy/game.ts'
import {itemKeys,maxEnergy,slots} from '../toy/progress.ts'
import {chapters,stages} from '../toy/pve.ts'
import rules from '../toy/rules.json' with {type:'json'}
import {requireRule as check} from './actions.mjs'

const keys=['hp','atk','def','spd','crt','eva']
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0)
const digest=s=>createHash('sha256').update(s).digest('hex')
// Same fallback as FighterRepository._resolve_raw_stats for early rows with no raw columns.
function rawStats(row,{art,inner,step}){
  if(keys.every(k=>row['raw_'+k]>0))return Object.fromEntries(keys.map(k=>[k,row['raw_'+k]]))
  const m=catalogs.art[art].stat_modifiers,n=catalogs.inner[inner],q=catalogs.step[step]
  const div=(v,...factors)=>Math.max(1,factors.reduce((x,f)=>x/Math.max(.01,f??1),v))
  return {hp:div(row.hp,rules.HP_BATTLE_SCALE,n.hp_multiplier),atk:div(row.atk,m.atk),
    def:div(row.def,n.def_multiplier),spd:div(row.spd,q.spd_multiplier,m.spd),
    crt:div(row.crt,m.crt),eva:div(row.eva-(q.eva_bonus??0),m.eva)}
}

// Both uploaders reuse the same basename for every portrait of a fighter.
// Check the local avatar directory only, never a path supplied by a save.
function portraitVersion(database,filename){
  if(!database||!filename)return
  try{
    const file=lstatSync(resolve(dirname(database),'avatars',filename),{bigint:true})
    if(file.isFile())return digest([file.ino,file.size,file.mtimeNs,file.ctimeNs].join(':')).slice(0,16)
  }catch{
    // Old or relocated saves can outlive their images.
  }
}

function hero(row,database){
  check(row.id&&row.name,'QQ 侠客资料缺失，请先核对原档',409)
  const id=String(row.id)
  const hash=digest('name-fight/qq/fighters/'+id)
  const heroId=[hash.slice(0,8),hash.slice(8,12),'8'+hash.slice(13,16),'a'+hash.slice(17,20),hash.slice(20,32)].join('-')
  const loadout={rating:row.star_rating??3,ascended:row.breakthrough_stage>0,
    art:catalogs.art.findIndex(s=>s.id===row.martial_art_id),
    inner:catalogs.inner.findIndex(s=>s.id===row.neigong_id),
    step:catalogs.step.findIndex(s=>s.id===row.qinggong_id)}
  const stats=Object.fromEntries(keys.map(k=>[k,row[k]]))
  const h={heroId,seed:parseInt(hash.slice(0,8),16)%10000,alias:0,hp:0,atk:0,spd:0,...loadout,
    title:{hasUserId:true,nickname:row.name,final_name:row.name},
    exp:row.star_exp??0,fights:row.battles??0,wins:row.wins??0}
  check(validHero(h)&&keys.every(k=>Number.isFinite(stats[k])&&stats[k]>0),'QQ 侠客的属性或武学无法对应，已暂停迁移',409)
  const filename=row.avatar_path?.split(/[\\/]/).pop()
  const portrait=/^(?:web-)?[a-f0-9]{24}\.img$/.test(filename)?filename:undefined
  const portraitRevision=portraitVersion(database,portrait)
  h.portraitId=1+parseInt(hash.slice(8,16),16)%portraitCount
  h.qqFighter={id,name:row.name,stats,raw:rawStats(row,loadout),...loadout,portrait,portraitRevision,
    baseRating:row.base_star_rating,level:row.level,exp:row.exp,rerolls:row.martial_reroll_count,
    weapon:row.weapon_id,slot:row.slot_index}
  return h
}

// Both readers project exactly the same rows. Never resolve a Bot table
// through SQLite's attachment search order.
export function rosterSnapshot(db,subject,live=false){
    check(typeof subject==='string'&&subject.trim(),'请先验证 QQ 账号',401)
    const schema=live?'bot':'main'
    const all=sql=>db.prepare(sql).all(subject)
    const rows=all(`SELECT f.*,u.is_active,u.slot_index FROM ${schema}.user_fighters u
      LEFT JOIN ${schema}.fighters f ON u.fighter_name=f.name WHERE u.user_id=? ORDER BY u.slot_index`)
    const [wallet]=all(`SELECT points,last_signin_date FROM ${schema}.user_wallets WHERE user_id=?`)
    const inventory=all(`SELECT item_id,quantity FROM ${schema}.user_items WHERE user_id=? ORDER BY item_id`)
    const [pve]=all(`SELECT energy,energy_updated_at,team_slot1,team_slot2,team_slot3 FROM ${schema}.pve_profiles WHERE user_id=?`)
    const progress=all(`SELECT stage_id,best_stars,clear_count,first_cleared_at,last_cleared_at FROM ${schema}.pve_stage_progress WHERE user_id=? ORDER BY stage_id`)
    const rewards=all(`SELECT chapter_id,star_threshold,claimed_at FROM ${schema}.pve_chapter_rewards WHERE user_id=? ORDER BY chapter_id,star_threshold`)
    const bosses=all(`SELECT boss_id,total_damage,attempts,last_attempt_at FROM ${schema}.group_boss_contributions WHERE user_id=? ORDER BY boss_id`)
    const waiting=all(`SELECT 1 FROM ${schema}.web_loadout_choices WHERE user_id=?`).length||
      all(`SELECT 1 FROM ${schema}.web_summon_previews WHERE user_id=?`).length
    const pending=waiting?'请先在 QQ 江湖完成待选武学或召唤，再迁移存档':
      all(`SELECT 1 FROM ${schema}.pve_sessions WHERE user_id=? AND status='pending'`).length?
        '请先在 QQ 江湖结束进行中的历练，再迁移存档':''
    check(live||!pending,pending,409)
    if(!pending&&!rows.length&&!wallet&&!inventory.length&&!pve&&!progress.length&&!rewards.length&&!bosses.length)return null
    check(rows.length<=slots&&sum(rows,'is_active')<=1&&rows.every(r=>
      Number.isInteger(r.slot_index)&&r.slot_index>=1&&r.slot_index<=slots&&[0,1].includes(r.is_active)),
      'QQ 阵容异常，请先核对原档',409)
    const database=db.location(schema)
    const heroes=rows.map(row=>hero(row,database))
    const active=Math.max(0,rows.findIndex(r=>r.is_active))
    const team=[...new Set([pve?.team_slot1,pve?.team_slot2,pve?.team_slot3]
      .map(slot=>rows.findIndex(r=>r.slot_index===slot)).filter(i=>i>=0))]
    const coins=wallet?.points??0
    check([coins,...inventory.map(r=>r.quantity)].every(n=>Number.isSafeInteger(n)&&n>=0),'QQ 背包或积分数据异常',409)
    check(progress.every(r=>Number.isInteger(r.best_stars)&&r.best_stars>=0&&r.best_stars<=3)&&
      (!pve||(Number.isInteger(pve.energy)&&pve.energy>=0&&pve.energy<=maxEnergy&&
        Number.isSafeInteger(pve.energy_updated_at*1000)&&pve.energy_updated_at>=0)),'QQ 历练进度或体力数据异常',409)
    const bag=Object.fromEntries(inventory.filter(r=>itemKeys.includes(r.item_id)).map(r=>[r.item_id,r.quantity]))
    const stars=Object.fromEntries(progress.filter(r=>stages.some(s=>s.id===r.stage_id)).map(r=>[r.stage_id,r.best_stars]))
    const chests=rewards.flatMap(r=>{
      const i=chapters.findIndex(c=>c.id===r.chapter_id)
      return chapters[i]?.chests.some(c=>c.stars===r.star_threshold)?[i+'-'+r.star_threshold]:[]
    })
    const history={fights:sum(heroes,'fights'),wins:sum(heroes,'wins'),points:coins,items:sum(inventory,'quantity'),
      stages:progress.filter(r=>r.best_stars>0).length,
      boss:bosses.length?sum(bosses,'attempts')+' 次挑战 · '+sum(bosses,'total_damage')+' 伤害':'尚未挑战'}
    return {heroes,active,team,coins,bag,signed:wallet?.last_signin_date??'',stars,chests,...(pending?{qqPending:pending}:{}),
      energy:pve?.energy??maxEnergy,last:(pve?.energy_updated_at??0)*1000,history,
      legacy:{progress,rewards,bosses,unmapped:inventory.filter(r=>!itemKeys.includes(r.item_id))}}
}

export function openRoster(file){
  const db=new DatabaseSync(file,{readOnly:true,timeout:3000})
  db.exec('PRAGMA query_only=ON')
  return {read(subject){
    db.exec('BEGIN')
    try{return rosterSnapshot(db,subject)}finally{db.exec('ROLLBACK')}
  },close(){db.close()}}
}

// Generate with the bot's own schema and attribute calculations. Exclusive creation
// also prevents FighterRepository from copying an existing installation's old DB.
export function seedRoster(file,subject){
  const path=resolve(file)
  writeFileSync(path,'',{flag:'wx',mode:0o600})
  execFileSync('python',['-B','-c',`
from pathlib import Path
from database import FighterRepository
import sys,time
repo = FighterRepository(Path(sys.argv[1]))
uid = sys.argv[2]
for name, stars in [('沈照月',6),('陆听泉',5),('顾惊鸿',4.5),('柳行舟',4),('叶南风',3.5)]:
    repo.create_fighter_for_user(uid,name,forced_base_star=stars)
now = int(time.time())
with repo._connect() as db:
    db.execute('UPDATE user_fighters SET is_active=(slot_index=1) WHERE user_id=?',(uid,))
    db.execute('UPDATE fighters SET wins=15-id,battles=20+id,star_exp=CASE WHEN star_rating<5 THEN 30 ELSE 0 END')
    db.execute('INSERT INTO user_wallets(user_id,points) VALUES(?,?)',(uid,3860))
    db.executemany('INSERT INTO user_items VALUES(?,?,?)',[(uid,'star_exp_pill_s',12),(uid,'martial_token_basic',4)])
    db.execute('INSERT INTO pve_profiles VALUES(?,86,?,1,3,2)',(uid,now))
    db.executemany('INSERT INTO pve_stage_progress VALUES(?,?,?,1,?,?)',[(uid,'1-'+str(i),s,now,now) for i,s in enumerate([3,3,2],1)])
    db.execute('INSERT INTO pve_chapter_rewards VALUES(?,?,6,?)',(uid,'chapter_1',now))
    db.execute('INSERT INTO group_boss_contributions(boss_id,group_id,user_id,total_damage,attempts) VALUES(1,?,?,8230,3)',('demo',uid))
`,path,subject],{cwd:new URL('../../../',import.meta.url),env:{...process.env,PYTHONUTF8:'1'},windowsHide:true})
}
