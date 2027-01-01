import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {draw,fighter,newId} from '../toy/game.ts'
import {fresh} from '../toy/progress.ts'
import {apply} from './actions.mjs'
import {seedRoster} from './qq-roster.mjs'
import {qqLive} from './qq-live.mjs'

const uid='100001'
function fixture(t){
 const directory=mkdtempSync(join(tmpdir(),'nf-bot-live-'))
 const file=join(directory,'fighters.db')
 seedRoster(file,uid)
 const db=new DatabaseSync(join(directory,'accounts.sqlite'))
 db.prepare('ATTACH DATABASE ? AS bot').run(file)
 // Shadow names in the Web DB must not interfere with the Bot tables.
 db.exec("CREATE TABLE main.fighters(k);CREATE TABLE main.user_wallets(k);CREATE TABLE main.user_items(k)")
 const live=qqLive(db)
 t.after(()=>db.close())
 function write(before,after,subject=uid){
  db.exec('BEGIN IMMEDIATE')
  try{
   live.write(subject,before,after)
   assert.deepEqual(live.read(subject,after),after)
   assert.equal(JSON.stringify(live.read(subject,after)),JSON.stringify(after))
   db.exec('COMMIT')
   return after
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 function viaBot(body){
  return execFileSync('python',['-B','-c',`
import sys
from pathlib import Path
from database import FighterRepository
r=FighterRepository(Path(sys.argv[1]))
uid=sys.argv[2]
${body}`,file,uid],{cwd:new URL('../../../',import.meta.url),env:{...process.env,PYTHONUTF8:'1'},windowsHide:true}).toString()
 }
 return {db,live,write,viaBot}
}
function webHero(name){
 return {...draw(3.5,()=>.29),heroId:newId(),fights:13,wins:3,exp:40,portraitId:17,
   title:{hasUserId:true,nickname:name,final_name:name}}
}
test('legacy skill offers follow a moved fighter and survive changes to other skills',t=>{
 const {db,live,write,viaBot}=fixture(t)
 const start=live.read(uid,null),s=structuredClone(start)
 apply({},s,['buy','martial_token_choice'])
 apply({},s,['reroll','art',true])
 write(start,s)
 const {slot,skill,options}=s.choice
 const prior=s.heroes[slot]
 s.choice={slot,skill,options}
 viaBot(`r.buy_item(uid,'martial_token_type')
r.reroll_loadout_random(uid,'沈照月','neigong','martial_token_type')`)
 db.exec("UPDATE bot.user_fighters SET slot_index=-slot_index WHERE slot_index IN (1,2);UPDATE bot.user_fighters SET slot_index=3+slot_index WHERE slot_index<0")
 const moved=live.read(uid,s)
 assert.equal(moved.choice.slot,1)
 assert.equal(moved.heroes[1].heroId,prior.heroId)
 assert.notEqual(moved.heroes[1].inner,prior.inner)
 assert.deepEqual(moved.choice.options,options)
 const chosen=structuredClone(moved)
 apply({},chosen,['choose',options[0]])
 assert.equal(chosen.heroes[1].art,options[0])
 assert.equal(chosen.heroes[1].inner,moved.heroes[1].inner)
 viaBot("r.reroll_martial_random(uid,'沈照月','martial_token_basic')")
 assert.equal(live.read(uid,s).choice,undefined)
 assert.equal(live.read(uid,moved).choice,undefined)
})

test('write-back cannot reintroduce a retired offer after normalization',t=>{
 const {live,write}=fixture(t)
 const start=live.read(uid,null),s=structuredClone(start)
 apply({},s,['buy','martial_token_choice'])
 apply({},s,['reroll','art',true])
 write(start,s)
 const changed=structuredClone(s)
 changed.heroes[0].art=changed.choice.options[0]
 const stale=structuredClone(changed)
 assert.throws(()=>apply({},stale,['choose',stale.choice.options[1]]),e=>e.status===409&&/候选已失效/.test(e.message))
 assert.equal(stale.heroes[0].art,changed.heroes[0].art)
 write(s,changed)
 assert.equal(changed.choice,undefined)
})

test('live QQ and Web exchange exact roster, wallet, purchases, skills, progression and teams',t=>{
 const {db,live,write,viaBot}=fixture(t)
 db.exec(`INSERT INTO bot.user_items VALUES('${uid}','future_item',88); INSERT INTO bot.user_wallets VALUES('other',172,'');
  UPDATE bot.fighters SET avatar_path='/faces/web-1234567890abcdef12345678.img' WHERE id=1;`)
 const start=live.read(uid,null)
 assert.equal(start.coins,3860)
 assert.equal(start.heroes[0].rating,6)
 assert.equal(start.realmHistory.qq.history.fights,115)
 const after=structuredClone(start)
 after.level=17
 after.stars['1-4']=2
 after.active=3
 after.team=[1,0,3]
 apply({},after,['buyPack'])
 apply({},after,['feed','star_exp_pill_s',false])
 write(start,after)
 assert.equal(db.prepare('SELECT avatar_path FROM bot.fighters WHERE id=1').get().avatar_path,'/faces/web-1234567890abcdef12345678.img')
 assert.equal(db.prepare("SELECT quantity FROM bot.user_items WHERE item_id='future_item'").get().quantity,88)
 assert.equal(db.prepare("SELECT points FROM bot.user_wallets WHERE user_id='other'").get().points,172)
 assert.equal(db.prepare("SELECT count(*) n FROM main.fighters").get().n,0)
 viaBot(`
assert r.get_active_fighter(uid)['name']=='柳行舟'
assert r.get_user_wallet(uid)['points']==3840
assert next(i['quantity'] for i in r.get_user_items(uid) if i['item_id']=='star_exp_pill_s')==11
with r._connect() as db:
    assert tuple(db.execute("SELECT team_slot1,team_slot2,team_slot3 FROM pve_profiles WHERE user_id=?",(uid,)).fetchone())==(2,1,4)
    assert db.execute("SELECT best_stars FROM pve_stage_progress WHERE stage_id='1-4'").fetchone()[0]==2
r.set_active_fighter(uid,'叶南风')
r.feed_fighter_star_exp(uid,'叶南风','star_exp_pill_s')
r.claim_daily_signin(uid,'2026-12-31')
`)
 assert.throws(()=>write(after,structuredClone(after)),/进度已更新/)
 const next=live.read(uid,after)
 assert.equal(next.active,4)
 assert.equal(next.coins,3890)
 assert.equal(next.signed,'2026-12-31')
 assert.equal(next.level,17)
 assert.equal(next.bag.star_exp_pill_s,10)
 assert.ok(next.heroes[4].exp>after.heroes[4].exp)
 assert.deepEqual(next.team,after.team)
 assert.deepEqual(next,live.read(uid,next))
 const blank=write(next,fresh())
 assert.equal(blank.signed,next.signed)
 assert.deepEqual(blank.stars,next.stars)
 assert.deepEqual(blank.chests,next.chests)
 assert.equal(blank.heroes.length,0)
 assert.equal(blank.coins,0)
 assert.equal(db.prepare("SELECT quantity FROM bot.user_items WHERE item_id='future_item'").get().quantity,88)
 db.exec("UPDATE bot.pve_profiles SET energy_updated_at=energy_updated_at+10")
 assert.deepEqual(live.read(uid,blank),blank)
 const back=write(blank,structuredClone(next))
 assert.deepEqual(back.heroes,next.heroes)
 assert.equal(back.coins,next.coins)
})
test('switching to another save and back preserves reserve identities, private attributes and scores',t=>{
 const {db,live,write,viaBot}=fixture(t)
 const original=live.read(uid,null)
 const web=webHero('周怀远')
 const target={...fresh(),heroes:[web],team:[0],coins:623}
 db.exec(`INSERT INTO bot.fighter_scores(group_id,fighter_name,wins,battles) VALUES('group','沈照月',7,9)`)
 write(original,target)
 assert.deepEqual(target.heroes[0],web)
 assert.equal(live.read(uid,null).heroes[0].heroId,web.heroId)
 assert.equal(db.prepare('SELECT count(*) n FROM bot.fighters').get().n,6)
 viaBot(`
assert [h['name'] for h in r.get_user_fighters(uid)]==['周怀远']
assert r.get_active_fighter(uid)['stats']==${JSON.stringify(fighter(web).stats)}
assert r.get_user_wallet(uid)['points']==623
`)
 assert.throws(()=>write(null,{...fresh(),heroes:[original.heroes[0]]},'stranger'),/归属冲突/)
 assert.throws(()=>write(null,{...fresh(),heroes:[webHero('沈照月')]},'stranger'),/同名/)
 const back=write(target,structuredClone(original))
 assert.deepEqual(back.heroes,original.heroes)
 assert.equal(db.prepare('SELECT wins FROM bot.fighter_scores').get().wins,7)
 const swap=structuredClone(back)
 swap.vault=[swap.heroes[0]]
 swap.heroes[0]=web
 write(back,swap)
 assert.equal(swap.vault[0].heroId,original.heroes[0].heroId)
 assert.deepEqual(swap.heroes[0],web)
 assert.deepEqual(fighter(swap.heroes[0]).stats,fighter(web).stats)
 assert.equal(db.prepare('SELECT count(*) n FROM bot.fighters').get().n,6)
 // A Bot avatar adds an exact stat line to a Web card. Repeated lookup
 // must not regenerate its original seed or portrait from the SQL row ID.
 viaBot(`
r.set_fighter_avatar_path(uid,'周怀远','web-111111111111111111111111.img')
r.feed_fighter_star_exp(uid,'周怀远','star_exp_pill_s')
`)
 const trained=live.read(uid,swap)
 assert.equal(trained.heroes[0].qqFighter.portrait,'web-111111111111111111111111.img')
 assert.equal(trained.heroes[0].seed,web.seed)
 assert.deepEqual(trained.heroes[0].title,web.title)
 assert.equal(trained.heroes[0].heroId,web.heroId)
 assert.equal(trained.heroes[0].portraitId,web.portraitId)
 assert.ok(trained.heroes[0].exp>web.exp)
 assert.deepEqual(live.read(uid,trained),trained)
 write(trained,structuredClone(trained))
 assert.equal(live.read(uid,null).heroes[0].seed,web.seed)
 const mirror=structuredClone(trained)
 apply({},mirror,['buy','portrait_mirror'])
 apply({},mirror,['previewMirror',0])
 const next=mirror.mirrorPreview.options[0]
 apply({},mirror,['mirror',0,next])
 write(trained,mirror)
 assert.equal(mirror.heroes[0].portraitId,next)
 assert.equal(mirror.heroes[0].qqFighter?.portrait,undefined)
 assert.equal(db.prepare("SELECT avatar_path FROM bot.fighters WHERE name='周怀远'").get().avatar_path,
  'web-111111111111111111111111.img')
})
test('a new upload at the same Bot path supersedes the Web mirror',t=>{
 const {db,live,write}=fixture(t)
 const avatars=join(dirname(db.location('bot')),'avatars')
 mkdirSync(avatars)
 const filename='111111111111111111111111.img'
 const path=join(avatars,filename)
 writeFileSync(path,'first')
 db.prepare('UPDATE bot.fighters SET avatar_path=? WHERE id=1').run(path)
 const before=live.read(uid,null)
 const original=before.heroes[0].qqFighter.portraitRevision
 assert.ok(original)
 const after=structuredClone(before)
 apply({},after,['buy','portrait_mirror'])
 apply({},after,['previewMirror',0])
 apply({},after,['mirror',0,after.mirrorPreview.options[0]])
 write(before,after)
 assert.equal(after.heroes[0].qqFighter.portrait,undefined)
 writeFileSync(path,'replacement')
 const current=live.read(uid,after)
 assert.equal(current.heroes[0].qqFighter.portrait,filename)
 assert.notEqual(current.heroes[0].qqFighter.portraitRevision,original)
 assert.equal(current.heroes[0].hiddenAvatar,undefined)
})

test('pending Bot decisions and incomplete adventures block writes and any partial updates roll back',t=>{
 const {db,live,write}=fixture(t)
 assert.equal(live.read('new',null),null)
 const base=fresh()
 assert.deepEqual(live.read('new',base),base)
 write(base,{...base,heroes:[webHero('一叶舟')],team:[0]},'new')
 const initial=live.read(uid,null)
 assert.throws(()=>live.write(uid,initial,initial),/事务/)
 db.exec(`INSERT INTO bot.web_summon_previews VALUES('${uid}','{}',0)`)
 const pending=live.read(uid,initial)
 assert.match(pending.qqPending,/召唤/)
 assert.throws(()=>write(pending,initial),/召唤/)
 db.exec(`DELETE FROM bot.web_summon_previews;INSERT INTO bot.pve_sessions VALUES('${uid}','s','1-1','t',1,'[]','[]','[]','pending',NULL,1)`)
 assert.match(live.read(uid,initial).qqPending,/历练/)
 assert.throws(()=>write(initial,initial),/历练/)
 db.exec("UPDATE bot.pve_sessions SET status='abandoned'")
 const invalid={...initial,heroes:[webHero('江风')],coins:222,team:[0],stars:{'unknown':3}}
 assert.throws(()=>write(initial,invalid),/历练/)
 assert.deepEqual(live.read(uid,initial),initial)
 assert.equal(db.prepare("SELECT 1 FROM bot.fighters WHERE name='江风'").get(),undefined)
})
