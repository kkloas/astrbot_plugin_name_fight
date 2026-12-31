import assert from 'node:assert/strict';
import test from 'node:test';
import {guardBoard,reportBoard,join,publicCard,asGuard,loadBoard,opponents,achievement,enrollment,parsePosts,submitBout,once,weekOf,startBout,replay} from './jianghu.ts';
import {readReport,readLetter,reportText} from './letters.ts';
import {validCard} from './game.ts';
const [a,b,c]=['399335316938','036032331605','015824821780'].map(publicCard);
const A='100000000001',B='100000000002',C='100000000003';
const guard=(tag,card)=>({...enrollment(tag,card),nickname:'同名擂主',ranked:true,rank:1});
const bout=(author,target,x,y,seed,returning=false)=>({author,target,returning,body:startBout(x,y,seed).body});
const first=bout(A,B,a,b,41),second=bout(B,A,b,a,20,true);
const roster=[guard(A,a),guard(B,b),guard(C,a)];
function api(mine=roster[0],daily=[],self) {
  return {
    getRankInfo:async()=>{throw {type:'unsupported'}},
    getRankList:async q=>{
      assert([guardBoard,reportBoard].includes(q.board));
      assert.equal(q.limit,100);
      assert.equal(q.withScoreNote,true);
      assert.equal(q.period,q.board===guardBoard?'week':'day');
      return q.board===guardBoard?roster:daily;
    },
    getMyRank:async q=>q.board===guardBoard?mine:self?{...self,ranked:true}:{ranked:false},
    submitScore:async s=>{throw new Error('unexpected write '+s.board)}
  };
}
test('same names and duplicate builds do not merge identities; exclude self and rematches',async()=>{
  const board=await loadBoard(api());
  assert.deepEqual(opponents(board,a).map(g=>g.tag),[C,B]);
  assert.deepEqual(roster.map(asGuard).map(g=>g.tag),[A,B,C]);
  assert.equal(asGuard({...guard(C,a),score:1}),undefined);
  const batch=[first,bout(A,C,a,a,88)];
  assert.deepEqual(parsePosts(achievement(batch)),batch);
  assert.throws(()=>achievement([first,first]));
  assert.throws(()=>achievement([first,second]));
  assert.throws(()=>achievement([{...first,target:A}]));
  assert.throws(()=>achievement([...batch,first]));
  assert.equal(once({...board,entries:[first]},B),false);
  assert.equal(once({...board,entries:batch},'100000000004'),false);
});
test('first strike and revenge reproduce the exact events on the opposite device',()=>{
  for(const [x,y,seed,p] of [[a,b,41,first],[b,a,20,second]]) {
    const {match,body}=startBout(x,y,seed);
    assert.equal(p.body,body);
    assert.equal(match.victor,'a');
    assert.deepEqual(replay(body).events,match.events);
    assert.deepEqual(replay(body).hp,match.hp);
    const mismatch=readLetter(reportText({...readReport(body),victor:'b'}));
    assert.throws(()=>replay(mismatch),/胜负/);
    assert.throws(()=>replay(body.slice(0,-1)),/战报/);
  }
});
test('two maximum-length NF3 records fit together and malformed scores are ignored',()=>{
  const x=publicCard('17303173409031428790169873'), y=publicCard('15469059637016211916022893');
  assert.equal(x.imprint.nickname,'本名侠客');
  assert.equal(validCard(x),false,'a public build must never pass as a private save');
  assert.equal(publicCard('17303173409031428790169872'),undefined);
  assert.equal(publicCard('99999999999999999999022893'),undefined);
  assert.equal(asGuard(guard(B,y)).card.imprint.avatar,undefined);
  const entries=[bout(A,B,x,y,4294967295),bout(A,C,x,x,4294967294,true)];
  const max=achievement(entries);
  assert.equal(max.scoreNote.length,197);
  assert.deepEqual(parsePosts(max),entries);
  assert.deepEqual(parsePosts({...max,score:99}),[]);
  assert.deepEqual(parsePosts({...max,scoreNote:max.scoreNote+'extra'}),[]);
});
test('incoming and own reports appear once, with incompatible snapshots excluded',async()=>{
  const mine=achievement([first]);
  const wrong=achievement([bout(C,B,b,c,41)]);
  const board=await loadBoard(api(roster[0],[mine,achievement([second]),wrong],mine));
  assert.deepEqual(board.posts,[first,second]);
  assert.equal(board.points,3);
  assert.deepEqual(board.entries,[first]);
  assert.equal(board.readOnly,'');
  assert.equal((await loadBoard(api(roster[0],[],achievement([second])))).readOnly.includes('校验'),true);
});
test('stale screens and yesterday cannot write into the current board',async()=>{
  const mock=api();
  const board=await loadBoard(mock);
  await assert.rejects(submitBout(mock,{...board,day:board.day-1},first,a),/零点/);
  await assert.rejects(submitBout(api(roster[0],[],achievement([first])),board,first,a),/已变化/);
  await assert.rejects(submitBout(mock,board,{...first,target:C},a),/刷新/);
  const writes=[];
  mock.submitScore=async s=>{writes.push(s);return s};
  await submitBout(mock,board,first,a);
  assert.deepEqual(writes,[achievement([first])]);
  await assert.rejects(submitBout(mock,{...board,entries:[first]},first,a),/切磋/);
  assert.equal(writes.length,1);
  const before=Date.parse('2026-12-27T23:59:59.999+08:00');
  assert.equal(weekOf(before+1),weekOf(before)+1);
});
test('keep NF1 power intact and allow a different attack hero without changing the guard',async()=>{
  assert.deepEqual([guardBoard,reportBoard],[2,3]);
  const board=await loadBoard(api()), p=bout(A,B,c,b,314);
  const mock=api(), writes=[];
  mock.submitScore=async s=>{writes.push(s);return {score:9999}};
  await assert.rejects(submitBout(mock,board,p,a),/刷新/);
  await assert.rejects(submitBout(api(roster[2]),board,p,c),/刷新/);
  const day=await submitBout(mock,board,p,c);
  assert.equal(day.board,3);
  assert.ok(day.score<=3);
  assert.deepEqual(writes,[day]);
  const defender=await loadBoard(api(roster[1],[day]));
  assert.deepEqual(defender.posts,[p]);
  assert.deepEqual(defender.guards.find(g=>g.tag===A).card,a);
  const secondOpponent=bout(A,C,b,a,123);
  const next=api(roster[0],[day],day);
  next.submitScore=mock.submitScore;
  const nextDay=await submitBout(next,await loadBoard(next),secondOpponent,b);
  assert.deepEqual(parsePosts(nextDay),[p,secondOpponent]);
  assert.ok(nextDay.score>day.score && nextDay.score<=6);
  assert.equal(writes.length,2);
});
test('roster submission needs a free slot, input approval and a valid card',async()=>{
  const mock=api({ranked:false}),named=publicCard('7750304300298');
  const writes=[];
  mock.submitScore=async s=>{writes.push(s);return {score:9999}};
  mock.checkInputSafety=async()=>({passed:false,status:'unavailable'});
  await assert.rejects(join(mock,named,A),/暂时/);
  mock.checkInputSafety=async()=>({passed:false,status:'rejected'});
  await assert.rejects(join(mock,named,A),/未通过/);
  await assert.rejects(join(api(),a,A),/已摆擂/);
  assert.equal(writes.length,0);
  mock.checkInputSafety=async()=>({passed:true,status:'ok'});
  await join(mock,named,A);
  assert.deepEqual(writes,[enrollment(A,named)]);
  assert.equal(writes[0].board,2);
});
