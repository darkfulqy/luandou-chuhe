const { test, expect } = require('@playwright/test');

test.beforeEach(async ({context}) => {
  await context.route('https://fonts.googleapis.com/**', r => r.abort());
});

async function playOpeningCard(page) {
  return page.evaluate(() => {
    const { S, SK, submit } = window.__qi;
    const card = S.hand.r.find(c => !SK[c.id].secret && SK[c.id].cost <= 2);
    const skill = SK[card.id], target = skill.steps?.[0];
    const picks = !target ? [] : target.kind === 'empty' ? [{r:4,c:4}] : [{r:6,c:4}];
    submit({k:'cast',side:'r',uid:card.uid,picks});
    return { id:card.id, name:skill.name, desc:skill.desc };
  });
}

test('玩家悬停、键盘聚焦、观众中途入场和刷新都能查看已出的牌',async({page,context})=>{
  test.setTimeout(60000);
  const guest = await context.newPage();
  await page.goto('/');
  await page.click('#mNet'); await page.click('#bCreate');
  await page.waitForFunction(()=>window.__qi.net.seat===0);
  const link = await page.inputValue('#roomLink');
  await guest.goto(link); await guest.click('#bJoin');
  await page.waitForFunction(()=>window.__qi.net.started);
  const sk = await playOpeningCard(page);
  await guest.waitForFunction(()=>window.__qi.S.n===1 && !window.__qi.net.waiting);
  const row = guest.locator('#log .logSkill').first();
  await expect(row).toContainText(sk.name);
  await row.hover();
  await expect(guest.locator('#historyPreview p')).toHaveText(sk.desc);
  await expect(guest.locator('#historyPreview')).toBeVisible();
  await guest.mouse.move(2,2);
  await expect(guest.locator('#historyPreview')).toBeHidden();
  await guest.keyboard.press('Tab'); await row.focus();
  await expect(guest.locator('#historyPreview')).toBeVisible();
  await guest.keyboard.press('Escape');
  await expect(guest.locator('#historyPreview')).toBeHidden();

  const viewer = await context.newPage();
  await viewer.goto(link); await viewer.click('#bWatch');
  await viewer.waitForFunction(()=>window.__qi.net.started);
  await expect(viewer.locator('#log .logSkill')).toContainText(sk.name);
  await page.reload();
  await page.waitForFunction(()=>window.__qi.net.started);
  await expect(page.locator('#log .logSkill')).toContainText(sk.name);
});

test.describe('手机历史侧栏',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('长按查看效果，点按也能打开，关闭后继续对战',async({page})=>{
    await page.goto('/'); await page.tap('#mAi');
    await page.waitForFunction(()=>window.__qi.S);
    const sk=await playOpeningCard(page);
    await page.waitForFunction(()=>window.__qi.S.n===1);
    await expect(page.locator('#historyPanel')).toBeHidden();
    await page.tap('#historyOpen');
    const row=page.locator('#historyDrawer .logSkill').first();
    await expect(row).toContainText(sk.name);
    await row.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true,pointerId:2});
    const preview=page.locator('#historyPreview');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText(sk.desc);
    await row.dispatchEvent('pointerup',{pointerType:'touch',isPrimary:true,pointerId:2});
    await page.tap('#historyClose');
    await expect(preview).toBeHidden();
    await expect(page.locator('#historyDrawer')).toBeHidden();
    await page.tap('#historyOpen'); await row.tap();
    await expect(preview).toBeVisible();
    await page.touchscreen.tap(10,150);
    await expect(page.locator('#historyDrawer')).toBeHidden();
    await expect(page.locator('#bEnd')).toBeEnabled();
  });
});
