import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogs, replayDuel } from './game.ts';
import { readReport } from './letters.ts';
import { extraDistance } from './battleView.ts';
import { refinePose } from './inkPose.ts';
import { stance } from './stance.ts';
import { defense } from './defense.ts';
import { playbackBattle } from '../../../web_animation/battle/replayTiming.js';
import { poseAt } from '../../../web_animation/battle/InkStage.js';
import { motionVariantFor, usesBladeMotion } from '../../../web_animation/battle/motionVariants.js';
import { planPursuit } from '../../../web_animation/battle/pursuit.js';
import { projectJoint } from '../../../web_animation/battle/vermilion.js';
import { tipTrail } from '../../../web_animation/battle/tipTrail.js';

test('mixed playback keeps each blade school on its own authored track',()=>{
  for(const art of catalogs.art){
    const blade=['sword','blade'].includes(art.type) || art.id==='flute_yuxiao';
    assert.equal(usesBladeMotion({martialArtId:art.id}),blade,art.name);
    if(!blade)continue;
    for(const move of art.moves)for(const actor of ['a','b'])for(let action=1;action<=8;action++){
      const event={actor,action,martialArtId:art.id,move:move.name,time:action*2000};
      assert.equal(motionVariantFor({events:[event]},event),'current',move.name);
    }
  }
});

test('the wrist, support hand, feet and blade stay continuous in recorded exchanges',()=>{
  // Real reports include approach, handover from the last action and hurt poses.
  const reports=[
    ['NF3-631735306152-327166329562-1-b-05764','回风斩','寒枝点雪'],
    ['NF3-631735309753-327166329562-3-a-00391','无边落木'],
    ['NF3-631735313358-327166329562-3-b-09422','风起云涌'],
    ['NF3-631735316959-327166329562-3-a-02127','绝技·一之太刀'],
    ['NF3-631735318755-327166329562-1-b-04921','沧海一粟'],
    ['NF3-631735327757-327166329562-2-b-02326','横扫千军'],
    ['NF3-631735327757-327166329562-3-a-03286','拍击'],
    ['NF3-631735333158-327166329562-1-b-05103','千翎竞发'],
    ['NF3-631735334953-327166329562-1-b-06476','卷沙回刃'],
    ['NF3-631735336759-327166329562-1-b-07816','绝技·一剑霜寒','万剑归宗'],
    ['NF3-631735336759-327166329562-2-b-08777','太极封锋'],
    ['NF3-631735338555-327166329562-1-b-02524','血影旋斩','残阳撩月','焚风踏浪'],
    ['NF3-631735805145-327166329562-1-b-04852','落英缤纷','凤曲长鸣'],
  ];
  for(const [code,...moves] of reports){
    const b=playbackBattle(replayDuel(readReport(code)));
    const raw=(side,t,turn)=>poseAt(b,side,t,600,turn,'mixed',true,refinePose,stance,false,extraDistance,defense);
    const plan=planPursuit(b,600,extraDistance,raw,refinePose);
    for(const name of moves){
      const m=plan.marks.find(m=>m.side==='a' && m.attack.move===name && !m.dodge && m.outcome.hpAfter>0);
      assert.ok(m,name);
      const at=dt=>plan.frameAt(m.side,m.turn.time+dt,m.turn);
      const contact=at(m.at-m.turn.time);
      let prev;
      for(let dt=0;dt<=1740;dt++){
        const f=at(dt),p=f.pose;
        const hip=projectJoint(f,m.side,p.points[2]);
        const rel=[4,6,10].map(j=>projectJoint(f,m.side,p.points[j]).map((v,k)=>v-hip[k]));
        // During iaido the signed projection can reverse. Compare the actual
        // screen-space edge, not an internal angle that wraps at the scabbard.
        const a=p.sword+p.lean+(p.roll||0),s=f.school?.f;
        rel.push(s ? s.tip.map((v,i)=>v-s.hand[i]) : [100*Math.cos(a),100*Math.sin(a)]);
        if(prev)rel.forEach(([x,y],j)=>{
          const d=Math.hypot(x-prev[j][0],y-prev[j][1]);
          assert.ok(d<=[3,2,3,5][j],name+' @ '+dt+' ms, track '+j+' moved '+d);
        });
        prev=rel;
      }
      assert.deepEqual(at(m.at-m.turn.time),contact,name+' seek');
    }
  }
});

test('ink interpolation preserves the original tip anchors with fewer pose samples',()=>{
  for(const n of [17,22,27,40,44]){
    let calls=0;
    const path=tipTrail(n,t=>{calls++;return [t,t*t];});
    assert.equal(calls,1+Math.ceil((n-1)/3));
    assert.equal(path.length,n);
    for(let i=0;i<n;i++){
      assert.equal(path[i][0],i);
      if(i%3===0 || i===n-1)assert.equal(path[i][1],i*i);
    }
  }
});
