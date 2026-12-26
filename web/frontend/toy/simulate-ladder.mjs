// Rebuild with node toy/simulate-ladder.mjs. The browser only reads the calibrated snapshot.
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { battleVersion, code, decode, draw, duel, rollStars } from './game.ts';
import { eloPair, initialRating } from './ladder.ts';
import { blocked, validTiles } from './names.ts';

const size=1000, rounds=120;
let seed=271828;
function next() {
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  return seed;
}
const roll=()=>next()/2**32;
function shuffle(items) {
  for(let i=items.length-1;i>0;i--) {
    const j=Math.floor(roll()*(i+1));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

const names=[];
for (const family of '李顾沈叶苏陆秦徐温钟宋夏柳韩江唐许陈莫林白谢萧周段杜罗方姜楚季齐易尹颜贺黎程傅张王凌') {
  for (const given of '听雨 明月 落星 玄霜 长风 凝雪 如歌 轻寒 远山 初晴 子墨 清音 逍遥 知秋 流云 孤影 朝阳 逐鹿 寒江 千山 之恒 问剑 星河 飞雪 无尘 暮云 乘风 清河 望舒 云起 秋水 清羽 沐风 雪夜 知微 北辰 霜华 梦竹 天行 逸尘 玄武 一鸣 若水 云天 不凡 天泽'.split(' ')) {
    const n=family+given;
    if(validTiles([...n]) && !blocked(n)) names.push(n);
  }
}
shuffle(names);
assert.ok(names.length>=size);
const roster=Array.from({length:size},(_,index)=>{
  const c=draw(rollStars(roll),roll);
  c.title={final_name:names[index],hasUserId:false};
  const card=code(c), hero=decode(card);
  assert.ok(hero);
  return {hero,card,rating:initialRating,games:0,wins:0,sum:0};
});

// Circle pairings give everyone 120 different rivals. Randomize the attack side.
const ring=shuffle([...roster]);
for(let round=0;round<rounds;round++) {
  for(let i=0;i<size/2;i++) {
    const first=ring[i], second=ring[size-i-1];
    const [a,b]=roll()<.5?[first,second]:[second,first];
    const {victor}=duel(a.hero,b.hero,battleVersion,next());
    [a.rating,b.rating]=eloPair(a,b,victor);
    a.games++;b.games++;
    a.wins+=+(victor==='a'); b.wins+=+(victor==='b');
    if(round>=rounds/2) {a.sum+=a.rating;b.sum+=b.rating;}
  }
  ring.splice(1,0,ring.pop());
}
// Average late-round Elo to reduce streak noise, then rescale monotonically around 1200.
roster.sort((a,b)=>b.sum-a.sum || b.wins-a.wins);
const center=initialRating*rounds/2;
const rows=roster.map(({sum,card,wins,games})=>{
  assert.equal(games,rounds);
  const fraction=(sum-center)/((sum>=center?roster[0]:roster.at(-1)).sum-center);
  const elo=initialRating+fraction*(sum>=center?300:-200);
  return [card,Math.round(elo*100)/100,wins];
});
assert.equal(rows[0][1],1500);
assert.equal(rows.at(-1)[1],1000);
let won=0, draws=0;
for(let i=0;i<1000;i++) {
  const strong=roster[Math.floor(roll()*100)].hero;
  const weak=roster[900+Math.floor(roll()*100)].hero;
  const victor=duel(i%2?weak:strong,i%2?strong:weak,battleVersion,next()).victor;
  won+=+(victor===(i%2?'b':'a'));
  draws+=+(victor===null);
}
assert.ok(won>600);
console.log({battles:rounds*size/2,rounds,top100Wins:won,draws,bottom100Wins:1000-won-draws,
  scores:[0,99,499,899,999].map(i=>rows[i][1])});
writeFileSync(new URL('./rank-bots.json',import.meta.url),
  '{"version":'+battleVersion+',"rounds":'+rounds+',"rows":[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]}\n');
