// Matched base rolls and shared equipment. Reverse sides with the same RNG stream.
import {catalogs, fighter, fight} from './game.ts';
const pairs=Number(process.argv[2]??1200);
const generator=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const baselines={art:23,inner:17,step:14};
for(const slot of ['art','inner','step','set']){
  const set=slot==='set';
  for(let i=set?0:baselines[slot];i<(set?1:catalogs[slot].length);i++){
    const rand=generator(20261226), pick=n=>Math.floor(rand()*n);
    let score=0;
    for(let j=0;j<pairs;j++){
      const base={seed:pick(10000),rating:5,hp:0,atk:0,spd:0,art:pick(23),inner:pick(17),step:pick(14)};
      const k=pick(2);
      const a=fighter({...base,alias:0,...(set?baselines:{[slot]:i})});
      const b=fighter({...base,alias:1,...(set?{art:21+k,inner:15+k,step:12+k}:{[slot]:pick(baselines[slot])})});
      const seed=pick(2**32);
      for(const reverse of [false,true]){
        const {victor}=fight(reverse?b:a,reverse?a:b,generator(seed));
        score+=victor===null ? .5 : Number(victor===(reverse?'b':'a'));
      }
    }
    console.log(set?'密宗 vs 九阴/桃花岛':catalogs[slot][i].name,pairs*2,(50*score/pairs).toFixed(2)+'%');
  }
}
