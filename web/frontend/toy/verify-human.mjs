// Run an unpacked release against isolated accounts, without touching live boards.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {unpackCloud} from './cloud.ts';
import {fresh,parseSave} from './progress.ts';
import {decode,code,power} from './game.ts';
import {dateIndex} from './ladder.ts';
import {parsePosts,replay} from './jianghu.ts';
import {readReport} from './letters.ts';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
fs.mkdirSync(out,{recursive:true});
const base='https://nf.test/toy/main/', ext={html:'text/html; charset=utf-8',js:'application/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',webp:'image/webp',ttf:'font/ttf',woff:'font/woff',mp3:'audio/mpeg',wav:'audio/wav'};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server','--mute-audio','--disable-background-networking']});
const ranked=[null,new Map(),new Map(),new Map()],calls=[],problems=[],shared=[],clouds=new Map();
const aKey='399335316938',bKey='036032331605',other='015824821780';
const btn=(p,t)=>p.getByRole('button',{name:t,exact:typeof t==='string'}),tap=(p,t)=>btn(p,t).click();
const shot=async(p,n)=>{
  await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow '+n);
  await p.screenshot({path:path.join(out,n+'.png')});
};
function legacy(i,key){
  const save=fresh();
  if(key) {
    save.heroes=[key,other].map(d=>({...decode(d),heroId:randomUUID(),fights:9,wins:5}));
    save.team=[0,1];save.level=4;save.coins=436;save.xp=7;save.packs=8;
    save.soloRank={day:dateIndex(Date.now()),guard:other,rating:1288,games:7,wins:5,peak:1301,recent:[],played:[],completed:['rank']};
    const winner=save.heroes.reduce((x,y)=>power(x)>power(y)?x:y);
    ranked[1].set(i,{rank:1,nickname:i,score:power(winner),scoreNote:'NF1-'+code(winner)});
  }
  save.cloudSlot=randomUUID();save.cloudRevision=randomUUID();
  parseSave(JSON.stringify(save));
  const data={namefight_slot:save.cloudSlot,namefight_v3:JSON.stringify(save)};
  clouds.set(i,data);return data;
}
async function actor(who,hero,width,seed,old=false,delay=0){
  const data=legacy(who,hero),pending=new Map();
  const p=await browser.newPage({viewport:{width,height:width===320?650:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce',
    userAgent:'Mozilla/5.0 (Linux; Android) BiliApp/1.0'});
  p.setDefaultTimeout(9600);
  p.on('pageerror',e=>problems.push(e.message));
  await p.route('**/*',r=>{
    const url=new URL(r.request().url()), file=url.pathname.slice('/toy/main/'.length);
    if(!url.href.startsWith(base)||!/^index\.html$|^assets\/[\w.-]+$/.test(file)||!fs.existsSync(path.join(dir,file))) {
      problems.push(url.href);return r.abort();
    }
    return r.fulfill({path:path.join(dir,file),contentType:ext[file.split('.').pop()]});
  });
  await p.exposeFunction('mockSdk',(method,q)=>{
    calls.push([who,method,q?.board]);
    if(method==='getCloudStorage')return data;
    if(method==='setCloudStorage'){Object.assign(data,q);return}
    if(method==='share'){shared.push(q.path);return}
    if(method==='checkInputSafety')return {passed:true,status:'ok'};
    const board=ranked[q.board];assert(board);
    if(method==='submitScore'){
      assert.notEqual(q.board,1);assert(q.scoreNote.length<=200);
      assert(!board.has(who)||board.get(who).score<q.score);
      pending.set(q.board,{previous:board.get(who),until:Date.now()+delay});
      board.set(who,{...q,nickname:who});return {score:3000};
    }
    assert.equal(q.period,q.board===3?'day':'week');
    if(q.board!==1)assert(q.withScoreNote);
    const list=[...board.values()].sort((x,y)=>y.score-x.score).map((r,i)=>({...r,rank:i+1}));
    if(method==='getMyRank'){
      const cached=pending.get(q.board);
      const row=cached&&Date.now()<cached.until?cached.previous:list.find(r=>r.nickname===who);
      return row?{...row,ranked:true}:{ranked:false,rank:0,score:0,scoreNote:''};
    }
    return method==='getRankList'?list:{list,total:list.length};
  });
  await p.addInitScript(({seed,old})=>{
    window.toy=Object.fromEntries(['getCloudStorage','setCloudStorage','getMyRank','getRankList','getRankInfo','submitScore','share','checkInputSafety'].map(k=>[k,q=>window.mockSdk(k,q)]));
    if(old)window.toy.getRankInfo=async()=>{throw {type:'unsupported'}};
    window.toy.getContainerState=async()=>({safeArea:{top:36,bottom:26}});
    const random=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a;}return random(a)};
  },{seed,old});
  await p.goto(base+'index.html');
  await btn(p,'擂台').waitFor();
  return p;
}
const join=async p=>{
 await tap(p,'真人摆擂');await btn(p,'确认真人摆擂').waitFor();
 assert.equal(await p.getByLabel('选择真人守将').inputValue(),'0');
 await tap(p,'确认真人摆擂');await btn(p,'邀好友').waitFor();
};
const end=async p=>{
 await tap(p,'跳过动画');await btn(p,'返回擂台').waitFor();
 await p.getByText('正在提交战报…').waitFor({state:'hidden'});
};
let a,b,g;
try{
 a=await actor('长安客',aKey,390,41);
 b=await actor('停云客',bKey,320,20,true);
 const oldWeekly=JSON.stringify([...ranked[1].entries()]),oldSaves=JSON.stringify([...clouds.entries()]);
 await tap(a,'擂台');await btn(a,'真人摆擂').waitFor();await shot(a,'01-rank');
 await join(a);await shot(a,'02-stand');
 await tap(a,'邀好友');await tap(a,'打开分享面板');await tap(a,'关闭');
 assert(shared[0].startsWith('index.html?duelist='));
 await b.goto(base+shared[0]);await btn(b,'真人摆擂').waitFor();await shot(b,'03-guest');
 await join(b);assert.equal(ranked[2].size,2);
 await a.reload();await tap(a,'擂台');await btn(a,'挑战真人').waitFor();
 await shot(a,'04-players');await tap(a,'挑战真人');await shot(a,'05-confirm');
 await tap(a,'确认挑战');await end(a);
 await a.getByText(/论剑分 \+3/).waitFor();await shot(a,'06-win');
 await tap(a,'分享战报');await tap(a,'打开分享面板');await tap(a,'关闭');
 assert.equal(shared[1],'index.html?challenge='+parsePosts(ranked[3].get('长安客'))[0].body+'&watch=1');
 await tap(a,'返回擂台');
 // The recipient may return from another screen when the score becomes visible.
 await b.reload();await btn(b,'挑战真人').waitFor();
 await b.locator('.arenaTabs sup').waitFor();await tap(b,/恩怨录/);await shot(b,'07-defender');
 await tap(b,'观看战报');await end(b);await shot(b,'08-return');
 await tap(b,'发起复仇');await shot(b,'09-confirm-return');
 await tap(b,'确认复仇');await end(b);await b.getByText(/论剑分 \+3/).waitFor();await tap(b,'返回擂台');
 await a.reload();await tap(a,'擂台');await a.locator('.arenaTabs sup').waitFor();
 await tap(a,/恩怨录/);await shot(a,'10-received');
 await a.locator('.humanEntry').filter({hasText:'未读'}).getByRole('button',{name:'观看战报'}).click();await end(a);
 await tap(a,'返回擂台');await tap(a,'江湖战报');
 assert.equal(await a.locator('.humanEntry').count(),2);
 await tap(a,'排位');await tap(a,'再切磋');await tap(a,'确认切磋');await end(a);
 await a.getByText(/仅切磋/).waitFor();await tap(a,'返回擂台');
 await a.reload();await tap(a,'擂台');await btn(a,'再切磋').waitFor();
 assert.equal(await a.locator('.arenaTabs sup').count(),0);
 await tap(a,'英雄榜');await tap(a,'B 站战力周榜');await a.locator('.platformRow').first().waitFor();
 await shot(a,'11-weekly');
 assert.equal(JSON.stringify([...ranked[1].entries()]),oldWeekly);
 assert.equal(JSON.stringify([...clouds.entries()]),oldSaves,'human play must not mutate old saves');
 console.log('PASS two J saves unchanged, independently enrolled, direct invitation, win, unread, revenge, repeat and NF1 board.');
 g=await actor('新玩家',undefined,375,42);
 await g.goto(base+shared[1]);await tap(g,'观看战报');await end(g);
 await g.getByText('攻胜',{exact:true}).waitFor();await shot(g,'12-newcomer');
 assert.equal(calls.filter(v=>v[1]==='submitScore').length,4);
 assert(calls.some(x=>x[0]==='停云客'&&x[1]==='getRankList'&&x[2]===3));
 for(const [nick,r] of ranked[3]){
   const p=parsePosts(r)[0];
   assert.equal(p.returning,nick==='停云客');assert.equal(replay(p.body).victor,'a');
   assert.equal(readReport(p.body).a,nick==='停云客'?bKey:aKey);assert.equal(r.score,3);
 }
 await b.goto(base+shared[1]);await btn(b,'观看战报').waitFor();
 await tap(b,'观看战报');await end(b);await btn(b,'发起复仇').waitFor();
 assert.equal(JSON.stringify([...clouds.entries()].filter(([k])=>k!=='新玩家')),oldSaves);
 await tap(a,'排位');await a.locator('.rankCandidate button').last().click();
 await tap(a,'确认排位');await end(a);await tap(a,'返回擂台');
 await a.getByText(/今日剩\s*9\s*\/\s*10/).waitFor();
 await shot(a,'13-solo');
 for(let i=0;i<50&&!calls.some(v=>v[1]==='setCloudStorage'&&v[0]==='长安客');i++)await a.waitForTimeout(100);
 const after=JSON.parse(unpackCloud(clouds.get('长安客')));
 assert.equal(after.soloRank.games,8);
 assert.notEqual(after.soloRank.rating,1288);
 assert.equal(after.soloRank.guard,other);
 assert.equal(after.coins,436+after.soloRank.recent[0].coins);
 assert.equal(after.xp,7+after.soloRank.recent[0].xp);
 assert(after.coins>436&&after.xp>7);
 console.log('Solo Elo, coins and XP after one ranked match:',after.soloRank.rating,after.coins,after.xp);
 assert.equal(calls.filter(v=>v[1]==='submitScore').length,4);
 assert.deepEqual(problems,[]);
 console.log('PASS anonymous spectator via share, no double awards, local ranked play still commits. No unexpected network or page errors.');
 // The joining player may immediately challenge two different guards, then skip both animations.
 const c=await actor('新擂主',other,375,65,false,5000);
 const prior=JSON.stringify(clouds.get('新擂主'));
 await tap(c,'擂台');await btn(c,'挑战真人').first().click();
 await tap(c,'确认真人摆擂');await tap(c,'确认挑战');await end(c);
 assert.equal(parsePosts(ranked[3].get('新擂主')).length,1);
 await tap(c,'返回擂台');await tap(c,'排位');await tap(c,'挑战真人');
 await tap(c,'确认挑战');await end(c);
 const pair=parsePosts(ranked[3].get('新擂主'));
 assert.equal(pair.length,2);assert.notEqual(pair[0].target,pair[1].target);
 assert.equal(JSON.stringify(clouds.get('新擂主')),prior);
 assert.equal(calls.filter(v=>v[1]==='submitScore').length,7);
 assert.deepEqual(problems,[]);
 console.log('PASS delayed 5s SDK, immediate enrollment and two challenges without losing the first report.');
} catch(e){
 for(const [n,p] of Object.entries({a,b,g})) if(p) {
   await p.screenshot({path:path.join(out,'error-'+n+'.png')}).catch(()=>{});
   console.log(n,(await p.locator('body').innerText()).slice(0,410));
 }
 console.log('SDK calls',calls.slice(-12),'errors',problems);throw e;
}finally{await browser.close()}
