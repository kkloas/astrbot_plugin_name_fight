import assert from 'node:assert/strict';
import { test } from 'node:test';
import arts from './configs/martial_arts.json' with {type:'json'};
import { draw, poseAt } from './web_animation/battle/InkStage.js';
import { fitArsenal, drawArsenalLayer } from './web_animation/battle/arsenalArts.js';
import { moves as throws } from './web_animation/battle/arsenalScores.js';
import { inkWeight, vermilion } from './web_animation/battle/vermilion.js';
import { impactShot } from './web_animation/battle/impactShot.js';
import { drawWeapon } from './web_animation/battle/inkWeapons.js';
import { gear, spearReady, spearSpan } from './web_animation/battle/threeSchools/gear.js';
import { planPursuit } from './web_animation/battle/pursuit.js';
import { stateAt } from './web_animation/battle/replay.js';

function replay(art,move,actor,miss=false) {
    const target=actor==='a'?'b':'a';
    const fighter={name:art.name,stats:{hp:1000,spd:60},martialArt:art};
    const data={action:7,actor,target};
    const events=[
        {type:'turn_start',time:300,...data},
        {type:'attack',time:850,...data,martialArtId:art.id,weaponType:art.type,move:move.name},
        miss?{type:'dodge',time:1250,...data}:
            {type:'damage',time:1250,...data,cause:'strike',amount:120,hpAfter:880,bodyPartKey:'chest'},
        {type:'turn_end',time:2100,action:7},
        {type:'battle_end',time:2500},
    ];
    return {attacker:fighter,defender:fighter,events,winner:null};
}

function rig(battle,width=600) {
    const extra=width===900?0:96;
    const raw=(side,t,turn)=>poseAt(battle,side,t,width,turn,'mixed',true,undefined,undefined,false,extra);
    return {raw,path:planPursuit(battle,width,extra,raw)};
}

function context() {
    let depth=0;
    const marks=[];
    const ctx=new Proxy({
        globalAlpha:1,canvas:{width:600,height:430},
        save(){depth++}, restore(){assert.ok(--depth>=0)},
        measureText(){return {width:80}},
        getTransform(){return {a:1,d:1,e:0,f:0}},
        fill(){if(this.fillStyle==='#b92713')marks.push('contact')},
    },{get(o,k){
        if(k in o)return o[k];
        if(k.startsWith('create'))return ()=>({addColorStop(){}});
        return (...args)=>{
            for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),k);
        };
    }});
    return {ctx,count(){assert.equal(depth,0);return marks.length}};
}

test('ink follows displayed damage, saturates, and is independent of max HP and crit',()=>{
    const art=arts.find(a=>a.id==='fist_qishang');
    const b=replay(art,art.moves[0],'a'),[turn,,e]=b.events;
    const {path}=rig(b);
    const hand=path.frameAt('a',e.time,turn),victim=path.frameAt('b',e.time,turn);
    const spray=ev=>vermilion(ev,hand,victim,path.scroll(e.time));
    let previous=0;
    for(let amount=1;amount<=210;amount++){
        const ink=spray({...e,amount});
        assert.ok(ink.drops.length>=previous&&ink.drops.length<=160);
        previous=ink.drops.length;
        if(amount<175)assert.ok(inkWeight(amount+1)>inkWeight(amount));
        const alt=spray({...e,amount,crit:true,maxHp:50000});
        assert.equal(alt.scale,ink.scale);
        assert.equal(alt.drops.length,ink.drops.length);
    }
    assert.equal(inkWeight(0),0);
    assert.equal(inkWeight(175),inkWeight(99999));
    assert.deepEqual(spray(e),spray({...e,maxHp:50000}));
    for(const patch of [{amount:0},{type:'dodge'},{type:'heal'},{cause:'bleeding'},
        {cause:'thorns'},{cause:'deferred_damage'},{cause:'poisoned'},{cause:'part_counter'}]){
        assert.equal(spray({...e,...patch}),undefined);
    }
});

test('every move preserves its authored reach, equipment origin, mirror and hit timing',()=>{
    let n=0;
    for(const art of arts)for(const move of art.moves)for(const side of ['a','b']){
        for(const [width,miss] of [[600,false],[900,false],[1000,false],[600,true]]){
            const b=replay(art,move,side,miss),[turn,,e]=b.events;
            const {path,raw}=rig(b,width);
            const striker=path.frameAt(side,e.time,turn),receiver=path.frameAt(e.target,e.time,turn);
            const authored=raw(side,e.time,turn);
            const reach=striker.x-receiver.x, original=authored.x-raw(e.target,e.time,turn).x;
            assert.ok(Math.abs(reach-original)<1e-6,art.name+move.name);
            for(const key of ['river','school','arsenal']){
                if(!authored[key])continue;
                assert.ok(Math.abs(striker[key].origin-authored[key].origin-striker.x+authored.x)<1e-6);
            }
            const brush=context();
            path.paint(brush.ctx,e.time-1);
            assert.equal(brush.count(),0);
            path.paint(brush.ctx,e.time+42);
            assert.equal(brush.count(),miss?0:1,move.name);
            const cam=path.camera(e.time);
            assert.ok(cam.z>0&&Number.isFinite(cam.floor));
            for(const f of [striker,receiver]){
                assert.ok(Math.abs((f.x-cam.cx)*cam.z)<width/2,art.name+move.name);
            }
            n++;
        }
    }
    assert.equal(n,arts.reduce((sum,a)=>sum+a.moves.length,0)*8);
});

test('fists pursue through a combination and whips open the gap before casting on either side',()=>{
    const fist=arts.find(a=>a.id==='fist_qishang'),whip=arts.find(a=>a.id==='whip_baimang');
    for(const width of [600,900,1000])for(const near of ['a','b']){
        const far=near==='a'?'b':'a',dir=near==='a'?1:-1;
        const b=replay(fist,fist.moves[0],near);
        b[far==='a'?'attacker':'defender']=replay(whip,whip.moves[0],far).attacker;
        b.events=[near,near,far,far].flatMap((side,i)=>{
            const art=side===near?fist:whip;
            return replay(art,art.moves[0],side).events.slice(0,4)
                .map(e=>({...e,time:e.time+1900*i,action:7+i}));
        });
        b.events.push({type:'battle_end',time:8200});
        const {path,raw}=rig(b,width);
        const frame=(s,t)=>path.frameAt(s,t,stateAt(b,t).turn);
        const world=(s,t)=>dir*(frame(s,t).x+path.scroll(t));
        const screen=(s,t)=>{
            const cam=path.camera(t);
            return dir*(frame(s,t).x-cam.cx)*cam.z;
        };
        // Both move toward the whip's side until the counter has made space.
        // The second cast uses that space instead of repeating the retreat.
        for(const s of [near,far]){
            const x=[0,1250,3150,5050].map(t=>world(s,t));
            assert.ok(x.slice(1).every((v,i)=>v>x[i]),s+' '+x.join(','));
            assert.equal(world(s,6950),x.at(-1));
        }
        assert.equal(world(far,0),world(far,550));
        assert.ok(world(far,1250)-world(far,0)<=20);
        const flight=[];
        for(let t=3550;t<4860;t+=20){
            const airborne=frame(far,t).lift < -5;
            if(airborne!==flight.at(-1))flight.push(airborne);
        }
        assert.deepEqual(flight,[false,true,false]);
        // The whip starts to open in flight, plants at 4100 + 630 and
        // keeps the same footing from there through the 5050 contact.
        assert.ok(world(far,4500)<world(far,4620));
        assert.ok(world(far,4620)<world(far,4730));
        assert.ok(frame(far,4620).lift<0);
        assert.equal(world(far,5050),world(far,4730));
        assert.ok(world(near,1250)-world(near,0)>world(far,1250)-world(far,0));
        assert.ok(screen(far,5050)>screen(far,3150)+width*.15);
        assert.equal(world(far,5050),world(far,4800));
        const guard=frame(far,1250).pose;
        assert.ok(guard.whip.every(([x])=>x-guard.points[6][0]<45));
        for(const e of b.events.filter(e=>e.cause==='strike')){
            const t=e.time,turn=stateAt(b,t).turn;
            const reach=f=>f(near,t,turn).x-f(far,t,turn).x;
            assert.ok(Math.abs(reach(frame)-reach(raw))<1e-6);
        }
    }
});

test('three safe casts hold position through recovery and do not pan with each knockback',()=>{
    const whip=arts.find(a=>a.id==='whip_baimang'),fist=arts.find(a=>a.id==='fist_qishang');
    for(const side of ['a','b']){
        const b=replay(whip,whip.moves[0],side);
        b[side==='a'?'defender':'attacker']=replay(fist,fist.moves[0],'a').attacker;
        b.events=[whip.moves.at(-1),whip.moves[0],whip.moves[0]].flatMap((move,i)=>
            replay(whip,move,side).events.slice(0,4).map(e=>({...e,time:e.time+1900*i,action:7+i})));
        b.events.push({type:'battle_end',time:6200});
        const {path}=rig(b);
        const home=path.frameAt(side,0,undefined).x;
        const screen=[];
        for(let t=0;t<=5900;t+=25){
            const f=path.frameAt(side,t,stateAt(b,t).turn);
            assert.ok(Math.abs(f.x+path.scroll(t)-home)<1e-6,side+' at '+t);
            const cam=path.camera(t);
            screen.push((f.x-cam.cx)*cam.z);
        }
        assert.ok(Math.max(...screen)-Math.min(...screen)<15);
    }
});

test('ranged weapons keep their distance from a punch even when painted on the unarmed rig',()=>{
    const fist=arts.find(a=>a.id==='fist_qishang');
    for(const id of ['whip_baimang','hidden_baoyulihua','wheel_wulun','hammer_duanyue','zither_duanzhi']){
        const art=arts.find(a=>a.id===id);
        for(const actor of ['a','b']){
            const b=replay(actor==='a'?fist:art,(actor==='a'?fist:art).moves[0],actor);
            b.attacker=replay(fist,fist.moves[0],'a').attacker;
            b.defender=replay(art,art.moves[0],'b').defender;
            const {path}=rig(b);
            const x=t=>path.frameAt('b',t,stateAt(b,t).turn).x+path.scroll(t);
            assert.ok(x(1250)>=x(0),id+' '+actor);
        }
    }
});

function rangedSeries(id,side,turns) {
    const art=arts.find(a=>a.id===id),fist=arts.find(a=>a.id==='fist_qishang');
    const near=side==='a'?'b':'a';
    const battle=replay(art,art.moves[0],side);
    battle[near==='a'?'attacker':'defender']=replay(fist,fist.moves[0],near).attacker;
    // Positive entries are incoming punch damage, negative entries select
    // a return cast by its one-based move number. Zero is a dodged punch.
    battle.events=turns.flatMap((v,i)=>{
        const school=v<0?art:fist;
        return replay(school,school.moves[v<0?-v-1:0],v<0?side:near,v===0).events.slice(0,4)
            .map(e=>({...e,time:e.time+1900*i,action:i+1,...(e.type==='damage' && v>0 ? {amount:v} : {})}));
    });
    battle.events.push({type:'battle_end',time:1900*turns.length+600});
    return battle;
}

test('ranged chains keep one footing across different throws, reaches, screen sizes and sides',()=>{
    for(const [id,chain] of [
        ['hidden_baoyulihua',[-2,-7,-6]],['zither_duanzhi',[-7,-4,-2]],['wheel_wulun',[-3,-1,-5]],
        ['whip_baimang',[-8,-1,-3]],['hammer_duanyue',[-4,-1,-6]],['staff_yuejiaqiang',[-6,-7,-1]],
    ])for(const side of ['a','b'])for(const width of [600,900,1000]){
        const b=rangedSeries(id,side,chain);
        const {path}=rig(b,width);
        const home=path.frameAt(side,0).x,projected=[];
        for(let t=0;t<=5400;t+=50){
            const f=path.frameAt(side,t,stateAt(b,t).turn);
            assert.ok(Math.abs(f.x+path.scroll(t)-home)<1e-6,id+' '+side+' '+width+' '+t);
            if(width===600){
                const cam=path.camera(t);
                projected.push((f.x-cam.cx)*cam.z);
            }
        }
        if(projected.length)assert.ok(Math.max(...projected)-Math.min(...projected)<24,id);
    }
});

test('a short finisher can close after two planted long attacks with the same weapon',()=>{
    for(const [id,chain] of [
        ['hammer_duanyue',[-4,-1,-8]],['staff_bainiaochaofeng',[-1,-2,-5]],
    ])for(const side of ['a','b'])for(const width of [600,900,1000]){
        const b=rangedSeries(id,side,chain),dir=side==='a'?1:-1;
        const {path}=rig(b,width);
        const x=t=>dir*(path.frameAt(side,t,stateAt(b,t).turn).x+path.scroll(t));
        assert.equal(x(1250),x(0));
        assert.equal(x(3150),x(0));
        assert.ok(x(5050)>x(3150)+100,id);
    }
});

test('narrow-screen needle and wheel close-ups scale around the planted caster',()=>{
    for(const i of [2,6,7,14,15])for(const dir of [-1,1]){
        const anchor=300-dir*207;
        let dx=0,zoom=1;
        const ctx={translate(x){dx+=x*zoom},scale(x){zoom*=x}};
        fitArsenal(ctx,{i,t:760,dir},600,false,anchor);
        assert.ok(zoom<1);
        assert.ok(Math.abs(dx+anchor*zoom-anchor)<1e-6);
    }
});

test('ranged counters keep travelling through the wind-up, then settle before impact',()=>{
    const casts=[
        ['hidden_baoyulihua',6],['zither_duanzhi',2],['whip_baimang',1],['wheel_wulun',6],
        ['staff_yuejiaqiang',8],['staff_bainiaochaofeng',1],['hammer_duanyue',6],
        ['umbrella_yanyu',6],['sword_ittoryu',4],['sword_xuanmo',4],['blade_chixiao',6],
        ['palm_xianglong',5],['claw_jiuyin',6],['flute_yuxiao',4],
    ];
    for(const [id,move] of casts)for(const side of ['a','b'])for(const width of [600,900,1000]){
        const b=rangedSeries(id,side,[35,-move]);
        const {path,raw}=rig(b,width),dir=side==='a'?-1:1;
        const frame=t=>path.frameAt(side,t,stateAt(b,t).turn);
        const x=t=>dir*(frame(t).x+path.scroll(t));
        const start=2200,hit=3150;
        assert.ok(x(start)<x(start+420) && x(start+420)<x(hit),id);
        assert.equal(x(hit-180),x(hit));
        const prev=frame(start-.01).pose.points,now=frame(start).pose.points;
        for(const [j,[u,v]] of now.entries())
            assert.ok(Math.hypot(u-prev[j][0],v-prev[j][1])<1,id+' joint '+j);
        const turn=stateAt(b,hit).turn;
        const gap=sample=>sample(side,hit,turn).x-sample(turn.target,hit,turn).x;
        assert.ok(Math.abs(gap(raw)-gap(path.frameAt))<1e-6,id);
        const camera=path.camera(start+420);
        path.camera(hit);
        assert.deepEqual(path.camera(start+420),camera);
    }
});

test('each wheel and needle follows its wrist during release, including low leaps',()=>{
    for(const id of ['wheel_wulun','hidden_baoyulihua'])for(const side of ['a','b']){
        for(let move=1;move<=8;move++){
            const b=rangedSeries(id,side,[175,-move]),{path}=rig(b);
            const frame=t=>path.frameAt(side,t,stateAt(b,t).turn);
            const start=2200,release=start+throws[frame(start).arsenal.i].release;
            const f=frame(release),shot=f.arsenal;
            const x=t=>frame(t).x+path.scroll(t);
            assert.ok(Math.abs(x(release)-x(3150))>.01,id+' '+move);
            assert.equal(x(2970),x(3150));
            assert.ok(Math.abs(shot.origin+shot.dir*shot.f.hands[1][0]-f.x-shot.dir*f.pose.points[6][0])<1e-6);
            const brush=context(),offsets=[];
            brush.ctx.translate=(...xy)=>offsets.push(xy);
            drawArsenalLayer(brush.ctx,shot,false,false,false);
            assert.deepEqual(offsets[0],[shot.origin,324+f.lift]);
            assert.ok(Math.abs(shot.f.hands[1][1]-f.pose.points[6][1])<1e-6);
            if(id==='wheel_wulun')assert.ok(f.lift<0);
        }
    }
});

test('escape styles follow pressure and equipment, alternate on repeat, and remain seekable',()=>{
    for(const side of ['a','b']){
        const escape=(id,hit,start=1250)=>{
            const b=rangedSeries(id,side,[hit,-1,hit,-1]);
            const before=structuredClone(b);
            const {path}=rig(b);
            const frame=t=>path.frameAt(side,t,stateAt(b,t).turn);
            const frames=Array.from({length:52},(_,i)=>frame(start+300+i*20));
            for(const f of frames){
                const q=f.pose.points;
                for(const j of [7,9])for(const [a,c] of [[q[2],q[j]],[q[j],q[j+1]]])
                    assert.ok(Math.hypot(a[0]-c[0],a[1]-c[1])<=48.00001,id);
            }
            assert.deepEqual(frame(start+300),frames[0]);
            assert.deepEqual(b,before);
            // The dedicated throw now starts before the escape ends.
            // Sample just through the retreat and include its airborne apex.
            const retreat=frames.slice(3);
            const high=Math.max(...retreat.map(f=>-f.lift));
            const foot=Math.max(...retreat.map(f=>-Math.min(f.pose.points[8][1],f.pose.points[10][1])-f.lift));
            return high>20?'bound':foot>12?'step':'slide';
        };
        assert.equal(escape('hidden_baoyulihua',35),'slide');
        assert.equal(escape('hidden_baoyulihua',35,5050),'step');
        assert.equal(escape('zither_duanzhi',35),'step');
        assert.equal(escape('zither_duanzhi',175),'slide');
        for(const id of ['whip_baimang','wheel_wulun']){
            assert.equal(escape(id,175),'bound');
            assert.notEqual(escape(id,0),'bound');
            assert.notEqual(escape(id,175,5050),'bound');
        }
    }
});

test('actual enhanced draw paints once per direct strike on every school, including dedicated FX',()=>{
    for(const art of arts)for(const move of art.moves){
        const b=replay(art,move,'b');
        const options={webEnhanced:true,sceneTheme:'classic',extraDistance:96};
        const contact=(t,effects=true,reduced=false)=>{
            const brush=context();
            draw(brush.ctx,b,t,600,reduced,effects,'mixed',options);
            return brush.count();
        };
        assert.equal(contact(1290),1,move.name);
        assert.equal(contact(1249),0);
        assert.equal(contact(1290,false),0);
        assert.equal(contact(1290,true,true),0);
        assert.equal(contact(1290),1);
    }
});

test('chase, interruption, counter, world-space droplets and seek use the replay clock',()=>{
    const art=arts.find(a=>a.id==='fist_qishang');
    const b=replay(art,art.moves[0],'a');
    const actions=b.events.slice(0,4);
    b.events=[];
    for(const [i,actor] of ['a','a','a','b'].entries()){
        const target=actor==='a'?'b':'a';
        for(const e of actions)b.events.push({...e,actor,target,action:7+i,time:e.time+1900*i});
    }
    const before=structuredClone(b);
    const {path}=rig(b);
    const world=(s,t)=>path.frameAt(s,t,stateAt(b,t).turn).x+path.scroll(t);
    for(const s of ['a','b']){
        assert.ok(world(s,1250)<world(s,3150)&&world(s,3150)<world(s,5050));
    }
    // The counter lunges left BEFORE contact. After contact its victim
    // yields ground while the striker pulls back into the closing stance.
    assert.ok(world('b',6540)>world('b',6950));
    assert.ok(world('a',6950)>world('a',7320));
    assert.ok(world('b',7910)>world('b',6950));
    const shot=path.camera(3150);
    const brush=context();
    path.paint(brush.ctx,3190);
    path.paint(brush.ctx,1250);
    assert.equal(brush.count(),2);
    path.camera(500);
    assert.deepEqual(path.camera(3150),shot);
    assert.deepEqual(b,before);
    const skipped=structuredClone(b);
    skipped.events.splice(5,2,{type:'turn_skip',action:8,actor:'a',reason:'stunned',time:2500});
    const again=context();
    rig(skipped).path.paint(again.ctx,3180);
    assert.equal(again.count(),0);
    const multi=structuredClone(b);
    multi.events.splice(3,0,{...multi.events[2],time:1270});
    const both=context();
    rig(multi).path.paint(both.ctx,1300);
    assert.equal(both.count(),2);
});

test('all schools guard before the blow, plant rear then lead and resume on the original clock',()=>{
    for(const {id} of arts)for(const side of ['a','b']){
        const b=rangedSeries(id,side,[110,90]);
        const before=structuredClone(b);
        const {path,raw}=rig(b),m=path.marks[0],dir=m.dir;
        const frame=dt=>path.frameAt(side,m.at+dt,m.turn);
        const at=dt=>frame(dt).pose.points;
        const x=dt=>dir*(frame(dt).x+path.scroll(m.at+dt));
        const guard=at(-130)[6],old=raw(side,m.at-130,m.turn).pose.points[6];
        assert.ok(Math.hypot(guard[0]-old[0],guard[1]-old[1])>1,id);
        // The weapon stance may already have a slightly raised toe.
        // The bearing foot must stay at its actual contact height.
        const contact=at(0);
        assert.ok(at(100)[8][1]<contact[8][1]-3 && Math.abs(at(100)[10][1]-contact[10][1])<1e-6,id);
        assert.ok(Math.abs(at(280)[8][1]-contact[8][1])<1e-6 && at(280)[10][1]<contact[10][1]-3,id);
        assert.ok(x(450)>x(0)+20,id);
        const planted=frame(450);
        path.camera(m.at+1300);
        path.camera(m.at-120);
        assert.deepEqual(frame(450),planted);
        assert.deepEqual(b,before);
    }
});

test('critical, finishing, missed and ordinary shots use one recorded contact',()=>{
    const normal={martialArtId:'fist_qishang',move:'一击',actor:'a'};
    const special={...normal,move:'绝技·一击'};
    const hit={type:'damage',cause:'strike',amount:110,hpAfter:50,time:1250};
    const shot=(a,e,ms)=>impactShot(a,e,500,1250+ms);
    assert.equal(shot(normal,hit,50).replace,false);
    const crit={...hit,crit:true};
    assert.notEqual(shot(normal,crit,30).dx,0);
    assert.equal(shot(normal,crit,30).veil,0);
    assert.equal(shot(normal,crit,30).dx,-shot({...normal,actor:'b'},crit,30).dx);
    assert.ok(shot(special,hit,-215).z<.9);
    // Preserve the camera impulse and verify the softer vignette and slower onset.
    assert.equal(shot(special,crit,29).veil,.53/2);
    assert.equal(shot(special,crit,64).veil,.53);
    const lethal={...hit,action:3,target:'b',hpAfter:0};
    const revive={type:'heal',cause:'fatal_block',action:3,target:'b',time:1290,hpAfter:1};
    assert.equal(shot(normal,lethal,36).veil,.59/2);
    assert.equal(shot(normal,lethal,72).veil,.59);
    assert.equal(impactShot(normal,lethal,500,1314,[revive]).veil,0);
    assert.equal(impactShot(normal,lethal,500,1322,[{...revive,target:'a'}]).veil,.59);
    for(const ms of [-260,0,31,180,460,725]){
        const s=shot(special,{type:'dodge',time:1250},ms);
        assert.deepEqual([s.dx,s.dy,s.veil],[0,0,0]);
        assert.ok(s.z<=1);
    }
    assert.deepEqual(shot(special,crit,720),shot(normal,hit,50));
});

test('Yue spear and Ittoryu keep the authored edge, stock, grip and scabbard at the handoff',()=>{
    // Compare actual canvas paths with the dedicated painter at neutral grip.
    function paths(paint){
        const list=[];
        const ctx=new Proxy({},{get:(_,op)=>(...v)=>{
            if(['lineTo','moveTo','bezierCurveTo','quadraticCurveTo','ellipse'].includes(op))
                list.push([op,...v]);
        }});
        paint(ctx);
        return list;
    }
    for(const [id,wp,idx] of [['staff_yuejiaqiang','spear',4],['sword_ittoryu','katana',0]]){
        const f={hand:[0,0],second:[-32,0],line:0,axis:1,edgeAngle:0,len:spearReady,tail:spearSpan-spearReady};
        const held=paths(c=>drawWeapon(c,wp,'#222',0,undefined,wp==='spear'?spearReady:undefined));
        const painted=paths(c=>gear(c,idx,0,f,f));
        assert.ok(held.length>20);
        assert.deepEqual(held,painted.slice(0,held.length));
        for(const side of ['a','b'])for(let n=1;n<=8;n++){
            const b=rangedSeries(id,side,[70,-n,90]);
            const {path}=rig(b);
            const get=t=>path.frameAt(side,t,stateAt(b,t).turn);
            for(const t of [1050,1250,1380,1500,1860,2199.99]){
                const p=get(t).pose,[x,y]=p.points[6],[u,v]=p.points[4];
                if(!p.drawIn)assert.ok(Math.abs((x-u)*Math.sin(p.sword)-(y-v)*Math.cos(p.sword))<.01,id);
            }
            for(const t of [2200,3980]){
                const before=get(t-.01).pose,after=get(t).pose;
                for(const j of [3,4,5,6])
                    assert.ok(Math.hypot(...before.points[j].map((x,i)=>x-after.points[j][i]))<1,id+' joint '+j);
            }
            const lead=get(2199.99).pose,entry=get(2200).school.f;
            if(wp==='spear'){
                assert.ok(Math.abs(lead.spearLength-entry.len)<.01);
                assert.equal(entry.len+entry.tail,spearSpan);
            }else if(n===8){
                assert.ok(Math.abs(lead.drawIn.axis-entry.axis)<.01);
                assert.ok(Math.abs(lead.drawIn.show-entry.slide)<.01);
            }else{
                const gap=pose=>Math.hypot(...pose.points[4].map((x,i)=>x-pose.points[6][i]));
                assert.ok(Math.abs(gap(get(1500).pose)-13)<1e-6);
                assert.ok(Math.abs(gap(lead)-gap(get(2200).pose))<.01);
            }
        }
    }
});

test('camera boundary clamping avoids redundant t=0 and t=duration pose samples',()=>{
    const art=arts.find(a=>a.id==='whip_baimang');
    const b=replay(art,art.moves[0],'a');
    let t0Calls=0, tEndCalls=0;
    const duration=b.events.at(-1).time;
    const raw=(side,t,turn)=>{
        if(t===0)t0Calls++;
        if(t===duration)tEndCalls++;
        return poseAt(b,side,t,600,turn,'mixed',true,undefined,undefined,false,96);
    };
    const path=planPursuit(b,600,96,raw);
    t0Calls=0; tEndCalls=0;
    const startCam=path.camera(0);
    assert.ok(Number.isFinite(startCam.z) && startCam.z>0);
    // Clamping sample(i) to [0, maxIndex] means t=0 is sampled once per side (not 35x per side).
    assert.ok(t0Calls<=4,`expected <=4 t=0 samples, got ${t0Calls}`);
    const endCam=path.camera(duration);
    assert.ok(Number.isFinite(endCam.z) && endCam.z>0);
    assert.ok(tEndCalls<=4,`expected <=4 t=duration samples, got ${tEndCalls}`);
});
