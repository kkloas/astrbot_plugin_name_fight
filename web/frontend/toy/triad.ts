import { battleRandom, decode, fight, fighter } from './game.ts'

export type TriadAction = {
  op:'lobby'|'stand'|'withdraw'|'fight'|'lookup'
  ticket?:string; request?:string; cards?:string[]; heroIds?:string[]; targetCards?:string[]
}
export type TriadGuard = {
  ticket:string; cards:string[]; rating:number; wins:number; games:number; name?:string; rank?:number
}
type Side='a'|'b'
export type TriadRecord = {
  id?:number; a:string[]; b:string[]; seed:number; side:Side; victor:Side|null; at:number; delta:number; ticket?:string
}
export type TriadLobby = {
  me:TriadGuard; board:TriadGuard[]; rivals:TriadGuard[]; remaining:number; history:TriadRecord[]
  titles:string[]; result?:TriadRecord; found?:TriadGuard
}

export function triadCards(values:string[]){
  if(!Array.isArray(values)||values.length!==3||new Set(values).size!==3)throw Error('请选三名不同的侠客')
  return Array.from(values,value=>{
    const card=typeof value==='string' && value.length<=256 && decode(value)
    if(!card)throw Error('三侠阵容无效，请重新编队')
    return card
  })
}

// Replays need only the original six public cards and one seed. No PvE modifiers or healing.
export function runTriad(a:string[],b:string[],seed:number){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('三侠战报种子无效')
  function team(values:string[]){
    return triadCards(values).map(card=>{
      const data=fighter(card)
      return {...data,card,currentHp:data.stats.hp}
    })
  }
  const teams={a:team(a),b:team(b)}
  const roll=battleRandom(seed)
  const cursor={a:0,b:0}, kills={a:[0,0,0],b:[0,0,0]}
  const rounds:ReturnType<typeof fight>[]=[]
  const starts:{a:number;b:number}[]=[]
  while(cursor.a<3 && cursor.b<3){
    const left={...teams.a[cursor.a]},right={...teams.b[cursor.b]}
    if(left.name===right.name){left.name+='·甲';right.name+='·乙'}
    starts.push({...cursor})
    const round=fight(left,right,roll,true,false,true)
    rounds.push(round)
    const winner=round.victor
    if(winner){
      kills[winner][cursor[winner]]++
      teams[winner][cursor[winner]].currentHp=round.hp[winner]
    }
    if(winner!=='a')teams.a[cursor.a++].currentHp=0
    if(winner!=='b')teams.b[cursor.b++].currentHp=0
  }
  const victor:Side|null=cursor.a<3?'a':cursor.b<3?'b':null
  return {victor,teams,rounds,starts,kills,cursor}
}

export type TriadMatch=ReturnType<typeof runTriad>
export const triadHonors=[
  ['一骑当千','一人击败三名对手'],
  ['力挽狂澜','压阵独自迎战至少两人并逆转'],
  ['兵不血刃','己方三人全部存活获胜'],
  ['三侠无双','三侠论剑累计百胜']
] as const
export function triadTitles(match:TriadMatch,side:Side,totalWins:number){
  const won=match.victor===side
  const earned=[match.kills[side].includes(3),won&&match.kills[side][2]>=2,
    won&&match.cursor[side]===0,totalWins>=100]
  return triadHonors.filter((_,i)=>earned[i]).map(([name])=>name)
}
