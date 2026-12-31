import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {catalogs,fighter,validHero} from '../toy/game.ts'
import {openRoster,seedRoster} from './qq-roster.mjs'

test('QQ 旧档只读导入，按本人和原始栏位保留战斗、培养、历练与背包数据',t=>{
  const file=join(mkdtempSync(join(tmpdir(),'nf-qq-source-')),'sample.db')
  const subject='demo'
  seedRoster(file,subject)
  const before=readFileSync(file)
  assert.throws(()=>seedRoster(file,subject),{code:'EEXIST'})
  const roster=openRoster(file)
  t.after(()=>roster.close())
  const s=roster.read(subject)
  assert.deepEqual(roster.read(subject),s)
  assert.equal(roster.read('stranger'),null)
  assert.throws(()=>roster.read(''),/验证/)
  assert.deepEqual(readFileSync(file),before)
  assert.equal(s.heroes.length,5)
  // Only the server may attach a legacy stat line. Public cards must reject it.
  assert.ok(s.heroes.every(({qqFighter,...base})=>validHero(base)&&!validHero({...base,qqFighter})))
  assert.equal(new Set(s.heroes.map(h=>h.heroId)).size,5)
  assert.equal(s.heroes[s.active].rating,6)
  assert.deepEqual(s.team,[0,2,1])
  assert.equal(s.coins,3860)
  assert.deepEqual(s.bag,{star_exp_pill_s:12,martial_token_basic:4})
  assert.deepEqual(s.stars,{'1-1':3,'1-2':3,'1-3':2})
  assert.deepEqual(s.chests,['0-6'])
  assert.equal(s.energy,86)
  assert.deepEqual(s.history,{wins:60,fights:115,stages:3,points:3860,items:16,boss:'3 次挑战 · 8230 伤害'})
  const db=new DatabaseSync(file)
  t.after(()=>db.close())
  assert.equal(s.last,db.prepare('SELECT energy_updated_at FROM pve_profiles').get().energy_updated_at*1000)
  for(const row of db.prepare('SELECT * FROM fighters').all()){
    const h=s.heroes.find(x=>x.qqFighter.id===String(row.id))
    assert.deepEqual(fighter(h).stats,h.qqFighter.stats)
    assert.equal(h.title.final_name,row.name)
    assert.equal(h.exp,row.star_exp)
    assert.equal(h.fights,row.battles)
    assert.equal(h.wins,row.wins)
    assert.equal(catalogs.art[h.art].id,row.martial_art_id)
    assert.equal(catalogs.inner[h.inner].id,row.neigong_id)
    assert.equal(catalogs.step[h.step].id,row.qinggong_id)
    for(const k of ['hp','atk','def','spd','crt','eva']){
      assert.equal(h.qqFighter.stats[k],row[k])
      assert.equal(h.qqFighter.raw[k],row['raw_'+k])
    }
  }
  db.exec(`INSERT INTO user_items VALUES('demo','future_token',3);
    INSERT INTO user_items VALUES('other','star_exp_pill_s',8);
    UPDATE fighters SET raw_hp=NULL,avatar_path='/private/web-1234567890abcdef12345678.img' WHERE id=1;
    UPDATE fighters SET avatar_path='/private/other.jpg' WHERE id=3;
    UPDATE user_fighters SET user_id='other',is_active=1 WHERE slot_index=2;`)
  const next=roster.read(subject)
  assert.equal(next.heroes.length,4)
  assert.equal(roster.read('other').heroes.length,1)
  assert.deepEqual(next.team,[0,1])
  assert.equal(next.heroes[0].heroId,s.heroes[0].heroId)
  assert.ok(Object.values(next.heroes[0].qqFighter.raw).every(x=>x>0))
  assert.equal(next.heroes[0].qqFighter.portrait,'web-1234567890abcdef12345678.img')
  assert.equal(next.heroes[1].qqFighter.portrait,undefined)
  assert.ok(!JSON.stringify(next).includes('/private/'))
  assert.deepEqual(next.bag,s.bag)
  assert.equal(next.legacy.unmapped[0].item_id,'future_token')
  assert.equal(next.history.items,19)
  db.exec("INSERT INTO web_summon_previews VALUES('demo','{}',0)")
  assert.throws(()=>roster.read(subject),/召唤/)
  db.exec(`DELETE FROM web_summon_previews WHERE user_id='demo';
    INSERT INTO pve_sessions VALUES('demo','s','1-1','t',1,'[]','[]','[]','pending',NULL,1)`)
  assert.throws(()=>roster.read(subject),/历练/)
  db.exec("UPDATE pve_sessions SET status='abandoned';UPDATE fighters SET martial_art_id='future' WHERE id=1")
  assert.throws(()=>roster.read(subject),/武学无法对应/)
  assert.equal(roster.read('other').heroes.length,1)
})
