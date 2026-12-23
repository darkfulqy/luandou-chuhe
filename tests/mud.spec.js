const { test, expect } = require('@playwright/test');
const Strategy = require('../rules');

// The flat board shows the same marks and is much lighter on a CI runner.
test.use({ launchOptions:{ args:['--disable-webgl'] } });

const move = (fr,fc,r,c) => ({ k:'move',fr,fc,r,c });
// Red moves, black owns the mud. Its centre is (4,4) unless a case says otherwise.
function hit(pieces, a, { spot={r:4,c:4}, others=[], terrain=[], cols=9 }={}) {
  const plans = { r:[], b:[Strategy.place('nzsx',spot), ...others] };
  return Strategy.reaction({ turn:'r', cols, terrain, pieces }, plans, a);
}

test('泥潭竖排三格，把途经的长路截在第一格泥里，刚好走到泥里只显形不拦路', () => {
  expect(Strategy.mudCells({ r:4,c:4 }, 9)).toEqual([[4,4],[3,4],[5,4]]);
  expect(Strategy.mudCells({ r:0,c:8 }, 9)).toEqual([[0,8],[1,8]]);
  const rook = ['r','R',9,4];
  expect(hit([rook], move(9,4,0,4))).toEqual({ id:'nzsx', stop:[5,4] });
  // Crossing the file sideways sinks too. The neighbouring files are dry.
  expect(hit([['r','R',4,8]], move(4,8,4,0)).stop).toEqual([4,4]);
  expect(hit([['r','R',9,3]], move(9,3,0,3))).toBeNull();
  // Ending the move in mud, with or without a capture, keeps the destination.
  expect(hit([rook], move(9,4,5,4))).toEqual({ id:'nzsx', stop:[5,4] });
  expect(hit([rook,['b','P',5,4]], move(9,4,5,4))).toEqual({ id:'nzsx', stop:[5,4] });
  // Stuck pieces wade out square by square, and may always leave.
  expect(hit([['r','R',5,4]], move(5,4,0,4)).stop).toEqual([4,4]);
  expect(hit([['r','R',5,4]], move(5,4,5,8))).toBeNull();
  // Horses sink at the leg, elephants at the eye.
  expect(hit([['r','H',6,4]], move(6,4,4,5)).stop).toEqual([5,4]);
  expect(hit([['r','E',9,2]], move(9,2,7,4), { spot:{r:8,c:3} }).stop).toEqual([8,3]);
  expect(hit([['r','P',6,4]], move(6,4,5,4)).stop).toEqual([5,4]);
  const giant = ['r','R',7,4,0,0,0,'',0,0,1,3,-1,1];
  expect(hit([giant], move(7,4,6,4))).toEqual({ id:'nzsx', stop:[6,4] });
  // Only the other side's pieces sink.
  const s = { turn:'b', cols:9, terrain:[], pieces:[['b','R',0,4]] };
  expect(Strategy.reaction(s, { r:[], b:[Strategy.place('nzsx',{r:4,c:4})] }, move(0,4,9,4))).toBeNull();
});

test('泥格上有子可以垫脚，被山压住不生效，和守株待兔重叠时先碰到谁算谁', () => {
  const cannon = ['r','C',9,4], screen = ['r','P',5,4], target = ['b','R',0,4];
  // The occupied square is skipped. The next open muddy square still catches the cannon.
  expect(hit([cannon,screen,target], move(9,4,0,4)).stop).toEqual([4,4]);
  const filled = [5,4,3].map(r => ['b','P',r,4]);
  expect(hit([cannon,...filled,target], move(9,4,0,4))).toBeNull();
  // A nimble piece may jump a leg that a mountain covers.
  const rock = [{ kind:'rock',r:5,c:4,life:2 }];
  expect(hit([['r','L',6,4]], move(6,4,4,5), { terrain:rock })).toBeNull();

  const far = Strategy.place('szdt',{r:2,c:4}), near = Strategy.place('szdt',{r:7,c:4});
  expect(hit([['r','R',9,4]], move(9,4,0,4), { others:[far] })).toEqual({ id:'nzsx', stop:[5,4] });
  expect(hit([['r','R',9,4]], move(9,4,0,4), { others:[near] })).toMatchObject({ id:'szdt', stop:[7,4] });
  const same = Strategy.place('szdt',{r:5,c:4});
  expect(hit([['r','R',9,4]], move(9,4,0,4), { others:[same] }).id).toBe('szdt');
  // Stopping short of a capture leaves 金蝉脱壳 unspent.
  expect(hit([['r','R',9,4],target], move(9,4,0,4), { others:[{id:'jctq'}] }).id).toBe('nzsx');
  // Merely ending in mud never takes the place of a plan that does something.
  expect(hit([['r','R',9,4],screen.with(0,'b')], move(9,4,5,4), { others:[{id:'jctq'}] }).id).toBe('jctq');
  expect(hit([['r','C',9,4]], move(9,4,5,4), { others:[{id:'ccjj'}] }).id).toBe('ccjj');
  expect(hit([['r','P',5,4]], move(5,4,4,4), { others:[{id:'yydl'}] }).id).toBe('yydl');
});

test('泥潭触发后还在，四次换手才干，棋盘变宽窄时跟着格子走', () => {
  const plans = { r:[], b:[Strategy.place('nzsx',{r:4,c:0}), { id:'jctq' }] };
  Strategy.change(plans, 'r', { id:'nzsx', stop:[4,0] });
  Strategy.change(plans, 'r', { id:'jctq' });
  expect(plans.b).toEqual([{ id:'nzsx',r:4,c:0,life:4 }]);
  // A receding edge pushes the whole pit onto the new border file.
  Strategy.resize(plans, 9, 7);
  expect(plans.b[0].c).toBe(0);
  Strategy.resize(plans, 7, 11);
  expect(plans.b[0].c).toBe(2);
  expect(Strategy.mudCells(plans.b[0],11)).toHaveLength(3);
  for (const life of [3,2,1]) {
    Strategy.pass(plans);
    expect(plans.b[0].life).toBe(life);
  }
  Strategy.pass(plans);
  expect(plans.b).toEqual([]);
  // 对牛弹琴 also cancels mud as it is laid.
  Strategy.change(plans, 'b', { id:'dntq' }, Strategy.place('nzsx',{r:4,c:4}));
  expect(plans.b).toEqual([]);
});

test.describe('实际走棋', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('https://fonts.googleapis.com/**', r => r.abort());
    await page.route('**/index.html', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace('window.__qi = {',
        'window.fixture={perform,loadState,initialSnapshot,get plans(){return plans}}; window.__qi = {');
      await route.fulfill({ response, body });
    });
    await page.goto('/index.html');
    await page.click('#mAi');
    await page.waitForFunction(() => window.__qi?.S);
  });

  test('车半路陷泥停下但不被禁锢，下回合还能走，目标和炮架都没事', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const q = window.__qi, f = window.fixture;
      f.plans.b.push(Strategy.place('nzsx',{r:4,c:1}));
      const before = q.snap().pieces.length;
      await f.perform({ k:'move',fr:7,fc:1,r:0,c:1,seed:11 });
      const cannon = q.B[5][1], stopped = [cannon?.type, cannon?.frozen, cannon?.tired, q.S.movesLeft];
      const alive = [q.B[0][1].type, q.B[2][1].type, q.snap().pieces.length === before];
      const log = document.querySelector('#log').textContent;
      await f.perform({ k:'end',seed:7 });
      await f.perform({ k:'end',seed:7 });
      const free = q.movesOf(cannon).length > 0, life = f.plans.b[0].life;
      await f.perform({ k:'move',fr:5,fc:1,r:5,c:0,seed:3 });
      return { stopped, alive, free, life, left:q.B[5][0] === cannon, seen:log.includes('陷进泥潭') && log.includes('泥足深陷') };
    });
    expect(result).toEqual({ stopped:['C',0,false,0], alive:['H','C',true], free:true, life:2, left:true, seen:true });
  });

  test('中计时泥浪盖住棋子四周，泥坑留到下一步棋', async ({ page }) => {
    await page.evaluate(() => {
      const q = window.__qi, f = window.fixture;
      f.plans.b.push(Strategy.place('nzsx',{r:4,c:1}));
      const board = document.querySelector('#cv'), fx = document.querySelector('#fx');
      // Read a square patch around the third-file crossing on either canvas.
      window.patch = canvas => {
        const [px,py] = q.cellPage(5,1), b = canvas.getBoundingClientRect(), k = canvas.width/b.width, d = Math.round(40*k);
        return Array.from(canvas.getContext('2d').getImageData(Math.round((px-b.left)*k)-d, Math.round((py-b.top)*k)-d, d*2, d*2).data);
      };
      window.before = patch(board);
      window.covered = 0;
      const watch = setInterval(() => {
        const data = patch(fx); let n = 0;
        for (let i=3;i<data.length;i+=4) if (data[i] > 120) n++;
        window.covered = Math.max(window.covered, n/(data.length/4));
      }, 40);
      window.done = f.perform({ k:'move',fr:7,fc:1,r:0,c:1,seed:11 }).then(() => clearInterval(watch));
    });
    await page.evaluate(() => window.done);
    expect(await page.evaluate(() => window.covered)).toBeGreaterThan(.3);
    await expect(page.locator('#log')).toContainText('炮陷进泥潭，停在半路');
    expect(await page.evaluate(() => __qi.S.last)).toEqual({ from:[7,1], to:[5,1], mud:true });
    // The pit is still there after the splash has gone, darker than the bare ground.
    await page.waitForTimeout(1500);
    // Only look at the band around the piece, so that the piece itself doesn't count.
    const changed = await page.evaluate(() => {
      const now = patch(document.querySelector('#cv')), side = Math.sqrt(now.length/4), mid = side/2;
      let band = 0, diff = 0;
      for (let y=0;y<side;y++) for (let x=0;x<side;x++) {
        const reach = Math.hypot(x-mid,y-mid)/mid*40, i = (y*side+x)*4;
        if (reach < 29 || reach > 38) continue;
        band++; if (Math.abs(now[i]-before[i]) > 40) diff++;
      }
      return diff/band;
    });
    expect(changed).toBeGreaterThan(.6);
    await page.evaluate(async () => {
      await window.fixture.perform({ k:'end',seed:7 });
      await window.fixture.perform({ k:'move',fr:3,fc:8,r:4,c:8,seed:2 });
    });
    expect(await page.evaluate(() => __qi.S.last.mud)).toBeUndefined();
  });

  test('自己埋的泥潭看得见，也不会把自己的子陷住', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const q = window.__qi, f = window.fixture;
      q.S.hand.r = [{ uid:'rT', id:'nzsx' }]; q.S.mana.r = 5;
      await f.perform({ k:'cast',side:'r',uid:'rT',picks:[{r:4,c:1}],seed:5 });
      const terrain = q.S.terrain.length, plan = { ...f.plans.r[0] };
      await f.perform({ k:'move',fr:7,fc:1,r:3,c:1,seed:9 });
      return { plan, terrain, mana:q.S.mana.r, passed:q.B[3][1]?.type };
    });
    expect(result).toEqual({ plan:{ id:'nzsx',r:4,c:1,life:4 }, terrain:0, mana:3, passed:'C' });
    await expect(page.locator('#minePlans')).toContainText('泥足深陷4');
  });
});

test('联机时双方和观众都看得到泥坑，换手后还在，走下一步棋才消失', async ({ page:host, context }) => {
  test.setTimeout(60000);
  await context.route('https://fonts.googleapis.com/**', r => r.abort());
  // Four of these five are dealt, so mud is always in the opening hand. The
  // next draw is often a hidden card, whose face reaches its owner by a reload.
  await context.addInitScript(() => localStorage.setItem('luandou.deck-workshop.v1', JSON.stringify({
    decks:[{ id:'t', name:'泥', cards:['nzsx','nzsx','szdt','jctq','yydl'] }], active:'t',
  })));
  const guest = await context.newPage(), viewer = await context.newPage(), all = [host,guest,viewer];
  await host.goto('/'); await host.click('#mNet'); await host.click('#bCreate');
  await host.waitForFunction(() => __qi.net.seat === 0);
  const link = await host.inputValue('#roomLink');
  await guest.goto(link); await guest.click('#bJoin');
  await host.waitForFunction(() => __qi.net.started);
  await viewer.goto(link); await viewer.click('#bWatch');
  await viewer.waitForFunction(() => __qi.net.started);
  const settled = n => Promise.all(all.map(p => p.waitForFunction(n =>
    __qi.S.n === n && !__qi.S.busy && (__qi.net.watch || !__qi.net.waiting), n)));
  const pits = () => Promise.all(all.map(p => p.evaluate(() => __qi.S.last?.mud ? __qi.S.last.to : null)));
  await host.evaluate(() => __qi.submit({ k:'cast', side:'r',
    uid:__qi.S.hand.r.find(c => c.id === 'nzsx').uid, picks:[{r:4,c:1}] }));
  await settled(1);
  await host.evaluate(() => __qi.submit({ k:'end' })); await settled(2);
  await guest.evaluate(() => __qi.submit({ k:'move',fr:2,fc:1,r:6,c:1 })); await settled(3);
  expect(await pits()).toEqual([[3,1],[3,1],[3,1]]);
  await guest.evaluate(() => __qi.submit({ k:'end' })); await settled(4);
  expect(await pits()).toEqual([[3,1],[3,1],[3,1]]);
  await host.evaluate(() => __qi.submit({ k:'move',fr:6,fc:4,r:5,c:4 })); await settled(5);
  expect(await pits()).toEqual([null,null,null]);
});
