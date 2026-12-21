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
