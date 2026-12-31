const unit=t=>Math.max(0,Math.min(1,t))
const ease=(t,a,b)=>{const v=unit((t-a)/(b-a));return v*v*(3-2*v)}
const bump=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d))
const still=Object.freeze({replace:false,z:1,dx:0,dy:0,veil:0,focus:0,wide:0,pulse:0})

// One impulse along the line of the blow, with a diminishing return.
// The old heavy weapon shake is switched off for these same contacts.
function lens(m,t){
 if(!m||!(m.crit||m.ko||m.special))return still
 const age=t-m.at
 if(age< -690||age>=718)return still
 const actor=m.side==='a'?1:-1,overhead=m.art==='sword_xuantie'
 const rising=m.art==='fist_zuixian',fin=m.ko,hero=m.crit&&m.special
 const strength=unit(m.ratio/.47)
 // The widening starts with the tell, even if the defender will evade.
 // Hold enough space for the drawn sword, the full dragon, or the leap.
 const wide=m.special?bump(age,-646,-224,overhead?-34:-133,m.dodge?516:overhead?222:116)*(overhead?.207:rising?.188:.173):0
 if(m.dodge)return {...still,replace:true,wide,z:1-wide}
 const stop=fin?345:hero?298:m.special?253:150+54*strength
 const u=Math.max(0,age),impact=age>=0&&age<stop
 const power=fin?27:hero?17+9*strength:m.special?19:7+8*strength
 const period=fin?111:hero?98:m.special?93:82
 const oscillation=impact?Math.exp(-u/(.33*stop))*(1-ease(u,.55*stop,stop)):0
 const kick=oscillation*power*Math.sin(u*2*Math.PI/period)
 const recoil=oscillation*power*.21*Math.sin(u*2*Math.PI/(period*.67))
 const fall=overhead?.9:rising?-.49:m.part==='leg'?.43:.14
 const dx=actor*(kick*(overhead?.42:1)+recoil*fall)
 const dy=kick*fall+recoil
 const pulse=fin?bump(age,0,112,170,707)*.079:hero?bump(age,-29,overhead?210:111,overhead?231:129,517)*.056:
   m.special?bump(age,-32,overhead?209:104,overhead?230:122,471)*.029:m.crit?bump(age,0,58,67,241)*(.012+.009*strength):0
 const veil=fin?.59*bump(age,0,72,117,462):hero?.53*bump(age,0,58,86,340):0
 return {replace:true,z:1-wide+pulse,dx,dy,veil,wide,pulse,focus:actor*(overhead?36:50)}
}

// Values in the approved 1080-wide preview were measured in output pixels,
// at 1.51 px per stage unit. Leave UI outside this transform.
export function impactShot(attack,outcome,hp,time,events){
 if(!attack||!outcome)return still
 const dodge=outcome.type==='dodge'
 const landed=outcome.cause==='strike'&&outcome.amount>0
 const special=/^绝[技招]/.test(attack.move||'')
 if(!dodge&&!landed&&!special)return still
 // A fatal block restores HP after a zero-HP damage record in the same turn.
 const ko=landed&&outcome.hpAfter===0&&!events?.some(e=>
  e.type==='heal'&&e.cause==='fatal_block'&&e.action===outcome.action&&
  e.target===outcome.target&&e.time>=outcome.time&&e.hpAfter>0)
 return lens({
  at:outcome.time,side:attack.actor,art:attack.martialArtId,part:outcome.bodyPartKey,
  special,dodge:dodge||!landed,crit:landed&&!!outcome.crit,ko,
  ratio:landed?outcome.amount/Math.max(1,hp||1):0,
 },time)
}
export function applyShot(ctx,width,shot){
 if(shot.z===1&&!shot.dx&&!shot.dy)return
 const x=width/2+shot.focus/1.51,y=287
 ctx.translate(x+shot.dx/1.51,y+shot.dy/1.51)
 ctx.scale(shot.z,shot.z)
 ctx.translate(-x,-y)
}
export function vignette(ctx,width,shot){
 if(!shot.veil)return
 ctx.save()
 ctx.translate(width/2+shot.focus/1.51,210)
 ctx.scale(width/716,.51)
 const shadow=ctx.createRadialGradient(0,0,89,0,0,474)
 for(const [u,color] of [[0,'#14171100'],[.29,'#171d1806'],[.57,'#21201542'],[.79,'#1819159b'],[1,'#100f0aee']])
  shadow.addColorStop(u,color)
 ctx.globalAlpha*=shot.veil
 ctx.fillStyle=shadow
 ctx.fillRect(-480,-470,960,940)
 ctx.restore()
}
