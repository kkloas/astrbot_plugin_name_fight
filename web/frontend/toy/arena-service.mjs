// Development service. Loopback identities are not Bilibili authentication.
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { createHash, randomInt } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { battleVersion, decode, duel, draw, code, power, rankedOpponent } from './game.ts';
import { fixedOpponents, fixedByTicket, fillOpponents, nearbyHumans, skyBoard } from './bots.ts';
import { defenseLimit, defendedRating, eloPair, initialRating, inRankRange, rankRange, rankedLimit, boards, milestones, placements, dateIndex, seasonStart, seasonRating, tier, prizeFor, promotion, battleReward } from './ladder.ts';

const day = 86400000;
const mondayOf = d => d-(d+3)%7;
const weeklyPrize = rating => 20+tier(rating).index*10;
const fixedById=new Map(fixedOpponents.map(row=>[row.id,row]));
const cents = n => Number(n.toFixed(2));
class RuleError extends Error {}
function check(condition,message) {
  if (!condition) throw new RuleError(message);
}
function standOf(p) {
  if (p?.ticket) return {ticket:p.ticket,card:p.card,rating:p.rating,games:p.games,expires:p.expires};
}
function view(row,id) {
  const a = row.attacker === id;
  return {id:row.id,rules:row.rules,bot:fixedById.get(row.defender)?.bot??false,protectedDefense:!!row.protectedDefense,seed:row.seed,draft:!!row.draft,promotion:JSON.parse(row.promotion??'[]')[a?0:1],at:row.at,a:row.a,b:row.b,side:a?'a':'b',victor:row.victor,
    ranked:!!row.ranked,delta:a?row.da:row.db,coins:a?row.coins:row.bonus,
    xp:a?row.xp:row.bonus,revenge:!!row.revenge};
}

export function createArena(filename=':memory:', clock=Date.now, nextSeed=()=>randomInt(2**32), {web=false}={}) {
  function unpack(value) {
    const card=typeof value==='string' && (web||!value.startsWith('Q1:')) && decode(value);
    check(card,'战书数据有误，请重新摆擂');
    return card;
  }
  const db = new DatabaseSync(filename);
  if (filename !== ':memory:') {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  }
  db.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS players(
      id INTEGER PRIMARY KEY, owner TEXT NOT NULL UNIQUE, rating REAL NOT NULL,
      games INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, peak REAL NOT NULL,
      ticket TEXT UNIQUE, card TEXT, expires INTEGER DEFAULT 0, seen INTEGER DEFAULT 0,
      coins INTEGER DEFAULT 0, xp INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS battles(
      id INTEGER PRIMARY KEY, at INTEGER, day INTEGER, attacker INTEGER, defender INTEGER,
      a TEXT, b TEXT, victor TEXT, ranked INTEGER, da REAL, db REAL, coins INTEGER, xp INTEGER,
      bonus INTEGER, revenge INTEGER, request TEXT, UNIQUE(attacker,request)
    );
    CREATE INDEX IF NOT EXISTS by_day ON battles(day,ranked,attacker,defender);
    CREATE INDEX IF NOT EXISTS attacks ON battles(attacker,id);
    CREATE INDEX IF NOT EXISTS defenses ON battles(defender,id);
  `);
  const one = (sql,...params) => db.prepare(sql).get(...params);
  const all = (sql,...params) => db.prepare(sql).all(...params);
  const run = (sql,...params) => db.prepare(sql).run(...params);
  function addColumn(table,key,definition) {
    if (!all('PRAGMA table_info('+table+')').some(c=>c.name===key))
      db.exec('ALTER TABLE '+table+' ADD COLUMN '+key+' '+definition);
  }
  const legacyCounts=!all('PRAGMA table_info(players)').some(c=>c.name==='guardHero');
  addColumn('battles','rules','INTEGER NOT NULL DEFAULT 1');
  addColumn('battles','seed','INTEGER');
  addColumn('battles','draft','INTEGER NOT NULL DEFAULT 0');
  addColumn('battles','promotion','TEXT');
  addColumn('players','season','INTEGER');
  addColumn('players','rankedBefore','INTEGER NOT NULL DEFAULT 0');
  addColumn('battles','aHero','TEXT');
  addColumn('battles','bHero','TEXT');
  addColumn('battles','protectedDefense','INTEGER DEFAULT 0');
  if (legacyCounts) db.exec(`
    BEGIN IMMEDIATE;
    ALTER TABLE players ADD COLUMN guardHero TEXT;
    UPDATE players SET rankedBefore=max(rankedBefore,games>0),
      games=(SELECT count(*) FROM battles WHERE attacker=players.id AND ranked=1 AND day>=players.season),
      wins=(SELECT count(*) FROM battles WHERE attacker=players.id AND ranked=1 AND day>=players.season AND victor='a')
      WHERE season IS NOT NULL;
    COMMIT;
  `);
  db.exec(`
    CREATE INDEX IF NOT EXISTS defense_day ON battles(defender,day,ranked);
    CREATE INDEX IF NOT EXISTS battles_week ON battles(day,draft,defender,id);
    CREATE INDEX IF NOT EXISTS players_expires ON players(expires);
    CREATE INDEX IF NOT EXISTS players_season ON players(season);
    CREATE TABLE IF NOT EXISTS awards(
      uid INTEGER, period TEXT, kind TEXT, battle INTEGER, label TEXT,
      packs INTEGER, focus INTEGER, special INTEGER, fate INTEGER, PRIMARY KEY(uid,period,kind)
    );
    CREATE TABLE IF NOT EXISTS pools(day INTEGER PRIMARY KEY, cards TEXT);
    CREATE TABLE IF NOT EXISTS picks(day INTEGER,uid INTEGER,card TEXT,PRIMARY KEY(day,uid));
    CREATE INDEX IF NOT EXISTS pairs ON battles(attacker,defender,day);
  `);
  if (web) {
    // Freeze each week's closing score independently of the 28-day season rollover.
    // Seed only the active week on upgrade, without issuing historical rewards.
    db.exec(`CREATE TABLE IF NOT EXISTS web_weeks(
      uid INTEGER, monday INTEGER, rating REAL NOT NULL, paid INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(uid,monday)
    )`);
    const d=dateIndex(clock()), monday=mondayOf(d);
    run(`INSERT OR IGNORE INTO web_weeks(uid,monday,rating)
      SELECT DISTINCT p.id,?,p.rating FROM battles b JOIN players p ON p.id=b.attacker
      WHERE b.day BETWEEN ? AND ? AND b.ranked=1`,monday,monday,d);
  }
  // This and the cumulative player credit run in the same immediate transaction.
  function payWeek(owner,d) {
    const previous=mondayOf(d)-7;
    const row=one(`SELECT w.uid,w.rating FROM web_weeks w JOIN players p ON p.id=w.uid
      WHERE p.owner=? AND w.monday=? AND w.paid=0`,owner,previous);
    if (!row) return;
    const points=weeklyPrize(row.rating);
    run('UPDATE web_weeks SET paid=? WHERE uid=? AND monday=?',points,row.uid,previous);
    run('UPDATE players SET coins=coins+? WHERE id=?',points,row.uid);
  }
  function weekly(p,monday) {
    const earned=one('SELECT paid FROM web_weeks WHERE uid=? AND monday=?',p.id,monday-7)?.paid??0;
    const played=!!one('SELECT 1 FROM web_weeks WHERE uid=? AND monday=?',p.id,monday);
    return {earned,played,projected:weeklyPrize(p.rating)};
  }
  const powerCache = new Map();
  function cardPower(card) {
    let value = powerCache.get(card);
    if (value === undefined) {
      value = power(unpack(card));
      if (powerCache.size >= 4096) powerCache.clear();
      powerCache.set(card, value);
    }
    return value;
  }
  const player = id => one('SELECT * FROM players WHERE id=?',id);
  const remaining = (id,d) => Math.max(0,rankedLimit - one(
    'SELECT count(*) n FROM battles WHERE day=? AND ranked=1 AND attacker=?',d,id).n);
  function rotate(d) {
    const start=seasonStart(d);
    run('UPDATE players SET season=?,rankedBefore=(games>0) WHERE season IS NULL',start);
    for (const u of all('SELECT id,season,rating FROM players WHERE season<?',start)) {
      const score=seasonRating(u.rating,start-u.season);
      run('UPDATE players SET rating=?,games=0,wins=0,season=? WHERE id=?',score,start,u.id);
    }
  }
  function pool(d) {
    const existing=one('SELECT cards FROM pools WHERE day=?',d);
    if (existing) return JSON.parse(existing.cards);
    const cards=Array.from({length:5},()=>code(draw(4)));
    run('INSERT INTO pools VALUES(?,?)',d,JSON.stringify(cards));
    return cards;
  }
  const choice=(d,id)=>one('SELECT card FROM picks WHERE day=? AND uid=?',d,id)?.card;
  function rivalries(id,opponent) {
    // A ticket lookup only needs one pair. SQLite can push this filter into both sides of the union.
    const filter=opponent===undefined?'':'WHERE other=?';
    return new Map(all(`SELECT other,count(*) games,sum(won) wins,sum(lost) losses FROM (
      SELECT defender other,victor IS 'a' won,victor IS 'b' lost FROM battles WHERE attacker=? AND draft=0 AND defender>0
      UNION ALL SELECT attacker,victor IS 'b',victor IS 'a' FROM battles WHERE defender=? AND draft=0
    ) ${filter} GROUP BY other`,id,id,...(filter?[opponent]:[])).map(({other,...result})=>[other,result]));
  }
  // The same pair can only exchange Elo once per day, in either direction.
  function candidates(p,now,d) {
    if ((!web && p.expires<=now) || !remaining(p.id,d)) return [];
    return all(`SELECT id,card,ticket,expires,rating,games FROM players WHERE id!=? AND expires>?
       AND rating BETWEEN ? AND ? AND id NOT IN
      (SELECT CASE WHEN attacker=? THEN defender ELSE attacker END FROM battles
       WHERE day=? AND ranked=1 AND (attacker=? OR defender=?))
      ORDER BY id`,p.id,now,cents(p.rating-rankRange),cents(p.rating+rankRange),p.id,d,p.id,p.id);
  }
  function reports(id,before,peers=rivalries(id)) {
    const recent=all('SELECT * FROM battles WHERE (attacker=? OR defender=?) AND id<? ORDER BY id DESC LIMIT 40',id,id,before);
    const labels=new Map();
    for (const r of all('SELECT battle,label FROM awards WHERE uid=? AND battle>=? AND battle<?',id,recent.at(-1)?.id ?? before,before)) {
      if (!labels.has(r.battle)) labels.set(r.battle,[]);
      labels.get(r.battle).push(r.label);
    }
    return recent.map(r=>({...view(r,id),gifts:labels.get(r.id)??[],
      rival:r.draft || r.defender<0?undefined:peers.get(r.attacker===id?r.defender:r.attacker)}));
  }
  function lobby(id,now) {
    const p=player(id), d=dateIndex(now), monday=mondayOf(d);
    const active=all('SELECT id,card,ticket,expires,rating,games,wins,peak,rankedBefore FROM players WHERE expires>?',now);
    const stats=new Map(active.map(u=>[u.id,{run:0,longest:0,won:new Set(),visitors:new Set()}]));
    const pairs=new Set();
    for (const r of all('SELECT day,attacker,defender,victor FROM battles WHERE day>=? AND draft=0 AND defender>0 ORDER BY id',monday)) {
      const key=r.day+'/'+Math.min(r.attacker,r.defender)+'/'+Math.max(r.attacker,r.defender);
      const defense=stats.get(r.defender);
      if (defense) {
        defense.visitors.add(r.attacker);
        if (!pairs.has(key)) {
          defense.run=r.victor==='b'?defense.run+1:0;
          defense.longest=Math.max(defense.longest,defense.run);
        }
      }
      pairs.add(key);
      if (r.victor==='a') stats.get(r.attacker)?.won.add(r.defender);
      if (r.victor==='b') defense?.won.add(r.attacker);
    }
    const rows=active.map(u=>{
      const data=stats.get(u.id);
      return {u,values:[u.rating,data.longest,data.won.size,data.visitors.size,u.peak,cardPower(u.card)]};
    });
    const place=[], options=candidates(p,now,d), peers=rivalries(id);
    const drafted=new Set(all('SELECT uid FROM picks WHERE day=?',d).map(u=>u.uid));
    const eligible=web?new Set(options.map(u=>u.id)):undefined;
    const stand=u=>({...standOf(u),eligible:eligible?.has(u.id)??false,drafted:drafted.has(u.id),rival:peers.get(u.id)});
    const playedBots=all('SELECT defender FROM battles WHERE day=? AND attacker=? AND ranked=1 AND defender<0',d,id)
      .map(r=>fixedById.get(r.defender)?.ticket).filter(Boolean);
    const canRank=(web || p.expires>now) && remaining(id,d)>0;
    // Rotate ties daily before applying the shared score, tier and rivalry priorities.
    const order=u=>(u.id+p.id*31+d)%options.length;
    const nearby=nearbyHumans(options.sort((a,b)=>order(a)-order(b))
      .map(u=>({...stand(u),eligible:true})),p.rating).slice(0,18);
    const opponents=canRank?fillOpponents(nearby,p.rating,playedBots):[];
    let sky=[];
    const lists=boards.map((_,i)=>{
      const ranked=rows.filter(r=>i===0?r.u.games>=placements:i===4?r.u.rankedBefore:r.values[i]>0)
        .sort((x,y)=>y.values[i]-x.values[i] || y.u.wins-x.u.wins || y.u.games-x.u.games || x.u.id-y.u.id);
      if (i===0) {
        sky=ranked.map(({u},j)=>({...stand(u),value:u.rating,place:j+1,mine:u.id===id}));
        const combined=skyBoard(sky);
        place.push(combined.findIndex(row=>row.mine)+1);
        return combined.slice(0,30);
      }
      place.push(ranked.findIndex(r=>r.u.id===id)+1);
      return ranked.slice(0,30).map(({u,values},j)=>({...stand(u),value:values[i],place:j+1,mine:u.id===id}));
    });
    const recent=reports(id,Number.MAX_SAFE_INTEGER,peers);
    const unread=one('SELECT count(*) n FROM battles WHERE defender=? AND id>?',id,p.seen).n;
    const archivedUnread=unread-recent.filter(r=>r.side==='b' && r.id>p.seen).length;
    const today=all('SELECT attacker,victor,ranked,bonus,db FROM battles WHERE defender=? AND day=? AND draft=0 ORDER BY id',id,d);
    const summary={losses:0,longest:0,points:0,xp:0,rated:0,rivals:0,delta:0};
    let streak=0, wins=0;
    const rivals=new Set();
    for(const r of today) {
      wins+=+(r.victor==='b');
      summary.losses+=+(r.victor==='a');
      streak=r.victor==='b'?streak+1:0;
      summary.longest=Math.max(summary.longest,streak);
      summary.xp+=r.bonus;
      summary.rated=Math.min(defenseLimit,summary.rated+r.ranked);
      summary.delta+=r.db;
      if(peers.get(r.attacker)?.games>=10) rivals.add(r.attacker);
    }
    summary.delta=cents(summary.delta);
    summary.rivals=rivals.size;
    summary.points=summary.xp+(wins?prizeFor('defend').coins:0);
    return {uid:id,rating:p.rating,games:p.games,wins:p.wins,coins:p.coins,xp:p.xp,peak:p.peak,daysLeft:seasonStart(d)+28-d,
      stand:p.expires>now?stand(p):undefined,remaining:remaining(id,d),opponents,sky,playedBots,lists,place,
      awards:one('SELECT total(packs) packs,total(focus) focus,total(special) special,total(fate) fate FROM awards WHERE uid=?',id),
      completed:all("SELECT kind FROM awards WHERE uid=? AND period IN (?,'career')",id,'d'+d).map(r=>r.kind),
      defense:{games:today.length,wins},summary,nearby,...(web?{weekly:weekly(p,monday)}:{}),
      pool:pool(d),pick:choice(d,id),
      fighters:all(`SELECT card,heroId,count(*) fights,sum(won) wins FROM (
        SELECT a card,aHero heroId,CASE WHEN victor='a' THEN 1 ELSE 0 END won FROM battles WHERE attacker=? AND draft=0
        UNION ALL SELECT b,bHero,CASE WHEN victor='b' THEN 1 ELSE 0 END FROM battles WHERE defender=? AND draft=0
      ) GROUP BY card,heroId`,id,id),
      unread,archivedUnread,recent};
  }

  function grant(uid,battle,d,key) {
    const career=typeof key==='number';
    const prize=prizeFor(key);
    if (web && key==='win') {
      prize.label+=' · 积分 +20';
      prize.coins+=20;
    }
    const {label,packs,focus,special,fate,coins}=prize;
    const result=run('INSERT OR IGNORE INTO awards VALUES(?,?,?,?,?,?,?,?,?)',
      uid,career?'career':'d'+d,String(key),battle,label,packs,focus,special,fate);
    if (result.changes && coins) run('UPDATE players SET coins=coins+? WHERE id=?',coins,uid);
  }
  function settled(id,now,row) {
    const state=lobby(id,now);
    const match=state.recent.find(r=>r.id===row.id) ?? {...view(row,id),
      gifts:all('SELECT label FROM awards WHERE uid=? AND battle=?',id,row.id).map(r=>r.label)};
    return {lobby:state,match};
  }
  function apply(owner,q) {
    check(typeof owner==='string' && owner.length>0 && q && typeof q.op==='string','请求无效');
    const now=clock(), d=dateIndex(now);
    rotate(d);
    run('INSERT OR IGNORE INTO players(owner,rating,peak,season) VALUES(?,?,?,?)',owner,initialRating,initialRating,seasonStart(d));
    if (web) payWeek(owner,d);
    const p=one('SELECT * FROM players WHERE owner=?',owner), id=p.id;
    const lookup = () => {
      check(typeof q.ticket==='string' && /^\d{6}$/.test(q.ticket),'请输入六位擂台码');
      const target=one('SELECT * FROM players WHERE ticket=? AND expires>?',q.ticket,now);
      check(target,'擂台码已失效，请向擂主索取新码');
      check(target.id!==id,'不能挑战自己的擂台');
      return target;
    };
    const heroId=typeof q.heroId==='string' && /^[a-f0-9-]{36}$/i.test(q.heroId)?q.heroId:null;
    if(q.op==='history') {
      check(Number.isSafeInteger(q.before) && q.before>0,'请刷新战报');
      return {history:reports(id,q.before)};
    }
    if (q.op==='lookup') {
      const u=lookup();
      return {target:{...standOf(u),eligible:false,drafted:!!choice(d,u.id),rival:rivalries(id,u.id).get(u.id)}};
    }
    if (q.op==='pick') {
      check(pool(d).includes(q.card),'今日同包已更新，请刷新');
      check(!choice(d,id) || choice(d,id)===q.card,'今日已选将，明日可重新选择');
      run('INSERT OR IGNORE INTO picks VALUES(?,?,?)',d,id,q.card);
    } else if (q.op==='publish') {
      unpack(q.card);
      if (p.card!==q.card || p.expires<=now || (heroId && p.guardHero && heroId!==p.guardHero)) {
        let ticket;
        do { ticket=String(randomInt(100000,1000000)); }
        while (one('SELECT 1 FROM players WHERE ticket=?',ticket));
        run('UPDATE players SET card=?,ticket=?,expires=?,guardHero=? WHERE id=?',q.card,ticket,now+7*day,heroId,id);
      } else if (heroId && !p.guardHero) run('UPDATE players SET guardHero=? WHERE id=?',heroId,id);
    } else if (q.op==='withdraw') {
      run('UPDATE players SET card=NULL,guardHero=NULL,ticket=NULL,expires=0 WHERE id=?',id);
    } else if (q.op==='read') {
      check(Number.isSafeInteger(q.through) && one('SELECT 1 FROM battles WHERE id=? AND (attacker=? OR defender=?)',q.through,id,id),'战报不存在');
      run('UPDATE players SET seen=max(seen,?) WHERE id=?',q.through,id);
    } else if (['rank','challenge','revenge','rematch','draft'].includes(q.op)) {
      check(typeof q.request==='string' && /^[a-zA-Z0-9-]{8,64}$/.test(q.request),'请求编号无效');
      const previous=one('SELECT * FROM battles WHERE attacker=? AND request=?',id,q.request);
      if (previous) return settled(id,now,previous);
      const ranked=q.op==='rank', revenge=q.op==='revenge', draft=q.op==='draft';
      let target, a=q.card, b, bHero;
      if (ranked) {
        check(p.ticket && p.ticket===q.ticket && p.expires>now,'请先更新守擂侠客');
        check(remaining(id,d)>0,'今日排位次数已用完');
        a??=p.card;
        target=fixedByTicket.get(q.target);
        if (target) {
          check(target.bot,'江湖旧友仅可在英雄榜模拟挑战');
          check(!one('SELECT 1 FROM battles WHERE day=? AND attacker=? AND defender=? AND ranked=1',d,id,target.id),
            '今日已挑战过这位对手，请换一位');
        } else {
          check(typeof q.target==='string' && /^\d{6}$/.test(q.target),'请指定一位排位对手');
          const row=one('SELECT id,card,ticket,expires,rating,games FROM players WHERE ticket=? AND expires>?',q.target,now);
          const eligible=row && row.id!==id && inRankRange(p.rating,row.rating) && !one(
            'SELECT 1 FROM battles WHERE day=? AND ranked=1 AND ((attacker=? AND defender=?) OR (attacker=? AND defender=?))',
            d,id,row.id,row.id,id);
          target=eligible?row:undefined;
          check(target,'这位对手已无法挑战，请刷新对手列表');
        }
        check(inRankRange(p.rating,target.rating),'对手已超出排位分范围，请刷新对手列表');
        b=target.card;
      } else if (revenge || q.op==='rematch') {
        check(Number.isSafeInteger(q.battle),'战报不存在');
        const last=one('SELECT * FROM battles WHERE id=? AND at>? AND draft=0 AND defender>0',q.battle,now-7*day);
        check(last && (revenge?last.defender:last.attacker)===id,'再战邀约已过期');
        target=player(revenge?last.attacker:last.defender);
        b=revenge?last.a:last.b;
        bHero=revenge?last.aHero:last.bHero;
      } else {
        target=lookup();
        b=target.card;
        if (draft) {
          a=choice(d,id);
          b=choice(d,target.id);
          check(a && b,'双方都要先在今日同包中选一位侠客');
        }
      }
      const other=target.id;
      const pair=one(`SELECT count(*) n FROM battles WHERE day=? AND ranked=0 AND draft=? AND
        ((attacker=? AND defender=?) OR (attacker=? AND defender=?))`,d,+draft,id,other,other,id).n;
      if (!ranked) {
        check(draft?!pair:pair<10,draft?'今日同包已交手，请明日再来':'今日约战已满十场，明日再战');
      }
      // Only server-selected fixed defenders may resolve historical cards.
      const fixed=other<0;
      const left=unpack(a), right=fixed?rankedOpponent(b):unpack(b);
      const seed=nextSeed();
      const {victor}=duel(left,right,battleVersion,seed);
      const [ra,raw]=ranked?eloPair(p,target,victor):[p.rating,target.rating];
      const used=ranked && !fixed ? one('SELECT count(*) n FROM battles WHERE defender=? AND day=? AND ranked=1',other,d).n:0;
      const rb=defendedRating(target.rating,raw,used);
      const protectedDefense=used>=defenseLimit;
      if (!draft && !fixed && bHero===undefined) bHero=player(other).guardHero;
      const reward=!draft && (ranked || !pair);
      const [coins,xp]=reward?battleReward(victor):[0,0];
      const bonus=!fixed && reward && victor==='b' && one('SELECT count(*) n FROM battles WHERE day=? AND defender=? AND bonus>0',d,other).n<20?5:0;
      const result=run(`INSERT INTO battles(at,day,attacker,defender,a,b,victor,ranked,da,db,coins,xp,bonus,revenge,request,rules,seed,draft,promotion,aHero,bHero,protectedDefense)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,now,d,id,other,a,b,victor,+ranked,cents(ra-p.rating),fixed?0:cents(rb-target.rating),
        coins,xp,bonus,+revenge,q.request,battleVersion,seed,+draft,ranked?JSON.stringify([promotion(p,ra),fixed || target.games<placements || protectedDefense?null:promotion(target,rb)]):null,
        draft?null:heroId??(!q.card?p.guardHero:null),bHero??null,+protectedDefense);
      const battle=result.lastInsertRowid;
      if (!draft) {
        for (const [u,rating,won,gold,exp] of [[p,ra,victor==='a',coins,xp],[target,rb,victor==='b',bonus,bonus]]) {
          if (u.id<0) continue;
          const active=ranked && u===p;
          run(`UPDATE players SET rating=?,peak=max(peak,?),games=games+?,wins=wins+?,rankedBefore=max(rankedBefore,?),
            coins=coins+?,xp=xp+? WHERE id=?`,rating,rating,+active,+(active && won),+active,gold,exp,u.id);
          if (ranked && u.games+Number(active)>=placements) {
            for (const [n] of milestones) if (rating>=n) grant(u.id,battle,d,n);
          }
        }
        if (ranked) {
          if (web) {
            const monday=mondayOf(d);
            run(`INSERT INTO web_weeks(uid,monday,rating) VALUES(?,?,?)
              ON CONFLICT(uid,monday) DO UPDATE SET rating=excluded.rating`,id,monday,ra);
            // Defense affects the closing rating, but never qualifies a player by itself.
            if (!fixed) run('UPDATE web_weeks SET rating=? WHERE uid=? AND monday=?',rb,other,monday);
          }
          grant(id,battle,d,'rank');
          if (victor==='a') grant(id,battle,d,'win');
          if (rankedLimit-remaining(id,d)>=3) grant(id,battle,d,'three');
        } else if (q.op==='challenge') grant(id,battle,d,'friend');
        if (!fixed && victor==='b') grant(other,battle,d,'defend');
      }
      return settled(id,now,one('SELECT * FROM battles WHERE id=?',battle));
    } else check(q.op==='lobby','没有这个玩法');
    return {lobby:lobby(id,now)};
  }
  function ledger(owner) {
    check(typeof owner==='string' && owner.length>0,'请求无效');
    const now=clock(), d=dateIndex(now);
    rotate(d);
    run('INSERT OR IGNORE INTO players(owner,rating,peak,season) VALUES(?,?,?,?)',owner,initialRating,initialRating,seasonStart(d));
    if (web) payWeek(owner,d);
    const p=one('SELECT id,coins,xp FROM players WHERE owner=?',owner), id=p.id;
    const honors=web?one(`SELECT count(*) FILTER (WHERE ranked=1) activeRanks,
      coalesce(max(at) FILTER (WHERE ranked=1),0) lastRankAt,
      coalesce(max(at) FILTER (WHERE defender>0 AND victor='a'),0) lastHumanWinAt,
      coalesce(max(revenge) FILTER (WHERE defender>0 AND victor='a'),0) wonRevenge
      FROM battles WHERE attacker=? AND draft=0`,id):null;
    return {
      uid:id, coins:p.coins, xp:p.xp,...(honors?{...honors,wonRevenge:!!honors.wonRevenge}:{}),
      awards:one('SELECT total(packs) packs,total(focus) focus,total(special) special,total(fate) fate FROM awards WHERE uid=?',id),
      fighters:all(`SELECT card,heroId,count(*) fights,sum(won) wins FROM (
        SELECT a card,aHero heroId,CASE WHEN victor='a' THEN 1 ELSE 0 END won FROM battles WHERE attacker=? AND draft=0
        UNION ALL SELECT b,bHero,CASE WHEN victor='b' THEN 1 ELSE 0 END FROM battles WHERE defender=? AND draft=0
      ) GROUP BY card,heroId`,id,id),
    };
  }
  return {
    request(owner,q) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const response=apply(owner,q);
        db.exec('COMMIT');
        return response;
      } catch(e) { db.exec('ROLLBACK'); throw e; }
    },
    totals(owner) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const response=ledger(owner);
        db.exec('COMMIT');
        return response;
      } catch(e) { db.exec('ROLLBACK'); throw e; }
    },
    close:()=>db.close()
  };
}

// Host integration boundary. The host verifies a short-lived session against
// its identity service and returns its authoritative roster, never client JSON.
export function verifiedArena(arena,authenticate) {
  return async function request(token,q) {
    check(typeof token==='string' && token.length>0,'需要登录');
    const session=await authenticate(token);
    check(typeof session?.subject==='string' && session.subject.length>0,'登录已过期');
    if (['publish','rank','challenge','revenge','rematch'].includes(q?.op)) {
      const owned=Array.isArray(session.roster) && session.roster.find(entry=>
        typeof entry==='string' ? entry===q.card : entry?.card===q.card && entry.heroId===q.heroId);
      check(typeof q.card==='string' && owned,'请选择自己已获得的侠客');
    }
    return arena.request('verified:'+session.subject,q);
  };
}

// Mount this handler behind the approved HTTPS host. No unauthenticated
// listener is opened by the production adapter.
export function verifiedHandler(arena,{origins,authenticate}) {
  check(typeof authenticate==='function' && Array.isArray(origins) && origins.length &&
    origins.every(url=>url.startsWith('https://') && new URL(url).origin===url),'需配置身份验证和授权来源');
  return handler(origin=>origins.includes(origin),verifiedArena(arena,authenticate));
}

function handler(allowOrigin,request) {
  return async (req,res)=>{
    const send=(status,data)=>{ res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); };
    const origin=req.headers.origin;
    if (!allowOrigin(origin||'') || req.url!=='/arena') return send(403,{error:'未授权的擂台来源'});
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','content-type, authorization');
    if (req.method==='OPTIONS') return send(204,null);
    const token=req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token || req.method!=='POST') return send(403,{error:'身份已失效'});
    try {
      const chunks=[];
      let size=0;
      for await (const chunk of req) {
        size+=chunk.length;
        check(size<2048,'请求太长');
        chunks.push(chunk);
      }
      send(200,await request(token,JSON.parse(Buffer.concat(chunks).toString('utf8'))));
    } catch(e) {
      if (e instanceof RuleError || e instanceof SyntaxError) send(400,{error:e instanceof RuleError?e.message:'请求无效'});
      else send(500,{error:'擂台暂时不可用'});
    }
  };
}

export function serve(arena,port=4201) {
  const server=createServer(handler(origin=>/^http:\/\/(localhost|127\.0\.0\.1):(4199|5173)$/.test(origin),(token,q)=>{
    check(/^[0-9a-f-]{36}$/i.test(token),'试玩身份已失效');
    return arena.request(createHash('sha256').update(token).digest('hex'),q);
  }));
  return server.listen(port,'127.0.0.1');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  serve(createArena(process.env.ARENA_DB || 'name-fight-arena.sqlite3'));
  console.log('名战江湖本机擂台 http://127.0.0.1:4201/arena');
}
