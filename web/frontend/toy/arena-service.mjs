// Development service. Loopback identities are not Bilibili authentication.
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { createHash, randomInt } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { battleVersion, decode, duel } from './game.ts';
import { eloPair, initialRating, rankedLimit } from './ladder.ts';

const day = 86400000;
const dateIndex = time => Math.floor((time + 8*3600000) / day);
const cents = n => Number(n.toFixed(2));
class RuleError extends Error {}
function check(condition,message) {
  if (!condition) throw new RuleError(message);
}
function unpack(code) {
  const card = typeof code === 'string' && code.length <= 26 && decode(code);
  check(card,'战书数据有误，请重新摆擂');
  return card;
}
function standOf(p) {
  if (p?.ticket) return {ticket:p.ticket,card:p.card,rating:p.rating,expires:p.expires};
}
function view(row,id) {
  const a = row.attacker === id;
  return {id:row.id,rules:row.rules,at:row.at,a:row.a,b:row.b,side:a?'a':'b',victor:row.victor,
    ranked:!!row.ranked,delta:a?row.da:row.db,coins:a?row.coins:row.bonus,
    xp:a?row.xp:row.bonus,revenge:!!row.revenge};
}

export function createArena(filename=':memory:', clock=Date.now) {
  const db = new DatabaseSync(filename);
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
  // Existing reports must replay the original battle, even after a rules update.
  if (!all('PRAGMA table_info(battles)').some(c=>c.name==='rules')) {
    db.exec('ALTER TABLE battles ADD COLUMN rules INTEGER NOT NULL DEFAULT 1');
  }
  const player = id => one('SELECT * FROM players WHERE id=?',id);
  const remaining = (id,d) => rankedLimit - one(
    'SELECT count(*) n FROM battles WHERE day=? AND ranked=1 AND (attacker=? OR defender=?)',d,id,id).n;

  // The same shortlist is used for display and settlement. Never substitute another player.
  function opponents(p,now,d) {
    if (p.expires<=now || remaining(p.id,d)<=0) return [];
    return all(`SELECT * FROM players AS u WHERE id!=? AND expires>? AND id NOT IN
      (SELECT CASE WHEN attacker=? THEN defender ELSE attacker END FROM battles
       WHERE day=? AND ranked=1 AND (attacker=? OR defender=?))
      AND (SELECT count(*) FROM battles WHERE day=? AND ranked=1 AND (attacker=u.id OR defender=u.id)) < ?
      ORDER BY abs(rating-?),id LIMIT 3`,p.id,now,p.id,d,p.id,p.id,d,rankedLimit,p.rating);
  }

  function lobby(id,now) {
    const p = player(id), d = dateIndex(now);
    const monday = d - (d + 3) % 7;
    const active = all('SELECT id,card,ticket,expires,rating,games,wins,peak FROM players WHERE expires>?',now);
    const stats = new Map(active.map(u=>[u.id,{run:0,longest:0,won:new Set(),visitors:new Set()}]));
    for (const r of all('SELECT attacker,defender,victor FROM battles WHERE day>=? ORDER BY id',monday)) {
      const defense = stats.get(r.defender);
      if (defense) {
        defense.visitors.add(r.attacker);
        defense.run = r.victor==='b' ? defense.run+1 : 0;
        defense.longest = Math.max(defense.longest,defense.run);
      }
      if (r.victor==='a') stats.get(r.attacker)?.won.add(r.defender);
      if (r.victor==='b') defense?.won.add(r.attacker);
    }
    const rows = active.map(u=>{
      const data = stats.get(u.id);
      return {u, values:[u.rating,data.longest,data.won.size,data.visitors.size,u.peak]};
    });
    const place=[];
    const lists = [0,1,2,3,4].map(i=>{
      const ranked = rows.filter(r=>i===0 || (i===4 ? r.u.games>0 : r.values[i]>0))
        .sort((x,y)=>y.values[i]-x.values[i] || y.u.games-x.u.games || y.u.wins-x.u.wins || x.u.id-y.u.id);
      place.push(ranked.findIndex(r=>r.u.id===id)+1);
      return ranked.slice(0,30).map(({u,values},j)=>({...standOf(u),value:values[i],place:j+1,mine:u.id===id}));
    });
    return {uid:id,rating:p.rating,games:p.games,wins:p.wins,coins:p.coins,xp:p.xp,
      stand:p.expires>now ? standOf(p) : undefined, remaining:remaining(id,d),opponents:opponents(p,now,d).map(standOf),lists,place,
      fighters:all(`SELECT card,count(*) fights,sum(won) wins FROM (
        SELECT a card,CASE WHEN victor='a' THEN 1 ELSE 0 END won FROM battles WHERE attacker=?
        UNION ALL SELECT b,CASE WHEN victor='b' THEN 1 ELSE 0 END FROM battles WHERE defender=?
      ) GROUP BY card`,id,id),
      unread:one('SELECT count(*) n FROM battles WHERE defender=? AND id>?',id,p.seen).n,
      recent:all('SELECT * FROM battles WHERE attacker=? OR defender=? ORDER BY id DESC LIMIT 40',id,id).map(r=>view(r,id))};
  }
  function apply(owner,q) {
    check(typeof owner==='string' && owner.length>0 && q && typeof q.op==='string','请求无效');
    const now=clock(), d=dateIndex(now);
    run('INSERT OR IGNORE INTO players(owner,rating,peak) VALUES(?,?,?)',owner,initialRating,initialRating);
    const p=one('SELECT * FROM players WHERE owner=?',owner), id=p.id;
    const lookup = () => {
      check(typeof q.ticket==='string' && /^\d{6}$/.test(q.ticket),'请输入六位擂台码');
      const target=one('SELECT * FROM players WHERE ticket=? AND expires>?',q.ticket,now);
      check(target,'擂台码已失效，请向擂主索取新码');
      check(target.id!==id,'不能挑战自己的擂台');
      return target;
    };
    if (q.op==='lookup') return {target:standOf(lookup())};
    if (q.op==='publish') {
      unpack(q.card);
      if (p.card!==q.card || p.expires<=now) {
        let ticket;
        do { ticket=String(randomInt(100000,1000000)); }
        while (one('SELECT 1 FROM players WHERE ticket=?',ticket));
        run('UPDATE players SET card=?,ticket=?,expires=? WHERE id=?',q.card,ticket,now+7*day,id);
      }
    } else if (q.op==='withdraw') {
      run('UPDATE players SET card=NULL,ticket=NULL,expires=0 WHERE id=?',id);
    } else if (q.op==='read') {
      check(Number.isSafeInteger(q.through) && one('SELECT 1 FROM battles WHERE id=? AND (attacker=? OR defender=?)',q.through,id,id),'战报不存在');
      run('UPDATE players SET seen=max(seen,?) WHERE id=?',q.through,id);
    } else if (['rank','challenge','revenge'].includes(q.op)) {
      check(typeof q.request==='string' && /^[a-zA-Z0-9-]{8,64}$/.test(q.request),'请求编号无效');
      const previous=one('SELECT * FROM battles WHERE attacker=? AND request=?',id,q.request);
      if (previous) return {lobby:lobby(id,now),match:view(previous,id)};
      const ranked=q.op==='rank', revenge=q.op==='revenge';
      let target, a=q.card, b;
      if (ranked) {
        check(p.ticket && p.ticket===q.ticket && p.expires>now,'请先更新守擂侠客');
        check(remaining(id,d)>0,'今日排位次数已用完');
        a=p.card;
        check(typeof q.target==='string' && /^\d{6}$/.test(q.target),'请指定一位排位对手');
        target=opponents(p,now,d).find(u=>u.ticket===q.target);
        check(target,'这位对手已无法挑战，请刷新对手列表');
        b=target.card;
      } else if (revenge) {
        check(Number.isSafeInteger(q.battle),'战报不存在');
        const last=one('SELECT * FROM battles WHERE id=? AND defender=? AND at>?',q.battle,id,now-7*day);
        check(last,'复仇战书已过期');
        target=player(last.attacker);
        b=last.a;
      } else {
        target=lookup();
        b=target.card;
      }
      const other=target.id;
      const pair = one(`SELECT * FROM battles WHERE day=? AND ranked=0 AND
        ((attacker=? AND defender=?) OR (attacker=? AND defender=?)) ORDER BY id LIMIT 1`,d,id,other,other,id);
      if (!ranked) {
        check(!one('SELECT 1 FROM battles WHERE day=? AND ranked=0 AND attacker=? AND defender=?',d,id,other),
          '今日已向这位玩家出战，可在恩怨录回放');
      }
      const {victor}=duel(unpack(a),unpack(b));
      const [ra,rb]=ranked?eloPair(p,target,victor):[p.rating,target.rating];
      const reward=ranked || !pair;
      const [coins,xp]=!reward?[0,0]:victor==='a'?[20,15]:victor==='b'?[8,8]:[10,10];
      const bonus=reward && victor==='b' && one('SELECT count(*) n FROM battles WHERE day=? AND defender=? AND bonus>0',d,other).n<20 ? 5 : 0;
      const result=run(`INSERT INTO battles(at,day,attacker,defender,a,b,victor,ranked,da,db,coins,xp,bonus,revenge,request,rules)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,now,d,id,other,a,b,victor,+ranked,cents(ra-p.rating),cents(rb-target.rating),coins,xp,bonus,+revenge,q.request,battleVersion);
      for (const [uid,rating,won,gold,exp] of [[id,ra,victor==='a',coins,xp],[other,rb,victor==='b',bonus,bonus]]) {
        run(`UPDATE players SET rating=?, peak=max(peak,?),games=games+?,wins=wins+?,coins=coins+?,xp=xp+? WHERE id=?`,
          rating,rating,+ranked,+(ranked && won),gold,exp,uid);
      }
      return {lobby:lobby(id,now),match:view(one('SELECT * FROM battles WHERE id=?',result.lastInsertRowid),id)};
    } else check(q.op==='lobby','没有这个玩法');
    return {lobby:lobby(id,now)};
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
    close:()=>db.close()
  };
}

export function serve(arena,port=4201) {
  const server=createServer(async (req,res)=>{
    const send=(status,data)=>{ res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); };
    const origin=req.headers.origin;
    if (!/^http:\/\/(localhost|127\.0\.0\.1):(4199|5173)$/.test(origin||'') || req.url!=='/arena') return send(403,{error:'仅限本机试玩'});
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','content-type, authorization');
    if (req.method==='OPTIONS') return send(204,null);
    const token=req.headers.authorization?.match(/^Bearer ([0-9a-f-]{36})$/i)?.[1];
    if (!token || req.method!=='POST') return send(403,{error:'试玩身份已失效'});
    try {
      let body='';
      for await (const chunk of req) {
        body+=chunk;
        check(body.length<2048,'请求太长');
      }
      const owner=createHash('sha256').update(token).digest('hex');
      send(200,arena.request(owner,JSON.parse(body)));
    } catch(e) {
      if (e instanceof RuleError || e instanceof SyntaxError) send(400,{error:e instanceof RuleError?e.message:'请求无效'});
      else {console.error(e); send(500,{error:'擂台暂时不可用'});}
    }
  });
  return server.listen(port,'127.0.0.1');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  serve(createArena(process.env.ARENA_DB || 'name-fight-arena.sqlite3'));
  console.log('名战江湖本机擂台 http://127.0.0.1:4201/arena');
}
