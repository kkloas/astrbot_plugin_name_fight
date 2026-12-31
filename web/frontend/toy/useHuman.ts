import { useEffect, useRef, useState } from 'react';
import { code, type Hero } from './game';
import { dateIndex } from './ladder';
import { timed } from './cloud';
import { allowArenaSession,isToyPreview,toyErrorReason } from './platform';
import { join,loadBoard,once,points,publicCard,replay,startBout,submitBout,weekOf,
  type Guard,type Post,type Page,type Ranking } from './jianghu';
import type { Report } from './Battle';

type Panel={type:'join';target?:Guard}|{type:'fight';target:Guard;revenge:boolean}|{type:'share';payload:string};
const key=(post:Post)=>[post.author,post.target,post.body].join('.');
const storage=(tag:string)=>'nf.arena.read.'+tag;
// Platform rank reads can lag behind successful writes for a few seconds.
const settleMs=5200;
const participated='nf.arena.week';
function hasBoard(sdk?:Partial<Ranking>):sdk is Ranking {
  return !!(sdk?.getMyRank && sdk.getRankList && sdk.submitScore);
}
function saved(tag?:string):string[]{
  if(!tag)return [];
  try{
    const ids=JSON.parse(localStorage.getItem(storage(tag))||'[]');
    if(Array.isArray(ids))return ids.slice(0,200);
  }catch{}
  return [];
}
function returningPlayer(){
  try{return localStorage.getItem(participated)===String(weekOf(Date.now()));}catch{return false;}
}
const describe=(e:unknown)=>e instanceof Error && /^(?:今日|本周|战报|侠客名|胜负|请刷新|已过零点)/.test(e.message)?e.message:toyErrorReason(e);

// All public bout state stays outside the private save, Elo and reward pipeline.
export function useHuman(hero:Hero|undefined,inside:boolean,disabled:boolean,play:(report:Report)=>void){
  const toy=window.toy;
  const sdk=hero&&!disabled&&!isToyPreview()&&allowArenaSession()&&hasBoard(toy)?toy:undefined;
  const [data,setData]=useState<Page>();
  const [busy,setBusy]=useState(false);
  const [note,notify]=useState('');
  const [panel,setPanel]=useState<Panel>();
  const [seen,mark]=useState<string[]>([]);
  const [receipt,record]=useState('');
  const lock=useRef(false), last=useRef(0), touched=useRef(0);
  const day=dateIndex(Date.now());
  const page=sdk && data?.day===day ? data : undefined;
  const me=page?.me;
  const labeled=(p:Post)=>seen.includes(key(p));
  const unread=page?.posts.filter(p=>p.target===me?.tag&&!labeled(p))||[];
  const close=()=>{setPanel(undefined);notify('')};
  function update(next:Page) {
    setData(next);
    mark(saved(next.me?.tag));
    if(next.me)try{localStorage.setItem(participated,String(weekOf(Date.now())));}catch{}
  }
  async function run(action:(s:Ranking)=>Promise<void>){
    if(!sdk||lock.current)return;
    lock.current=true;setBusy(true);notify('');
    try{await action(sdk);}
    catch(e){notify(describe(e));}
    finally{setBusy(false);lock.current=false;}
  }
  function refresh(manual=false){
    if(!sdk||lock.current)return;
    const now=Date.now();
    if(now-touched.current<settleMs){
      if(manual)notify('榜单同步中，请稍后刷新');
      return;
    }
    void run(async s=>{
      last.current=now;
      try{
        const next=await timed(loadBoard(s),18000);
        if(next.day!==dateIndex(Date.now()))throw Error('已过零点，请刷新擂台');
        update(next);
        if(manual) notify('已刷新 · 本周 '+next.population+' 人摆擂');
      }catch(e){notify('真人榜暂未更新 · '+describe(e));}
    });
  }
  useEffect(()=>{
    if(!sdk){setData(undefined);setPanel(undefined);last.current=0;return;}
    const check=()=>{
      if(document.hidden || (!inside&&!returningPlayer()) || Date.now()-last.current<6500)return;
      refresh();
    };
    // Read on entering the arena or returning to the app, never on a timer.
    const timer=setTimeout(check,inside?0:1800);
    document.addEventListener('visibilitychange',check);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',check)};
  },[sdk,inside,day]);

  function enroll(h:Hero,target?:Guard){
    if(!page||me||page.readOnly)return;
    const card=publicCard(code(h));
    if(!card)return;
    return run(async s=>{
      if(page.day!==dateIndex(Date.now()))throw Error('已过零点，请刷新擂台');
      const tag=await timed(join(s,card),27000);
      touched.current=Date.now();
      const mine={tag,card,rank:0,user:''};
      update({...page,me:mine,guards:[...page.guards,mine],population:page.population+1});
      if(target)setPanel({type:'fight',target,revenge:false});
      else {close();notify('本周已摆擂 · 好友可在几秒后刷新查看');}
    });
  }
  function inspect(target:Guard,revenge=false){
    notify('');
    setPanel(me?{type:'fight',target,revenge}:{type:'join',target});
  }
  function challenge(target:Guard,revenge:boolean){
    if(!page||!hero||!me||page.readOnly||me.tag===target.tag)return;
    const attacker=publicCard(code(hero));
    if(!attacker)return;
    return run(async s=>{
      if(page.day!==dateIndex(Date.now()))throw Error('已过零点，请刷新擂台');
      const rated=once(page,target.tag);
      const {match,body}=startBout(attacker,target.card);
      const post={author:me.tag,target:target.tag,returning:revenge,body};
      if(hero.portraitId && match.attacker.card)match.attacker.card={...match.attacker.card,portraitId:hero.portraitId};
      close();record(rated?'正在提交战报…':'仅切磋 · 可手动分享战报');
      play({rounds:[match],title:rated?(revenge?'真人复仇':'真人论剑'):'真人切磋',
        text:'不影响本地排位和奖励',side:'a',simulation:true,music:'duel',human:{post,fresh:true,watch:false}});
      if(!rated)return;
      try{
        // Start the animation immediately. Only defer the account/score reread.
        const remaining=touched.current+settleMs-Date.now();
        if(remaining>0)await new Promise<void>(resolve=>setTimeout(resolve,Math.min(remaining,settleMs)));
        const result=await timed(submitBout(s,page,post,attacker),30000);
        touched.current=Date.now();
        update({...page,points:result.score,entries:[...page.entries,post],posts:[post,...page.posts]});
        record('论剑分 +'+points(body)+' · 已提交战报');
      }catch(e){
        const msg='战报提交未确认 · '+describe(e)+'，请刷新核对';
        notify(msg);record(msg);
      }
    });
  }
  function watch(post:Post){
    try{
      const match=replay(post.body);
      const defending=me?.tag===post.target,attacking=me?.tag===post.author;
      close();record('');
      play({rounds:[match],title:defending?'守擂回放':attacking?'出战回放':'江湖观战',
        text:'原局回放 · 不计分，不发奖励',side:defending?'b':'a',simulation:true,
        human:{post,watch:!attacking&&!defending,fresh:false}});
      if(defending&&me){
        const ids=[key(post),...seen.filter(i=>i!==key(post))].slice(0,200);
        mark(ids);
        try{localStorage.setItem(storage(me.tag),JSON.stringify(ids))}catch{}
      }
    }catch(e){notify(describe(e));}
  }
  return {enabled:!!sdk,page,me,note,busy,panel,receipt,labeled,unread,refresh,close,
    inspect,challenge,watch,enroll,open:(p:Panel)=>{notify('');setPanel(p)}};
}
export type Human=ReturnType<typeof useHuman>;
