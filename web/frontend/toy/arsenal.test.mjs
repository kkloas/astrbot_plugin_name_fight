import { test } from 'node:test';
import assert from 'node:assert/strict';
import arts from '../../../configs/martial_arts.json' with { type:'json' };
import { battleCues } from '../src/audio/battleCues.ts';
import { poseAt } from '../../../web_animation/battle/InkStage.js';
import { needleTiming } from '../../../web_animation/battle/arsenalScores.js';
import { arsenalFrame } from '../../../web_animation/battle/arsenalArts.js';
import { riverFrame } from '../../../web_animation/battle/riverArts.js';

const ids=['wheel_wulun','hidden_baoyulihua','hammer_duanyue'];
const counts=[7,4,1,3,3,6,16,31];
test('手臂转入纵深或跪地时投影允许缩短，骨段不能拉伸',()=>{
  const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  for(const [k,id] of ids.entries()) for(const [j,{name}] of arts.find(a=>a.id===id).moves.entries()){
    for(let t=0;t<=1824;t+=8){
      const f=k===2?riverFrame({martialArtId:id,move:name},t,950,true,205,1,390)
        :arsenalFrame(k*8+j,t,950,true,205,1,390);
      const {points:p,shoulders:s}=f.pose;
      assert.ok(Math.abs(length(p[0],p[1])-21)<1e-6 && Math.abs(length(p[1],p[2])-52)<1e-6);
      for(const [root,mid,end,limit] of [[s[0],3,4,40],[s[1],5,6,40],[p[2],7,8,48],[p[2],9,10,48]]){
        for(const n of [length(root,p[mid]),length(p[mid],p[end])])
          assert.ok(n>0 && n<=limit+1e-6,`${name} ${t}ms ${mid}: ${n}`);
      }
    }
  }
});
for(const [k,id] of ids.entries()){
  const art=arts.find(a=>a.id===id);
  test(art.name+' 八招共用实战时钟，换边、变速接触和闪避保持声画对应',()=>{
    assert.equal(art.moves.length,8);
    for(const [j,move] of art.moves.entries()) for(const actor of ['a','b']) for(const miss of [false,true]){
      const fighter={name:'甲',martialArt:art,stats:{hp:1000}};
      const common={actor,target:actor==='a'?'b':'a',action:1};
      const turn={...common,type:'turn_start',time:1900};
      const contact=actor==='a'?950:1080;
      const time=turn.time+contact;
      const battle={attacker:fighter,defender:fighter,events:[
        turn,{...common,type:'attack',time:2450,martialArtId:id,weaponType:art.type,move:move.name},
        miss?{...common,type:'dodge',time}:{...common,type:'damage',amount:120,hpAfter:880,cause:'strike',time},
        {type:'turn_end',action:1,time:3500},
      ]};
      const list=battleCues(battle);
      assert.ok(list.every(c=>c.arsenal && c.volume>0 && c.rate>0),move.name);
      const frame=poseAt(battle,actor,time,600,turn,'mixed',false,undefined,undefined,false,96);
      const score=k===2?frame.river:frame.arsenal;
      assert.equal(score.dir,actor==='a'?1:-1);
      assert.equal(score.t,950);
      assert.equal(score.hit,!miss);
      if(k===1){
        const count=counts[j];
        assert.equal(list.length,miss?count:2*count);
        for(let n=0;n<count;n++){
          const {spawn,lag}=needleTiming(j+8,n);
          assert.equal(list[n].id,'flight'+n%2);
          assert.equal(list[n].time,turn.time+contact*spawn/950);
          if(!miss){
            assert.equal(list[n+count].id,'steel');
            assert.equal(list[n+count].time,time+lag);
          }
        }
        assert.equal(new Set(list.map(c=>c.time)).size,list.length);
      }else if(k===0){
        assert.equal(list[0].id,'wheel');
        assert.equal(list.filter(c=>['cut','seal'].includes(c.id)).length,miss?0:1);
        assert.equal(list.filter(c=>c.id==='pluck' && c.time>time).length,j<6?1:0);
      }else{
        assert.deepEqual(list.map(c=>c.id),['links','rush',miss?'dodge':[2,4,7].includes(j)?'ruin':'crush']);
      }
    }
  });
}
