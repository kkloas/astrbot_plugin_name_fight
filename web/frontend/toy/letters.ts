import { battleVersion, code, decode, fighter, validCard, type Card } from './game.ts';
import { extractTicket, type RecordLine } from './ladder.ts';

export function ownsLetter({heroes,vault}: {heroes:Card[];vault?:Card[]},opponent:Card|string) {
  const digits=typeof opponent==='string'?opponent:code(opponent);
  const matches=(hero:Card)=>code(hero)===digits;
  return heroes.some(matches) || (vault?.some(matches) ?? false);
}

// Only the public battle codes cross devices. No localHero, nickname, URL or rewards.
export function challengeText(hero:Card) {
  if(hero.qqFighter)return '';
  const digits = code(hero);
  const f = fighter(decode(digits)!);
  return '《名战江湖》' + f.stars + '星「' + f.name + '」邀你切磋，一手' + f.martialArt.name +
    '，谁能破招？挑战码【' + digits + '】';
}

// A transcription check, never proof of a result. Imported matches are read-only.
function check(text:string) {
  let n=0;
  for (const c of text) n=(n*31+c.charCodeAt(0))%10007;
  return String(n).padStart(5,'0');
}

function reportCode(r:RecordLine) {
  const body=['NF'+r.rules,r.a,r.b,r.seed,r.victor??'d'].join('-');
  return body+'-'+check(body);
}

export function reportText(r:RecordLine) {
  if (!r.offline || r.rules!==battleVersion || r.seed===undefined) return '';
  return '《名战江湖》战报【'+reportCode(r)+'】复制到「擂台 · 战书」回看';
}

// Only decode public digits here. Original profiles still require validImprint
// on load. A 26-digit letter contains the appearance seed, never the private
// nickname used to derive it. decode() regenerates the six stats from the seed.
export function publicCard(digits:string) {
  if(typeof digits!=='string'||!/^\d{9,26}$/.test(digits)) return;
  try {
    const c=decode(digits);
    if(!c || code(c)!==digits) return;
    if(digits.length!==26) return validCard(c)?c:undefined;
    const p=c.imprint;
    if(!p?.hasUserId || p.avatar!==undefined || p.nickname!=='本名侠客' || p.final_name!==p.nickname ||
       p.appearanceSeed!==digits.slice(0,20) || c.seed!==Number(digits.slice(16,20)) ||
       c.rating===undefined || c.title || c.legacy ||
       !(['hp','atk','def','spd','crt','eva'] as const).every(k=>Number.isFinite(p.raw[k])&&p.raw[k]>0)) return;
    if(validCard({...c,imprint:undefined})) return c;
  } catch { /* malformed public builds cannot enter the arena */ }
}

export function readReport(input:string):RecordLine|null {
  const m=input.trim().match(/^(?:.*?战报【)?(NF(\d+)-(\d{9,26})-(\d{9,26})-(\d{1,10})-([abd]))-(\d{5})(?:】.*)?$/s);
  if (!m || +m[2]!==battleVersion || check(m[1])!==m[7] || +m[5]>=2**32) return null;
  if (!publicCard(m[3]) || !publicCard(m[4])) return null;
  return {a:m[3],b:m[4],rules:battleVersion,seed:+m[5],victor:m[6]==='a'?'a':m[6]==='b'?'b':null,
    side:'b',id:0,at:0,offline:true,practice:true,ranked:false,revenge:false,coins:0,xp:0,delta:0};
}

export function readLetter(text:string) {
  const raw=text.trim().slice(0,500);
  if (/NF\d+-|战报【/.test(raw)) {
    const report=readReport(raw);
    return report ? reportCode(report) : '';
  }
  return extractTicket(raw) ?? '';
}
