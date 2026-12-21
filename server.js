#!/usr/bin/env node
'use strict';
// 乱斗楚河。每个标签页使用一条 SSE 连接，服务器负责席位、出招顺序和回合时限。
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { randomBytes, randomInt } = require('crypto');
const PORT = Number(process.env.PORT) || 3000;
const INDEX = path.join(__dirname, 'index.html');
const TURN = 40000, GRACE = 120000, MAX_BODY = 256 * 1024;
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
function createRoom() {
  if (rooms.size >= 300) return null;
  for (let i = 0; i < 80; i++) {
    const code = String(randomInt(1000, 10000));
    if (rooms.has(code)) continue;
    const room = { code, players: [], viewers: new Set(), state: null, expires: Date.now() + GRACE };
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
  const list = room.players.map(p => ({ name: p.name, online: !!p.res }));
  const msg = { t: 'peers', list, hasState: !!room.state, viewers: room.viewers.size };
  room.players.forEach((p, seat) => push(p, { ...msg, seat }));
  for (const p of room.viewers) push(p, { ...msg, seat: -1 });
  roster();
}
function clearGame(room) {
  clearTimeout(room.timer);
  room.state = room.pending = null;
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
function snapshot(room, p, t, info) {
  const state = p.watch ? publicState(room.state) : room.state;
  push(p, { t, state, gid: state.gid, n: state.n, remaining: Math.max(0, room.deadline - Date.now()), info });
}
function publish(room, t, info) {
  for (const p of [...room.players, ...room.viewers]) snapshot(room, p, t, info);
}
// 一次只结算一步。两端演算相同种子的动作，先完成的一端提交局面，另一端可在掉线时接手。
function begin(room, act, expired = false) {
  const s = room.state;
  room.pending = { t: 'act', gid: s.gid, n: s.n + 1, act, expired };
  for (const p of room.players) push(p, room.pending);
}
function expire(room) {
  if (!room.state || room.state.winner || room.pending) return;
  if (Date.now() < room.deadline) return arm(room);
  begin(room, { k: 'end', seed: randomInt(1, 2147483647) }, true);
}
function arm(room) {
  clearTimeout(room.timer);
  if (!room.state.winner) room.timer = setTimeout(() => expire(room), Math.max(0, room.deadline - Date.now()));
}
function validState(s) {
  return s && typeof s.gid === 'string' && ['r','b'].includes(s.turn) && Array.isArray(s.pieces) &&
    Array.isArray(s.traps) && ['r','b'].every(side => Array.isArray(s.hand?.[side]) &&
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
  if (watch) room.viewers.add(p);
  else if (room && !seat) room.players.push(p);
  push(p, { t: 'hello', id: p.id, seat: room ? room.players.indexOf(p) : -1 });
  if (room) {
    peers(room);
    if (room.state) snapshot(room, p, 'resume');
    if (!watch && room.pending) push(p, room.pending);
  } else roster();
  const hb = setInterval(() => res.write(': hb\n\n'), 15000);
  res.on('close', () => {
    clearInterval(hb);
    if (p.res !== res) return;
    p.res = null;
    if (online.get(pid) === p) online.delete(pid);
    if (p.room) {
      if (p.watch) p.room.viewers.delete(p);
      else p.release = setTimeout(() => { if (!p.res) leave(p); }, GRACE);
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
    case 'invite': {
      const target = [...online.values()].find(q => q.id === m.to);
      if (!target || target.room || target.mode !== 'idle' || other || s) return 'busy';
      if (Date.now() - (p.invited || 0) < 1500) return 'slow';
      p.invited = Date.now();
      push(target, { t: 'invite', name: p.name, room: r.code });
      break;
    }
    case 'start':
      if (!other?.res || !validState(m.state) || m.state.n !== 0 || m.state.turn !== 'r' ||
          (!s && r.players[0] !== p) || (s && m.rematch !== s.gid)) return 'busy';
      r.state = m.state;
      r.pending = null;
      r.deadline = Date.now() + TURN;
      arm(r); publish(r, 'start'); roster();
      break;
    case 'act':
      if (!s || s.winner || r.pending || s.gid !== m.gid || m.n !== s.n + 1 ||
          r.players[s.players[s.turn].seat] !== p || !['move','cast','end'].includes(m.act?.k)) return 'stale';
      if (Date.now() >= r.deadline) { expire(r); return 'late'; }
      begin(r, m.act);
      break;
    case 'sync': {
      const pending = r.pending;
      if (!s || !pending || m.gid !== s.gid || m.n !== pending.n || !validState(m.state) ||
          m.state.n !== m.n || m.state.gid !== s.gid) return;
      const end = pending.act.k === 'end';
      if ((m.state.turn !== s.turn) !== end) return 'bad';
      r.pending = null;
      r.state = m.state;
      if (end) r.deadline = Date.now() + TURN;
      arm(r);
      publish(r, 'sync', { side: s.turn, kind: pending.act.k, expired: pending.expired });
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
    const room = createRoom();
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
