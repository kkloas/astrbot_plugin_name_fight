import test from 'node:test';
import assert from 'node:assert/strict';
import {code,decode,duel,fighter,replayDuel,draw,catalogs} from './game.ts';
import {challengeText,ownsLetter,readReport,readLetter,reportText} from './letters.ts';

const privateCard={...draw(6),ascended:true,seed:8,title:{hasUserId:true,nickname:'不公开昵称',final_name:'不公开昵称'}};
const opponent=decode('0748131800113403');

test('a public challenge from a roster or vault hero is a practice round',()=>{
  const publicCopy=decode(readLetter(challengeText(privateCard)));
  assert.equal(ownsLetter({heroes:[opponent,privateCard]},publicCopy),true);
  assert.equal(ownsLetter({heroes:[privateCard,opponent]},publicCopy),true);
  assert.equal(ownsLetter({heroes:[opponent],vault:[privateCard]},publicCopy),true);
  assert.equal(ownsLetter({heroes:[opponent]},publicCopy),false);
  assert.equal(ownsLetter({heroes:[],vault:[opponent]},publicCopy),false);
});

test('the original attacker of a pasted NF3 report is still owned after moving to the vault',()=>{
  const seed=37, {victor}=duel(privateCard,opponent,3,seed);
  const text=reportText({offline:true,a:code(privateCard),b:code(opponent),seed,rules:3,victor});
  const report=readReport(readLetter(text));
  const save={heroes:[privateCard],vault:[]};
  assert.equal(ownsLetter(save,report.a),true);
  save.vault.push(save.heroes.pop());
  assert.equal(ownsLetter(save,report.a),true);
  assert.equal(ownsLetter(save,report.b),false);
});

test('the offline invitation retains every skill combination, stars and training without exposing a profile',()=>{
  for (const art of catalogs.art.keys()) for (const inner of catalogs.inner.keys()) for (const step of catalogs.step.keys()) {
    const c={...privateCard,art,inner,step};
    const message=challengeText(c);
    assert.ok(!message.includes('不公开昵称'));
    const digits=readLetter(message);
    assert.equal(digits,code(c));
    const original=fighter(c),copy=fighter(decode(digits));
    for (const key of ['stars','stats','martialArt','neigong','qinggong']) assert.deepEqual(copy[key],original[key]);
  }
  assert.equal(readLetter('擂台码【012345】'),'012345');
  assert.equal(readLetter('擂台挑战码 000000000（离线切磋）'),'000000000');
});

test('paste a shared report and reproduce the same round, with no transferable rewards or caller data',()=>{
  const a=code(privateCard),b=code(opponent);
  for(const seed of [0,1,1974334,4294967295]){
    const original=duel(privateCard,opponent,3,seed);
    const text=reportText({offline:true,a,b,seed,rules:3,victor:original.victor,coins:100,localHero:privateCard});
    assert.ok(!text.includes('不公开昵称'));
    const report=readReport(readLetter(text));
    assert.deepEqual(report,readReport(text));
    assert.equal(report.coins,0);
    assert.equal(report.ranked,false);
    assert.equal(report.localHero,undefined);
    const match=replayDuel(report);
    const actions=m=>m.events.map(({logs,...e})=>e);
    assert.deepEqual(actions(match),actions(original));
    assert.equal(match.victor,original.victor);
    assert.deepEqual(match.hp,original.hp);
    assert.equal(readLetter(text.replace('NF3-','NF4-')),'');
    assert.equal(readLetter(text.replace(a,b)),'');
    assert.equal(readLetter(text.replace(/\d】/,'】')),'');
    assert.equal(readLetter(readLetter(text).slice(0,-1)),'');
  }
  assert.equal(readReport(reportText({offline:true,a,b,rules:3,seed:2**32,victor:'a'})),null);
  assert.equal(reportText({offline:false,a,b,rules:3,seed:0}),'');
});
