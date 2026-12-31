import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as next} from 'node:timers/promises';
import {cloudKey,openCloud,slotKey,unpackCloud} from './cloud.ts';
import {fresh,openPack,beginNaming,forge} from './progress.ts';

function setup(t) {
  const map=new Map();
  globalThis.localStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  t.after(()=>delete globalThis.localStorage);
  t.mock.timers.enable({apis:['setTimeout']});
  const tick=async ms=>{t.mock.timers.tick(ms);await next();};
  const remote={[cloudKey]:JSON.stringify(fresh())};
  const sdk={
    getCloudStorage:async keys=>Object.fromEntries(Object.entries(remote).filter(([k])=>!keys.length || keys.includes(k))),
    setCloudStorage:async data=>{
      if(Object.keys({...remote,...data}).length>128 || Object.values(data).some(v=>Buffer.byteLength(v)>1024))
        throw Error('Toy cloud quota');
      Object.assign(remote,data);
    }
  };
  return {sdk,remote,map,tick};
}

test('SDK throttling retries the latest snapshot without another click',async t=>{
  const {sdk,remote,map,tick}=setup(t);
  const c=await openCloud(sdk),statuses=[];
  let calls=0;
  sdk.setCloudStorage=async data=>{
    if(!calls++) throw {code:307044};
    Object.assign(remote,data);
  };
  c.write({...c.save,coins:25},s=>statuses.push(s));
  await tick(260);
  assert.match(statuses.at(-1),/自动重试/);
  c.write({...c.save,coins:40},s=>statuses.push(s));
  c.drain();
  await tick(9900);
  assert.equal(calls,1);
  await tick(100);
  assert.equal(calls,2);
  assert.equal(JSON.parse(remote[cloudKey]).coins,40);
  assert.equal(map.size,0);
  assert.equal(statuses.at(-1),'');
});

test('recover only the same cloud slot after a reload, never replace newer remote data',async t=>{
  const {sdk,remote,tick}=setup(t);
  const c=await openCloud(sdk);
  const slot=remote[slotKey];
  c.write({...c.save,coins:42},()=>{});
  remote[slotKey]=crypto.randomUUID();
  assert.equal((await openCloud(sdk)).save.coins,0);
  remote[slotKey]=slot;
  const recovered=await openCloud(sdk);
  assert.equal(recovered.save.coins,42);
  remote[cloudKey]=JSON.stringify({...fresh(),coins:77,cloudSlot:slot,cloudRevision:crypto.randomUUID()});
  assert.equal((await openCloud(sdk)).save.coins,77);
  c.visible();
  await tick(300);
  assert.equal(JSON.parse(remote[cloudKey]).coins,77);
});

test('second commit during a slow write survives resume and is eventually saved',async t=>{
  const {sdk,remote,tick}=setup(t);
  const c=await openCloud(sdk);
  let finish;
  const normal=sdk.setCloudStorage;
  sdk.setCloudStorage=data=>new Promise(resolve=>{finish=()=>{Object.assign(remote,data);resolve();};});
  c.write({...c.save,coins:15},()=>{});
  await tick(300);
  c.write({...c.save,coins:30},()=>{});
  finish();await next();
  assert.equal(JSON.parse(remote[cloudKey]).coins,15);
  assert.equal((await openCloud(sdk)).save.coins,30);
  sdk.setCloudStorage=normal;
  await tick(450);
  assert.equal(JSON.parse(remote[cloudKey]).coins,30);
});

test('a limit on the first slot write keeps the existing character save and retries', async t=>{
  const {sdk,remote,tick}=setup(t);
  remote[cloudKey]=JSON.stringify({...fresh(),coins:81});
  const normal=sdk.setCloudStorage;
  sdk.setCloudStorage=async()=>{throw {code:307044}};
  const c=await openCloud(sdk);
  assert.equal(c.save.coins,81);
  c.resume(()=>{});
  c.write({...c.save,coins:96},()=>{});
  sdk.setCloudStorage=normal;
  await tick(10000);
  assert.equal(JSON.parse(remote[cloudKey]).coins,96);
});

test('invalid or unavailable cloud reads cannot overwrite progress',async t=>{
  const {sdk,remote}=setup(t);
  remote[cloudKey]='{';
  await assert.rejects(openCloud(sdk));
  assert.equal(remote[cloudKey],'{');
  assert.equal(remote[slotKey],undefined);
  sdk.getCloudStorage=async()=>{throw Error('offline')};
  await assert.rejects(openCloud(sdk),/offline/);
});

test('two visible clients never replace a newer roster with an old check-in', async t=>{
  const {sdk,remote,map,tick}=setup(t);
  const a=await openCloud(sdk), b=await openCloud(sdk), messages=[];
  a.write({...a.save,packs:9},()=>{});
  await tick(260);
  b.write({...b.save,packs:12,coins:50},text=>messages.push(text));
  await tick(260);
  assert.equal(JSON.parse(remote[cloudKey]).packs,9);
  assert.match(messages.at(-1),/暂停同步.*保留/);
  const copy=[...map.entries()].find(([k])=>k.startsWith('name-fight:toy:conflict:'));
  assert.equal(JSON.parse(JSON.parse(copy[1]).text).coins,50);
  assert.equal((await openCloud(sdk)).save.packs,9);
});

test('simultaneous saves recheck inside the lock, including the first revision',async t=>{
  const {sdk,remote,tick}=setup(t);
  const a=await openCloud(sdk), b=await openCloud(sdk), messages=[];
  let writes=0;
  sdk.setCloudStorage=async data=>{writes++;await next();Object.assign(remote,data);};
  a.write({...a.save,coins:15},s=>messages.push(s));
  b.write({...b.save,coins:20},s=>messages.push(s));
  await tick(300);await next();await next();
  assert.equal(writes,1);
  assert.equal(messages.filter(m=>m.includes('暂停同步')).length,1);
  assert.ok([15,20].includes(JSON.parse(remote[cloudKey]).coins));
});

test('switching accounts without a visibility event prevents the next write',async t=>{
  const {sdk,remote,tick}=setup(t);
  const c=await openCloud(sdk);
  remote[slotKey]=crypto.randomUUID();
  c.write({...c.save,coins:15},()=>{});
  await tick(260);
  assert.equal(JSON.parse(remote[cloudKey]).coins,0);
});

test('two packs migrate a small save, re-open in naming, and restore both heroes on a clean device',async t=>{
  const {sdk,remote,map,tick}=setup(t);
  let c=await openCloud(sdk);
  const s=c.save;
  openPack(s);beginNaming(s,0);forge(s,['@'],{nickname:'玄月'});
  c.write(s,()=>{});await tick(300);
  assert.equal(JSON.parse(remote[cloudKey]).heroes.length,1);
  openPack(s);beginNaming(s,2);
  assert.ok(Buffer.byteLength(JSON.stringify(s))>1024);
  c.write(s,()=>{});await tick(300);
  assert.ok(JSON.parse(remote[cloudKey]).parts>=2);
  assert.equal(map.size,0);
  c=await openCloud(sdk);
  assert.deepEqual(c.save.pending,s.pending);
  assert.deepEqual(c.save.hand,s.hand);
  forge(c.save,['@'],{nickname:'剑客🌙'});
  c.write(c.save,()=>{});await tick(300);
  assert.equal(map.size,0);
  const restored=await openCloud(sdk);
  assert.deepEqual(restored.save.heroes.map(h=>h.title.final_name),['玄月','剑客🌙']);
  assert.equal(restored.save.packs,8);
});

test('UTF-8 chunks stay in quota and survive offline reload, shrinking and repeated writes',async t=>{
  const {sdk,remote,tick,map}=setup(t);
  const s={...fresh(),sample:'墨🌊'.repeat(8100)};
  const c=await openCloud(sdk), normal=sdk.setCloudStorage;
  sdk.setCloudStorage=async()=>{throw Error('offline')};
  c.write(s,()=>{});await tick(300);
  assert.equal(map.size,1);
  const restored=await openCloud(sdk);
  assert.equal(restored.save.sample,s.sample);
  sdk.setCloudStorage=normal;
  restored.resume(()=>{});await tick(1);
  for(const sample of [s.sample,s.sample+'雨','江湖',s.sample]) {
    restored.write({...s,sample},()=>{});await tick(300);
    assert.equal(JSON.parse(unpackCloud(remote)).sample,sample);
    assert.ok(Object.keys(remote).length<=128);
    assert.ok(Object.values(remote).every(v=>Buffer.byteLength(v)<=1024 && v.isWellFormed()));
  }
  assert.equal(map.size,0);
});

test('a missing, truncated or mismatched cloud part never starts a new save',async t=>{
  const {sdk,remote,tick}=setup(t);
  const c=await openCloud(sdk);
  c.write({...c.save,sample:'江湖'.repeat(600)},()=>{});await tick(300);
  const original={...remote};
  const part=Object.keys(remote).find(k=>k.startsWith(cloudKey+'_part_'));
  assert.ok(part);
  let writes=0;
  sdk.setCloudStorage=async()=>{writes++;};
  delete remote[part];
  await assert.rejects(openCloud(sdk),/缺少分块/);
  remote[part]=original[part].slice(1);
  await assert.rejects(openCloud(sdk),/校验失败/);
  remote[part]=original[part];
  remote[cloudKey]=JSON.stringify({...JSON.parse(original[cloudKey]),cloudRevision:crypto.randomUUID()});
  await assert.rejects(openCloud(sdk),/版本不一致/);
  delete remote[cloudKey];
  await assert.rejects(openCloud(sdk),/缺少索引/);
  assert.equal(writes,0);
});

test('the official preview iframe loads the SDK, while lookalike domains stay local',async t=>{
  const {sdk}=setup(t);
  const loaded=[];
  globalThis.window={};
  globalThis.location={hostname:'otherbilibilitoy.com',pathname:'/toy/preview/test/index.html'};
  globalThis.document={createElement:()=>({}),head:{append(script){
    loaded.push(script.src);window.toy=sdk;script.onload();
  }}};
  t.after(()=>{delete globalThis.window;delete globalThis.document;delete globalThis.location;});
  const {boot,persist,isToyPreview,toyErrorReason}=await import('./platform.ts');
  await boot();
  assert.equal(loaded.length,0);
  location.hostname='bilibilitoy.com';
  let reads=0,writes=0;
  const read=sdk.getCloudStorage, write=sdk.setCloudStorage;
  sdk.getCloudStorage=keys=>{reads++;return read(keys);};
  sdk.setCloudStorage=data=>{writes++;return write(data);};
  const client=await boot();
  assert.deepEqual(loaded,['https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js']);
  assert.ok(isToyPreview());
  assert.match(client.warning,/仅存本机/);
  persist({...client.save,packs:8},()=>{});
  assert.equal((await boot()).save.packs,8);
  assert.equal(reads,0);
  assert.equal(writes,0);
  assert.match(toyErrorReason({type:'unknown'}),/预览暂不可用/);
  assert.match(toyErrorReason({code:307044}),/频繁/);
  location.pathname='/toy/preview-game/index.html';
  const live=await import('./platform.ts?live');
  assert.equal(live.isToyPreview(),false);
  const online=await live.boot();
  assert.equal(online.warning,'');
  assert.equal(online.save.packs,10);
  assert.equal(reads,1);
  assert.equal(writes,1);
  assert.match(live.toyErrorReason({type:'not_logged_in'}),/登录/);
});
