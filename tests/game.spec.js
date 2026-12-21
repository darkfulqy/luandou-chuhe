const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

test.beforeEach(async ({ context }) => {
  // Keep the tests independent of Google Fonts and use the game's fallback font.
  await context.route('https://fonts.googleapis.com/**', route => route.abort());
});

async function advancePawn(page) {
  const board = page.locator('#cv');
  const { width, height } = await board.boundingBox();
  // Central red pawn, from row 6 to row 5 on the 608 × 672 logical canvas.
  for (const row of [6, 5]) {
    await board.click({ position: { x: width / 2, y: height * (48 + 64 * row) / 672 } });
  }
  await page.waitForFunction(() => window.__qi.S.n >= 1);
  // With no playable cards the game may have already ended this turn.
  await page.evaluate(() => {
    const { S } = window.__qi;
    if (S.turn === 'r' && S.n === 1) document.querySelector('#bEnd').click();
  });
}

test('单机版能开局、走棋并完成电脑回合', async ({ page }) => {
  await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
  const initial = await page.evaluate(() => {
    const { cfg, net, snap } = window.__qi;
    const { pieces, hand, deck } = snap();
    return [cfg.mode, net.avail, pieces.length, hand.r.length + deck.r.length];
  });
  expect(initial).toEqual(['ai', false, 32, 53]);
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
  await host.locator('#bCreate').click();
  await host.waitForFunction(() => window.__qi.net.seat === 0);
  await guest.goto(await host.locator('#roomLink').inputValue());
  await guest.locator('#bJoin').click();
  await host.waitForFunction(() => window.__qi.net.peers.every(p => p.online && p.name)
    && window.__qi.net.peers.length === 2);

  const snapshot = page => page.evaluate(() => window.__qi.snap());
  for (const player of [host, guest]) {
    await expect(player.locator('#lobby')).toBeHidden();
    await player.waitForFunction(() => window.__qi.net.started);
  }
  await host.evaluate(() => { delete performance.now; });
  const initial = await snapshot(host);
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
