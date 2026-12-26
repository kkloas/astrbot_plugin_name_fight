import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as next} from 'node:timers/promises';
import {cloudKey,openCloud,slotKey} from './cloud.ts';
import {fresh} from './progress.ts';

function setup(t) {
  const map=new Map();
  globalThis.localStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  t.after(()=>delete globalThis.localStorage);
  t.mock.timers.enable({apis:['setTimeout']});
  const tick=async ms=>{t.mock.timers.tick(ms);await next();};
  const remote={[cloudKey]:JSON.stringify(fresh())};
  const sdk={
    getCloudStorage:async()=>({...remote}),
    setCloudStorage:async data=>{Object.assign(remote,data);}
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
