// Exercise an unpacked publish ZIP with no external traffic or real account.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {once}=require('node:events');
const dir=path.resolve(process.argv[2]);
const output=process.env.NAME_FIGHT_TOY_OUTPUT || path.resolve(__dirname,'../../../output/playwright/mobile');
const prefix='/toy/preview/test/';

async function drawParticles(browser,url,errors) {
  const {fresh,openPack,storageKey}=await import('./progress.ts');
  const save=fresh();
  save.level=5;
  openPack(save,'ten');
  save.pending.cards.forEach(card=>{card.rating=4;});
  const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  // Reproduce the 10 fps WebView without slowing down the game timers.
  await page.addInitScript(({save,storageKey})=>{
    localStorage.setItem(storageKey,JSON.stringify(save));
    window.toy={getContainerState:async()=>({safeArea:{top:82,bottom:64}})};
    window.Worker=undefined;
    window.requestAnimationFrame=fn=>setTimeout(()=>{if(!window.stopFrames) fn(performance.now());},100);
    window.cancelAnimationFrame=clearTimeout;
    window.layers=new Set();
    new MutationObserver(records=>{
      for (const r of records) for (const el of r.addedNodes)
        if(el.matches?.('canvas.drawBurst')) window.layers.add(el);
    }).observe(document,{childList:true,subtree:true});
  },{save,storageKey});
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const fx=page.locator('body>canvas.drawBurst');
  await page.goto(url);
  await click('继续选卡');
  await click('翻开第1张');
  await fx.waitFor();
  // Fade is now applied to individual waves. Check the actual rendered alpha.
  const opacity=()=>fx.evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let peak=0;
    for(let i=3;i<pixels.length;i+=4) peak=Math.max(peak,pixels[i]);
    return peak;
  });
  await page.waitForTimeout(210);
  const bright=await opacity();
  await page.waitForTimeout(640);
  const dim=await opacity();
  assert.ok(dim>0 && dim<bright,'stars fade before removal even at 10 fps');
  await fx.waitFor({state:'detached',timeout:600});
  // A stalled frame loop must still release the draw surface.
  await click('翻开第2张');
  await fx.evaluate(c=>{c.style.animationPlayState='paused';window.stopFrames=true;});
  await fx.waitFor({state:'detached',timeout:1700});
  await page.evaluate(()=>{window.stopFrames=false;});
  await click('全部翻开');
  await fx.waitFor();
  await page.locator('.flipped').nth(5).waitFor();
  assert.equal(await fx.count(),1);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await fx.count(),0);
  await page.locator('.flipped').nth(9).waitFor();
  await page.waitForTimeout(350);
  assert.equal(await fx.count(),0,'hidden flips must not restart on resume');
  await page.reload();
  await click('继续选卡');
  await page.evaluate(()=>{
    window.overlap=false;
    const check=()=>{
      const target=document.querySelector('.largeHand .reward+.primary');
      const nav=document.querySelector('nav');
      if (target && nav && target.getBoundingClientRect().bottom>nav.getBoundingClientRect().top)
        window.overlap=true;
      if (document.querySelector('.largeHand')) requestAnimationFrame(check);
    };
    check();
  });
  await click('全部翻开');
  await page.locator('.flipped').nth(7).waitFor();
  assert.equal(await page.locator('.chart:visible').count(),0);
  assert.equal(await page.getByRole('img',{name:'六维属性图'}).count(),0);
  await page.getByRole('button',{name:'保留这位，去取名'}).waitFor();
  assert.equal(await page.locator('.chart:visible').count(),1);
  assert.equal(await page.getByRole('img',{name:'六维属性图'}).count(),1);
  assert.equal(await page.locator('.flipped[aria-pressed=true]').getAttribute('id'),'card-0');
  assert.equal(await page.evaluate(()=>window.layers.size),1,'all ten cards share one layer');
  assert.equal(await fx.count(),1);
  assert.ok(await opacity()>0);
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).pending,storageKey),save.pending);
  assert.equal(await page.evaluate(()=>window.overlap),false,'comparison button stays clear of navigation');
  await click('保留这位，去取名');
  await page.locator('.forge').waitFor();
  assert.equal(await fx.count(),0);
  await page.close();
  console.log('10 fps, stalled animation, background, ten-card draw and screen cleanup passed');
}

async function rareSeal(browser,url,errors) {
  const {fresh,openPack,storageKey}=await import('./progress.ts');
  const save=fresh();
  openPack(save,'trio');
  save.pending.cards.forEach((c,i)=>{c.rating=[2,5,6][i];});
  const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({save,storageKey})=>localStorage.setItem(storageKey,JSON.stringify(save)),{save,storageKey});
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.goto(url);
  await click('继续选卡');
  await page.waitForFunction(()=>document.querySelector('.reveal')?.style.getPropertyValue('--rare-foil').includes('url('));
  await click('全部翻开');
  const dragon=page.locator('.rareDragon');
  await dragon.waitFor({state:'attached'});
  const original=fs.readdirSync(path.join(dir,'assets')).find(f=>/^pack-moon-[a-f0-9]{12}\.webp$/.test(f));
  assert.ok(original);
  // Check both cells in the actual packed derivative against the full atlas.
  assert.ok(await dragon.evaluate(async (el,original)=>{
    const src=getComputedStyle(el).backgroundImage.slice(5,-2);
    if (!src.includes('pack-moon-seal-')) return false;
    const sheet=new Image(), full=new Image();
    sheet.src=src; full.src=new URL('assets/'+original,document.baseURI).href;
    await Promise.all([sheet.decode(),full.decode()]);
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    const w=canvas.width=full.width,h=canvas.height=full.height;
    const area=img=>{
      ctx.drawImage(img,0,0);
      return ctx.getImageData(w/3,h/2,2*w/3,h/2).data;
    };
    const a=area(sheet),b=area(full);
    return a.every((v,i)=>v===b[i]);
  },original),'phoenix and dragon must both survive the mobile crop');
  await click('跳过动画');
  assert.equal(await page.locator('.flipped[aria-pressed=true]').getAttribute('id'),'card-2');
  await page.close();
  console.log('Both mobile reveal seals match the full resolution original');
}

async function audioRecovery(browser,url,errors) {
  const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  let attempts=0;
  await page.route('**/assets/home-*.mp3',route=>++attempts===1 ? route.abort() : route.continue());
  await page.addInitScript(()=>{
    // Monitor the real Web Audio output after the limiter, not just play() calls.
    const connect=DynamicsCompressorNode.prototype.connect;
    window.graphs=[];
    DynamicsCompressorNode.prototype.connect=function(dest){
      const ctx=this.context,meter=ctx.createAnalyser();
      const data=new Float32Array(meter.fftSize);
      connect.call(this,meter);
      window.graphs.push(ctx);
      window.ctx=ctx;
      window.audible=()=>{
        meter.getFloatTimeDomainData(data);
        return ctx.state==='running' && data.some(n=>Math.abs(n)>.0001);
      };
      return connect.call(this,dest);
    };
    window.tracks=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.loop) window.tracks.push(this);
      return start.apply(this,args);
    };
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const audible=()=>page.waitForFunction(()=>window.audible?.());
  const paused=()=>page.waitForFunction(()=>window.ctx.state==='suspended');
  await page.goto(url);
  await click('设置');
  const fps=page.getByRole('switch',{name:'显示战斗帧率'});
  assert.equal(await fps.isChecked(),false);
  await fps.check();
  await page.waitForFunction(()=>window.tracks.length===1);
  await audible();
  assert.equal(attempts,2,'failed lobby music should retry once');
  await page.evaluate(()=>window.ctx.suspend());
  await audible();
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await paused();
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await audible();
  await click('全部静音');
  await paused();
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await click('关闭');
  assert.equal(await page.evaluate(()=>window.ctx.state),'suspended');
  await click('设置');
  assert.equal(await fps.isChecked(),true);
  await click('恢复声音');
  await audible();
  assert.equal(await page.evaluate(()=>window.tracks.length),1,'resume must not layer the lobby track');
  await page.evaluate(()=>window.ctx.close());
  await click('关闭');
  await page.waitForFunction(()=>window.graphs.length===2 && window.tracks.length===2);
  await audible();
  await page.evaluate(()=>window.tracks.at(-1).stop());
  await page.waitForFunction(()=>window.tracks.length===3);
  await audible();
  await click('玩法');
  await page.locator('.demoLink').click();
  await page.waitForFunction(()=>window.tracks.length===4 && Number(document.querySelector('.exhibition input')?.value)>100);
  await audible();
  await page.waitForFunction(()=>/^\d+ FPS$/.test(document.querySelector('.exhibition .battleFps')?.textContent));
  await click('暂停');
  await paused();
  assert.equal(await page.locator('.battleFps').count(),0);
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.equal(await page.evaluate(()=>window.ctx.state),'suspended','manual pause survives a foreground event');
  await click('继续');
  await audible();
  await page.waitForFunction(()=>/^\d+ FPS$/.test(document.querySelector('.exhibition .battleFps')?.textContent));
  await click('关闭');
  await page.waitForFunction(()=>window.tracks.length===5);
  await audible();
  assert.equal(await page.evaluate(()=>window.graphs.length),2);
  // A few hosts report a running context but stop advancing its clock.
  await page.evaluate(()=>Object.defineProperty(window.ctx,'currentTime',{value:window.ctx.currentTime}));
  await page.waitForFunction(()=>window.ctx.state==='closed');
  await click('设置');
  await page.waitForFunction(()=>window.graphs.length===3 && window.tracks.length===6);
  await audible();
  await page.getByRole('slider',{name:'音乐音量'}).press('Home');
  await page.waitForFunction(()=>!window.audible());
  await click('关闭');
  await audible(); // UI sound alone, with background music at zero.
  await page.waitForFunction(()=>!window.audible());
  await page.close();
  console.log('Web Audio output, lost loop, retry, mute, foreground, closed context and replay pause passed');
}

async function playScreens(browser,url,errors) {
  const {fresh}=await import('./progress.ts');
  const {stages}=await import('./pve.ts');
  const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:2,
    userAgent:'Mozilla/5.0 (Linux; Android) BiliApp/1.0',reducedMotion:'reduce'});
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
  const save=fresh();
  save.team=[0,1,2];
  save.heroes=save.team.map(i=>({seed:i+1,alias:i,rating:4.5,hp:0,atk:0,spd:0,fights:0,wins:0}));
  await page.addInitScript(initial=>{
    const key='name-fight:toy:offline-guest';
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(initial));
    window.toy={
      getContainerState:async()=>({safeArea:{top:82,bottom:64,right:0,left:0}}),
      onContainerChange(fn){window.changeInsets=fn;return ()=>{};},
      getRankList:async()=>Array.from({length:20},(_,i)=>({rank:i+1,nickname:'凭栏听雨夜归人'+i,score:1820-i})),
      getMyRank:async()=>({ranked:false}),
      submitScore:async()=>{window.unexpectedSubmission=true;}
    };
  },save);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  async function inspect(name,selector) {
    await page.locator(selector).last().waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(340);
    const rect=await page.evaluate(selector=>{
      const last=document.querySelectorAll(selector);
      const bounds=el=>Math.ceil(el.getBoundingClientRect().bottom);
      const main=document.querySelector('main');
      const nav=document.querySelector('nav');
      const elements=[main,...main.querySelectorAll('.arenaBody,.items,.rounds')];
      const overflow=Math.max(...elements.map(el=>el.scrollWidth-el.clientWidth));
      const screen=document.documentElement;
      const top=document.querySelector('.shell>header').getBoundingClientRect().top;
      const stage=document.querySelector('.arenaInk canvas')?.getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,x:Math.max(overflow,screen.scrollWidth-innerWidth),y:screen.scrollHeight-innerHeight,
        top,bottom:bounds(nav||main),target:bounds(last[last.length-1]),limit:bounds(main),extra:main.scrollHeight-main.clientHeight,
        stage:stage && [stage.x,stage.width,stage.height]};
    },selector);
    await page.screenshot({path:path.join(output,name+'.png'),fullPage:true,scale:'css'});
    assert.ok(rect.x<=1 && rect.y<=1 && rect.top>=82 && rect.bottom<=rect.height-64+1,name+JSON.stringify(rect));
    if(rect.stage || ['journey','tactics','letter','confirm','rank','recap','recap-small'].includes(name)){
      assert.ok(rect.target<=rect.limit+1 && rect.extra<=1,name+JSON.stringify(rect));
    }
    if(rect.stage){
      const [x,w,h]=rect.stage;
      assert.ok(Math.abs(w/h-600/430)<.01 && Math.abs(x*2+w-rect.width)<2,name+JSON.stringify(rect));
      assert.ok(await page.locator('.battle .actions button').last().evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),name+' controls');
    }
  }
  async function reachLast(selector){
    const last=page.locator(selector).last();
    await last.evaluate(el=>el.scrollIntoView({block:'nearest',behavior:'instant'}));
    await page.waitForFunction(selector=>{
      const all=document.querySelectorAll(selector);
      const el=all[all.length-1],r=el.getBoundingClientRect();
      return r.bottom<=innerHeight-64 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    },selector);
  }
  await page.goto(url);
  await click('商店');await inspect('store','.items .pair:last-child button');
  await reachLast('.items .pair:last-child button');
  await click('我的背包');await inspect('bag','.items .pair:last-child button');
  await page.setViewportSize({width:320,height:568});await inspect('store-small','.items .pair:last-child button');
  await reachLast('.items .pair:last-child button');
  await page.setViewportSize({width:360,height:800});
  await click('擂台');await click('战书');await inspect('letter','.arena .primary');
  await page.getByLabel('战书或战报').fill('3');
  await click('清空');
  assert.equal(await page.getByLabel('战书或战报').inputValue(),'');
  assert.equal(await page.locator('.sixDigits').count(),0);
  await click('英雄榜');await inspect('sky','.boardSheet .rankRow');
  await click('B 站战力周榜');await inspect('board','.platformRow');
  await reachLast('.platformRow');
  assert.equal(await page.evaluate(()=>window.unexpectedSubmission),undefined);
  await click('恩怨录');await inspect('history','.boardSheet');
  await click('排位');await inspect('rank','.arena .primary');
  await click('摆下擂台');await inspect('matchmaking','.rankCandidate');
  await reachLast('.rankCandidate button');
  await page.locator('.rankCandidate button').last().click();
  await inspect('confirm','.rankConfirm .actions');
  await page.locator('.rankConfirm').getByText('取消',{exact:true}).click();
  await page.setViewportSize({width:320,height:568});
  await page.locator('.rankCandidate').first().getByRole('button',{name:'挑战',exact:true}).click();
  await inspect('confirm-small','.rankConfirm .actions');
  assert.equal(await page.locator('.rankConfirm .actions button').count(),2);
  for(const button of await page.locator('.rankConfirm .actions button').all()){
    assert.ok(await button.evaluate(el=>{
      const r=el.getBoundingClientRect(), body=el.closest('.arenaBody').getBoundingClientRect();
      return r.top>=body.top && r.bottom<=body.bottom && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),'rank confirmation fully visible without manual scrolling');
  }
  await page.setViewportSize({width:360,height:800});
  await click('历练');await inspect('journey','.journey .primary');
  await page.locator('.journey .primary').click();
  await page.locator('.battle canvas').waitFor();
  await inspect('fight','.battle .actions');
  assert.equal(await page.locator('.battleFps').count(),0);
  await click('设置');
  const fps=page.getByRole('switch',{name:'显示战斗帧率'});
  await fps.check();
  await click('关闭');
  await page.waitForFunction(()=>/^\d+ FPS$/.test(document.querySelector('.battle .battleFps')?.textContent));
  for(const [width,height] of [[390,844],[412,915],[375,667],[320,568]]){
    await page.setViewportSize({width,height});await inspect('fight-'+width,'.battle .actions');
  }
  await click('1 倍速');await click('跳过动画');
  await inspect('recap-small','.results .actions');await reachLast('.results .recapRow');
  await page.setViewportSize({width:360,height:800});
  await inspect('recap','.results .actions');
  await click('回看第1场关键回合');await inspect('moment','.moment .actions');
  await click('返回战报');await click('返回历练');
  await page.reload();await click('设置');
  assert.equal(await fps.isChecked(),true);
  await fps.uncheck();
  await page.reload();await click('设置');
  assert.equal(await fps.isChecked(),false);
  await click('关闭');
  save.level=14;
  save.stars=Object.fromEntries(stages.slice(0,17).map(s=>[s.id,3]));
  save.bag.special_summon_token=1;
  await page.evaluate(data=>localStorage.setItem('name-fight:toy:offline-guest',JSON.stringify(data)),save);
  await page.reload();await click('历练');
  await inspect('tactics','.journey .primary');
  await click('固守');
  await page.setViewportSize({width:320,height:568});await reachLast('.journey .primary');
  await inspect('tactics-small','.journey .primary');
  console.log('Mobile store, bag, arena, journey, tactics, five fight sizes, recap and replay passed');
  await page.close();
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const files=[],errors=[];
  let release;
  const blocked=new Promise(resolve=>{release=resolve;});
  const server=http.createServer(async(req,res)=>{
    const key=req.url.slice(prefix.length);
    if(!req.url.startsWith(prefix) || !/^(index\.html|assets\/[\w.-]+)$/.test(key)) {
      res.writeHead(404).end();return;
    }
    files.push(key);
    const data=fs.readFileSync(path.join(dir,key));
    const mime={js:'text/javascript',css:'text/css',html:'text/html; charset=utf-8',webp:'image/webp',png:'image/png',mp3:'audio/mpeg'};
    res.writeHead(200,{'Content-Type':mime[key.split('.').pop()]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'max-age=600'});
    if(key.startsWith('assets/crane-')) {
      const split=Math.floor(data.length*.3);
      res.write(data.subarray(0,split));
      await blocked;
      res.end(data.subarray(split));
    } else res.end(data);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+prefix+'index.html';
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:3.5,userAgent:'Mozilla/5.0 (Linux; Android) BiliApp/1.0'});
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
    await page.addInitScript(()=>{
      window.toy={
        getContainerState:async()=>({safeArea:{top:82,bottom:64,right:0,left:0}}),
        onContainerChange(fn){window.changeInsets=fn;return ()=>{};},
        getCloudStorage:async()=>{throw Error('preview must not use cloud storage');}
      };
      window.voices=[];
      const play=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        window.voices.push([this.buffer.duration,...args]);
        return play.apply(this,args);
      };
    });
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    async function shot(name) {
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(350);
      const rect=await page.evaluate(()=>{
        const box=s=>document.querySelector(s)?.getBoundingClientRect();
        return {width:innerWidth,full:document.documentElement.scrollWidth,height:innerHeight,
          top:box('.shell>header').top+scrollY,bottom:box('nav').bottom+scrollY,primary:box('main .primary')?.bottom+scrollY};
      });
      assert.ok(rect.width>=rect.full && rect.top>=82,name+JSON.stringify(rect));
      assert.ok(rect.bottom<=rect.height-64+1,name+JSON.stringify(rect));
      console.log(name,JSON.stringify(rect));
      await page.screenshot({path:path.join(output,name+'.png'),fullPage:true,scale:'css'});
    }
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('.foil[aria-busy=false]').waitFor();
    await page.locator('.previewNote').waitFor();
    await shot('cover');
    await click('抽卡开包');
    await page.locator('.reveal .inkWait').waitFor();
    assert.equal(await page.locator('.reverse').count(),0);
    await shot('waiting');
    assert.equal(files.filter(n=>n.includes('crane-')).length,1);
    assert.ok(files.some(n=>n.includes('crane-512-')));
    release();
    await page.locator('.reverse').last().waitFor();
    assert.match(await page.locator('.reverse').first().evaluate(el=>getComputedStyle(el).backgroundImage),/crane-512-/);
    await page.waitForTimeout(850);
    await shot('backs');
    const sounds=files.filter(k=>/\.(mp3|wav)$/.test(k));
    console.log('Initial audio',sounds);
    assert.ok(sounds.some(k=>k.includes('lobby-')));
    assert.ok(sounds.every(k=>/\/(home|lobby)-/.test(k)));
    assert.ok(await page.evaluate(()=>window.voices.some(v=>v[3]===2.13)));
    await click('全部翻开');
    await page.locator('.flipped').nth(2).waitFor();
    await page.waitForTimeout(750);
    await shot('revealed');
    await click('保留这位，去取名');
    await page.locator('.hand:not(.falling)').waitFor();
    await shot('forge');
    const pending=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('name-fight:toy:offline-guest')));
    const before=await pending();
    await click('本名');
    await page.getByText(/缺少昵称接口/).waitFor();
    assert.equal(await page.locator('.sockets .tile').count(),0);
    await page.evaluate(()=>{window.toy.getUserProfile=async()=>{throw {type:'unsupported',message:'sensitive'};};});
    await click('重新获取');
    await page.getByText(/预览不支持.*unsupported/).waitFor();
    assert.doesNotMatch(await page.locator('.forge').innerText(),/路人甲|sensitive/);
    assert.deepEqual(await pending(),before);
    await shot('profile-retry');
    await page.evaluate(()=>{window.toy.getUserProfile=async()=>({nickname:'手机访客'});});
    await click('重新获取');
    assert.equal(await page.locator('.recipe').textContent(),'手机访客');
    await click('确认取名');await click('查看侠客录');
    assert.equal((await pending()).heroes[0].title.final_name,'手机访客');
    await page.locator('.roster .portrait.painted').first().waitFor();
    await shot('roster');
    await page.evaluate(()=>{
      window.toy.getAuthorVideoRange=async()=>({items:[],hasMore:false});
      window.toy.getAuthorRelation=async()=>({status:'ok',data:{isFollowing:true}});
    });
    const packs=(await pending()).packs;
    await click('商店');await click('互动有礼');
    await page.getByText(/视频待发布/).waitFor();
    assert.equal(await page.getByText('待开放').count(),2);
    await click('关注作者核验领取');
    await page.getByRole('button',{name:'关注作者已领取'}).waitFor();
    assert.equal((await pending()).packs,packs+5);
    await shot('support-waiting');
    await page.evaluate(()=>{
      const bvid='BV1234567890';
      window.toy.getAuthorVideoRange=async({end})=>({items:[{title:'名战江湖 · 试玩',bvid,publishTime:end-1}],hasMore:false});
      window.toy.getVideoUserActions=async({videos})=>({items:[{bvid:videos[0].bvid,status:'ok',liked:false,coinCount:2}]});
      window.toy.navigate=async req=>{window.openedVideo=req;};
    });
    await click('刷新视频');await click('去看视频');
    assert.deepEqual(await page.evaluate(()=>window.openedVideo),{type:'video',id:'BV1234567890'});
    await click('点赞视频核验领取');await page.getByText(/暂未查到/).waitFor();
    assert.equal((await pending()).packs,packs+5);
    await click('投币支持核验领取');
    await page.getByRole('button',{name:'投币支持已领取'}).waitFor();
    assert.equal((await pending()).packs,packs+10);
    await page.evaluate(()=>{
      window.toy.getVideoUserActions=async({videos})=>({items:[{bvid:videos[0].bvid,status:'ok',liked:true,coinCount:2}]});
    });
    await click('点赞视频核验领取');
    await page.getByText(/已领取 3 \/ 3/).waitFor();
    assert.equal((await pending()).packs,packs+15);
    await shot('support-granted');
    await click('侠客录');
    await page.evaluate(()=>window.changeInsets({safeArea:{top:28,bottom:14,left:21,right:20}}));
    assert.equal(await page.locator('.shell').evaluate(el=>getComputedStyle(el).padding),'28px 20px 14px 21px');
    // A cold combat bank used to drop the time-zero gong after 200 ms.
    await page.route('**/assets/effects-*.mp3',async route=>{
      await new Promise(resolve=>setTimeout(resolve,400));
      await route.continue();
    });
    await click('玩法');
    await page.locator('.demoLink').click();
    await page.waitForFunction(()=>window.voices.some(v=>v[2]===28.61092 && v[3]===1.74604));
    assert.equal(await page.evaluate(()=>window.voices.filter(v=>v[2]===28.61092).length),1);
    await click('关闭');
    // A paid pack must still be playable when the card image never finishes.
    const slow=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:3,reducedMotion:'reduce'});
    slow.setDefaultTimeout(9000);
    slow.on('pageerror',e=>errors.push(e.message));
    let unblock;
    const stalled=new Promise(resolve=>{unblock=resolve;});
    await slow.route('**/assets/crane-*',async route=>{await stalled;await route.continue();});
    await slow.goto(url,{waitUntil:'domcontentloaded'});
    await slow.getByRole('button',{name:'抽卡开包',exact:true}).click();
    await slow.locator('.inkFallback .reverse').last().waitFor();
    assert.equal(await slow.locator('.reverse').count(),3);
    await slow.getByRole('button',{name:'全部翻开'}).click();
    await slow.locator('.flipped').nth(2).waitFor();
    unblock();
    await slow.locator('.reveal:not(.inkFallback)').waitFor();
    await slow.getByRole('button',{name:'保留这位，去取名'}).click();
    await slow.getByRole('button',{name:'本名',exact:true}).waitFor();
    await audioRecovery(browser,url,errors);
    await drawParticles(browser,url,errors);
    await rareSeal(browser,url,errors);
    await playScreens(browser,url,errors);
    assert.deepEqual(errors,[]);
    console.log('Mobile partial transfer, audio, layout, and safe area passed');
  } finally {release();await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
