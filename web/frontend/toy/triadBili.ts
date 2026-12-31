import { newBattleSeed } from './game.ts'
import { publicCard } from './letters.ts'
import { runTriad, triadHonors, triadTitles,
  type TriadAction, type TriadGuard, type TriadLobby, type TriadRecord } from './triad.ts'

// The three Toy leaderboard slots already have 1v1 semantics. Team letters
// carry public builds only. They grant no Elo, coins or transferable rewards.
const prefix='NFTEAM1'
const limit=10
type Journal={me:TriadGuard;history:TriadRecord[];titles:string[];request?:string}
const volatile=new Map<string,string>()

function validate(cards?:string[]):asserts cards is string[]{
  if(!cards || cards.length!==3 || new Set(cards).size!==3 || !cards.every(c=>publicCard(c)))
    throw Error('请选三名不同的侠客，或检查三侠战书')
}

function ticket(cards:string[]){
  validate(cards)
  const body=[prefix,...cards].join('-')
  let n=0
  for(const c of body)n=(31*n+c.charCodeAt(0))%10007
  return body+'-'+String(n).padStart(5,'0')
}

function guard(cards:string[]):TriadGuard{
  return {cards:[...cards],ticket:cards.length?ticket(cards):'',games:0,wins:0,rating:0}
}

function opponent(text=''){
  const input=text.trim()
  const value=input.length<=500 && (input.match(/【(NFTEAM1-[\d-]+)】/)?.[1]??input)
  if(!value||!/^NFTEAM1-(?:\d{9,26}-){3}\d{5}$/.test(value))
    throw Error('请粘贴好友的三侠战书')
  const other=guard(value.split('-').slice(1,4))
  if(other.ticket!==value)throw Error('三侠战书校验失败，请重新复制')
  return other
}

function load(key:string):Journal{
  const empty:Journal={me:guard([]),titles:[],history:[]}
  try{
    const raw=volatile.get(key)??localStorage.getItem(key)
    if(!raw||raw.length>16000)return empty
    const {me,history,titles,request}:Journal=JSON.parse(raw)
    if(!Number.isSafeInteger(me.games)||!Number.isSafeInteger(me.wins)||
      me.games<0||me.wins<0||me.wins>me.games||!Array.isArray(history)||!Array.isArray(titles))return empty
    const mine=guard(me.cards)
    const valid=history.slice(0,limit).filter(r=>{
      try{
        validate(r.a); validate(r.b)
        return r.side==='a'&&r.delta===0&&r.ticket===ticket(r.b)&&Number.isSafeInteger(r.at)&&
          Number.isInteger(r.seed)&&r.seed>=0&&r.seed<=0xffffffff&&['a','b',null].includes(r.victor)
      }catch{return false}
    })
    return {me:{...mine,games:me.games,wins:me.wins},history:valid,request,
      titles:triadHonors.map(([name])=>name).filter(name=>titles.includes(name))}
  }catch{return empty}
}

export async function biliTriad(action:TriadAction,cloudSlot?:string):Promise<TriadLobby>{
  const key='name-fight:toy:triad:v1:'+(cloudSlot||'guest')
  const journal=load(key)
  const {me,history,titles}=journal
  const lobby:TriadLobby={me,history,titles,rivals:[],board:[],remaining:0}
  if(action.op==='lobby')return lobby
  if(action.op==='stand'){
    validate(action.cards)
    me.cards=[...action.cards]
    me.ticket=ticket(me.cards)
  }else if(action.op==='withdraw'){
    me.cards=[]
    me.ticket=''
  }else{
    const other=opponent(action.ticket)
    if(other.ticket===me.ticket)throw Error('请使用好友的三侠战书')
    if(action.op==='lookup')return {...lobby,found:other}
    if(action.op!=='fight')throw Error('三侠操作无效')
    const {cards,request}=action
    validate(cards)
    if(ticket(cards)===other.ticket)throw Error('请使用好友的三侠战书')
    if(request&&request===journal.request&&history[0]){
      if(history[0].ticket!==other.ticket||ticket(history[0].a)!==ticket(cards))
        throw Error('阵容已变，请重新挑战')
      return {...lobby,result:history[0]}
    }
    const seed=newBattleSeed()
    const match=runTriad(cards,other.cards,seed)
    const record:TriadRecord={a:[...cards],b:other.cards,seed,side:'a',victor:match.victor,
      at:Date.now(),delta:0,ticket:other.ticket}
    me.games++
    if(match.victor==='a')me.wins++
    for(const title of triadTitles(match,'a',me.wins))if(!titles.includes(title))titles.push(title)
    history.unshift(record)
    if(history.length>limit)history.pop()
    journal.request=request
    lobby.result=record
  }
  const raw=JSON.stringify(journal)
  try{localStorage.setItem(key,raw);volatile.delete(key)}catch{volatile.set(key,raw)}
  return lobby
}
