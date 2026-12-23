#!/usr/bin/env node
'use strict';
// 乱斗楚河。每个标签页使用一条 SSE 连接，服务器负责席位、出招顺序和回合时限。
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { randomBytes, randomInt } = require('crypto');
const Strategy = require('./rules');
const DeckRules = require('./deck-rules');
const PORT = Number(process.env.PORT) || 3000;
const INDEX = path.join(__dirname, 'index.html');
const TURN = 40000, GRACE = 120000, MAX_BODY = 256 * 1024;
// A client without quickCombo may still be playing the original long sequence.
const LEGACY_WAIT = 90000, COMBO_WAIT = 20000, ACTION_WAIT = 15000, RETRY_DELAY = 5000;
const rooms = new Map(), online = new Map();
const id = () => randomBytes(12).toString('hex');
const clean = s => String(s || '').trim().slice(0, 8);
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function push(p, data) {
  if (p?.res && !p.res.destroyed) p.res.write('data: ' + JSON.stringify(data) + '\n\n');
}
function all(room, data) {
  for (const p of [...room.players, ...room.viewers]) push(p, data);
}
function createRoom(timed=false) {
  if (rooms.size >= 300) return null;
  for (let i = 0; i < 80; i++) {
    const code = String(randomInt(1000, 10000));
    if (rooms.has(code)) continue;
    const room = { code, timed, players: [], viewers: new Set(), state: null, expires: Date.now() + GRACE };
    rooms.set(code, room);
    return code;
  }
}
// 公开名册只含一次性邀请 ID，不含发送指令用的 pid。
let rosterTimer;
function roster() {
  if (rosterTimer) return;
  rosterTimer = setTimeout(() => {
    rosterTimer = null;
    const people = Array.from(online.values(), p => ({
      id: p.id, name: p.name, status: p.watch ? 'watch' : p.room ? (p.room.state ? 'play' : 'wait') : p.mode,
    }));
    const games = Array.from(rooms.values()).filter(r => r.state && r.players.some(p => p.res))
      .map(r => ({ room: r.code, names: r.players.map(p => p.name), count: r.viewers.size, over: !!r.state.winner }));
    for (const p of online.values()) push(p, { t: 'roster', people, games });
  }, 70);
}
function peers(room) {
  const list = room.players.map(p => ({ name: p.name, online: !!p.res, ready: !p.needDeck }));
  const msg = { t: 'peers', list, hasState: !!room.state, viewers: room.viewers.size };
  room.players.forEach((p, seat) => push(p, { ...msg, seat }));
  for (const p of room.viewers) push(p, { ...msg, seat: -1 });
  roster();
}
function clearPending(room) {
  clearTimeout(room.pending?.timer);
  room.pending = null;
}
function clearGame(room) {
  clearTimeout(room.timer);
  clearPending(room);
  room.state = null;
  room.retry = false;
  room.deadline = 0;
  for (const v of room.viewers) {
    push(v, { t: 'err', code: 'closed' });
    v.res?.end();
  }
  room.viewers.clear();
}
function leave(p) {
  const room = p.room;
  p.room = null;
  if (room && !p.watch && room.players.includes(p)) {
    room.players = room.players.filter(q => p !== q);
    clearGame(room);
    if (!room.players.length) rooms.delete(room.code);
    else { all(room, { t: 'waiting' }); peers(room); }
  }
  if (room && p.watch) { room.viewers.delete(p); peers(room); }
  if (online.get(p.pid) === p) online.delete(p.pid);
  p.res?.end();
  roster();
}
function publicState(s) {
  const counts = cards => ({ r: Array(cards.r.length).fill(null), b: Array(cards.b.length).fill(null) });
  return { ...s, hand: counts(s.hand), deck: counts(s.deck), traps: [] };
}
// A plan is represented by a uniform back until its owner draws it. The host
// creates the basic deck, but never picks or receives the opponent's plan faces.
function dealPlans(room, state, fresh) {
  if (fresh) {
    room.history = [];
    room.plans = Strategy.blank();
    room.faces = new Map();
    room.pool = Strategy.blank();
    state.constructed={ r:0, b:0 };
    for(const side of ['r','b']) {
      const cards=room.players[state.players[side].seat].loadout;
      if (!cards) continue;
      // Select by seat rather than colour so rematches keep each player's own deck.
      DeckRules.deal(state,side,cards,randomInt);
      room.pool[side]=cards.filter(Strategy.isPlan);
    }
    DeckRules.dealFields(state,randomInt);
  }
  const live = new Set();
  for (const side of ['r','b']) {
    const pool = room.pool[side];
    state.deck[side] = state.deck[side].map(card => Strategy.isPlan(card) ? 'mask' : card);
    for (const card of state.hand[side]) {
      if (card.id !== 'mask' && !Strategy.isPlan(card.id)) continue;
      if (!room.faces.has(card.uid)) {
        if (!pool.length && !state.constructed?.[side]) pool.push(...Strategy.ids, ...Strategy.ids);
        if (!pool.length) {card.id='mask'; continue;}
        room.faces.set(card.uid, pool.splice(randomInt(pool.length), 1)[0]);
      }
      card.id = room.faces.get(card.uid);
      live.add(card.uid);
    }
  }
  for (const uid of room.faces.keys()) if (!live.has(uid)) room.faces.delete(uid);
}
const costly = new Set(['wjqf', 'hsly', 'tsyd', 'ltwj', 'hsqj', 'cmjb', 'tfdf', 'dhls', 'dgxx', 'pfcz', 'smcg', 'jtcl', 'hldj', 'qmlw', 'btxd', 'hpjs', 'mheg', 'tlhz']);
function snapshot(room, p, t, info) {
  const state = p.watch ? publicState(room.state) : { ...room.state, hand: { ...room.state.hand } };
  const plans = Strategy.blank();
  for (const side of ['r','b']) {
    const own = !p.watch && room.players[state.players[side].seat] === p;
    plans[side] = own ? room.plans[side] : room.plans[side].map(() => ({}));
    if (!own && !p.watch) state.hand[side] = state.hand[side].map(card =>
      Strategy.isPlan(card.id) ? { uid:card.uid, id:'mask' } : card);
  }
  // Preserve the owner's own face on reconnect. Never send placement coordinates in history.
  const history = t === 'resume' ? room.history.map(entry => {
    const own = !p.watch && room.players[state.players[entry.side].seat] === p;
    return !own && Strategy.isPlan(entry.cardId) ? { ...entry, cardId:'mask' } : entry;
  }) : undefined;
  push(p, { t, state, plans, history, gid: state.gid, n: state.n, remaining: room.timed ? Math.max(0, room.deadline - Date.now()) : null, info });
}
function publish(room, t, info) {
  for (const p of [...room.players, ...room.viewers]) snapshot(room, p, t, info);
}
// 一次只结算一步。两端演算相同种子的动作，先完成的一端提交局面，另一端可在掉线时接手。
function begin(room, act, expired = false, quickCombo = false) {
  const s = room.state;
  const side = s.turn;
  const onBoard = (r,c) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 10 && c >= 0 && c < s.cols;
  if (act.k === 'move') {
    if (!onBoard(act.fr,act.fc) || !onBoard(act.r,act.c)) return 'bad';
    const piece = s.pieces.find(q => q[2] === act.fr && q[3] === act.fc);
    if (!piece || piece[0] !== side) return 'bad';
    if (piece[10] === 1) {
      const distance = Math.max(Math.abs(act.fr-act.r), Math.abs(act.fc-act.c));
      if (distance !== 1 || Strategy.footprint(piece,act.r,act.c).some(([r,c]) => !onBoard(r,c))) return 'bad';
    }
  }
  const card = act.k === 'cast' && s.hand[side].find(c => c.uid === act.uid);
  if (act.k === 'cast' && (!card || act.side !== side)) return 'bad';
  const cost = card?.id === 'tdld' ? 5 : costly.has(card?.id) ? 4 : 0;
  if (card?.id === 'tdld' && ((s.mana?.[side] ?? 0) < cost || s.silence?.[side])) return 'bad';
  const trigger = Strategy.reaction(s, room.plans, act, cost);
  let placed = null;
  if (card && Strategy.isPlan(card.id)) {
    if (s.mana[side] < 2 || s.silence[side] || room.plans[side].length >= 3 ||
        room.plans[side].some(x => x.id === card.id)) return 'bad';
    placed = Strategy.place(card.id, act.picks?.[0]);
    if ('r' in placed) {
      const { r, c } = placed;
      if (!onBoard(r,c) || Strategy.pieceAt(s,r,c) ||
          s.terrain.some(x => x.r === r && x.c === c && x.kind === 'rock')) return 'bad';
    }
    act = { k:'cast', side, uid:card.uid, seed:act.seed, mask:true };
  } else act = { ...act, mask:false };
  act.trigger = trigger;
  // Only event goes over SSE. The server owns the placement, failure votes
  // and timeout. In particular, a secret card's target never enters the event.
  const event = { t: 'act', gid:s.gid, n:s.n+1, actionId:id(), act, expired };
  const pending = room.pending = { event, placed, failed:new Set() };
  const combo = card?.id === 'qmlw' || card?.id === 'dsxp';
  const delay = !quickCombo && !expired ? LEGACY_WAIT : combo ? COMBO_WAIT : ACTION_WAIT;
  clearTimeout(room.timer);
  pending.timer = setTimeout(() => rollback(room, pending), delay);
  for (const p of room.players) push(p, event);
}
function rollback(room, pending) {
  // The callback might already be queued when another client settles or rematches.
  if (room.pending !== pending) return;
  clearPending(room);
  room.retry = true;
  // A timed-out cast must not buy more turn time. Only a failed, server-driven
  // pass gets a small grace period so persistent client errors cannot spin.
  if (pending.event.expired) room.deadline = Date.now() + RETRY_DELAY;
  publish(room, 'resume', { rollback:true, actionId:pending.event.actionId });
  arm(room);
}
function checkFailures(room) {
  const pending = room.pending;
  if (!pending?.failed.size) return;
  if (!room.players.some(p => p.res && !pending.failed.has(p))) rollback(room, pending);
}
function expire(room) {
  if (!room.timed || !room.state || room.state.winner || room.pending) return;
  if (Date.now() < room.deadline) return arm(room);
  begin(room, { k: 'end', seed: randomInt(1, 2147483647) }, true);
}
function arm(room) {
  clearTimeout(room.timer);
  if (room.timed && !room.state.winner) room.timer = setTimeout(() => expire(room), Math.max(0, room.deadline - Date.now()));
}
function validPlacement(pieces, cols) {
  const occupied = new Set();
  for (const q of pieces) {
    if (!Array.isArray(q) || !Number.isInteger(q[2]) || !Number.isInteger(q[3])) return false;
    if (q[10] === 1 && (![1,-1].includes(q[12] ?? 1) || ![1,-1].includes(q[13] ?? 1))) return false;
    for (const [r,c] of Strategy.footprint(q)) {
      const cell = r * cols + c;
      if (r < 0 || r >= 10 || c < 0 || c >= cols || occupied.has(cell)) return false;
      occupied.add(cell);
    }
  }
  return true;
}
function validState(s) {
  return s && typeof s.gid === 'string' && ['r','b'].includes(s.turn) && Array.isArray(s.pieces) &&
    [7,9,11].includes(s.cols) && Array.isArray(s.terrain) && s.terrain.length <= 110 &&
    s.terrain.every(x => x && ['rock','spring'].includes(x.kind) &&
      Number.isInteger(x.r) && Number.isInteger(x.c) && x.r >= 0 && x.r < 10 && x.c >= 0 && x.c < s.cols) &&
    validPlacement(s.pieces,s.cols) && ['r','b'].every(side => Array.isArray(s.hand?.[side]) &&
      s.hand[side].every(c => c && typeof c.uid === 'string' && typeof c.id === 'string') &&
      Array.isArray(s.deck?.[side]) && s.hand[side].length <= 8 && s.deck[side].length <= 100 &&
      [0,1].includes(s.players?.[side]?.seat)) && s.players.r.seat !== s.players.b.seat;
}
function events(req, res, u) {
  const code = u.searchParams.get('room'), pid = u.searchParams.get('pid');
  const watch = u.searchParams.get('watch') === '1';
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 1500\n\n');
  const fail = code => res.end('data: ' + JSON.stringify({ t: 'err', code }) + '\n\n');
  if (!/^[a-z0-9]{12,48}$/.test(pid || '')) return fail('bad');
  const room = rooms.get(code);
  if (code && !room) return fail('noroom');
  if (watch && !room?.state) return fail('closed');
  const prev = online.get(pid);
  const seat = room?.players.find(p => p.pid === pid);
  if (watch && seat) return fail('busy');
  if (room && !seat && !watch && room.players.length >= 2) return fail('full');
  if (online.size >= 500 && !prev) return fail('busy');
  if (prev && (prev.room !== room || prev.watch !== watch)) leave(prev);
  const p = seat || (prev && prev.room === room && prev.watch === watch ? prev : { id: id(), pid });
  p.res?.end();
  clearTimeout(p.release);
  Object.assign(p, { room, watch, res, name: clean(u.searchParams.get('name')) || '棋友' + p.id.slice(0, 3),
    mode: u.searchParams.get('mode') === 'ai' ? 'ai' : 'idle' });
  online.set(pid, p);
  if (room && !watch && !seat) {
    p.needDeck = u.searchParams.get('constructed') === '1';
    p.loadout = null;
  }
  if (watch) room.viewers.add(p);
  else if (room && !seat) room.players.push(p);
  push(p, { t: 'hello', id: p.id, timed:!!room?.timed, needDeck:!!p.needDeck, seat: room ? room.players.indexOf(p) : -1 });
  if (room) {
    peers(room);
    if (room.state) snapshot(room, p, 'resume');
    if (!watch && room.pending) push(p, room.pending.event);
  } else roster();
  const hb = setInterval(() => res.write(': hb\n\n'), 15000);
  res.on('close', () => {
    clearInterval(hb);
    if (p.res !== res) return;
    p.res = null;
    if (online.get(pid) === p) online.delete(pid);
    if (p.room) {
      if (p.watch) p.room.viewers.delete(p);
      else {
        p.release = setTimeout(() => { if (!p.res) leave(p); }, GRACE);
        checkFailures(p.room);
      }
      peers(p.room);
    }
    roster();
  });
}
function command(p, m) {
  const r = p.room;
  if (m.t === 'leave') { leave(p); return; }
  if (m.t === 'profile') {
    p.name = clean(m.name) || p.name;
    p.mode = m.mode === 'ai' ? 'ai' : 'idle';
    if (r) peers(r); else roster();
    return;
  }
  if (!r || p.watch) return 'readonly';
  const other = r.players.find(q => q !== p);
  const s = r.state;
  switch (m.t) {
    case 'deck':
      if (!p.needDeck || s || !DeckRules.valid(m.cards)) return 'deck';
      p.loadout=m.cards.slice();
      p.needDeck=false;
      peers(r);
      break;
    case 'invite': {
      const target = [...online.values()].find(q => q.id === m.to);
      if (!target || target.room || target.mode !== 'idle' || other || s) return 'busy';
      if (Date.now() - (p.invited || 0) < 1500) return 'slow';
      p.invited = Date.now();
      push(target, { t: 'invite', name: p.name, room: r.code, timed:r.timed });
      break;
    }
    case 'start':
      if (!other?.res || p.needDeck || other.needDeck || !validState(m.state) || m.state.n !== 0 || m.state.turn !== 'r' ||
          (!s && r.players[0] !== p) || (s && (m.rematch !== s.gid || m.state.gid === s.gid))) return 'busy';
      clearPending(r);
      r.retry = false;
      dealPlans(r, m.state, true);
      r.state = m.state;
      r.deadline = r.timed ? Date.now() + TURN : null;
      arm(r); publish(r, 'start'); roster();
      break;
    case 'act':
      if (!s || s.winner || r.pending || s.gid !== m.gid || m.n !== s.n + 1 ||
          r.players[s.players[s.turn].seat] !== p || !['move','cast','end'].includes(m.act?.k)) return 'stale';
      if (r.timed && Date.now() >= r.deadline) { expire(r); return 'late'; }
      return begin(r, m.act, false, m.quickCombo === true);
    case 'failed':
    case 'sync': {
      const current = r.pending, pending = current?.event;
      // The other player may already have committed the same move.
      if (!s || !pending || m.gid !== pending.gid || m.n !== pending.n) return;
      // A rollback reuses the step number. Never accept an untagged legacy
      // snapshot for that step, even if it has the same game ID and turn.
      const legacy = !r.retry && m.t === 'sync' && m.actionId === undefined;
      if (!legacy && m.actionId !== pending.actionId) return 'stale';
      const end = pending.act.k === 'end';
      if (m.t === 'failed' || !validState(m.state) || m.state.n !== m.n ||
          m.state.gid !== s.gid || (m.state.turn !== s.turn) !== end) {
        current.failed.add(p);
        checkFailures(r);
        return;
      }
      m.state.constructed=s.constructed;
      Strategy.change(r.plans, s.turn, pending.act.trigger, current.placed);
      Strategy.resize(r.plans, s.cols, m.state.cols);
      if (end) Strategy.pass(r.plans);
      dealPlans(r, m.state, false);
      clearPending(r);
      r.retry = false;
      r.state = m.state;
      if (end) r.deadline = r.timed ? Date.now() + TURN : null;
      arm(r);
      const { act } = pending;
      const cardId = act.k === 'cast' ? s.hand[s.turn].find(c => c.uid === act.uid)?.id : null;
      const revealed = act.trigger?.id;
      if (cardId || revealed) {
        r.history.push({ side:s.turn, n:m.n, cardId, revealed });
        if (r.history.length > 80) r.history.shift();
      }
      const info = { side:s.turn, kind:act.k, expired:pending.expired, revealed,
        cardId:Strategy.isPlan(cardId) ? 'mask' : cardId };
      if (act.k === 'move' && act.trigger?.id !== 'jctq') {
        const [row, col] = act.trigger?.stop || [act.r, act.c];
        const moved = m.state.pieces.find(q => q[0] === s.turn && q[2] === row && q[3] === col);
        if (moved && (row !== act.fr || col !== act.fc)) {
          info.motion = { from:[act.fr,act.fc], to:[row,col], capture:m.state.pieces.length < s.pieces.length };
        }
      }
      publish(r, 'sync', info);
      if (r.state.winner) roster();
      break;
    }
    case 'emote': push(other, { t: 'emote', i: m.i | 0 }); break;
    default: return 'bad';
  }
}
function recv(req, res, u) {
  const p = online.get(u.searchParams.get('pid'));
  if (!p || (p.room?.code || '') !== (u.searchParams.get('room') || '')) return json(res, 404, { err: 'noroom' });
  let size = 0; const chunks = [];
  req.on('data', c => { size += c.length; if (size > MAX_BODY) req.destroy(); else chunks.push(c); });
  req.on('end', () => {
    let m; try { m = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return json(res, 400, { err: 'json' }); }
    if (!m || typeof m !== 'object' || online.get(p.pid) !== p) return json(res, 400, { err: 'bad' });
    const err = command(p, m);
    json(res, err === 'readonly' ? 403 : err ? 409 : 200, err ? { err } : { ok: 1 });
  });
}
const server = http.createServer((req, res) => {
  let u; try { u = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }
  const p = u.pathname;
  if (req.method === 'GET' && ['/rules.js','/deck-rules.js','/builder.js','/builder.css','/relics.js','/standards.js','/board3d.js','/terrain.js','/river.js','/impact.js','/vendor/three.min.js','/vendor/three.LICENSE'].includes(p)) {
    return fs.readFile(path.join(__dirname, p.slice(1)), (err, data) => {
      res.writeHead(err ? 404 : 200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript; charset=utf-8' : p.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/plain', 'Cache-Control':'no-cache' });
      res.end(err ? 'not found' : data);
    });
  }
  // 音效录音：只认 sfx/ 里的 mp3 和清单，文件名里不许带路径。取不到就 404，页面会改用合成音
  const clip = req.method === 'GET' && /^\/sfx\/([\w-]+\.(?:mp3|json))$/.exec(p);
  if (clip) {
    return fs.readFile(path.join(__dirname, 'sfx', clip[1]), (err, data) => {
      const mp3 = clip[1].endsWith('.mp3');
      res.writeHead(err ? 404 : 200, { 'Content-Type': err ? 'text/plain' : mp3 ? 'audio/mpeg' : 'application/json; charset=utf-8',
        'Cache-Control': mp3 && !err ? 'public, max-age=86400' : 'no-cache' });
      res.end(err ? 'not found' : data);
    });
  }
  if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
    return fs.readFile(INDEX, (e, buf) => {
      if (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('找不到 index.html，它要和 server.js 放在同一个文件夹'); }
      // 给页面打个记号：它是从这个服务器打开的，可以联机
      const html = buf.toString('utf8').replace('</head>', '<script>window.LUANDOU_SERVER=1</script></head>');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(html);
    });
  }
  if (req.method === 'GET' && p === '/api/ping') return json(res, 200, { luandou: 1 });
  if (req.method === 'POST' && p === '/api/create') {
    const room = createRoom(u.searchParams.get('timed')==='1');
    return room ? json(res, 200, { room }) : json(res, 503, { err: 'busy' });
  }
  if (req.method === 'GET' && p === '/api/events') return events(req, res, u);
  if (req.method === 'POST' && p === '/api/send') return recv(req, res, u);
  res.writeHead(p === '/favicon.ico' ? 204 : 404); res.end();
});
setInterval(() => {
  for (const [code, r] of rooms) if (!r.players.length && Date.now() >= r.expires) rooms.delete(code);
}, 30000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log('乱斗楚河 服务器已启动');
  console.log('  本机打开：  http://localhost:' + PORT);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family === 'IPv4' && !a.internal) console.log('  同一网络的同学打开：  http://' + a.address + ':' + PORT);
  }
});
