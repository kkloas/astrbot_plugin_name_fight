import { battleVersion, code, duel, fighter, newBattleSeed, power, replayDuel, type Card } from './game.ts';
import { publicCard, readLetter, readReport, reportText } from './letters.ts';
export { publicCard };
import { dateIndex } from './ladder.ts';

// Slot 1 belongs to the original NF1 weekly power leaderboard. Never submit
// a roster or replay there: notes are only replaced on a new period high.
export const guardBoard=2, reportBoard=3;
type Slot=typeof guardBoard|typeof reportBoard;
export const weekOf=(now:number)=>Math.floor((dateIndex(now)+3)/7);
export type Rank={rank:number;score:number;nickname?:string;scoreNote?:string};
export type Mine=Rank & {ranked:boolean};
export type Query={board:Slot;period:'day'|'week';withScoreNote:true;limit?:number};
export type Score={board:Slot;score:number;scoreNote:string};
export interface Ranking {
  getRankList(q:Query):Promise<Rank[]>;
  getRankInfo?(q:Query):Promise<{list:Rank[];total:number}>;
  getMyRank(q:Query):Promise<Mine>;
  submitScore(s:Score):Promise<{score:number}>;
  share?(req:{path:string}):Promise<void>;
  getQrCode?(req:{path:string}):Promise<{base64:string;url:string}>;
  checkInputSafety?(req:{text:string;scene:string}):Promise<{passed:boolean;status:string}>;
}
export type Guard={tag:string;card:Card;rank:number;user:string};
export type Post={author:string;target:string;returning:boolean;body:string};
export type Page={guards:Guard[];posts:Post[];me?:Guard;entries:Post[];points:number;population:number;invalid:number;day:number;readOnly:string};
const tagRE=/^[0-9a-f]{12}$/;
export function randomTag() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('');
}
export function asGuard(raw:Rank):Guard|undefined {
  const parts=typeof raw?.scoreNote==='string' && /^K1~([0-9a-f]{12})~(\d{9,26})$/.exec(raw.scoreNote);
  if(!parts) return;
  const card=publicCard(parts[2]);
  if(!card || power(card)!==raw.score) return;
  return {tag:parts[1],card,rank:raw.rank,user:typeof raw.nickname==='string' ? raw.nickname.slice(0,24) : ''};
}
export function enrollment(tag:string,card:Card):Score {
  if(!tagRE.test(tag)||!publicCard(code(card))) throw Error('战书无效');
  return {board:guardBoard,score:power(card),scoreNote:'K1~'+tag+'~'+code(card)};
}

export function replay(body:string) {
  const r=readReport(body);
  if(!r || readLetter(body)!==body) throw Error('战报格式或版本不符');
  const match=replayDuel(r);
  if(match.victor!==r.victor) throw Error('胜负复算不符');
  return match;
}
export function startBout(a:Card,b:Card,seed=newBattleSeed()) {
  const match=duel(a,b,battleVersion,seed);
  const body=readLetter(reportText({a:code(a),b:code(b),rules:battleVersion,offline:true,seed,victor:match.victor,
    id:0,at:0,side:'a',ranked:false,revenge:false,coins:0,xp:0,delta:0}));
  if(!readReport(body)) throw Error('战报生成失败');
  return {match,body};
}
export function points(body:string) {
  const r=readReport(body);
  if(!r) throw Error('战报格式错误');
  return r.victor==='a'?3:r.victor==='b'?1:2;
}
// Each contribution to the day's score is its own playable proof of play.
// 16 + 90 + 1 + 90 = 197 code points even with two maximum-size NF3s.
export function achievement(entries:Post[]):Score {
  const owner=entries[0]?.author;
  if(!owner || !tagRE.test(owner) || entries.length>2 || new Set(entries.map(p=>p.target)).size!==entries.length)
    throw Error('今日仅前两位不同对手计分');
  let score=0;
  const data=entries.map(p=>{
    if(p.author!==owner || !tagRE.test(p.target) || p.target===owner) throw Error('挑战对象无效');
    score+=points(p.body);
    return (p.returning?'R':'C')+p.target+'.'+p.body;
  });
  const scoreNote='K2~'+owner+'~'+data.join('~');
  if(scoreNote.length>200) throw Error('战报过长');
  return {board:reportBoard,score,scoreNote};
}
export function parsePosts(rank:Pick<Rank,'score'|'scoreNote'>):Post[] {
  const note=rank?.scoreNote;
  if(typeof note!=='string'||note.length>200) return [];
  const [kind,author,...data]=note.split('~');
  if(kind!=='K2'||!tagRE.test(author)||data.length<1||data.length>2) return [];
  try{
    const entries=data.map(s=>{
      if(!/^[CR][0-9a-f]{12}\.NF3-/.test(s)) throw Error();
      return {author,target:s.slice(1,13),returning:s[0]==='R',body:s.slice(14)};
    });
    const canonical=achievement(entries);
    if(canonical.score!==rank.score||canonical.scoreNote!==note) return [];
    return entries;
  }catch{return [];}
}
export const once=(page:Page,tag:string)=>page.entries.length<2 && !page.entries.some(e=>e.target===tag);
export function opponents(page:Page,card:Card) {
  const dif=(g:Guard)=>Math.abs(power(card)-power(g.card));
  return page.guards.filter(g=>g.tag!==page.me?.tag).sort((a,b)=>
    Number(once(page,b.tag))-Number(once(page,a.tag))||dif(a)-dif(b)||a.rank-b.rank);
}
const query=(board:Slot):Query=>({board,period:board===guardBoard?'week':'day',withScoreNote:true});
const who=async(sdk:Ranking,board:Slot)=>sdk.getMyRank(query(board));
const unavailable=(e:unknown)=>(e as {type?:string})?.type==='unsupported';
async function list(sdk:Ranking,board:Slot) {
  const q={...query(board),limit:100};
  if(sdk.getRankInfo) {
    try{return await sdk.getRankInfo(q);}catch(e){if(!unavailable(e)) throw e;}
  }
  const list=await sdk.getRankList(q);
  return {list,total:list.length};
}
export async function loadBoard(sdk:Ranking,now=Date.now()):Promise<Page> {
  const roster=await list(sdk,guardBoard);
  const journal=await list(sdk,reportBoard);
  let me:Guard|undefined, entries:Post[]=[], readOnly='', points=0;
  try{
    const mine=await who(sdk,guardBoard);
    if(mine.ranked) {
      me=asGuard(mine);
      if(!me) readOnly='当前成绩缺少守将标记，仅可观战';
      else {
        const daily=await who(sdk,reportBoard);
        if(daily.ranked) {
          entries=parsePosts(daily);
          if(entries[0]?.author!==me.tag) readOnly='本日成绩暂不可校验，请稍后刷新';
          else points=daily.score;
        }
      }
    }
  }catch(e){
    const type=(e as {type?:string})?.type;
    if(type==='not_logged_in')readOnly='登录 B 站后可参赛';
    else if(unavailable(e))readOnly='当前环境仅支持观战';
    else throw e;
  }
  const guards:Guard[]=[];
  for (const row of roster.list.slice(0,100)) {
    const g=asGuard(row);
    if(g&&!guards.some(o=>o.tag===g.tag)) guards.push(g);
  }
  const invalid=roster.list.length-guards.length;
  if(me && !guards.some(g=>g.tag===me!.tag)) guards.push(me);
  // The attacker can change the active roster hero. Only the defender has
  // to match a fixed weekly guard. Public tags route reports, not rewards.
  const builds=new Map(guards.map(g=>[g.tag,code(g.card)]));
  const compatible=(p:Post)=>{
    const r=readReport(p.body);
    return !!r && (!builds.has(p.target)||builds.get(p.target)===r.b);
  };
  const posts=journal.list.slice(0,100).flatMap(row=>{
    const batch=parsePosts(row);
    if(me && batch[0]?.author===me.tag) return [];
    return batch.filter(compatible).reverse();
  });
  if(me) posts.unshift(...entries.slice().filter(compatible).reverse());
  return {me,guards,invalid,posts,entries,points,readOnly,population:Math.max(roster.total,guards.length),day:dateIndex(now)};
}
export async function checkName(sdk:Ranking,card:Card){
  if((!card.title&&!card.imprint)||card.title?.hasUserId||card.imprint?.hasUserId) return;
  const ok=await sdk.checkInputSafety?.({text:fighter(card).name,scene:'arena_guard'});
  if(!ok||ok.status==='unavailable') throw Error('侠客名暂时无法检测，请稍后再试');
  if(!ok.passed || ok.status!=='ok') throw Error('侠客名未通过检测，请换一位侠客');
}
export async function join(sdk:Ranking,card:Card,tag=randomTag()){
  await checkName(sdk,card);
  if((await who(sdk,guardBoard)).ranked) throw Error('本周已摆擂，请刷新查看');
  await sdk.submitScore(enrollment(tag,card));
  return tag;
}
export async function submitBout(sdk:Ranking,board:Page,post:Post,attacker:Card){
  const {me,entries,day}=board;
  if(!me||board.readOnly||post.author!==me.tag||!once(board,post.target)) throw Error('今日仅可切磋');
  const r=readReport(post.body),enemy=board.guards.find(g=>g.tag===post.target);
  if(!r||!enemy||r.a!==code(attacker)||r.b!==code(enemy.card)) throw Error('请刷新擂台');
  replay(post.body);
  if(r.a!==code(me.card))await checkName(sdk,attacker);
  const score=achievement([...entries,post]);
  const guard=await who(sdk,guardBoard);
  if(!guard.ranked || asGuard(guard)?.tag!==me.tag) throw Error('请刷新擂台后重新挑战');
  const current=await who(sdk,reportBoard);
  if(current.ranked ? current.scoreNote!==(entries.length?achievement(entries).scoreNote:'') || current.score!==board.points : entries.length!==0)
    throw Error('今日战绩已变化，请刷新后查看');
  if(day!==dateIndex(Date.now())) throw Error('已过零点，请刷新擂台');
  await sdk.submitScore(score);
  return score;
}
