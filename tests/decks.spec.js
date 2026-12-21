const { test, expect } = require('@playwright/test');
const Rules = require('../deck-rules');
const { isPlan } = require('../rules');
const key='luandou.deck-workshop.v1';

test.beforeEach(async ({context})=>{
  await context.route('https://fonts.googleapis.com/**',r=>r.abort());
});

test('49 种可构筑牌与服务端一致，40 张封顶、传说限一、普通限二',async({page})=>{
  await page.goto('/');
  const skills=await page.evaluate(()=>__qi.SKILLS.filter(s=>!s.tok).map(s=>[s.id,s.cost]));
  expect(skills).toHaveLength(49);
  const pool=[];
  for(const [id,cost] of skills) {
    expect(Rules.limit(id)).toBe(cost>=7?1:2);
    pool.push(...Array(Rules.limit(id)).fill(id));
  }
  expect(Rules.valid(pool.slice(0,40))).toBe(true);
  expect(Rules.valid(pool.slice(0,41))).toBe(false);
  for(const invalid of [[],['mask'],['bing'],['nonsense'],['qmlw','qmlw'],['szdt','szdt','szdt']])
    expect(Rules.valid(invalid)).toBe(false);
  expect(Rules.valid(['tdld','tdld','qmlw'])).toBe(true);
});

test('点选、移除、保存多副牌，刷新后沿用选中的牌组，切回经典模式',async({page})=>{
  test.setTimeout(60000);
  await page.goto('/');
  await page.click('#deckOpen');
  const card=id=>page.locator('#deckWall .deck-card[data-id="'+id+'"]');
  const remove=id=>page.locator('#deckPicked .deck-picked[data-id="'+id+'"]');
  await page.fill('#deckName','金蝉连环');
  await page.fill('#deckSearch','金蝉');
  await card('jctq').click(); await card('jctq').click();
  await expect(card('jctq')).toHaveAttribute('aria-disabled','true');
  await expect(page.locator('#deckCount')).toHaveText('2');
  await remove('jctq').click();
  await page.fill('#deckSearch','');
  await page.selectOption('#deckCost','7+');
  await expect(page.locator('#deckWall .deck-card:visible')).toHaveCount(5);
  await card('jtcl').click();
  await expect(card('jtcl')).toHaveAttribute('aria-disabled','true');
  await page.click('#deckSave');
  const saved=await page.inputValue('#deckSelect');
  await page.click('#deckOpen'); await page.click('#deckNew');
  await page.fill('#deckName','第二套');
  await page.click('#deckFill');
  await expect(page.locator('#deckCount')).toHaveText('40');
  await expect(page.locator('#deckFill')).toBeDisabled();
  await page.click('#deckSave');
  const decks=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).decks,key);
  expect(decks).toHaveLength(2);
  expect(Rules.valid(decks[1].cards)).toBe(true);
  await page.selectOption('#deckSelect',saved);
  await page.reload();
  await expect(page.locator('#deckSelect')).toHaveValue(saved);
  await page.click('#mAi');
  await page.waitForFunction(()=>__qi.S?.hand.r.length===2);
  expect(await page.evaluate(()=>__qi.S.hand.r.map(c=>c.id).sort())).toEqual(['jctq','jtcl']);
  expect(await page.evaluate(()=>__qi.S.deck.r.length)).toBe(0);
  await page.click('#home');
  await page.selectOption('#deckSelect','');
  await page.click('#mAi');
  await page.waitForFunction(()=>__qi.S?.deck.r.length===72);
  expect(await page.evaluate(()=>__qi.S.constructed.r)).toBe(0);
});

test('联机双方各用自己的牌组，暗谋按组发放，重连和换色不串牌',async({page:host,browser})=>{
  test.setTimeout(85000);
  const other=await browser.newContext();
  try {
    const guest=await other.newPage();
    await guest.route('https://fonts.googleapis.com/**',r=>r.abort());
    const a=['szdt','szdt','tdld'], b=['qmlw','jctq','dntq','dntq'];
    for (const [page,cards] of [[host,a],[guest,b]]) {
      await page.addInitScript(({key,cards})=>localStorage.setItem(key,JSON.stringify({
        decks:[{id:'test',name:'我的牌',cards}],active:'test'
      })),{key,cards});
    }
    await host.goto('/');
    await host.click('#mNet');await host.click('#bCreate');
    await host.waitForFunction(()=>__qi.net.seat===0);
    await guest.goto(await host.inputValue('#roomLink'));
    await guest.click('#bJoin');
    async function check(page,side,expected) {
      await page.waitForFunction(s=>__qi.net.started && __qi.me===s,side);
      const state=await page.evaluate(()=>window.__qi.snap());
      expect(state.hand[side].map(c=>c.id).sort()).toEqual([...expected].sort());
      expect(state.deck[side]).toEqual([]);
      expect(state.constructed[side]).toBe(expected.length);
      const foe=side==='r'?'b':'r';
      expect(state.hand[foe].some(c=>c.id==='mask')).toBe(true);
      expect(state.hand[foe].some(c=>isPlan(c.id))).toBe(false);
    }
    await check(host,'r',a);await check(guest,'b',b);
    await host.click('#bEnd');
    await guest.waitForFunction(()=>__qi.S.turn==='b' && !__qi.net.waiting && __qi.S.n===1);
    await check(guest,'b',b);
    await guest.reload(); await check(guest,'b',b);
    await host.click('#bNew');await host.click('#bNew');
    await check(host,'b',a);await check(guest,'r',b);
  } finally { await other.close(); }
});



test.describe('手机选牌',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('从详情加入、保存、改名和删除，保持界面在屏幕内',async({page})=>{
    await page.goto('/');
    await page.tap('#deckOpen');
    await expect(page.locator('#deckBuilder')).toBeVisible();
    await page.fill('#deckSearch','天翻地覆');
    await page.locator('.db-info:visible').first().tap();
    await expect(page.locator('#deckDetailTitle')).toContainText('天翻地覆');
    await page.tap('#deckDetailAdd');
    await expect(page.locator('#deckCount')).toHaveText('1');
    await page.fill('#deckName','反转');
    await page.tap('#deckSave');
    await page.reload();
    await expect(page.locator('#deckSelect option:checked')).toContainText('反转');
    await page.tap('#deckOpen');
    const size=await page.locator('#deckBuilder').boundingBox();
    expect(size.x).toBeGreaterThanOrEqual(0);
    expect(size.x+size.width).toBeLessThanOrEqual(391);
    await page.fill('#deckName','翻盘');
    await page.tap('#deckSave');
    await expect(page.locator('#deckSelect option:checked')).toContainText('翻盘');
    await page.tap('#deckOpen'); await page.tap('#deckDelete'); await page.tap('#deckConfirmDelete');
    await page.tap('#deckClose');
    await expect(page.locator('#deckSelect')).toHaveValue('');
    await expect(page.locator('#deckSelect option')).toHaveCount(1);
  });
});
