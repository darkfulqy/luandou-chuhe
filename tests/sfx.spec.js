const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const manifest = require('../sfx/manifest.json');

const root = path.join(__dirname, '..');
const files = Object.values(manifest).flat();
const stem = file => file.replace('.mp3', '');
const keys = [...Object.keys(manifest), ...files.map(stem)].sort();
const inject = html => html.replace('window.__qi = {',
  'window.fixture={perform,loadState,initialSnapshot,sfx,SMP,MIX,get plans(){return plans}}; window.__qi = {');

// The flat board plays the same sounds and is much lighter on a CI runner.
test.use({ launchOptions:{ args:['--disable-webgl'] } });

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.route(/^http:.*\/index\.html$/, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body:inject(await response.text()) });
  });
  // Log every voice that really starts, and when it ends: a recording, looped noise or an oscillator.
  // Times are on the page clock, because the audio clock may stand still on a machine without a sound card.
  await page.addInitScript(() => {
    window.heard = [];
    const clock = (node, when) => performance.now() / 1000 + Math.max(0, when - node.context.currentTime);
    const log = (node, kind, when, length) => {
      const from = clock(node, when);
      window.heard.push(node.voice = { kind, from, to:from + length });
    };
    const clip = AudioBufferSourceNode.prototype, any = AudioScheduledSourceNode.prototype;
    const { start:startClip } = clip, { start, stop } = any;
    clip.start = function (when = 0, ...rest) {
      log(this, this.loop ? 'noise' : 'clip', when, this.loop ? Infinity : this.buffer.duration / this.playbackRate.value);
      return startClip.call(this, when, ...rest);
    };
    any.start = function (when = 0) { log(this, 'tone', when, Infinity); return start.call(this, when); };
    any.stop = function (when = 0) { this.voice.to = Math.min(this.voice.to, clock(this, when)); return stop.call(this, when); };
  });
});

const loaded = page => expect.poll(() => page.evaluate(() => Object.keys(fixture.SMP).sort())).toEqual(keys);
async function newGame(page) {
  await page.goto('/index.html');
  await page.click('#mAi');
  await page.waitForFunction(() => window.__qi?.S);
}

test('清单里的录音都能从服务器取到并注明来源，路径穿越取不到别的文件', async ({ request, baseURL }) => {
  expect(await (await request.get('/sfx/manifest.json')).json()).toEqual(manifest);
  const credits = fs.readFileSync(path.join(root, 'sfx/CREDITS.md'), 'utf8');
  for (const file of files) {
    const response = await request.get('/sfx/' + file);
    expect([file, response.status(), response.headers()['content-type']]).toEqual([file, 200, 'audio/mpeg']);
    expect((await response.body()).equals(fs.readFileSync(path.join(root, 'sfx', file)))).toBe(true);
    expect(credits).toContain('| ' + file + ' |');
  }
  expect(fs.readdirSync(path.join(root, 'sfx')).filter(f => f.endsWith('.mp3')).sort()).toEqual([...files].sort());
  // Browsers tidy these paths up before sending them. A raw request does not.
  const status = raw => new Promise((resolve, reject) => {
    const { hostname, port } = new URL(baseURL);
    http.get({ hostname, port, path:raw }, res => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
  for (const raw of ['/sfx/../package.json', '/sfx/..%2fpackage.json', '/sfx/%2e%2e/package.json', '/sfx/..%5cpackage.json',
    '/sfx//package.json', '/sfx/./../server.js', '/sfx/.mp3', '/sfx/none.mp3', '/sfx/CREDITS.md', '/sfx/']) {
    expect([raw, await status(raw)]).toEqual([raw, 404]);
  }
});

test('放在 GitHub Pages 那样的子路径下也能取到全部录音，混音表和清单对得上', async ({ page }) => {
  await page.route('**/luandou-chuhe/**', route => {
    const name = new URL(route.request().url()).pathname.slice('/luandou-chuhe/'.length);
    if (name) return route.fulfill({ path:path.join(root, name) });
    return route.fulfill({ contentType:'text/html', body:inject(fs.readFileSync(path.join(root, 'index.html'), 'utf8')) });
  });
  await page.goto('/luandou-chuhe/');
  await loaded(page);
  // A misspelt name would quietly fall back to the synth, and an unused file would be downloaded for nothing.
  const used = await page.evaluate(() => Object.values(fixture.MIX).flatMap(([, ...layers]) => layers.map(([key]) => key)));
  expect(used.filter(key => !keys.includes(key))).toEqual([]);
  expect(Object.entries(manifest).flatMap(([role, list]) =>
    list.filter(file => !used.includes(role) && !used.includes(stem(file))))).toEqual([]);
});

for (const [name, reply, recorded] of [
  ['取得到时用录音', route => route.fallback(), true],
  ['全部 404 时退回合成音', route => route.fulfill({ status:404 }), false],
  ['解不开时退回合成音', route => route.fulfill({ contentType:'audio/mpeg', body:'not audio' }), false],
]) {
  test('录音' + name + '，照常走棋和拖牌', async ({ page }) => {
    const errors = [], done = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.url().endsWith('.mp3')) done.push(r.status()); });
    await page.route('**/sfx/*.mp3', reply);
    await newGame(page);
    await expect.poll(() => done.length).toBe(files.length);
    if (recorded) await loaded(page);
    await page.evaluate(() => {
      window.heard.length = 0;
      fixture.loadState({ ...__qi.snap(), hand:{ r:[{ uid:'r90', id:'wzsy' }], b:[] }, mana:{ r:5, b:0 } }, { deal:false });
    });
    for (const row of [6, 5]) await page.mouse.click(...await page.evaluate(r => __qi.cellPage(r, 4), row));
    await page.waitForFunction(() => __qi.S.n === 1 && !__qi.S.busy);
    const card = await page.locator('#cards .cardEl').boundingBox();
    await page.mouse.move(card.x + card.width / 2, card.y + 24);
    await page.mouse.down();
    await page.mouse.move(...await page.evaluate(() => __qi.cellPage(5, 4)), { steps:6 });
    await page.mouse.up();
    const result = await page.waitForFunction(() => __qi.S.n >= 2 && !__qi.S.busy &&
      { pawn:__qi.B[5][4]?.type, hand:__qi.S.hand.r.length, mana:__qi.S.mana.r });
    expect(await result.jsonValue()).toEqual({ pawn:'P', hand:2, mana:3 });
    const kinds = await page.evaluate(() => window.heard.map(v => v.kind));
    expect(kinds).toContain('tone');
    expect(kinds.includes('clip')).toBe(recorded);
    expect(errors).toEqual([]);
  });
}

test('双击打开的单机版不请求录音，走棋仍有合成音', async ({ page }) => {
  const asked = [];
  page.on('request', r => { if (r.url().includes('/sfx/')) asked.push(r.url()); });
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.click('#mAi');
  await page.waitForFunction(() => window.__qi?.S && !__qi.S.busy);
  await page.evaluate(() => { window.heard.length = 0; });
  for (const row of [6, 5]) await page.mouse.click(...await page.evaluate(r => __qi.cellPage(r, 4), row));
  await page.waitForFunction(() => __qi.S.n >= 1);
  const kinds = await page.evaluate(() => window.heard.map(v => v.kind));
  expect(kinds).toContain('tone');
  expect(kinds).not.toContain('clip');
  expect(asked).toEqual([]);
});

test('录音卡在半路时大厅照常可用，下载最多占两个连接', async ({ page }) => {
  let waiting = 0;
  await page.route('**/sfx/*.mp3', () => { waiting++; });      // Never answered.
  await page.goto('/index.html');
  await expect.poll(() => waiting).toBe(2);
  await page.click('#mNet');
  await page.click('#bCreate');
  await expect(page.locator('#roomNo')).toHaveText(/^\d{4}$/);
  await expect(page.locator('#presence')).toHaveText('● 在线');
  await page.click('#bLobbyClose');
  await page.click('#mAi');
  await page.waitForFunction(() => window.__qi.S && !window.__qi.S.busy);
  expect(waiting).toBe(2);
});

test('群魔乱舞连放时每张牌只响一声，同时出声的不过十几路', async ({ page }) => {
  test.setTimeout(45000);
  await page.emulateMedia({ reducedMotion:'no-preference' });
  await newGame(page);
  await loaded(page);
  const result = await page.evaluate(async () => {
    const f = fixture, s = f.initialSnapshot(715521, { r:{ name:'你' }, b:{ name:'电脑' } }), cues = [];
    s.hand.r = [{ uid:'r90', id:'qmlw' }];
    s.mana.r = s.maxMana.r = 10;
    f.loadState(s, { deal:false });
    // Only the one sound chosen for a card carries a cut-off time.
    for (const name in f.MIX) {
      const play = f.sfx[name];
      f.sfx[name] = (v, t, cut) => { if (cut) cues.push(name); return play(v, t, cut); };
    }
    window.heard.length = 0;
    await f.perform({ k:'cast', side:'r', uid:'r90', seed:245 });
    const edges = window.heard.flatMap(v => [[v.from, 1], [v.to, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let now = 0, most = 0;
    for (const [, step] of edges) most = Math.max(most, now += step);
    return { cues, most, cards:[...document.querySelectorAll('#log .logSkill')].filter(x => x.textContent.includes('乱舞第')).length };
  });
  expect(result.cards).toBe(10);
  expect(result.cues.length).toBeGreaterThan(5);             // A slow machine may skip some beats to catch up.
  expect(result.cues.length).toBeLessThanOrEqual(10);
  expect(new Set(result.cues).size).toBeGreaterThan(2);
  expect(result.most).toBeLessThanOrEqual(18);
});

test('踩岸、过河、泥潭、暗谋揭晓和巨子各有各的声音', async ({ page }) => {
  await newGame(page);
  const heard = await page.evaluate(async () => {
    const q = __qi, f = fixture, log = [];
    for (const name in f.sfx) { const play = f.sfx[name]; f.sfx[name] = (...a) => { log.push(name); return play(...a); }; }
    const during = async run => { log.length = 0; await run(); return [...log]; };
    const move = (fr, fc, r, c) => during(() => { q.S.movesLeft = 1; return f.perform({ k:'move', fr, fc, r, c, seed:3 }); });
    f.loadState(q.snap(), { deal:false });                      // Skip the opening deal and its card sounds.
    const away = await move(9, 0, 8, 0), bank = await move(6, 4, 5, 4), cross = await move(5, 4, 4, 4);
    f.plans.b.push(Strategy.place('nzsx', { r:4, c:1 }));
    const mud = await move(7, 1, 3, 1);
    const giant = await during(() => q.SK.tdld.run('r', [{ r:6, c:6 }, { r:5, c:7 }]));
    const step = await move(6, 6, 5, 6);
    return { away, bank, cross, mud, giant, step };
  });
  const count = (list, name) => list.filter(x => x === name).length;
  expect(heard.away).toEqual(['move']);
  for (const list of [heard.bank, heard.cross]) expect([count(list, 'move'), count(list, 'splash')]).toEqual([1, 1]);
  expect(heard.mud).toEqual(expect.arrayContaining(['reveal', 'mud']));
  expect(heard.mud.indexOf('reveal')).toBeLessThan(heard.mud.indexOf('mud'));
  expect(heard.giant).toEqual(expect.arrayContaining(['giant', 'stomp']));
  expect(heard.step).toContain('stomp');
});

test('回合烛最后十秒每秒滴答一声，烛尽时噗地熄灭', async ({ page }) => {
  await newGame(page);
  await page.evaluate(() => {
    window.ticks = [];
    for (const name of ['tock', 'snuff']) {
      const play = fixture.sfx[name];
      fixture.sfx[name] = (...a) => { window.ticks.push(name + document.querySelector('#seconds').textContent); return play(...a); };
    }
    const now = Date.now.bind(Date), left = parseInt(document.querySelector('#seconds').textContent);
    window.skip = s => { Date.now = () => now() + (left - s) * 1000; };
    window.skip(14);
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.ticks)).toEqual([]);
  await page.evaluate(() => window.skip(4));
  await expect(page.locator('#log')).toContainText('烛尽');
  const ticks = await page.evaluate(() => window.ticks);
  expect(ticks.filter(x => x.startsWith('snuff'))).toHaveLength(1);
  const tocks = ticks.filter(x => x.startsWith('tock'));
  expect(new Set(tocks).size).toBe(tocks.length);            // Never twice for the same second.
  expect(tocks.length).toBeGreaterThanOrEqual(2);
  expect(tocks.length).toBeLessThanOrEqual(4);
});
