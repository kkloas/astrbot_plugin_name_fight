import test from 'node:test';
import assert from 'node:assert/strict';
import { launchVideo, checkSupport, requestProfile } from './platform.ts';
import { claimSupport, fresh, parseSave } from './progress.ts';

function install(t, toy) {
  globalThis.window={toy};
  globalThis.location={pathname:'/toy/preview/mock/index.html'};
  t.after(()=>{delete globalThis.window;delete globalThis.location;});
}

test('launch discovery skips unrelated uploads, follows inclusive pages and stops at the first match',async t=>{
  const launch=Date.parse('2026-12-27T00:00:00+08:00')/1000;
  t.mock.timers.enable({apis:['Date'],now:(launch+500)*1000});
  const other={title:'其他游戏',bvid:'BV9876543210',publishTime:launch+10};
  const promo={title:'试玩《名战江湖》',bvid:'BV1234567890',publishTime:launch+40};
  install(t,{getAuthorVideoRange:async({start,end})=>{
    assert.equal(end,launch+500);
    if(start===launch) return {items:[other],hasMore:true};
    assert.equal(start,other.publishTime);
    return {items:[other,promo,{...promo,bvid:'BV9999999999',publishTime:launch+70}],hasMore:false};
  }});
  assert.deepEqual(await launchVideo(),promo);
  window.toy.getAuthorVideoRange=async()=>({items:[other],hasMore:false});
  assert.equal(await launchVideo(),undefined);
});

test('rewards require explicit positive results for the right video or author',async t=>{
  const bvid='BV1234567890';
  const item={status:'ok',bvid,liked:true,coinCount:0};
  install(t,{
    getAuthorRelation:async()=>({status:'ok',data:{isFollowing:false}}),
    getVideoUserActions:async req=>{
      assert.deepEqual(req,{videos:[{bvid}]});
      return {items:[item]};
    }
  });
  assert.equal(await checkSupport('follow'),false);
  assert.equal(await checkSupport('like',bvid),true);
  assert.equal(await checkSupport('coin',bvid),false);
  item.coinCount=2;
  assert.equal(await checkSupport('coin',bvid),true);
  item.status='unsupported';
  await assert.rejects(checkSupport('like',bvid));
  item.status='ok';
  item.bvid='BV9999999999';
  await assert.rejects(checkSupport('coin',bvid));
  window.toy.getAuthorRelation=async()=>({status:'denied',data:{isFollowing:true}});
  await assert.rejects(checkSupport('follow'),{type:'user_denied'});
  await assert.rejects(checkSupport('like'));
});

test('old saves can claim 5 packs once per task, including after reload',()=>{
  let save=fresh();
  const before=save.packs;
  for(const task of ['follow','coin','like']){
    assert.match(claimSupport(save,task),/\+5/);
    save=parseSave(JSON.stringify(save));
    assert.equal(claimSupport(save,task),undefined);
  }
  assert.equal(save.packs,before+15);
});

test('blank nickname, rejection and timeout do not poison a retry or expose raw errors',async t=>{
  install(t,{getUserProfile:async()=>({nickname:'  '})});
  assert.match((await requestProfile()).error,/未返回昵称/);
  window.toy.getUserProfile=async()=>{throw {message:'private',type:'private'};};
  assert.doesNotMatch((await requestProfile()).error,/private/);
  window.toy.getUserProfile=async()=>{throw {message:'toy id not available on host',type:'unknown'};};
  assert.equal((await requestProfile()).error,'作者预览尚无作品 ID');
  window.toy.getUserProfile=async()=>{throw {message:'data consent decision is rejected on a toy preview page',type:'unsupported'};};
  assert.equal((await requestProfile()).error,'作者预览无法保存新授权');
  t.mock.timers.enable({apis:['setTimeout']});
  let finish;
  window.toy.getUserProfile=()=>new Promise(resolve=>{finish=resolve;});
  const slow=requestProfile();
  t.mock.timers.tick(15000);
  assert.match((await slow).error,/超时/);
  finish({nickname:'过期响应'});
  window.toy.getUserProfile=async()=>({nickname:'新昵称'});
  assert.equal((await requestProfile()).nickname,'新昵称');
});
