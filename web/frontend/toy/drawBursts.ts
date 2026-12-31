// Keep the launch speed, drag, palette and shapes of the original confetti.
// Each wave ages by elapsed time, including in a throttled or stalled WebView.
const inks = ['', '#e6e2d0', '#50dc99', '#70d9ff', '#d3a4ff', '#ffb729', '#fc4936'];
const life = 1200;
const tau = Math.PI * 2;

function scatter(tier:number) {
  const colors = [inks[tier], '#fff2c6', tier === 6 ? '#ffc343' : inks[tier]];
  return Array.from({length:tier*8+(tier>4?36:0)},(_,i)=>{
    const theta=Math.random()*tau, speed=(10+tier*4)*(.5+Math.random());
    return {vx:Math.cos(theta)*speed,vy:Math.sin(theta)*speed,color:colors[i%3],
      phase:Math.random()*tau,spin:.05+Math.random()*.06,shape:Math.floor(Math.random()*(tier>3?3:2))};
  });
}

function makeLayer() {
  const canvas=document.createElement('canvas');
  canvas.className='drawBurst';
  canvas.setAttribute('aria-hidden','true');
  canvas.width=document.documentElement.clientWidth;
  canvas.height=document.documentElement.clientHeight;
  const surface=canvas.getContext('2d');
  if (!surface) return;
  const ctx=surface;
  const star=new Path2D();
  for (let i=0;i<10;i++) {
    const r=i%2 ? 3 : 6;
    star.lineTo(Math.sin(i*tau/10)*r,-Math.cos(i*tau/10)*r);
  }
  star.closePath();
  const waves:{start:number;x:number;y:number;bits:ReturnType<typeof scatter>}[]=[];
  let frame=0, timer=0, last=-Infinity;
  function dispose() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    canvas.remove();
    layer=undefined;
  }
  function paint(time:number) {
    const now=performance.now();
    while (waves.length && now-waves[0].start>=life) waves.shift();
    if (!waves.length) return dispose();
    frame=requestAnimationFrame(paint);
    // Keep the original 60 Hz particle cadence on high refresh displays.
    if (time-last<15) return;
    last=time;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (const wave of waves) {
      const age=(now-wave.start)/life;
      const ticks=age*life*.06;
      // Closed form of the original per-frame 0.9 drag at 60 Hz.
      const distance=10*(1-Math.pow(.9,ticks));
      const tail=Math.max(0,(age-.55)/.45);
      ctx.globalAlpha=(1-age*.96)*(1-tail*tail);
      for (const bit of wave.bits) {
        const x=wave.x+bit.vx*distance, y=wave.y+bit.vy*distance+2.4*ticks;
        if (x < -9 || y < -9 || x>canvas.width+9 || y>canvas.height+9) continue;
        ctx.fillStyle=bit.color;
        if (bit.shape===2) {
          ctx.setTransform(1,0,0,1,x,y);
          ctx.fill(star);
        } else {
          const spin=bit.phase+ticks*bit.spin, c=Math.cos(spin), s=Math.sin(spin);
          ctx.setTransform(c,s,-s,c,x,y);
          if (bit.shape===0) ctx.fillRect(-3.75,-3*s,7.5,6*s);
          else {
            ctx.beginPath();
            ctx.ellipse(0,0,4.5*Math.abs(c),4.5*Math.abs(s),0,0,tau);
            ctx.fill();
          }
        }
      }
    }
    ctx.resetTransform();
  }
  document.body.appendChild(canvas);
  return {dispose,add(tier:number,x:number,y:number) {
    waves.push({start:performance.now(),x:x*canvas.width,y:y*canvas.height,bits:scatter(tier)});
    if (!frame) frame=requestAnimationFrame(paint);
    clearTimeout(timer);
    timer=window.setTimeout(dispose,1500);
  }};
}

let layer:ReturnType<typeof makeLayer>;
export let burstEpoch=0;

export function watchBursts() {
  function clear() { burstEpoch++; layer?.dispose(); }
  function visibility() { if (document.hidden) clear(); }
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',clear);
  return () => {
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',clear);
    clear();
  };
}

export function burst(tier:number,x=.5,y=.4) {
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  layer??=makeLayer();
  layer?.add(tier,x,y);
}
