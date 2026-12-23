const { test, expect } = require('@playwright/test');

// Only change the opening deal and combo seed. Use the real room, event streams,
// animation controls, per-player hand masking and settlement code.
async function openRoom(host, context) {
  await context.route('https://fonts.googleapis.com/**', route => route.abort());
  await context.addInitScript(() => {
    window.danceEvents = [];
    window.EventSource = class extends EventSource {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', event => {
          const m = JSON.parse(event.data);
          if (m.t === 'act' || m.info?.rollback) window.danceEvents.push({
            t:m.t, n:m.n, actionId:m.actionId ?? m.info?.actionId,
            seed:m.act?.seed, rollback:m.info?.rollback,
          });
        });
      }
    };
  });
  await host.route('**/api/send?*', async route => {
    const m = route.request().postDataJSON();
    if (m.t === 'start') {
      const s = m.state;
      s.mana.r = s.maxMana.r = 10;
      // Move the existing copy into the first slot rather than adding a second.
      const i = s.deck.r.indexOf('qmlw');
      if (i >= 0) [s.hand.r[0].id, s.deck.r[i]] = ['qmlw', s.hand.r[0].id];
      else {
        const j = s.hand.r.findIndex(c => c.id === 'qmlw');
        [s.hand.r[0], s.hand.r[j]] = [s.hand.r[j], s.hand.r[0]];
      }
    } else if (m.t === 'act' && m.act.k === 'cast') m.act.seed = 245;
    else return route.continue();
    await route.continue({postData:JSON.stringify(m)});
  });
  const guest = await context.newPage();
  await host.goto('/');
  await host.click('#mNet');
  await host.click('#bCreate');
  await host.waitForFunction(() => __qi.net.seat === 0);
  await guest.goto(await host.inputValue('#roomLink'));
  await guest.click('#bJoin');
  await Promise.all([host, guest].map(p => p.waitForFunction(() => __qi.net.started)));
  return guest;
}

async function cast(host) {
  const card = host.locator('#cards .cardEl[data-id="qmlw"]');
  await card.hover();
  const [x,y] = await host.evaluate(() => __qi.cellPage(4,4));
  await host.mouse.down();
  await host.mouse.move(x,y,{steps:8});
  await host.mouse.up();
}

async function settled(players, n) {
  await Promise.all(players.map(p => p.waitForFunction(step =>
    __qi.S.n === step && !__qi.S.busy && !__qi.net.waiting && !__qi.net.feedback, n)));
}

function snapshot(page, mask = true) {
  return page.evaluate(mask => {
    const s = structuredClone(__qi.snap());
    if (mask) for (const c of [...s.hand.r,...s.hand.b]) {
      if (Strategy.isPlan(c.id)) c.id = 'mask';
    }
    return s;
  }, mask);
}

test('群魔乱舞单方跳过动画，两端都结算十张牌且能继续换手', async ({page:host,context}) => {
  test.setTimeout(45000);
  const guest = await openRoom(host,context);
  const players = [host,guest];
  const uid = await host.evaluate(() => __qi.S.hand.r.find(c=>c.id==='qmlw').uid);
  await cast(host);
  for (const p of players) await expect(p.locator('#danceBar')).toBeVisible();
  await host.click('#danceSkip');
  await settled(players,1);
  for (const p of players) {
    await expect(p.locator('#danceBar')).toBeHidden();
    await expect(p.locator('#log')).toContainText('群魔乱舞一共放了 10 张牌');
    expect(await p.evaluate(() => danceEvents[0])).toMatchObject({t:'act', seed:245, n:1});
  }
  const played = await snapshot(host);
  // 顺手牵羊 can legally steal the other player's copy of 群魔乱舞.
  expect(played.hand.r.some(c => c.uid === uid)).toBe(false);
  expect(played.pieces.length).toBeLessThan(32);
  expect(await snapshot(guest)).toEqual(played);
  await host.click('#bEnd');
  await settled(players,2);
  await expect(guest.locator('#bEnd')).toBeEnabled();
  expect(await snapshot(guest)).toEqual(await snapshot(host));
});

test('群魔乱舞两端结算异常，服务器回滚卡牌、气珠和棋子后可复用步号', async ({page:host,context}) => {
  test.setTimeout(45000);
  const guest = await openRoom(host,context);
  const players = [host,guest];
  const before = await Promise.all(players.map(p => snapshot(p,false)));
  for (const p of players) {
    await p.evaluate(() => {
      // Seed 245 starts with 泰山压顶. Fail after it has already removed pieces.
      const skill = __qi.SK.tsyd, original = skill.run;
      skill.run = async (...args) => {
        await original.apply(skill,args);
        window.damagedBoard = __qi.snap().pieces.length;
        throw new Error('injected combo failure');
      };
    });
  }
  const failures = [];
  context.on('request', req => {
    if (req.method() !== 'POST' || new URL(req.url()).pathname !== '/api/send') return;
    const m = req.postDataJSON();
    if (m.t === 'failed') failures.push(m.actionId);
  });
  await cast(host);
  for (const p of players) {
    await p.waitForFunction(() => danceEvents.some(e => e.t === 'resume' && e.rollback));
    await expect(p.locator('#log')).toContainText('已恢复到出招前的棋局');
  }
  await settled(players,0);
  const events = await host.evaluate(() => danceEvents);
  expect(events[0]).toMatchObject({t:'act', seed:245, n:1});
  expect(events[1]).toMatchObject({t:'resume', rollback:true, n:0, actionId:events[0].actionId});
  expect(failures).toEqual([events[0].actionId,events[0].actionId]);
  for (const [i,p] of players.entries()) {
    expect(await p.evaluate(() => window.damagedBoard)).toBeLessThan(32);
    await expect(p.locator('#danceBar')).toBeHidden();
    expect(await snapshot(p,false)).toEqual(before[i]);
  }
  await expect(host.locator('#cards .cardEl[data-id="qmlw"]')).toBeVisible();
  for (const r of [6,5]) await host.mouse.click(...await host.evaluate(r => __qi.cellPage(r,4), r));
  await settled(players,1);
  const retry = await host.evaluate(() => danceEvents.at(-1));
  expect(retry).toMatchObject({t:'act', n:1});
  expect(retry.actionId).not.toBe(events[0].actionId);
  expect(await guest.evaluate(() => __qi.B[5][4]?.type)).toBe('P');
  expect(await snapshot(guest)).toEqual(await snapshot(host));
});

test('两桌同时放群魔乱舞，一端报错由同房对手完成结算，不影响另一桌', async ({page,context,browser}) => {
  test.setTimeout(60000);
  const second=await browser.newContext({baseURL:test.info().project.use.baseURL});
  try {
    const other=await second.newPage();
    const [guest,otherGuest]=await Promise.all([openRoom(page,context),openRoom(other,second)]);
    const rooms=[[page,guest],[other,otherGuest]];
    const ids=await Promise.all([page,other].map(p=>p.evaluate(()=>__qi.S.gid)));
    expect(ids[0]).not.toBe(ids[1]);
    await page.evaluate(()=>{
      __qi.SK.tsyd.run=async()=>{throw new Error('injected single-client failure');};
    });
    const failed=page.waitForRequest(req=>req.method()==='POST' &&
      req.url().includes('/api/send?') && req.postDataJSON().t==='failed');
    await Promise.all([cast(page),cast(other)]);
    expect((await failed).postDataJSON().gid).toBe(ids[0]);
    await settled(rooms.flat(),1);
    for (const [i,[host,peer]] of rooms.entries()) {
      const result=await snapshot(host);
      expect(result.gid).toBe(ids[i]);
      expect(result.pieces.length).toBeLessThan(32);
      expect(await snapshot(peer)).toEqual(result);
      await expect(peer.locator('#log')).toContainText('群魔乱舞一共放了 10 张牌');
      await expect(host.locator('#bEnd')).toBeEnabled();
    }
    await Promise.all([page.click('#bEnd'),other.click('#bEnd')]);
    await settled(rooms.flat(),2);
    for(const peer of [guest,otherGuest]) await expect(peer.locator('#bEnd')).toBeEnabled();
  } finally {
    await second.close();
  }
});
