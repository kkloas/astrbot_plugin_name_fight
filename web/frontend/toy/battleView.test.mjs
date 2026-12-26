import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogs,duel,decode,fighter} from './game.ts';
import {battleTitle,direction,extraDistance,finishingBlow,framing,lifeTrail,recap} from './battleView.ts';
import {inkFighter} from './inkFighter.ts';
import {refinePose} from './inkPose.ts';
import {stance} from './stance.ts';
import {defense} from './defense.ts';
import {draw,poseAt} from '../../../web_animation/battle/InkStage.js';
import {stateAt} from '../../../web_animation/battle/replay.js';
import {drawJudgeInk,judgeScore} from '../../../web_animation/battle/judgeBrush.js';
import {drawHeartBloom,drawHeartGuard} from '../../../web_animation/battle/heartGuard.js';
import {fight} from './combat.ts';

const demo=duel(decode('208525831837'),decode('572872332227'),2);

test('the finishing title grades the recorded winner from either player side',()=>{
  for (const [victoryKind,win,loss] of [
    ['quick','秒杀','速败'],['dominant','完胜','惨败'],['standard','获胜','落败'],
    ['clutch','险胜','惜败'],['judged','略胜','憾负'],
  ]) {
    const match={victor:'b',events:[{type:'victory_start',time:7900,victoryKind}]};
    assert.deepEqual(battleTitle(match,'b'),{at:7900,word:win});
    assert.deepEqual(battleTitle(match),{at:7900,word:loss});
  }
});

test('draws follow the relay outcome when a reserve survives and support legacy replays',()=>{
  const draw={victor:null,events:[{type:'victory_start',time:6000,victoryKind:'draw'}]};
  assert.deepEqual(battleTitle(draw),{at:6000,word:'平局'});
  assert.equal(battleTitle(draw,'a',1).word,'通关');
  assert.equal(battleTitle(draw,'a',0).word,'惜败');
  assert.deepEqual(battleTitle({victor:null,events:[{type:'battle_end',time:2700}]}),
    {at:1200,word:'平局'});
});

test('a life save cannot be a finishing blow and replay reads leave settlement intact',()=>{
  const copy=structuredClone(demo);
  const save=demo.events.find(e=>e.cause==='fatal_block');
  const strike=finishingBlow(demo);
  assert.ok(strike.time>save.time);
  assert.equal(direction(demo,save.time,stateAt(demo,save.time).turn).title,'神照护心');
  assert.equal(finishingBlow({...demo,events:demo.events.filter(e=>e.time<=save.time)}),undefined);
  const review=recap(demo);
  assert.equal(review.label,'双龙取水');
  assert.ok(review.at<strike.time && review.at>save.time);
  assert.ok(lifeTrail(demo,'b',save.time,1)>1);
  assert.equal(lifeTrail(demo,'b',save.time+630,1),1);
  assert.deepEqual(demo,copy);
});

test('a miss has no impact push and indirect finishes use the real cause',()=>{
  const miss=demo.events.find(e=>e.type==='dodge');
  assert.equal(direction(demo,miss.time,stateAt(demo,miss.time).turn).zoom,0);
  for(const [cause,label] of [['thorns','铁壁功反震'],['bleeding','流血'],['deferred_damage','暗劲发作']]) {
    const match={winner:'甲',events:[{type:'damage',cause,sourceSkill:{name:'铁壁功'},target:'b',hpAfter:0,time:990}]};
    assert.equal(recap(match).label,label);
  }
  assert.equal(recap({winner:null,events:[]}).label,'平分秋色');
});

const sample=(side,time)=>poseAt(demo,side,time,600,stateAt(demo,time).turn,'mixed',true,refinePose,stance);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

function response({side='b',weapon='sword_huashan',step='cloud_step',part,ratio=.32}) {
  const f=fighter({...decode('208525831837'),art:catalogs.art.findIndex(a=>a.id===weapon),
    step:catalogs.step.findIndex(q=>q.id===step)});
  const turn={type:'turn_start',actor:side==='b'?'a':'b',target:side,time:2000,action:1};
  const event=part?{type:'damage',cause:'strike',bodyPartKey:part,amount:f.stats.hp*ratio,hpAfter:80}:{type:'dodge'};
  const match={attacker:f,defender:f,events:[turn,
    {...turn,type:'attack',time:2550,move:f.martialArt.moves[0].name,martialArtId:weapon},
    {...turn,...event,time:2950},{type:'battle_end',time:4100}]};
  return (age,reduced=false,custom=true)=>poseAt(match,side,2950+age,600,turn,'mixed',true,
    refinePose,stance,reduced,extraDistance,custom?defense:undefined);
}

test('the hit leads with the struck part, with a second catch step only on a hard hit',()=>{
  for (const side of ['a','b']) {
    const frames=['head','chest','arm','abdomen','leg'].map(part=>response({side,part}));
    const [head,chest,arm,belly,leg]=frames.map(at=>at(190).pose.points);
    assert.ok(head[0][0]-head[1][0] < -10);
    assert.ok(chest[1][0]<chest[2][0]-18 && belly[1][0]>belly[2][0]+25);
    assert.ok(arm[6][1]>arm[1][1]+40 && leg[10][1]<-15);
    const light=response({side,part:'chest',ratio:.08});
    const travel=(at,t)=>Math.abs(at(t).x-at(0).x);
    assert.ok(travel(frames[1],285)>travel(frames[1],180)+8);
    assert.ok(travel(light,285)<travel(light,180));
    for (const at of frames) {
      assert.deepEqual(at(-5),at(-5,false,false));
      assert.deepEqual(at(750),at(750,false,false));
      assert.deepEqual(at(190,true),at(190,true,false));
    }
  }
});

test('defense preserves floor contact and weapon grips through slipping, ducking and landing',()=>{
  const slip=response({}),duck=response({step:'earth_root'}),jump=response({step:'zongyun_ti'});
  assert.ok(slip(66).pose.points[0][0]<-20);
  assert.ok(duck(66).pose.points[2][1]>slip(66).pose.points[2][1]+10);
  const apex=jump(135);
  assert.equal(apex.lift,-56);
  assert.ok(apex.pose.points[10][1]<-40);
  assert.equal(Math.abs(jump(375).lift),0);
  assert.deepEqual(apex,jump(135));
  for(const {id:step} of catalogs.step) for(const [weapon,gap] of [['staff_yuejiaqiang',61],['sword_xuantie',16]]) {
    const at=response({step,weapon});
    for(let t=-120;t<=630;t+=15) {
      const {pose:{points:p,sword},lift}=at(t);
      assert.ok(Math.max(...[7,8,9,10].map(i=>p[i][1]+lift))<=.01,step+' below floor');
      assert.ok(distance(p[4],[p[6][0]-gap*Math.cos(sword),p[6][1]-gap*Math.sin(sword)])<.01,step+' grip');
      assert.ok(p[6][1]+lift+(gap===61?140:110)*Math.sin(sword)<0,step+' weapon through floor');
    }
  }
});

test('the eight brush gestures meet their recorded target even after guard delays',()=>{
  const f=fighter(decode('6966571200235936'));
  const gestures=new Set();
  for(const {name} of f.martialArt.moves) {
    for(const actor of ['a','b']) for(const width of [600,1000]) {
      const dir=actor==='a'?1:-1;
      const turn={type:'turn_start',time:1900,action:1,actor,target:actor==='a'?'b':'a'};
      const attack={...turn,type:'attack',time:2450,move:name,martialArtId:f.martialArt.id,weaponType:'short_weapon'};
      assert.ok(judgeScore(attack));
      for(const [bodyPartKey,y] of Object.entries({head:190,chest:230,arm:240,abdomen:259,leg:291})) {
        const time=actor==='a'?2850:2890;
        const hit={...turn,type:'damage',time,cause:'strike',hpAfter:100,bodyPartKey,amount:65};
        const match={attacker:f,defender:f,events:[turn,attack,hit,{type:'battle_end',time:4100}]};
        const at=t=>poseAt(match,actor,t,width,turn,'mixed',true,refinePose,stance,false,extraDistance);
        const frame=at(time);
        const [u,v]=frame.pose.points[6], a=frame.pose.sword;
        const tip=[frame.x+dir*(u+45*Math.cos(a)),324+frame.lift+v+45*Math.sin(a)];
        const target=width*(dir>0?.765:.235)+dir*extraDistance/2;
        assert.ok(distance(tip,[target,y])<.01,name+' '+bodyPartKey);
        if(actor==='a' && width===600 && bodyPartKey==='chest') {
          gestures.add(JSON.stringify(at(time-140).pose.points[6]));
          assert.deepEqual(at(time),frame);
        }
      }
    }
  }
  assert.equal(gestures.size,8);
});

test('the verdict seal is reserved for real contact',()=>{
  const attack={martialArtId:'short_panguanbi',move:'一笔勾销'};
  const labels=[];
  const ctx=new Proxy({globalAlpha:1,fillText:t=>labels.push(t)},{get:(o,k)=>o[k]??(()=>{})});
  const draw=hit=>drawJudgeInk(ctx,attack,judgeScore(attack),1150,950,()=>({
    x:110,lift:0,pose:{points:[,,,,,,[80,-98]],sword:0,lean:0}
  }),1,hit,false);
  draw(false);
  assert.deepEqual(labels,[]);
  draw(true);
  assert.deepEqual(labels,['判']);
});

test('missing sprites still paint a lotus and leave the canvas stack balanced',()=>{
  let depth=0,petals=0;
  const gradient=()=>({addColorStop(){}});
  const ctx=new Proxy({
    globalAlpha:1, save(){depth++},restore(){assert.ok(depth>0);depth--},
    createRadialGradient:gradient,createLinearGradient:gradient,
    bezierCurveTo(){petals++},drawImage(){assert.fail('no Image in headless Node')},
  },{get:(o,k)=>o[k]??(()=>{})});
  const frame={x:200,lift:0,pose:{lean:0,points:[,[5,-115],[0,-63]]}};
  for (const reduced of [false,true]) {
    drawHeartBloom(ctx,frame,.55,reduced);
    assert.equal(depth,0);
    drawHeartGuard(ctx,frame,-1,.55,reduced);
    assert.equal(depth,0);
  }
  assert.ok(petals>0);
});

test('heart guard grounds the knee through the save, then yields to the next action',()=>{
  for(const cause of ['strike','thorns','bleeding']) {
    const make=(art,inner,spd)=>({...fighter({...decode('208525831837'),art,inner,step:0}),
      stats:{hp:300,def:0,spd,crt:0,eva:0,atk:100}});
    const a=make(cause==='bleeding'?15:0,cause==='thorns'?7:11,65),b=make(0,cause==='thorns'?1:7,50);
    if(cause==='thorns')a.currentHp=1;
    else b.currentHp=cause==='strike'?1:90;
    const match=fight(a,b,()=>.01),before=structuredClone(match);
    const save=match.events.find(e=>e.cause==='fatal_block');
    const turn=stateAt(match,save.time).turn;
    const next=match.events.find(e=>e.time>save.time && ['attack','turn_start'].includes(e.type));
    const span=Math.min(830,next.time-save.time);
    const at=(t,reduced=false)=>poseAt(match,save.target,t,600,stateAt(match,t).turn,'mixed',true,refinePose,stance,reduced,extraDistance,defense);
    const mid=save.time+span*.42;
    const f=at(mid);
    assert.ok(Math.abs(f.pose.points[7][1]+4)<.1 && f.pose.points[9][1]<-35,cause);
    assert.equal(Math.abs(f.lift),0);
    assert.equal(f.x,at(mid+span*.1).x);
    assert.equal(stateAt(match,mid).hp[save.target],1);
    assert.ok(at(mid,true).pose.points[7][1]<-6);
    assert.notEqual(direction(match,next.time,stateAt(match,next.time).turn).title,'神照护心');
    assert.deepEqual(at(mid),f);
    assert.deepEqual(match,before);
  }
});

test('stick figure clears the guard, keeps its reaches and rests on the ground',()=>{
  for(const [side,time] of [['a',1500],['a',5800],['a',10150],['b',12320],['b',27000]]){
    const {pose,lift}=sample(side,time);
    const p=pose.points;
    assert.ok(Math.abs(distance(p[0],p[1])-21)<1e-6);
    assert.ok(Math.abs(distance(p[1],p[2])-52)<1e-6);
    if(time===5800)assert.ok(distance(p[0],p[6])>19.5,'raised fist merges with head');
    if(time===1500 || time===27000){
      for(const ankle of [p[8],p[10]]){
        const floor=lift+ankle[0]*Math.sin(pose.lean)+ankle[1]*Math.cos(pose.lean);
        assert.ok(Math.abs(floor)<.01,'grounded ankle slides below floor');
      }
    }
    if(time===27000)assert.ok(distance(p[7],p[9])>20,'knees overlap after falling');
  }
});

test('the palm folds past the shoulder and the whip lands without snapping',()=>{
  const copy=structuredClone(demo);
  // Sample around retraction, takeoff, landing, fatal block and final impact.
  for(const [side,from,to,joint,limit] of [
    ['a',5648,5900,3,8],['a',6272,6450,3,31],
    ['b',11792,11950,10,10],['b',12480,12640,10,28],
    ['b',19936,20090,6,22],['b',25616,25700,6,23]
  ]){
    let prev;
    for(let t=from;t<=to;t+=16){
      const {x,lift,pose}=sample(side,t);
      const [u,v]=pose.points[joint],c=Math.cos(pose.lean),s=Math.sin(pose.lean);
      const point=[x+(side==='a'?1:-1)*(u*c-v*s),lift+u*s+v*c];
      if(prev)assert.ok(distance(point,prev)<limit,`joint ${joint} jumped at ${t}`);
      prev=point;
    }
  }
  const before=sample('b',12320);
  assert.ok(sample('a',10050).pose.points[8][1]<-12);
  assert.ok(sample('a',10150).pose.points[10][1]<-12);
  assert.ok(sample('b',20000).pose.points[2][1]<-60);
  assert.ok(sample('b',27000).pose.points[2][1]>-20);
  assert.deepEqual(sample('b',12320),before);
  for(const [side,time] of [['b',12320],['a',10450]]){
    const original=poseAt(demo,side,time,600,stateAt(demo,time).turn,'mixed',true);
    const refined=sample(side,time);
    for(const i of [4,6])assert.deepEqual(refined.pose.points[i],original.pose.points[i]);
    assert.deepEqual(refined.pose.whip,original.pose.whip);
  }
  assert.deepEqual(demo,copy);
});

test('opening salute, weight transfer and closing bow use the replay clock',()=>{
  const p=t=>sample('a',t).pose.points;
  assert.ok(distance(p(0)[4],p(0)[6])<10);
  assert.ok(p(800)[10][1]<-16);
  const guard=p(1400);
  assert.ok(distance(guard[6],p(1840)[6])>5);
  for(const i of [8,10])assert.ok(distance(guard[i],p(1840)[i])<.01);
  const victory=demo.events.find(e=>e.type==='victory_start');
  const at=victory.time;
  assert.ok(distance(p(at-1)[6],p(at)[6])<1);
  assert.ok(distance(p(at+840)[0],p(at+1760)[0])>16);
  assert.ok(distance(p(at+1100)[4],p(at+1750)[4])>10);
  assert.deepEqual(guard,p(1400));
});

test('both grips follow the shaft through raising, guarding and settling',()=>{
  for(const [id,gap] of [['staff_yuejiaqiang',61],['sword_xuantie',16],['sword_ittoryu',13]]){
    const art=catalogs.art.findIndex(s=>s.id===id);
    const f=fighter({...decode('208525831837'),art});
    const match={attacker:f,defender:f,events:[
      {type:'victory_start',time:2300,actor:'b',victoryKind:'dominant'},
      {type:'battle_end',time:4100}
    ]};
    const angles=[];
    for(let t=0;t<=4100;t+=40){
      const {pose}=poseAt(match,'b',t,600,undefined,'mixed',true,refinePose,stance);
      const {points:p,sword}=pose;
      assert.ok(distance(p[4],[p[6][0]-gap*Math.cos(sword),p[6][1]-gap*Math.sin(sword)])<.001,id);
      if(t<2000)angles.push(sword);
    }
    assert.ok(Math.max(...angles)-Math.min(...angles)>.25);
  }
});

test('weapon guards keep distinct silhouettes through a full idle cycle',()=>{
  for(const id of ['sword_huashan','blade_chengyun','hidden_baoyulihua','short_panguanbi','whip_baimang']){
    const art=catalogs.art.findIndex(a=>a.id===id);
    const f=fighter({...decode('208525831837'),art});
    const match={attacker:f,defender:f,events:[{type:'battle_end',time:10000}]};
    for(const side of ['a','b']){
      const angles=[];
      let feet;
      for(let t=0;t<=9500;t+=32){
        const {pose}=poseAt(match,side,t,600,undefined,'mixed',true,refinePose,stance,false,extraDistance);
        const {points:p,sword}=pose;
        assert.ok(distance(p[0],p[4])>20 && distance(p[0],p[6])>20,id+' hand covers face');
        if(id==='blade_chengyun'){
          const dx=p[4][0]-p[6][0],dy=p[4][1]-p[6][1];
          assert.ok(Math.abs(dx*Math.sin(sword)-dy*Math.cos(sword))>14,id+' palm crosses edge');
        }
        if(id==='sword_huashan'||id==='short_panguanbi'){
          assert.ok(p[4][1]>p[2][1]+14 && p[4][0]<p[2][0]-12,id+' wrist must hang behind the hip');
          assert.ok(p[4][1]>p[3][1]+28,id+' forearm raised during guard');
        }
        if(t<1500)continue;
        feet??=[p[8],p[10]];
        assert.ok(distance(p[8],feet[0])<.01&&distance(p[10],feet[1])<.01,id+' drifting feet');
        if(id==='hidden_baoyulihua'){
          assert.ok(p[6][1]<p[1][1] && p[4][0]>p[6][0] && distance(p[4],p[5])>18);
        }else if(id==='blade_chengyun'){
          assert.ok(p[4][1]<p[6][1]-20 && p[4][0]>p[1][0]);
        }else {
          assert.ok(p[4][0]<p[3][0]-9 && p[3][0]<p[1][0],id+' hooked elbow');
        }
        angles.push(sword);
      }
      assert.ok(Math.max(...angles)-Math.min(...angles)>.19,id+' static wrist');
    }
  }
});

test('wider stage preserves close contact and gives projectiles and the whip room to travel',()=>{
  for(const actor of ['a','b'])for(const width of [600,1000]){
    const target=actor==='a'?'b':'a',dir=actor==='a'?1:-1;
    for(const id of ['sword_huashan','blade_chengyun','staff_yuejiaqiang','hidden_baoyulihua','zither_duanzhi','whip_baimang']){
      const art=catalogs.art.findIndex(a=>a.id===id);
      const f=fighter({...decode('208525831837'),art});
      const turn={type:'turn_start',actor,target,action:1,time:2000};
      const match={attacker:f,defender:f,events:[turn,
        {...turn,type:'attack',time:2550,moveIndex:0,move:f.martialArt.moves[0].name,martialArtId:id,weaponType:f.martialArt.type},
        {...turn,type:'damage',cause:'strike',time:2950,hpAfter:80,amount:120},{type:'battle_end',time:4100}]};
      const frame=(side,t,extra)=>poseAt(match,side,t,width,t<2000?undefined:turn,'current',true,refinePose,stance,false,extra,defense);
      const gap=(t,extra)=>dir*(frame(target,t,extra).x-frame(actor,t,extra).x);
      assert.ok(gap(1700,extraDistance)>gap(1700,0)*1.15);
      const hit=frame(actor,2950,extraDistance);
      if(id==='whip_baimang'){
        const aim=frame(target,1700,extraDistance).x;
        assert.ok(gap(2950,extraDistance)>gap(2950,0)+60);
        assert.ok(Math.abs(hit.x+dir*hit.pose.whip.at(-1)[0]-aim)<.01);
        match.events[2]={...turn,type:'dodge',time:2950};
        const miss=frame(actor,2950,extraDistance);
        assert.ok(Math.abs(miss.x+dir*miss.pose.whip.at(-1)[0]-aim)<.01);
        assert.ok(dir*(frame(target,2950,extraDistance).x-aim)>1);
      }else if(id==='hidden_baoyulihua'||id==='zither_duanzhi'){
        assert.equal(hit.x,frame(actor,1700,extraDistance).x);
      }else {
        assert.ok(Math.abs(gap(2950,extraDistance)-gap(2950,0))<.01,id);
      }
      assert.equal(gap(3850,extraDistance),gap(1700,extraDistance));
    }
  }
});

test('all move poses support either figure, both facings, weapon rendering and seeking',()=>{
  let depth=0;
  const check=(...values)=>{for(const n of values)if(typeof n==='number')assert.ok(Number.isFinite(n))};
  const ctx=new Proxy({save:()=>depth++,restore:()=>depth--,
    createRadialGradient:(...args)=>{check(...args);return {addColorStop:check}},
    canvas:{width:600},getTransform:()=>({a:1,e:0}),measureText:()=>({width:40}),
    createLinearGradient:(...args)=>{check(...args);return {addColorStop:check}}
  },{get:(target,name)=>target[name]??check});
  let total=0;
  for(const [art,school] of catalogs.art.entries()){
    const f=fighter({...decode('208525831837'),art});
    for(const [moveIndex,move] of school.moves.entries()){
      for(const actor of ['a','b']){
        const target=actor==='a'?'b':'a';
        const turn={type:'turn_start',actor,target,action:1,time:0};
        const match={attacker:f,defender:f,winner:null,events:[turn,
          {...turn,type:'attack',time:550,moveIndex,move:move.name,martialArtId:school.id,weaponType:school.type},
          {...turn,type:'damage',cause:'strike',bodyPartKey:'chest',time:950,hpAfter:80,amount:120},
          {type:'battle_end',time:2200}]};
        for(const extra of [0,extraDistance])for(const time of [1110,685,950,1480,816,528]){
          const at=(side,t)=>poseAt(match,side,t,600,turn,'mixed',true,refinePose,stance,false,extra,defense);
          const frames={a:at('a',time),b:at('b',time)};
          if (school.mechanic) {
            assert.ok(frames[actor].river,move.name);
            draw(ctx,match,time,600,false,true,'mixed',
              {figure:inkFighter,refinePose,stance,defense,extraDistance:extra,sceneTheme:'classic'});
            assert.equal(depth,0,move.name);
          }
          const fit=framing(frames,600,.1,extra?(actor==='a'?.62:.38):.5);
          assert.ok(fit.scale>0&&fit.scale<=1.02);
          for(const [side,frame] of Object.entries(frames)){
            const px=frame.x*fit.scale+fit.offset;
            assert.ok(px>0 && px<600,school.name+' '+move.name);
            const {points:p,shoulders}=frame.pose;
            for(const [root,joint,length] of [[shoulders[0],3,40],[shoulders[1],5,40],[p[2],7,48],[p[2],9,48]]){
              assert.ok(distance(root,p[joint])<=length+.001 && distance(p[joint],p[joint+1])<=length+.001,move.name);
            }
            if(actor===side && school.id==='blade_chixiao' && [0,4].includes(moveIndex)){
              const prev=at(side,time-16);
              assert.ok(distance(prev.pose.points[4],p[4])<36,move.name);
            }
            inkFighter(ctx,frame.x,side,frame.pose,time,frame.weapon,frame.opacity,frame.lift,frame.sheathed,school.id);
            assert.equal(depth,0);
          }
        }
      }
      total++;
    }
  }
  assert.equal(total,198);
});
