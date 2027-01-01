import {medals} from '../realm/honor.ts'
import {hasNamesake,itemKeys,slots} from '../toy/progress.ts'
import {initHonor,requireRule as check} from './actions.mjs'

const union=(a,b)=>[...new Set([...a,...b])]
const latest=(a='',b='')=>a>b?a:b
function sum(a,b){
  check([a,b,a+b].every(v=>Number.isSafeInteger(v)&&v>=0),'积分或物品数量异常，未合并',409)
  return a+b
}

function roster(s){
  check(Array.isArray(s.heroes)&&s.heroes.length<=slots&&Array.isArray(s.vault??[]),'出战阵容异常',409)
  const byId=new Map()
  for(const h of [...s.heroes,...s.vault??[]]){
    check(typeof h?.heroId==='string'&&h.heroId.trim()&&!byId.has(h.heroId),'存档中有缺失或重复的侠客编号',409)
    byId.set(h.heroId,h)
  }
  return byId
}

export function settled(s){
  check(!s.qqPending,s.qqPending,409)
  check(!s.pending&&!s.hand&&!s.forged&&!s.summon&&!s.summonHand,'请先完成开包或召唤',409)
  check(!s.choice,'请先完成武学选择',409)
  check(s.pveSession?.status!=='pending','请先结束进行中的历练',409)
}

// The team and active slot are indices into a roster, not permanent identities.
function matchFormation(s,source){
  const indices=new Map(s.heroes.map((h,i)=>[h.heroId,i]))
  const slot=i=>indices.get(source.heroes[i]?.heroId)
  s.active=slot(source.active)??0
  s.team=[...new Set(source.team.map(slot).filter(i=>i!==undefined))].slice(0,3)
}

function ownsTitle(h,title){
  return medals.some(([key,name])=>name===title&&h.claimed.includes(key))
}

function mergeHonors(s,other){
  // Normalize both ledgers to the later recorded day, independent of wall time.
  const day=latest(s.honor?.day,other.honor?.day)
  const h=initHonor(s,day),b=initHonor(other,day)
  for(const key of ['earned','claimed','arts','paid'])h[key]=union(h[key],b[key])
  h.opens=Math.max(h.opens,b.opens)
  for(const key of Object.keys(h.daily))h.daily[key]=Math.max(h.daily[key],b.daily[key])
  if(!h.title&&ownsTitle(h,b.title))h.title=b.title
}

// Never drop a second hero just because two independent saves chose the same name.
export function fillLineup(primary,incoming){
  const heroes=[...primary],vault=[]
  for(const h of incoming){
    if(heroes.length>=slots||hasNamesake(heroes,h))vault.push(h)
    else heroes.push(h)
  }
  return {heroes,vault}
}

// Caller verifies ownership and retires the source in the same transaction.
// Never add a balance from an unverified file or a second revision of a save.
export function mergeSaves(main,incoming){
  settled(main)
  settled(incoming)
  const s=structuredClone(main),other=structuredClone(incoming)
  const own=roster(s)
  roster(other)
  mergeHonors(s,other)
  const isNew=h=>!own.has(h.heroId)
  const lineup=fillLineup(s.heroes,other.heroes.filter(isNew))
  s.heroes=lineup.heroes
  s.vault=[...(s.vault??[]),...lineup.vault,...(other.vault??[]).filter(isNew)]
  if(!main.heroes.length)matchFormation(s,other)
  // Preview offers cost nothing, and their slot numbers can become stale.
  delete s.mirrorPreview

  s.coins=sum(s.coins,other.coins)
  check(Object.keys(other.bag).every(k=>itemKeys.includes(k)),'有尚未适配的物品，请保留原档',409)
  for(const item of itemKeys)s.bag[item]=sum(s.bag[item]??0,other.bag[item]??0)
  if(other.level>s.level||other.level===s.level&&other.xp>s.xp){
    s.level=other.level
    s.xp=other.xp
  }
  for(const key of ['packs','fatePacks','nextFateLevel','days']){
    check([s[key],other[key]].every(n=>Number.isSafeInteger(n)&&n>=0),'请先升级存档再合并',409)
    s[key]=Math.max(s[key],other[key])
  }
  for(const [stage,n] of Object.entries(other.stars))s.stars[stage]=Math.max(s.stars[stage]??0,n)
  s.chests=union(s.chests,other.chests)
  s.signed=latest(s.signed,other.signed)
  if(other.firstJourney||other.trainedToday||s.trainedToday)s.firstJourney=true
  if(other.supportClaimed)s.supportClaimed={...s.supportClaimed,...other.supportClaimed}
  if(other.visited>s.visited){
    s.visited=other.visited
    s.trainedToday=other.trainedToday
    s.duelsToday=other.duelsToday
  }else if(other.visited===s.visited){
    s.trainedToday||=other.trainedToday
    s.duelsToday=Math.max(s.duelsToday,other.duelsToday)
  }
  return s
}

// Recovery changes placement only. Even a signed backup is not authority to
// undo a purchase, resurrect a removed fighter, or recover spent rewards.
export function restoreFormation(current,backup){
  settled(current)
  const s=structuredClone(current)
  const own=roster(s),history=roster(backup)
  const {heroes:first}=fillLineup([],backup.heroes.map(h=>own.get(h.heroId)).filter(Boolean))
  check(first.length||!s.heroes.length,'历史阵容中已没有可用的出战侠客',409)
  s.heroes=first
  for(const h of first)own.delete(h.heroId)
  s.vault=union(history.keys(),own.keys()).map(id=>own.get(id)).filter(Boolean)
  matchFormation(s,backup)
  if(s.honor&&backup.honor&&(!backup.honor.title||ownsTitle(s.honor,backup.honor.title)))
    s.honor.title=backup.honor.title
  delete s.mirrorPreview
  return s
}
