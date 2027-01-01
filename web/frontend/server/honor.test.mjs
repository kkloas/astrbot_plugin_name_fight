import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {accounts} from './accounts.mjs'
import {apply,initHonor} from './actions.mjs'
import {beijingDay,honorInfo,progress} from '../realm/honor.ts'
import {code,draw} from '../toy/game.ts'
import {day,fresh,sign} from '../toy/progress.ts'

test('sign-in uses Beijing midnight and never goes back to an earlier day',()=>{
 const midnight=Date.parse('2027-01-01T16:00:00Z')
 assert.equal(day(midnight-1),'2027-01-01')
 assert.equal(day(midnight),'2027-01-02')
 const save={...fresh(),signed:'9999-12-31'}
 assert.equal(sign(save),undefined)
 assert.equal(save.signed,'9999-12-31')
 assert.equal(save.coins,0)
})

function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'nf-honors-'))
  const db=accounts(dir)
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
  return db.request
}

test('Web medals and titles are earned on the server, persist and cannot pay twice',async t=>{
  const request=fixture(t)
  const {id:account,cookie}=await request('guest','',{})
  const issue=(rev,...command)=>request('command',cookie,{account,rev,command})
  const session=()=>request('session',cookie,{})
  assert.equal(honorInfo((await session()).save).payable,false)
  await assert.rejects(issue(0,'honor','first'),/尚未达成/)
  await assert.rejects(issue(0,'honor','__proto__'),/尚未达成/)
  const opened=await issue(0,'open','trio')
  assert.equal(honorInfo(opened.save).payable,true)
  const resumed=await issue(1,'open','trio')
  assert.equal(resumed.save.honor.opens,1)
  await assert.rejects(issue(2,'wear','first'),/请先领取/)
  const paid=await issue(2,'honor','first',1e9)
  assert.equal(paid.save.coins,opened.save.coins+10)
  await assert.rejects(issue(2,'honor','first'),/已更新/)
  await assert.rejects(issue(3,'honor','first'),/已领取/)
  await issue(3,'wear','first')
  const saved=(await session()).save
  assert.equal(honorInfo(saved).title,'初入江湖')
  await assert.rejects(issue(4,'honor','open','2000-01-01'),/今日任务已更新/)
  const daily=await issue(4,'honor','open',saved.honor.day)
  assert.equal(daily.save.coins,paid.save.coins+10)
  await assert.rejects(issue(5,'honor','open',saved.honor.day),/已领取/)
  assert.equal((await issue(5,'wear','first')).save.honor.title,'')
})

test('old rosters grant only provable milestones and new draws record candidates before selection',t=>{
  const s=fresh()
  s.heroes=[{...draw(6),ascended:true,fights:0,wins:0}]
  const h=initHonor(s)
  assert.equal(h.opens,0)
  assert.deepEqual(h.earned,['first','rise'])
  assert.equal(h.arts.length,1)
  const rolls=[.99995,.999,.2]
  t.mock.method(Math,'random',()=>rolls.shift()??.25)
  apply({},s,['open','trio'])
  assert.deepEqual(h.earned,['first','rise','lucky','born','double'])
  apply({},s,['discard'])
  apply({},s,['open','trio'])
  assert.equal(h.opens,2)
  assert.equal(progress(h,'ten'),2)
  assert.equal(progress(h,'fifty'),2)
  s.level=10
  s.bag.special_summon_token=1
  apply({},s,['open','special'])
  apply({},s,['open','special'])
  assert.equal(h.opens,3)
})

test('daily tasks measure successful actions, reset at Beijing midnight and preserve titles',t=>{
  const then=Date.UTC(2026,11,31,15,59)
  t.mock.method(Date,'now',()=>then)
  const s=fresh()
  s.heroes=[{...draw(2),fights:0,wins:0}]
  s.team=[0]
  const h=initHonor(s)
  assert.equal(h.day,'2026-12-31')
  apply({},s,['open','trio'])
  apply({},s,['honor','first'])
  apply({},s,['wear','first'])
  apply({},s,['feed','star_exp_pill_s'])
  assert.equal(h.daily.train,0)
  s.bag.star_exp_pill_s=1
  apply({},s,['feed','star_exp_pill_s'])
  for(let i=0;i<3;i++)apply({},s,['pve',0,0,false])
  const totals={uid:1,coins:0,xp:0,fighters:[],lastRankAt:then-86400_000}
  apply({},s,['credit',{lastRankAt:then}],()=>totals)
  assert.equal(progress(h,'all'),3)
  assert.throws(()=>apply({},s,['honor','all',h.day]),/尚未达成/)
  apply({},s,['credit'],()=>({...totals,lastRankAt:then,lastHumanWinAt:then,wonRevenge:true}))
  assert(h.earned.includes('win')&&h.earned.includes('revenge'))
  const before=s.coins
  for(const key of ['open','train','fight','journey','all'])apply({},s,['honor',key,h.day])
  assert.equal(s.coins,before+70)
  initHonor(s,beijingDay(then+60_000))
  assert.equal(h.day,'2027-01-01')
  assert.equal(progress(h,'all'),0)
  assert.deepEqual(h.paid,[])
  assert.equal(h.title,'初入江湖')
  assert.deepEqual(h.claimed,['first'])
})

test('verified Web ranking counts only the attacker toward daily play, including repeat credit',async t=>{
  const request=fixture(t)
  async function player(){
    const {id:account,cookie}=await request('guest','',{})
    let rev=0
    async function cmd(...command){
      const state=await request('command',cookie,{account,rev,command})
      rev=state.rev
      return state.save
    }
    const arena=action=>request('arena',cookie,{account,action})
    await cmd('open','trio')
    await cmd('name',0,false)
    const hero=(await cmd('forge',['@'],false)).heroes[0]
    const card=code(hero),heroId=hero.heroId
    const ticket=(await arena({op:'publish',card,heroId})).lobby.stand.ticket
    return {cmd,arena,card,heroId,ticket}
  }
  const a=await player(),b=await player()
  const {match}=await a.arena({op:'rank',ticket:a.ticket,card:a.card,heroId:a.heroId,target:b.ticket,request:'honor-01'})
  const s=await a.cmd('credit')
  assert.equal(s.honor.daily.fight,1)
  assert.equal(s.honor.earned.includes('win'),match.victor==='a')
  const paid=await a.cmd('honor','fight',s.honor.day)
  assert.equal((await a.cmd('credit')).coins,paid.coins)
  const defender=await b.cmd('credit')
  assert.equal(defender.honor.daily.fight,0)
  assert.equal(defender.honor.earned.includes('win'),false)
})
