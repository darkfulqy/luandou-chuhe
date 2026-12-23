const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

test.beforeEach(async ({ context }) => {
  // Keep the tests independent of Google Fonts and use the game's fallback font.
  await context.route('https://fonts.googleapis.com/**', route => route.abort());
});

async function advancePawn(page) {
  const before = await page.evaluate(() => window.__qi.S.n);
  for (const row of [6, 5]) {
    const [x,y] = await page.evaluate(r => window.__qi.cellPage(r,4), row);
    await page.mouse.click(x,y);
  }
  await page.waitForFunction(n => window.__qi.S.n > n && !window.__qi.net.waiting, before);
  // With no playable cards the game may have already ended this turn.
  await page.evaluate(n => {
    const { S } = window.__qi;
    if (S.turn === 'r' && S.n === n + 1) document.querySelector('#bEnd').click();
  }, before);
}

test('单机版能开局、走棋并完成电脑回合', async ({ page }) => {
  await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
  await page.locator('#mAi').click();
  const initial = await page.evaluate(() => {
    const { cfg, net, snap } = window.__qi;
    const { pieces, hand, deck } = snap();
    return [cfg.mode, net.avail, pieces.length, hand.r.length + deck.r.length];
  });
  expect(initial).toEqual(['ai', false, 32, 73]);
  await advancePawn(page);
  await page.waitForFunction(() => {
    const { S } = window.__qi;
    return S.turn === 'r' && S.n >= 3 && !S.busy;
  });
  await expect(page.locator('#bEnd')).toBeEnabled();
});

test('服务器能创建四位房间，邀请链接能打开加入界面', async ({ page, request }) => {
  const response = await request.post('/api/create');
  expect(response.ok()).toBeTruthy();
  const { room } = await response.json();
  expect(room).toMatch(/^\d{4}$/);
  await page.goto('/?room=' + room);
  await expect(page.locator('#roomCode')).toHaveValue(room);
  await expect(page.locator('#bJoin')).toBeVisible();
});

test('快速进房只开一局，走棋后刷新可恢复同一局面', async ({ page: host, context }) => {
  const guest = await context.newPage();
  const starts = [];
  context.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/send') {
      const message = request.postDataJSON();
      if (message.t === 'start') starts.push(message.state.gid);
    }
  });

  await host.goto('/');
  // Simulate the first second even on a slow CI runner. Leave timers and SSE live.
  await host.evaluate(() => { performance.now = () => 500; });
  await host.locator('#mNet').click();
  await expect(host.locator('#timedRoom')).not.toBeChecked();
  await host.locator('#bCreate').click();
  await host.waitForFunction(() => window.__qi.net.seat === 0);
  await guest.goto(await host.locator('#roomLink').inputValue());
  await guest.locator('#bJoin').click();
  await host.waitForFunction(() => window.__qi.net.peers.every(p => p.online && p.name)
    && window.__qi.net.peers.length === 2);

  const snapshot = page => page.evaluate(() => {
    const s = structuredClone(window.__qi.snap());
    // Each side sees only its own plan faces.
    for (const card of [...s.hand.r, ...s.hand.b]) if (Strategy.isPlan(card.id)) card.id = 'mask';
    return s;
  });
  for (const player of [host, guest]) {
    await expect(player.locator('#lobby')).toBeHidden();
    await player.waitForFunction(() => window.__qi.net.started);
    await expect(player.locator('#turnClock')).toBeHidden();
  }
  await host.evaluate(() => { delete performance.now; });
  const initial = await snapshot(host);
  // Simulate a delayed move after a full minute. An untimed room must stay playable.
  await host.evaluate(()=>{ const now=Date.now.bind(Date); Date.now=()=>now()+60000; });
  await expect(host.locator('#netTag')).toContainText('不限时');
  expect(await snapshot(guest)).toEqual(initial);
  expect(starts).toEqual([initial.gid]);

  await advancePawn(host);
  for (const player of [host, guest]) {
    await player.waitForFunction(() => window.__qi.S.turn === 'b' && window.__qi.S.n === 2);
  }
  const afterMove = await snapshot(host);
  expect(await snapshot(guest)).toEqual(afterMove);
  expect(afterMove.pieces.some(([side, , r, c]) => side === 'r' && r === 5 && c === 4)).toBe(true);
  await guest.reload();
  await guest.waitForFunction(() => window.__qi.net.started);
  expect(await snapshot(guest)).toEqual(afterMove);
  expect(starts).toEqual([initial.gid]);
});

test('大厅邀请应战、只读观战与真实 40 秒超时换手', async ({ page: host, context }) => {
  test.setTimeout(75000);
  const guest = await context.newPage(), viewer = await context.newPage();
  const errors = [];
  for (const [p, name] of [[host, '小红'], [guest, '小黑'], [viewer, '旁观者']]) {
    p.on('pageerror', e => errors.push(e.message));
    await p.goto('/');
    await p.fill('#nick', name);
    await p.locator('#nick').blur();
  }
  await host.click('#mNet');
  await host.check('#timedRoom');
  await host.click('#bCreate');
  await host.locator('#people .hallItem').filter({ hasText: '小黑' }).getByText('邀请对战').click();
  await expect(guest.locator('#inviteText')).toContainText('小红');
  await expect(guest.locator('#inviteText')).toContainText('40 秒');
  await guest.click('#accept');
  await expect(host.locator('#lobby')).toBeHidden();
  const start = Date.now();
  await expect(host.locator('#seconds')).toHaveText(/^(40|39)s$/);
  await viewer.click('#gamesTab');
  await viewer.locator('#games .hallItem').filter({ hasText:'小红' }).getByText('观战').click();
  await expect(viewer.locator('#netTag')).toContainText('观战中');
  await expect(viewer.locator('#lobby')).toBeHidden();
  await expect(viewer.locator('#bEnd, #cards .cardEl')).toHaveCount(0);
  const view = await viewer.evaluate(async () => {
    const { net, snap } = window.__qi;
    const s = snap();
    const response = await fetch('/api/send?room=' + net.room + '&pid=' + net.pid, {
      method:'POST', body:JSON.stringify({ t:'act', gid:s.gid, n:1, act:{k:'end'} }),
    });
    return { status:response.status, hidden:[...s.hand.r,...s.hand.b,...s.deck.r,...s.deck.b].every(c => c === null) };
  });
  expect(view).toEqual({ status:403, hidden:true });
  await expect(host.locator('#netTag')).toContainText('1 人观战');
  await expect.poll(async () => parseInt(await host.locator('#seconds').textContent()), { timeout:8000 })
    .toBeLessThanOrEqual(35);
  await host.reload();
  await host.waitForFunction(() => window.__qi.net.started);
  expect(parseInt(await host.locator('#seconds').textContent())).toBeLessThanOrEqual(35);
  await expect(guest.locator('#bEnd')).toBeEnabled({ timeout:43000 });
  expect(Date.now() - start).toBeGreaterThan(38800);
  expect(Date.now() - start).toBeLessThan(47000);
  for (const p of [host, guest, viewer]) {
    await p.waitForFunction(() => window.__qi.S.n === 1 && window.__qi.S.turn === 'b');
    await expect(p.locator('#log')).toContainText('烛尽');
  }
  await guest.click('#bEnd');
  await viewer.waitForFunction(() => window.__qi.S.n === 2 && window.__qi.S.turn === 'r');
  await host.waitForFunction(() => window.__qi.S.n === 2 && !window.__qi.net.waiting);
  await advancePawn(host);
  await viewer.waitForFunction(() => window.__qi.S.n >= 3);
  expect(await viewer.evaluate(() => window.__qi.snap().pieces))
    .toEqual(await host.evaluate(() => window.__qi.snap().pieces));
  await viewer.click('#home');
  await expect(host.locator('#netTag')).toContainText('0 人观战');
  await guest.click('#home'); await guest.click('#home');
  await expect(host.locator('#lobbyRoom')).toBeVisible();
  await expect(host.locator('#people')).toContainText('小黑');
  expect(errors).toEqual([]);
});

test('单机烛尽时直接跳过未走的回合，返回大厅会停表', async ({ page }) => {
  await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
  await page.click('#mAi');
  await expect(page.locator('#turnClock')).toBeVisible();
  await page.evaluate(() => {
    const now = Date.now.bind(Date);
    Date.now = () => now() + 41000;
  });
  await expect(page.locator('#log')).toContainText('红方烛尽');
  await expect(page.locator('#clockSide')).toHaveText('黑方');
  await page.click('#home');
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#turnClock')).toBeHidden();
});
