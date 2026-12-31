import type {Save} from '../toy/progress.ts'

export const medals=[
 ['first','初入江湖','首次开启侠客包',10,'pack',1],
 ['ten','小有家底','累计开包 10 次',30,'pack',10],
 ['fifty','广纳贤才','累计开包 50 次',80,'pack',50],
 ['lucky','鸿运当头','首次开出五星侠客',50,'star',1],
 ['born','天命所归','开出天生六星侠客',200,'star',1],
 ['double','双喜临门','一包开出两位五星及以上侠客',100,'double',1],
 ['arts','武学奇才','侠客累计掌握 10 种外功',50,'book',10],
 ['rise','一代宗师','首次突破至六星',100,'lotus',1],
 ['win','初露锋芒','主动挑战真人并获胜',20,'sword',1],
 ['revenge','有仇必报','成功复仇一次',30,'sword',1]
] as const
export const tasks=[
 ['open','开包纳侠','开启任意侠客包',10,'pack',1],
 ['journey','闯荡江湖','完成三次历练或扫荡',15,'flag',3],
 ['fight','以武会友','主动完成一次排位',15,'sword',1],
 ['train','精进武学','提升星尘、洗练或突破',10,'lotus',1],
 ['all','功行圆满','完成今日全部四项任务',20,'star',4]
] as const
export type Task=Exclude<typeof tasks[number][0],'all'>
export type Honor={
  day:string; opens:number; arts:string[]; earned:string[]; claimed:string[]; title:string
  daily:Record<Task,number>; paid:string[]
}

export const beijingDay=(now=Date.now())=>new Date(now+8*3600_000).toISOString().slice(0,10)
export function freshDay(day:string) {
  return {day,daily:{open:0,journey:0,fight:0,train:0},paid:[] as string[]}
}
export function progress(h:Honor,key:string):number {
  if(key==='all')return tasks.filter(([k,,,,,goal])=>k!=='all'&&h.daily[k]>=goal).length
  if(key==='open'||key==='journey'||key==='fight'||key==='train')return h.daily[key]
  if(key==='ten'||key==='fifty')return h.opens
  if(key==='arts')return h.arts.length
  return Number(h.earned.includes(key))
}
export function honorInfo(save:Save & {honor?:Honor}){
  const source=save.honor
  const day=beijingDay()
  const h:Honor=source
    ? source.day<day?{...source,...freshDay(day)}:source
    : {...freshDay(day),opens:0,arts:[],earned:[],claimed:[],title:''}
  const unpaid=(rows:typeof medals|typeof tasks,ids:string[])=>rows.filter(([k,,,,,n])=>progress(h,k)>=n&&!ids.includes(k)).length
  const unpaidA=unpaid(medals,h.claimed),unpaidD=unpaid(tasks,h.paid)
  return {h,title:h.title,unpaidA,unpaidD,payable:unpaidA+unpaidD>0}
}
