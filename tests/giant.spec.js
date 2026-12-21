const { test, expect } = require('@playwright/test');
const Strategy = require('../rules');

// Test-only positions keep both kings on the field while exercising a single interaction.
const kings = [['r','K',9,4], ['b','K',0,3]];
const giant = ['r','C',6,4,0,0,0,'',0,0,1,3,-1,1];
const sweep = {k:'move', fr:6, fc:4, r:5, c:5, seed:19};

async function position(page, pieces, turn='r') {
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('**/index.html', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('window.__qi = {',
      'window.fixture = {perform, loadState, get plans(){return plans}}; window.__qi = {');
    await route.fulfill({response, body});
  });
  await page.goto('/index.html');
  await page.click('#mAi');
  await page.waitForFunction(() => window.fixture && window.__qi?.S);
  await page.evaluate(({pieces,turn}) => {
    const s = window.__qi.snap();
    s.mana[turn] = s.maxMana[turn] = 5;
    window.fixture.loadState({...s,pieces,turn});
  }, {pieces, turn});
}

test('顶天立地覆盖敌我普通子，四格共享同一棋子，存档只写一次', async ({page}) => {
  await position(page, [...kings, ['r','C',6,4], ['r','H',6,5], ['b','P',5,4], ['b','R',5,5]]);
  const state = await page.evaluate(async () => {
    const q = window.__qi, f = window.fixture;
    const squares = () => [q.B[6][4],q.B[6][5],q.B[5][4],q.B[5][5]];
    const victims = squares().slice(1);
    await q.SK.tdld.run('r', [{r:6,c:4},{r:5,c:5}]);
    const save = q.snap();
    const shared = squares().every(p => p === q.B[6][4]);
    const crushed = victims.every(p => !q.B.flat().includes(p));
    f.loadState(save);
    const restored = squares().every(p => p === q.B[6][4]);
    return {cost:q.SK.tdld.cost, pieces:save.pieces.length, shared, crushed, restored,
      cells:Strategy.footprint(q.snap().pieces.find(p => p[1] === 'C'))};
  });
  expect(state).toEqual({cost:5, pieces:3, shared:true, crushed:true, restored:true,
    cells:[[6,4],[5,4],[6,5],[5,5]]});
});

test('巨化推出将帅，挤掉落点普通子，遇边界或另一王时改向', async ({page}) => {
  await position(page, kings);
  const cases = await page.evaluate(async () => {
    const q = window.__qi, f = window.fixture;
    async function push(col, pushed, other, extra=[]) {
      const pieces = [['r','P',6,col], pushed, other, ...extra];
      f.loadState({...q.snap(),pieces});
      await q.SK.tdld.run('r', [{r:6,c:col},{r:5,c:col+1}]);
      const s = q.snap(), moved = s.pieces.find(p => p[1]==='K' && p[0]===pushed[0]);
      const still = s.pieces.find(p => p[1]==='K' && p[0]===other[0]);
      const cells = s.pieces.flatMap(p => Strategy.footprint(p));
      return {
        moved:moved.slice(2,4), still:still.slice(2,4), count:s.pieces.length,
        valid:cells.every(([r,c]) => r>=0 && r<10 && c>=0 && c<s.cols)
          && new Set(cells.map(([r,c]) => r*s.cols+c)).size===cells.length,
      };
    }
    return [
      await push(4,['b','K',6,5],['r','K',9,4],[['b','H',6,6]]),
      await push(7,['r','K',6,8],['b','K',0,4]),
      await push(4,['r','K',5,5],['b','K',4,6]),
    ];
  });
  expect(cases[0]).toEqual({moved:[6,6], still:[9,4], count:3, valid:true});
  expect(cases[1]).toMatchObject({still:[0,4], count:3, valid:true});
  expect(cases[2]).toMatchObject({still:[4,6], count:3, valid:true});
});

test('巨子只能走一步，不能压友军，斜进可横扫三个敌子，缩回后释放其余三格', async ({page}) => {
  await position(page, [...kings, giant, ['r','P',6,3], ['b','H',5,6], ['b','R',4,5], ['b','P',4,6]]);
  const result = await page.evaluate(async a => {
    const q = window.__qi, f = window.fixture;
    const moves = q.movesOf(q.B[6][4]);
    await f.perform(a);
    const p = q.B[5][5];
    const occupied = () => q.B.flat().filter(t => t === p).length;
    const size = occupied(), count = q.snap().pieces.length;
    const save = q.snap();
    const entry = save.pieces.find(t => t[1] === 'C');
    entry[11] = 1;
    f.loadState(save);
    await f.perform({k:'end',seed:23});
    return {moves, size, count, restored:q.B[5][5]?.type,
      free:[[4,5],[4,6],[5,6]].every(([r,c]) => !q.B[r][c])};
  }, sweep);
  expect(result.moves).toContainEqual([5,5]);
  expect(result.moves).not.toContainEqual([6,3]);
  expect(result.moves.every(([r,c]) => Math.max(Math.abs(r-6),Math.abs(c-4)) === 1)).toBe(true);
  expect(result).toMatchObject({size:4, count:4, restored:'C', free:true});
});

test('普通车从外侧吃巨子任意一格，整只巨子都会消失', async ({page}) => {
  await position(page, [...kings, giant], 'b');
  const results = await page.evaluate(async () => {
    const q = window.__qi, f = window.fixture, initial = q.snap(), outcomes = [];
    for (const [r,c] of [[6,4],[6,5],[5,4],[5,5]]) {
      const fc = c===4 ? 0 : 8;
      f.loadState({...initial,pieces:[...initial.pieces,['b','R',r,fc]]});
      await f.perform({k:'move', fr:r,fc,r,c,seed:3});
      outcomes.push(q.B[r][c]?.type === 'R' && !q.B.flat().some(p => p?.type==='C') && q.snap().pieces.length===3);
    }
    return outcomes;
  });
  expect(results).toEqual([true,true,true,true]);
});

test('暗谋只查巨子新增占格，守株先于金蝉与借箭并在原地禁锢', async ({page}) => {
  const s = {turn:'r',pieces:[...kings,giant]};
  const plans = {r:[],b:[{id:'szdt',r:5,c:5},{id:'jctq'},{id:'ccjj'}]};
  expect(Strategy.reaction(s,plans,sweep).id).toBe('ccjj');
  s.pieces.push(['b','P',4,5]);
  expect(Strategy.reaction(s,plans,sweep).id).toBe('jctq');
  plans.b[0] = {id:'szdt',r:4,c:6};
  expect(Strategy.reaction(s,plans,sweep)).toMatchObject({id:'szdt',stop:[6,4]});
  await position(page, s.pieces);
  const result = await page.evaluate(async ({plans,sweep}) => {
    const q=window.__qi, f=window.fixture;
    f.plans.b.push(...plans.b);
    await f.perform(sweep);
    const p=q.B[6][4];
    return {frozen:p.frozen, count:q.B.flat().filter(t=>t===p).length,
      target:q.B[4][5]?.side, left:f.plans.b.map(x=>x.id)};
  }, {plans,sweep});
  expect(result).toEqual({frozen:2, count:4, target:'b', left:['jctq','ccjj']});
});

test('四格巨子只算一个炮架，炮不能越过前半枚再吃后半枚',async({page})=>{
  await position(page,[...kings, giant, ['b','C',9,5],['r','R',2,5]],'b');
  const moves=await page.evaluate(()=>__qi.movesOf(__qi.B[9][5]));
  expect(moves).not.toContainEqual([5,5]);
  expect(moves).toContainEqual([2,5]);
});
