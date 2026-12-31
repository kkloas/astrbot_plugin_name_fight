import { useEffect, useState } from 'react';

// The release packer adds lossless mobile sizes. Development and large
// viewports use the same original URLs when a smaller size isn't appropriate.
const variants:Record<string,string>=JSON.parse(document.getElementById('toy-art')?.textContent || '{}');
// CSS variables can be consumed relative to the stylesheet in assets/.
const file=(key:string, original:string)=>variants[key] ? new URL('./assets/'+variants[key],document.baseURI).href : original;
const deck=new URL('./crane.png',import.meta.url).href;
const pack=new URL('./pack-moon.png',import.meta.url).href;
const paper=new URL('../public/assets/ink-bg.png',import.meta.url).href;
const mountains=new URL('./river.png',import.meta.url).href;
export const cover=(trio:boolean)=>trio?file('trio',pack):pack;

// Share the same decoded image between the pack fan, its flying cards and
// the deal. No CSS URL is exposed to the renderer during a partial download.
const images=new Map<string,HTMLImageElement>();
const loading=new Map<string,Promise<void>>();
// A ten-pack already uses the full atlas, including both rare seals.
export const seal=()=>images.has(pack) ? pack : file('seal',pack);
export function prepareImage(url:string,priority:'high'|'low'|'auto'='auto') {
  if(images.has(url)) return Promise.resolve();
  const request=loading.get(url);
  if(request) return request;
  const image=new Image();
  image.fetchPriority=priority;
  const pending=new Promise<void>((resolve,reject)=>{
    image.onerror=reject;
    image.onload=()=>image.decode ? image.decode().then(()=>resolve(),reject) : resolve();
    image.src=url;
  }).then(()=>{images.set(url,image);}).finally(()=>loading.delete(url));
  loading.set(url,pending);
  return pending;
}

export function useArtwork(url:string,priority:'high'|'low'|'auto'='auto') {
  const [failed,setFailed]=useState('');
  const [,redraw]=useState(0);
  useEffect(()=>{
    if(!url || images.has(url)) return;
    let active=true;
    // If an image never arrives the player can still finish a paid draw.
    const timer=setTimeout(()=>setFailed(url),5500);
    void prepareImage(url,priority).then(()=>{
      if(active) redraw(n=>n+1);
    },()=>{if(active) setFailed(url);}).finally(()=>clearTimeout(timer));
    return ()=>{active=false;clearTimeout(timer);};
  },[url,priority]);
  return images.has(url) ? 'url("'+url+'")' : failed===url ? 'none' : '';
}

export function useCardBack(packRef?:React.RefObject<HTMLButtonElement>) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    // The tilted backs are 92% of the pack. Measure after layout because
    // the Bili controls can change its dimensions without a window resize.
    const bundle=packRef?.current;
    function resize() {
      const width=Math.max(140,Math.min(470,innerWidth-28)/3,(bundle?.offsetWidth || 0)*.92)*devicePixelRatio;
      const sizes=[file('crane-512',deck),file('crane-768',deck),deck];
      const min=innerWidth>600 || width>768 ? 2 : width>512 ? 1 : 0;
      // Reuse the pack's larger image when switching to smaller dealt cards.
      setUrl(sizes.slice(min).find(src=>images.has(src) || loading.has(src)) || sizes[min]);
    }
    resize();
    const observer=bundle && typeof ResizeObserver!=='undefined' ? new ResizeObserver(resize) : null;
    if(bundle) observer?.observe(bundle);
    window.addEventListener('resize',resize);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',resize);};
  },[packRef]);
  return useArtwork(url,'high');
}

export function useScenery(needRiver:boolean) {
  useEffect(()=>{
    let active=true;
    const query=matchMedia('(max-aspect-ratio:3/4)');
    function update() {
      const portrait=query.matches;
      const url=portrait?file('portrait',paper):paper;
      void prepareImage(url,'low').then(()=>{
        if(active && portrait===query.matches) document.documentElement.style.setProperty('--landscape','url("'+url+'")');
      }).catch(()=>{});
    }
    update();
    query.addEventListener('change',update);
    return ()=>{active=false;query.removeEventListener('change',update);};
  },[]);
  useEffect(()=>{
    if(needRiver) void prepareImage(mountains,'low').then(()=>{
      document.documentElement.style.setProperty('--river','url("'+mountains+'")');
    }).catch(()=>{});
  },[needRiver]);
}
