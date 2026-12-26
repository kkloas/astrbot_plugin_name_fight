import {frame,centers,opponent} from './motion.js'
import {phase} from './math.js'
import {schoolTime} from './timeline.js'

const starts=centers.map((_,id)=>frame(id,0).x)
export function schoolFrame(id,local,contact,landed,home,dir,gap){
 const t=schoolTime(local,contact)
 const f=frame(id,t,!landed)
 const bridge=phase(t,125,id===23?900:1190)*(1-phase(t,id===7?3020:2160,id===7?220:1050))
 const origin=home+dir*((gap-(centers[id]-starts[id]))*bridge-starts[id])
 // The draw finishes behind the opponent. Fade out after sheathing
 // and return to the correct side before the next turn starts.
 const alpha=id===7?1-phase(t,2800,232):1
 return {x:origin+dir*f.x,lift:-f.lift,pose:f.pose,opacity:alpha,
   school:{id,t,f,dir,origin,miss:!landed,landed,alpha}}
}

export function schoolReaction(id,local,contact,home,dir){
 const t=schoolTime(local,contact)
 // Compress the pursuit on the smaller battle stage. At contact the
 // displacement is zero, so the returning spear still meets the chest.
 const f=opponent(id,t,false,50)
 return {pose:f.pose,x:home-dir*(f.x-centers[id]),lift:-f.lift}
}

export function fitSchool(ctx,shot,width,low){
 const {id,t}=shot
 // The original stage is 367 high. Leave headroom for the move label
 // and for the long blade as it passes the defender on narrow screens.
 const weight=low?1:phase(t,0,420)*(1-phase(t,2540,707))
 const inset=Math.max(.158,id===7?.27:0,width<760?.23:0)*weight
 ctx.translate(width*inset/2,324*inset+8*weight)
 ctx.scale(1-inset,1-inset)
}
