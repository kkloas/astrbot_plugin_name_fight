import {polar,add,pi,phase} from './math.js'
// Local distances from the front wrist. The hand slides on a rigid shaft.
export const spearSpan=320, spearReady=156
const iron='#172125',silver='#e6eee9',gold='#ae793e'
function line(c,color,width,...path){
 c.beginPath();for(const p of path)c.lineTo(...p)
 c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
function shape(c,color,...path){
 c.beginPath();for(const p of path)c.lineTo(...p)
 c.closePath();c.fillStyle=color;c.fill()
}
export function sheath(c,f){
 if(!f.saya)return
 c.save();c.translate(...f.saya.at);c.rotate(f.saya.angle)
 c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-62,-.9,-119,10)
 c.strokeStyle='#242321';c.lineWidth=9;c.lineCap='round';c.stroke()
 c.strokeStyle='#505052';c.lineWidth=1.4;c.stroke()
 for(const x of [-117,-19,-6,0])line(c,gold,1.8,[x,x===-117?6:-4],[x,x===-117?14:4])
 line(c,'#733a28',2,[-17,0],[-23,13],[-34,18])
 line(c,'#99402c',1.4,[-17,0],[-19,14],[-28,22])
 c.restore()
}
export function katana(c,show=1,curve=1){
 // The edge stays on the scabbard's centreline until it clears the mouth.
 const end=12+128*show
 c.save()
 c.beginPath();c.rect(-3,-25,end+3,60);c.clip()
 c.beginPath();c.moveTo(10,-4);c.quadraticCurveTo(91,-4,140,-16*curve)
 c.quadraticCurveTo(136,3-13*curve,125,4-10*curve);c.quadraticCurveTo(70,6,10,4);c.closePath()
 c.fillStyle='#263442';c.fill()
 c.strokeStyle=iron;c.lineWidth=1.4;c.stroke()
 c.beginPath();c.moveTo(11,2.7);c.quadraticCurveTo(81,3.2,126,2-10*curve)
 c.lineTo(138,2-16*curve);c.strokeStyle=silver;c.lineWidth=2.2;c.stroke()
 c.beginPath();c.moveTo(11,-2);c.quadraticCurveTo(84,-2,126,-2-9*curve)
 c.strokeStyle='#86919b';c.lineWidth=1.1;c.stroke()
 c.fillStyle=gold;c.fillRect(10,-4,4,8)
 c.restore()
 line(c,'#181c23',8,[-41,0],[8,0])
 for(let j=-38;j<8;j+=5)shape(c,'#c5b493',[j-1,0],[j+1,-2.5],[j+3,0],[j+1,2.5])
 line(c,gold,2,[-42,-3],[-42,3])
 c.beginPath();c.ellipse(9,0,3.1,10,0,0,2*pi);c.fillStyle=iron;c.fill()
 c.strokeStyle='#886236';c.lineWidth=1.1;c.stroke()
}
function jian(c,t,d){
 line(c,'#193332',5,[-24,0],[12,0])
 line(c,gold,2.3,[-23,-3],[-23,3])
 shape(c,iron,[8,0],[12,-4],[93,-2],[104,0],[93,2],[12,4])
 shape(c,'#8eaaa4',[12,-2.7],[96,-1],[103,0],[12,0])
 shape(c,silver,[12,2.6],[98,.4],[12,0])
 shape(c,'#27504e',[6,0],[14,-11],[14,-5],[11,0],[14,5],[14,11])
 line(c,gold,1.3,[14,-10],[8,0],[14,10])
 for(let j=0;j<4;j++){
   c.beginPath();c.moveTo(-23,0);c.bezierCurveTo(-36,8,-39,d+5,-60-j*2,d+4*Math.sin(t*.013+j*.5))
   c.strokeStyle=j===1?'#8aaea1':'#24635d';c.lineWidth=1.2;c.stroke()
 }
}
export function spear(c,l,t,d,flex=0){
 const b=l-spearSpan
 function shaft(color,width,y,end){
  if(!flex)return line(c,color,width,[b,y],[end,y])
  c.beginPath();c.moveTo(b,y);c.lineTo(0,y)
  c.bezierCurveTo(end*.28,y,end*.65,y+flex*1.9,end,y)
  c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 shaft('#2c211c',6,0,l-32)
 shaft('#7c4429',2.9,0,l-31)
 shaft('#c29357',.9,-1.6,l-31)
 line(c,iron,6.7,[b,0],[b+13,0])
 line(c,gold,2,[b+12,-3],[b+12,3])
 shape(c,iron,[l-36,-2.6],[l-23,-6.3],[l,0],[l-23,6.3],[l-36,2.6])
 shape(c,silver,[l-34,0],[l-23,-4.5],[l-2,0])
 shape(c,'#637070',[l-31,1],[l-23,4.5],[l-2,0])
 for(let n=0;n<24;n++){
   const j=(n-12)/12,p=Math.sin(n*31+t*.013),v=(j*15+d)+p*4
   c.beginPath();c.moveTo(l-36,j*3)
   c.bezierCurveTo(l-51,j*11+d*.54,l-70,v*.5,l-91+Math.sin(n*5)*16,v)
   c.lineWidth=n%6?2.2:.9;c.strokeStyle=['#842414','#ac2116','#702217','#d2491e'][n%4];c.stroke()
 }
 line(c,'#8c2a16',9,[l-41,0],[l-35,0]);line(c,gold,2,[l-34,-4],[l-34,4])
}
export function gear(c,i,t,f,past){
 const d=Math.tanh((past.line-f.line)*2.8)*33
 c.save();c.translate(...f.hand);c.rotate(f.edgeAngle);c.scale(f.axis,1)
 if(i<2){
   // Project the curvature through the roll. Flipping the whole blade at
   // view == 0 used to displace the curved point by 32 units in one frame.
   const curve=i===1 && f.axis>0 ? 2*phase(f.view,-.62,1.24)-1 : 1
   katana(c,i===1?f.slide:1,curve)
 }
 else if(i<4)jian(c,t,d)
 else spear(c,f.len,t,d)
 c.restore()
 if(i===2||i===3){
   c.save();c.translate(...f.second);c.rotate(f.point)
   for(const y of [-1.3,1.3])line(c,'#494842',1.95,[0,y],[12-y*.5,y])
   c.restore()
 }
 // Wrap visible knuckles over the stock at the solved positions.
 for(const p of (i<2||i>=4?[f.second,f.hand]:[f.hand])){
   c.save();c.translate(...p);c.rotate(p===f.second&&i===1?f.saya.angle:f.line)
   line(c,'#262420',4.6,[-2,-2],[2,-2],[2,1])
   line(c,'#776b56',.7,[0,-3],[0,0]);c.restore()
 }
}
