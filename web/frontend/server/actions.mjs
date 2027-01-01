import {medals,tasks,beijingDay,freshDay,progress} from '../realm/honor.ts'
import * as game from '../toy/game.ts'
import * as p from '../toy/progress.ts'
import * as journey from '../toy/pve.ts'
import {readLetter,reportText,publicCard} from '../toy/letters.ts'

export class Refusal extends Error {
  constructor(message,status=400){super(message);this.status=status}
}
export function requireRule(ok,message='操作无效，请刷新后重试',status=400){
  if(!ok)throw new Refusal(message,status)
}
// Old saves have no draw history. Grant only what the retained roster proves.
function mark(h,key){
  if(!h.earned.includes(key))h.earned.push(key)
}
function recordRoster(h,heroes){
  for(const hero of heroes){
    const f=game.fighter(hero)
    if(!h.arts.includes(f.martialArt.id))h.arts.push(f.martialArt.id)
    if(hero.ascended)mark(h,'rise')
    else if(f.stars===6)mark(h,'born')
  }
}
export function initHonor(s,day=beijingDay()){
  if(!s.honor){
    const h=s.honor={...freshDay(day),opens:0,arts:[],earned:[],claimed:[],title:''}
    if(s.pending||s.summon||s.forged||s.heroes.length)mark(h,'first')
    recordRoster(h,s.heroes)
  }
  if(s.honor.day<day)Object.assign(s.honor,freshDay(day))
  return s.honor
}
function recordDraw(h,cards){
  h.opens++
  h.daily.open=1
  mark(h,'first')
  const stars=cards.map(c=>game.fighter(c).stars)
  if(stars.includes(5))mark(h,'lucky')
  if(stars.includes(6))mark(h,'born')
  if(stars.filter(v=>v>=5).length>=2)mark(h,'double')
}
function collect(s,h,key,day){
  const medal=medals.find(([k])=>k===key)
  const item=medal||tasks.find(([k])=>k===key)
  requireRule(item&&progress(h,key)>=item[5],'尚未达成此项条件')
  requireRule(medal||day===h.day,'今日任务已更新，请重新查看')
  const paid=medal?h.claimed:h.paid
  requireRule(!paid.includes(key),'奖励已领取')
  paid.push(key)
  s.coins+=item[3]
  return item[1]+' · 积分 +'+item[3]
}
const index=(i,n)=>Number.isInteger(i)&&i>=0&&i<n
// Only game commands cross the boundary. No save, rewards, random seed or roster from the browser.
export function apply(player,s,command,lobby){
  requireRule(Array.isArray(command)&&command.length<=5)
  const [op,a,b,c]=command
  const hero=s.heroes[s.active]
  if(op==='letter'&&hero?.qqFighter)throw new Refusal('群侠客请用六位擂台码约战，或直接参加排位')
  if(['feed','breakthrough','reroll'].includes(op)&&hero?.qqFighter&&!hero.qqFighter.raw)
    throw new Refusal('缺少原始属性，暂时保留此侠客的原貌')
  p.refresh(s);p.visit(s)
  const h=initHonor(s)
  const bag={...s.bag}
  let message,report
  switch(op){
    case 'honor':message=collect(s,h,a,b);break
    case 'wear':{
      const medal=medals.find(([k])=>k===a)
      requireRule(medal&&h.claimed.includes(a),'请先领取此项成就')
      h.title=h.title===medal[1]?'':medal[1]
      message=h.title?'已佩戴「'+h.title+'」':'已卸下称号'
      break
    }
    case 'sign':message=p.sign(s);break
    case 'buyPack':message=p.buyPack(s);break
    case 'buy':requireRule(p.itemKeys.includes(a));message=p.buy(s,a);break
    case 'restore':message=p.restore(s);break
    case 'open':{
      requireRule(p.packModes.includes(a)&&(!b||Object.hasOwn(game.focusLabels,b)))
      const existing=a==='special'?s.summon:s.pending
      p.openPack(s,a,b||'atk')
      requireRule(a==='special'?s.summon:s.pending?.kind===a,'请检查等级、侠客包或积分')
      if(!existing)recordDraw(h,a==='special'?[s.summon]:s.pending.cards)
      break
    }
    case 'name':
      requireRule(b===true?s.summon:index(a,s.pending?.cards.length))
      p.beginNaming(s,a,b===true);break
    case 'forge':{
      requireRule(Array.isArray(a)&&a.length<=3&&a.every(k=>typeof k==='string'))
      const error=p.forge(s,a,{nickname:player.name},b===true)
      requireRule(!error,error);break
    }
    case 'join':{
      requireRule(index(a,p.slots)&&a<=s.heroes.length&&s.choice?.slot!==a)
      requireRule(b===true?s.forged:s.summon?.title&&s.bag.special_summon_token>0)
      const prior=s.heroes[a]
      if(prior)p.identifyRoster(s)
      const error=b===true?p.storeForged(s,a):p.recruitSummon(s,a)
      requireRule(!error,error)
      if(prior)(s.vault??=[]).push(prior)
      if(c)journey.leadTeam(s,a)
      break
    }
    case 'abandon':requireRule(p.consumeSummon(s));message='已放弃候选，消耗 1 枚特殊召唤令';break
    case 'release':delete s.forged;break
    case 'discard':delete s.pending;delete s.hand;break
    case 'select':requireRule(index(a,s.heroes.length));s.active=a;break
    case 'lead':requireRule(index(a,s.heroes.length));journey.leadTeam(s,a);break
    case 'team':{
      requireRule(index(a,s.heroes.length))
      const pos=s.team.indexOf(a)
      if(pos>=0)s.team.splice(pos,1)
      else if(s.team.length<3)s.team.push(a)
      break
    }
    case 'feed':
      requireRule(hero&&['star_exp_pill_s','star_exp_pill_m'].includes(a))
      message=p.feed(s,a,!!b);break
    case 'breakthrough':requireRule(hero);message=p.breakthrough(s);break
    case 'reroll':
      requireRule(['art','inner','step'].includes(a));message=p.reroll(s,a,!!b);break
    case 'choose':
      requireRule(Number.isInteger(a))
      message=p.chooseSkill(s,a)
      requireRule(message,'候选已失效，请刷新后继续',409)
      break
    case 'dropChoice':delete s.choice;break
    case 'previewMirror':
      requireRule(index(a,s.heroes.length))
      s.mirrorPreview=p.mirrorOffer(s,a)
      requireRule(s.mirrorPreview,'请先取得易容镜')
      break
    case 'mirror':
      requireRule(s.mirrorPreview?.slot===a&&game.isPortraitId(b))
      message=p.useMirror(s,s.mirrorPreview,b)
      requireRule(message,'立绘选项已更新，请重新打开易容镜')
      if(s.heroes[a].qqFighter)delete s.heroes[a].qqFighter.portrait
      delete s.mirrorPreview
      break
    case 'claim':
      requireRule(index(a,journey.chapters.length)&&Number.isInteger(b))
      message=journey.claim(s,a,b);break
    case 'pve':{
      requireRule(index(a,journey.stages.length)&&index(b,2))
      const result=journey.challenge(s,a,b,!!c)
      requireRule(result,'请检查体力、关卡和出战队伍')
      h.daily.journey=Math.min(3,h.daily.journey+1)
      if(c)message=result.text
      else{
        const kind=journey.stages[a].kind
        report={...result,music:kind==='boss'?'boss':kind==='elite'?'rank':'duel'}
      }
      break
    }
    case 'letter':{
      const opponent=typeof a==='string'&&a.length<=26&&publicCard(a)
      requireRule(hero&&opponent,'无法识别战书')
      const training=b===true||s.heroes.some(h=>game.code(h)===game.code(opponent))
      const seed=game.newBattleSeed(),rules=game.battleVersion,result=game.duel(hero,opponent,rules,seed)
      const text=training?'自我练习 · 不计战绩，不消耗奖励次数':p.settleDuel(s,result.victor==='a')
      const at=Date.now(),record={id:-at,at,seed,rules,a:game.code(hero),b:a,side:'a',victor:result.victor,
        offline:true,practice:!!training,localHero:hero,ranked:false,coins:0,xp:0,delta:0,revenge:false}
      s.offlineReports=[record,...s.offlineReports??[]].slice(0,10)
      report={rounds:[result],title:training?'自我练习':'战书切磋',text,shared:reportText(record)}
      break
    }
    case 'invite':
      if(a){requireRule(typeof a==='string'&&a.length<=500&&readLetter(a)===a);s.invitation=a}
      else delete s.invitation
      break
    case 'credit':{
      const totals=lobby()
      if(totals.lastRankAt&&beijingDay(totals.lastRankAt)===h.day)h.daily.fight=1
      if(totals.lastHumanWinAt)mark(h,'win')
      if(totals.wonRevenge)mark(h,'revenge')
      if(p.needsCredit(s,totals))message=p.creditArena(s,totals)
      break
    }
    default:throw new Refusal('不支持的指令')
  }
  if(['forge','join','breakthrough','reroll','choose'].includes(op))recordRoster(h,s.heroes)
  if(['star_exp_pill_s','star_exp_pill_m','breakthrough_pill','martial_token_choice','martial_token_basic','martial_token_type']
    .some(key=>s.bag[key]<bag[key]))h.daily.train=1
  return {message,report}
}
