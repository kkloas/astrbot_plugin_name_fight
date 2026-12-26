export const pi=Math.PI,R=pi/180,clamp=n=>Math.max(0,Math.min(1,n)),mix=(a,b,t)=>a+(b-a)*t
export const ease=x=>clamp(x)**2*(3-2*clamp(x)),phase=(t,s,d)=>ease((t-s)/d)
export const add=([x,y],[u,v])=>[x+u,y+v],polar=(r,a)=>[r*Math.cos(a),r*Math.sin(a)]
// Tangents fall to zero at reversals. Progress through a moving contact stays continuous.
export function sample(keys,t){
 let j=0
 while(j<keys.length-2&&keys[j+1][0]<t)j++
 const a=keys[j],b=keys[j+1],dt=b[0]-a[0],v=clamp((t-a[0])/dt)
 return a.slice(1).map((x,i)=>{
  const k=i+1
  function tangent(n){
   const l=keys[n-1],m=keys[n],r=keys[n+1]
   if(!l||!r)return 0
   const s=(m[k]-l[k])/(m[0]-l[0]),d=(r[k]-m[k])/(r[0]-m[0])
   return s*d>0?2*s*d/(s+d):0
  }
  return mix(x,b[k],ease(v))+v*(1-v)*dt*((1-v)*tangent(j)-v*tangent(j+1))
 })
}
