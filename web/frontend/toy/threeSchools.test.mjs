import { test } from 'node:test';
import assert from 'node:assert/strict';
import arts from '../../../configs/martial_arts.json' with {type:'json'};
import { poseAt, draw } from '../../../web_animation/battle/InkStage.js';
import { schoolIndex } from '../../../web_animation/battle/threeSchools/timeline.js';
import { impact, centers } from '../../../web_animation/battle/threeSchools/motion.js';
import { battleCues } from '../src/audio/battleCues.ts';
import bank from '../src/audio/cues.json' with {type:'json'};

const schools=['sword_ittoryu','sword_xiaoyaowuxiang','staff_yuejiaqiang'];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function context(){
  let depth=0;
  const ctx=new Proxy({globalAlpha:1,canvas:{width:900},getTransform:()=>({a:1,e:0}),save(){depth++},restore(){depth--}},{
    get(obj,k){
      if(k in obj)return obj[k];
      return (...args)=>{
        for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),k);
        if(k==='measureText')return {width:50};
        if(k.startsWith('create'))return {addColorStop(){}};
      };
    }
  });
  return {ctx,check:()=>assert.equal(depth,0)};
}

test('三家演武按真实接触时间回放，镜像、换距、落空和重播一致',()=>{
  const seen=new Set();
  for(const id of schools){
    const art=arts.find(a=>a.id===id);
    const fighter={name:'试招',stats:{hp:1000,spd:60},martialArt:art};
    for(const [index,move] of art.moves.entries())for(const actor of ['a','b'])for(const miss of [true,false]){
      const target=actor==='a'?'b':'a', pair={actor,target,action:2};
      const turn={...pair,type:'turn_start',time:1900};
      const attack={...pair,type:'attack',time:2450,martialArtId:id,move:move.name,weaponType:art.type};
      const time=turn.time+(actor==='a'?950:1060);
      const outcome=miss?{...pair,type:'dodge',time}:
        {...pair,type:'damage',cause:'strike',time,amount:140,hpAfter:860,bodyPartKey:'chest'};
      const battle={attacker:fighter,defender:{...fighter,name:'接招'},events:[
        {type:'battle_start',time:0},turn,attack,outcome,{type:'turn_end',action:2,time:3600},
        {type:'battle_end',time:3900}
      ]};
      const i=schoolIndex(attack);
      assert.equal(i,schools.indexOf(id)*8+index);
      seen.add(i);
      const sounds=battleCues(battle).filter(s=>s.arsenal);
      assert.ok(sounds.every(s=>s.id in bank && s.time>=turn.time && s.time<3900));
      assert.equal(sounds.some(s=>s.time===time&&s.accent),!miss);
      assert.equal(sounds.some(s=>s.id==='dodge'),miss);
      for(const [width,extra] of [[600,96],[900,0]]){
        const at=t=>poseAt(battle,actor,t,width,turn,'mixed',true,undefined,undefined,false,extra);
        const pose=at(time),shot=pose.school;
        assert.equal(shot.id,i);
        assert.equal(shot.landed,!miss);
        assert.equal(shot.t,1500);
        assert.ok(Math.abs(shot.origin+shot.dir*centers[i]-
          (actor==='a'?width*.765+extra/2:width*.235-extra/2))<.001);
        assert.ok(shot.f.tip[0]>=impact(i)[0]);
        const {ctx,check}=context();
        for(const offset of [-253,0,86,316,641]){
          const frame=at(time+offset);
          for(const {root,hand,elbow} of frame.pose.limbs){
            assert.ok(distance(root,elbow)<=40.001 && distance(elbow,hand)<=40.001);
          }
          draw(ctx,battle,time+offset,width,false,true,'mixed',{extraDistance:extra});
          check();
        }
        assert.deepEqual(at(time),pose);
        assert.equal(at(time+870).school,undefined);
      }
    }
  }
  assert.equal(seen.size,24);
  assert.equal(schoolIndex({martialArtId:schools[0],move:'未知招式'}),-1);
});
