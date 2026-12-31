import assert from 'node:assert/strict'
import {test} from 'node:test'
import {playbackBattle} from './web_animation/battle/replayTiming.js'
import {projectJoint,contactPoint} from './web_animation/battle/vermilion.js'
import {motionVariantFor} from './web_animation/battle/motionVariants.js'
import {battleCues} from './web/frontend/src/audio/battleCues.ts'
import {replayDuel} from './web/frontend/toy/game.ts'
import {readReport} from './web/frontend/toy/letters.ts'

import {poseAt} from './web_animation/battle/InkStage.js'
import {planPursuit} from './web_animation/battle/pursuit.js'
import {stateAt} from './web_animation/battle/replay.js'
import {refinePose} from './web/frontend/toy/inkPose.ts'
import {stance} from './web/frontend/toy/stance.ts'
import {defense} from './web/frontend/toy/defense.ts'
import {extraDistance as ex} from './web/frontend/toy/battleView.ts'

const raw=(b,w=600)=>((s,t,turn)=>poseAt(b,s,t,w,turn,'mixed',true,refinePose,stance,false,ex,defense))
const plan=(b,w=600)=>planPursuit(b,w,ex,raw(b,w),refinePose)
const replay=code=>replayDuel(readReport(code))
const displayed=code=>playbackBattle(replay(code))
const event=(b,j,type)=>b.events.find(e=>e.action===j&&e.type===type)
const frames=b=>{
    const p=plan(b)
    return (side,t)=>p.frameAt(side,t,stateAt(b,t).turn)
}

// Reproducible rule-3 reports. Replaying them exercises the same speed
// queue, passive events and weapon snapshots that are sent to the viewer.
const umbrella='NF3-015035306186-365266824691-150-b-06139'
const stun='NF3-035235829953-203666316962-352-b-05585'
const hit='NF3-006635306160-013366824694-1-a-03325'
const slip='NF3-006635306160-013366824694-6-a-08130'
const stacked='NF3-122935817703-889866322365-1064-b-00809'
const katana='NF3-227935311557-180066316964-35-b-07869'

test('only the presentation clock changes, even when seeking past several skips',()=>{
    const data=({time,endTime,...other})=>other
    for(const code of [umbrella,stun,hit,slip,stacked,katana]){
        const original=replay(code),saved=structuredClone(original),b=playbackBattle(original)
        assert.equal(playbackBattle(original),b)
        assert.equal(playbackBattle(b),b)
        assert.deepEqual(b.events.map(data),saved.events.map(data))
        for(const [i,e] of b.events.entries()){
            if(i)assert(e.time>=b.events[i-1].time)
            if(e.endTime!=null)assert(e.endTime>=e.time)
            if(e.type==='attack')assert.equal(motionVariantFor(b,e),motionVariantFor(original,original.events[i]))
        }
        assert.deepEqual(battleCues(b).map(q=>q.id),battleCues(original).map(q=>q.id))
        assert.deepEqual(original,saved)
    }
    const original=replay(umbrella)
    const cut={...original,events:original.events.filter(e=>e.action<=2)}
    assert.equal(playbackBattle(cut),cut)
})

test('the faster fighter loses a turn and can attack next without an intervening blow',()=>{
    for(const [code,reason,wait] of [[umbrella,'disarmed',740],[stun,'stunned',540]]){
        const b=displayed(code),get=frames(b)
        const skip=event(b,2,'turn_skip'),start=event(b,2,'turn_start').time
        assert.equal(skip.reason,reason)
        assert.equal(event(b,2,'attack'),undefined)
        assert.equal(event(b,3,'turn_start').time-start,wait)
        assert.equal(event(b,3,'attack').actor,skip.actor)
        assert(event(b,2,'turn_end').weaponsReady[skip.actor])
        if(reason==='disarmed'){
            assert.equal(get(skip.actor,start).groundGear.kind,'umbrella')
            const grip=get(skip.actor,start+165),g=grip.groundGear
            const [x,y]=projectJoint(grip,skip.actor,grip.pose.points[6])
            assert(Math.hypot(x-g.x,y-g.y-324)<.25)
        }
        for(const t of [start+wait,event(b,3,'attack').time]){
            const f=get(skip.actor,t)
            assert(f.armed&&!f.groundGear)
        }
    }
})

test('a stun ending while disarmed must leave the weapon down',()=>{
    const b=displayed(stacked),get=frames(b)
    const skip=event(b,22,'turn_skip'),side=skip.actor
    assert.equal(skip.reason,'stunned')
    assert.equal(event(b,22,'turn_end').weaponsReady[side],false)
    for(const t of [skip.time,event(b,23,'attack').time,event(b,25,'turn_start').time]){
        const f=get(side,t)
        assert.equal(f.armed,false)
        assert.equal(f.groundGear.kind,'chakram')
    }
    assert.equal(event(b,25,'turn_skip').reason,'disarmed')
    assert.equal(event(b,25,'attack'),undefined)
    assert.equal(event(b,25,'turn_end').weaponsReady[side],true)
    const counter=get(side,event(b,28,'attack').time)
    assert(counter.armed&&!counter.groundGear)
})

test('the actual follow-up reaches a recovering target on hit and clears a dodge',()=>{
    for(const [code,j,loss] of [[hit,4,51],[slip,9,0]]){
        const b=displayed(code),get=frames(b)
        const m=plan(b).marks.find(v=>v.turn.action===j+1)
        assert.equal(m.turn.time-event(b,j,'turn_start').time,300)
        const t=m.at,s=m.target,attacker=get(m.side,t),victim=get(s,t)
        const [x,y]=contactPoint(victim,s,m.outcome.bodyPartKey??'chest')
        const p=attacker.pose,[u,v]=p.points[6]
        const [hx,hy]=projectJoint(attacker,m.side,[u,v])
        const [tx,ty]=projectJoint(attacker,m.side,[u+90*Math.cos(p.sword),v+90*Math.sin(p.sword)])
        const k=Math.max(0,Math.min(1,((x-hx)*(tx-hx)+(y-hy)*(ty-hy))/90**2))
        const gap=Math.hypot(hx+(tx-hx)*k-x,hy+(ty-hy)*k-y)
        assert.equal(m.dodge,!loss)
        assert(loss?gap<1:gap>20)
        assert.equal(stateAt(b,t-1).hp[s]-stateAt(b,t).hp[s],loss)
        get(m.side,t+1000)
        assert.deepEqual(get(s,t),victim)
    }
})

test('Ittoryu ultimate finishes visible, with the same sword angle and two-handed grip',()=>{
    const b=displayed(katana),get=frames(b)
    const m=plan(b).marks.find(v=>v.attack.move==='绝技·一之太刀')
    for(let dt=540;dt<=950;dt+=10)assert.equal(get(m.side,m.at+dt).opacity,1)
    const before=get(m.side,m.at+829.99),after=get(m.side,m.at+830)
    assert(before.school&&!after.school)
    const distance=([x,y],[u,v])=>Math.hypot(x-u,y-v)
    for(const i of [3,4,5,6])assert(distance(before.pose.points[i],after.pose.points[i])<1)
    assert(Math.abs(before.pose.sword-after.pose.sword)<.001)
    assert(Math.abs(distance(after.pose.points[4],after.pose.points[6])-13)<.01)
})
