import {randomInt} from 'node:crypto'
import {code} from '../toy/game.ts'
import {dateIndex,expectedScore,roundElo} from '../toy/ladder.ts'
import {runTriad,triadCards,triadTitles} from '../toy/triad.ts'
import {requireRule as check,Refusal} from './actions.mjs'

const daily=10, pairLimit=3
const order='rating DESC,wins DESC,id'

function guard({ticket,cards,rating,wins,games,rank}){
 return {ticket:cards?ticket:'',cards:cards?JSON.parse(cards):[],rating,wins,games,rank}
}

function record(row,id){
 const attacking=row.attacker===id
  return {id:row.id,a:JSON.parse(row.a),b:JSON.parse(row.b),seed:row.seed,at:row.at,victor:row.victor,
   side:attacking?'a':'b',ticket:attacking?row.target:row.sender,
   delta:attacking?row.delta:-row.delta}
}

// Cards are public snapshots, never raw roster rows, portraits or account names.
function team(heroes,{cards,heroIds}){
 try{triadCards(cards)}catch(e){throw new Refusal(e.message)}
 check(Array.isArray(heroIds)&&heroIds.length===3,'请重新选择三名侠客')
 const ids=heroIds.filter(Boolean)
 check(new Set(ids).size===ids.length,'同一名侠客不能重复上场')
 const roster=heroes.map(h=>({id:h.heroId??'',card:code(h)}))
 check(cards.every((card,i)=>roster.some(h=>h.id===heroIds[i]&&h.card===card)),
   '请选择当前存档里的三名侠客，阵容已变化请刷新',409)
 return JSON.stringify(cards)
}

export function createTriad(db,clock=Date.now){
 db.exec(`
   CREATE TABLE IF NOT EXISTS triad_players(
     id INTEGER PRIMARY KEY, owner TEXT NOT NULL UNIQUE, ticket TEXT UNIQUE, cards TEXT,
     rating REAL NOT NULL DEFAULT 1200, wins INTEGER NOT NULL DEFAULT 0,
     games INTEGER NOT NULL DEFAULT 0, titles TEXT NOT NULL DEFAULT '[]'
   );
   CREATE INDEX IF NOT EXISTS triad_ranking ON triad_players(${order}) WHERE cards IS NOT NULL;
   CREATE TABLE IF NOT EXISTS triad_matches(
     id INTEGER PRIMARY KEY, attacker INTEGER NOT NULL, defender INTEGER NOT NULL,
     request TEXT NOT NULL, day INTEGER NOT NULL, at INTEGER NOT NULL, seed INTEGER NOT NULL,
     a TEXT NOT NULL, b TEXT NOT NULL, sender TEXT NOT NULL, target TEXT NOT NULL,
     victor TEXT, delta REAL NOT NULL, UNIQUE(attacker,request)
   );
   CREATE INDEX IF NOT EXISTS triad_daily ON triad_matches(attacker,day,defender);
   CREATE INDEX IF NOT EXISTS triad_attacks ON triad_matches(attacker,id);
   CREATE INDEX IF NOT EXISTS triad_defenses ON triad_matches(defender,id);
 `)
 const one=(sql,...args)=>db.prepare(sql).get(...args)
 const all=(sql,...args)=>db.prepare(sql).all(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 const player=owner=>one('SELECT * FROM triad_players WHERE owner=?',owner)
 const used=(id,day)=>one('SELECT count(*) n FROM triad_matches WHERE attacker=? AND day=?',id,day).n
 function stand(p,cards){
   if(!p.ticket){
     for(let i=0;i<32;i++){
       const candidate=String(randomInt(100000,1000000))
       if(!one('SELECT 1 FROM triad_players WHERE ticket=?',candidate)){p.ticket=candidate;break}
     }
     check(p.ticket,'三侠队码暂不可用，请稍后再试',503)
   }
   run('UPDATE triad_players SET cards=?,ticket=? WHERE id=?',cards,p.ticket,p.id)
 }
 function opponent(p,ticket){
   check(typeof ticket==='string'&&/^[1-9]\d{5}$/.test(ticket),'请输入六位三侠队码')
   const other=one('SELECT * FROM triad_players WHERE ticket=? AND cards IS NOT NULL',ticket)
   check(other,'未找到该队伍，可能已撤擂',404)
   check(other.id!==p.id,'不能挑战自己的队伍')
   return other
 }
 function fight(p,q,heroes,at,day){
   check(typeof q.request==='string'&&/^[a-zA-Z0-9_-]{8,80}$/.test(q.request),'缺少有效的三侠挑战编号')
   const previous=one('SELECT * FROM triad_matches WHERE attacker=? AND request=?',p.id,q.request)
   if(previous){
     check(previous.target===q.ticket&&previous.a===JSON.stringify(q.cards)&&
       (q.targetCards===undefined||previous.b===JSON.stringify(q.targetCards)),'挑战编号已用于另一场对战',409)
     return record(previous,p.id)
   }
   const a=team(heroes,q)
   const other=opponent(p,q.ticket)
   // A team keeps its ticket across changes. Charge only for the lineup the player confirmed.
   check(q.targetCards!==undefined,'三侠论剑已更新，请刷新网页后重新确认对手',409)
   check(Array.isArray(q.targetCards)&&other.cards===JSON.stringify(q.targetCards),
     '对方阵容已变更，请刷新后重新确认',409)
   check(used(p.id,day)<daily,'今日三侠挑战次数已用完')
   check(one('SELECT count(*) n FROM triad_matches WHERE attacker=? AND day=? AND defender=?',
     p.id,day,other.id).n<pairLimit,'今日对同一支队伍最多挑战三次')
   stand(p,a)
   const seed=randomInt(2**32)
   const match=runTriad(q.cards,JSON.parse(other.cards),seed)
   const score=match.victor===null ? .5 : Number(match.victor==='a')
   const delta=roundElo(32*(score-expectedScore(p.rating,other.rating)))
   const {lastInsertRowid}=run(`INSERT INTO triad_matches
     (attacker,defender,request,day,at,seed,a,b,sender,target,victor,delta)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,p.id,other.id,q.request,day,at,seed,a,other.cards,p.ticket,other.ticket,match.victor,delta)
   for(const [row,side,change] of [[p,'a',delta],[other,'b',-delta]]){
     const wins=row.wins+Number(match.victor===side)
     const titles=[...new Set([...JSON.parse(row.titles),...triadTitles(match,side,wins)])]
     run('UPDATE triad_players SET games=games+1,wins=?,rating=?,titles=? WHERE id=?',
       wins,roundElo(row.rating+change),JSON.stringify(titles),row.id)
   }
   return record(one('SELECT * FROM triad_matches WHERE id=?',lastInsertRowid),p.id)
 }
 function lobby(p,day){
   const remaining=daily-used(p.id,day)
   if(p.cards)p.rank=one(`SELECT count(*)+1 n FROM triad_players WHERE cards IS NOT NULL AND
     (rating>? OR (rating=? AND (wins>? OR (wins=? AND id<?))))`,p.rating,p.rating,p.wins,p.wins,p.id).n
   const board=all(`SELECT * FROM triad_players WHERE cards IS NOT NULL ORDER BY ${order} LIMIT 30`)
     .map((r,i)=>guard({...r,rank:i+1}))
   const rivals=all(`SELECT * FROM triad_players WHERE cards IS NOT NULL AND id<>?
     AND id NOT IN (SELECT defender FROM triad_matches WHERE attacker=? AND day=? GROUP BY defender HAVING count(*)>=?)
     ORDER BY abs(rating-?),id LIMIT 3`,p.id,p.id,day,pairLimit,p.rating).map(guard)
   const history=all(`SELECT * FROM triad_matches WHERE attacker=? OR defender=? ORDER BY id DESC LIMIT 20`,p.id,p.id)
     .map(r=>record(r,p.id))
   return {me:guard(p),board,rivals,remaining,history,titles:JSON.parse(p.titles)}
 }
 function apply(owner,heroes,q){
   check(['lobby','stand','withdraw','lookup','fight'].includes(q?.op),'未知三侠论剑操作')
   const at=clock(),day=dateIndex(at)
   run('INSERT OR IGNORE INTO triad_players(owner) VALUES(?)',owner)
   const p=player(owner)
   const extra={}
   if(q.op==='stand')stand(p,team(heroes,q))
   if(q.op==='withdraw')run('UPDATE triad_players SET cards=NULL WHERE id=?',p.id)
   if(q.op==='lookup')extra.found=guard(opponent(p,q.ticket))
   if(q.op==='fight')extra.result=fight(p,q,heroes,at,day)
   return {...lobby(player(owner),day),...extra}
 }
 return (owner,heroes,q)=>{
   // Linked QQ saves are already inside their cross-database transaction.
   if(db.isTransaction)return apply(owner,heroes,q)
   db.exec('BEGIN IMMEDIATE')
   try{const result=apply(owner,heroes,q);db.exec('COMMIT');return result}
   catch(e){db.exec('ROLLBACK');throw e}
 }
}
