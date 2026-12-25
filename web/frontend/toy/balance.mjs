// Run with node toy/balance.mjs. Deterministic local scenarios, no live user data.
import { packRatings } from './game.ts';
import { fresh, openPack, sign, buy, feed, need, items, beginNaming, forge, recruitSummon, storeForged } from './progress.ts';
import { challenge, nextStage, claim } from './pve.ts';

let seed = 4781;
const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
for (const kind of ['trio','five','ten','focus','fate']) {
  let four=0, five=0, six=0;
  for (let i=0;i<100000;i++) {
    const top=Math.max(...packRatings(kind,random));
    four+=Number(top>=4);
    five+=Number(top===5);
    six+=Number(top===6);
  }
  console.log(kind, {packs:100000, atLeastFour:four, bestFive:five, innateSix:six});
}

// The simulated player picks the highest star and fields the strongest three by rating.
function recruit(s, kind, nickname) {
  openPack(s,kind);
  const special = kind === 'special';
  const cards = special ? [s.summon] : s.pending.cards;
  const i = cards.reduce((best,c,i)=>c.rating>cards[best].rating ? i : best,0);
  const weak = s.heroes.reduce((min,h,i)=>h.rating<s.heroes[min].rating ? i : min,0);
  if (s.heroes.length===5 && cards[i].rating<=s.heroes[weak].rating) {
    if (!special) delete s.pending;
    return;
  }
  beginNaming(s,i,special);
  const error = forge(s,['@'],{nickname},special);
  if (error) throw Error(error);
  if (special && s.summon) recruitSummon(s,weak);
  if (s.forged) storeForged(s,weak);
  if (!s.heroes.some(h=>h.title?.final_name===nickname)) throw Error('Recruitment did not finish');
  s.team = s.heroes.map((_,i)=>i).sort((a,b)=>s.heroes[b].rating-s.heroes[a].rating).slice(0,3);
}

function improve(s) {
  // Spend available pills first, buy only what is needed to finish one 4.5-star.
  const slot=s.heroes.findIndex(h=>h.rating===4.5);
  if (slot<0) return;
  const id='star_exp_pill_m';
  const required=need(4.5)-s.bag.star_exp_pill_s*items.star_exp_pill_s.star_exp;
  const count=Math.ceil(required/items[id].star_exp)-s.bag[id];
  if (count*items[id].price>s.coins) return;
  s.active=slot;
  for(let i=0;i<count;i++) buy(s,id);
  feed(s,'star_exp_pill_s',true);
  feed(s,id,true);
}

const snapshot=s=>({
  fourPlus:s.heroes.some(h=>h.rating>=4),
  five:s.heroes.filter(h=>h.rating===5).length,
  six:s.heroes.some(h=>h.rating===6),
  boss:!!s.stars['1-6'],
});
function play() {
  const s=fresh();
  sign(s);
  for(let i=0;i<3;i++) recruit(s,'trio','新侠'+i);
  const opening=snapshot(s);
  for(let i=0;i<4;i++) {
    challenge(s,nextStage(s),0,false,random);
    if (s.level===2 && s.coins>=10 && s.packs) recruit(s,'five','五岳'+i);
  }
  // Use level rewards for up to three ten-pulls. No refill or waiting for a new day.
  for(let i=0;i<3 && s.level>=3 && s.packs>=3;i++) recruit(s,'ten','游侠'+i);
  while (!s.stars['1-6'] && challenge(s,nextStage(s),0,false,random)) {}
  for(const stars of [6,12,18]) claim(s,0,stars);
  if (s.bag.special_summon_token) recruit(s,'special','首通');
  const earned=snapshot(s);
  improve(s);
  return {opening,earned,trained:snapshot(s)};
}

const saved=Math.random;
try {
  Math.random=random;
  const players=1000;
  const sample=Array.from({length:players},play);
  for(const key of ['opening','earned','trained']) {
    const rows=sample.map(p=>p[key]);
    const count=predicate=>rows.filter(predicate).length;
    console.log(key,{players,firstClear:count(r=>r.boss),fourPlus:count(r=>r.fourPlus),
      oneFive:count(r=>r.five===1),twoFives:count(r=>r.five===2),moreFives:count(r=>r.five>2),
      hasFiveOrSix:count(r=>r.five>0||r.six),innateSix:count(r=>r.six)});
  }
} finally { Math.random=saved; }
