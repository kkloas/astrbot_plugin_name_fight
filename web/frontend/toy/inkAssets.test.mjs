import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogs } from './game.ts';

test('Toy loads the selected fighter and actual replay effects only, with a full-load fallback',async t=>{
  const requests=[];
  globalThis.__TOY_SELECTIVE_INK__=true;
  globalThis.Image=class {
    async decode(){requests.push(this.src.split('/').at(-1));}
  };
  t.after(()=>{delete globalThis.Image;delete globalThis.__TOY_SELECTIVE_INK__;});
  const {waitForBattleAssets}=await import('../../../web_animation/battle/InkStage.js');
  const attacker={martialArt:{id:'sword_xiaoyaowuxiang'},neigong:{id:'shenzhao_jing'},qinggong:{id:'swan_shadow'}};
  const attack={type:'attack',martialArtId:attacker.martialArt.id,moveIndex:0};
  await waitForBattleAssets({attacker});
  assert.deepEqual(requests,['ink-swan-wing.png']);
  await waitForBattleAssets({attacker,events:[attack]});
  assert.deepEqual(requests.slice(1),['ink-xiaoyao-kun.png']);
  const events=[{...attack,moveIndex:7},{type:'heal',cause:'fatal_block',sourceSkill:{id:'shenzhao_jing'}}];
  await Promise.all([waitForBattleAssets({attacker,events}),waitForBattleAssets({attacker,events})]);
  assert.deepEqual(requests.slice(2).sort(),['ink-heart-lotus.png','ink-xiaoyao-peng.png']);
  for(const martialArt of catalogs.art) await waitForBattleAssets({attacker:{martialArt}});
  for(const neigong of catalogs.inner) await waitForBattleAssets({defender:{neigong}});
  for(const qinggong of catalogs.step) await waitForBattleAssets({defender:{qinggong}});
  assert.ok(requests.includes('ink-blossom.png'));
  assert.ok(requests.includes('ink-dharma-wheel.png'));
  assert.ok(requests.includes('ink-rain.webp'));
  const count=requests.length;
  await waitForBattleAssets();
  assert.equal(count,requests.length,'no registered sprite should be unreachable from a fight');
  assert.equal(count,new Set(requests).size);
});
