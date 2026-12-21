#!/usr/bin/env node
'use strict';
/*
 * 乱斗楚河 联机服务器（零依赖，只用 Node 自带模块）
 *   启动：node server.js          默认端口 3000，换端口：PORT=6006 node server.js
 *   作用：发页面 + 开房间 + 在两个玩家之间转发出招。游戏规则全在页面里，服务器只管传话和存最新局面。
 *   通道：服务器到浏览器用 SSE（/api/events），浏览器到服务器用 POST（/api/send）。
 */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const PORT = Number(process.env.PORT) || 3000;
const INDEX = path.join(__dirname, 'index.html');
const MAX_ROOMS = 300, MAX_BODY = 256 * 1024, ROOM_TTL = 60 * 60 * 1000;

// 房间：{ players: [{pid, name, res}], state: 最新局面, stateN: 局面是第几步, touched }
// players 的下标就是座位号（0 号是房主）。pid 是每个浏览器标签页自己的身份码，只有服务器知道，不会发给对手。
const rooms = new Map();
const okRoom = s => /^\d{4}$/.test(s || '');
const okPid = s => /^[a-z0-9]{8,32}$/.test(s || '');

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function push(pl, msg) {
  if (pl && pl.res) { try { pl.res.write('data: ' + JSON.stringify(msg) + '\n\n'); } catch (e) {} }
}
function sendPeers(room) {
  const list = room.players.map(p => ({ name: p.name, online: !!p.res }));
  room.players.forEach((p, i) => push(p, { t: 'peers', hasState: !!room.state, seat: i, list }));
}
function newCode() {
  for (let i = 0; i < 80; i++) { const c = String(Math.floor(1000 + Math.random() * 9000)); if (!rooms.has(c)) return c; }
  return null;
}

function events(req, res, u) {
  const code = u.searchParams.get('room'), pid = u.searchParams.get('pid');
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive', 'X-Accel-Buffering': 'no',
  });
  res.write('retry: 1500\n\n');
  const fail = why => { res.write('data: ' + JSON.stringify({ t: 'err', code: why }) + '\n\n'); res.end(); };
  if (!okRoom(code) || !okPid(pid)) return fail('bad');
  const room = rooms.get(code);
  if (!room) return fail('noroom');
  let pl = room.players.find(x => x.pid === pid);
  if (!pl) {
    if (room.players.length < 2) { pl = { pid, name: '', res: null }; room.players.push(pl); }
    else {
      pl = room.players.find(x => !x.res);      // 满了但有人掉线：新来的接手那个座位（比如他关了页面又从链接进来）
      if (!pl) return fail('full');
      pl.pid = pid; pl.name = '';
    }
  }
  if (pl.res) { try { pl.res.end(); } catch (e) {} }      // 同一个人重连：顶掉旧连接
  pl.res = res; room.touched = Date.now();
  push(pl, { t: 'hello', room: code, seat: room.players.indexOf(pl) });
  if (room.state) push(pl, { t: 'resume', state: room.state });   // 刷新或掉线回来：直接给最新局面
  sendPeers(room);
  const hb = setInterval(() => { try { res.write(': hb\n\n'); } catch (e) {} }, 20000);
  req.on('close', () => {
    clearInterval(hb);
    if (pl.res === res) { pl.res = null; room.touched = Date.now(); sendPeers(room); }
  });
}

function recv(req, res, u) {
  const code = u.searchParams.get('room'), pid = u.searchParams.get('pid');
  const room = rooms.get(code), pl = room && room.players.find(x => x.pid === pid);
  if (!pl) return json(res, 404, { err: 'noroom' });
  let size = 0; const chunks = [];
  req.on('data', c => { size += c.length; if (size > MAX_BODY) req.destroy(); else chunks.push(c); });
  req.on('end', () => {
    let m; try { m = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { return json(res, 400, { err: 'json' }); }
    if (!m || typeof m !== 'object') return json(res, 400, { err: 'json' });
    room.touched = Date.now();
    const other = room.players.find(x => x !== pl);
    switch (m.t) {
      case 'name':
        pl.name = String(m.name || '').slice(0, 8); sendPeers(room); break;
      case 'start':            // 开局或再来一局：广播给两个人（包括发的人），保证双方拿到同一份
        if (m.state && typeof m.state === 'object') {
          room.state = m.state; room.stateN = 0;
          room.players.forEach(x => push(x, { t: 'start', state: m.state }));
        }
        break;
      case 'act':              // 一步出招：转给对面去演
        push(other, { t: 'act', gid: m.gid, n: m.n, act: m.act }); break;
      case 'sync':             // 出招后的局面。出招方的那份（auth）说了算，也转给对面核对
        if (m.state && room.state && m.state.gid === room.state.gid && (m.n > room.stateN || (m.n === room.stateN && m.auth))) {
          room.state = m.state; room.stateN = m.n;
        }
        if (m.auth) push(other, { t: 'sync', gid: m.gid, n: m.n, state: m.state });
        break;
      case 'emote':
        push(other, { t: 'emote', i: m.i | 0 }); break;
      case 'leave':
        room.players = room.players.filter(x => x !== pl);
        if (pl.res) { try { pl.res.end(); } catch (e) {} pl.res = null; }
        if (!room.players.length) rooms.delete(code);
        else { room.state = null; room.stateN = -1; sendPeers(room); }
        break;
    }
    json(res, 200, { ok: 1 });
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
    const code = rooms.size < MAX_ROOMS ? newCode() : null;
    if (!code) return json(res, 503, { err: 'busy' });
    rooms.set(code, { players: [], state: null, stateN: -1, touched: Date.now() });
    return json(res, 200, { room: code });
  }
  if (req.method === 'GET' && p === '/api/events') return events(req, res, u);
  if (req.method === 'POST' && p === '/api/send') return recv(req, res, u);
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found');
});

// 没人在线超过一小时的房间清掉
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) if (!room.players.some(p => p.res) && now - room.touched > ROOM_TTL) rooms.delete(code);
}, 10 * 60 * 1000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log('乱斗楚河 服务器已启动');
  console.log('  本机打开：  http://localhost:' + PORT);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family === 'IPv4' && !a.internal) console.log('  同一网络的同学打开：  http://' + a.address + ':' + PORT);
  }
});
