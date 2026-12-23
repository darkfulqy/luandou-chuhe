const { test, expect } = require('@playwright/test');

test.use({
  viewport:{width:375,height:812}, isMobile:true, hasTouch:true,
  launchOptions:{args:['--disable-webgl']}, reducedMotion:'no-preference',
});

test.beforeEach(async ({page}) => {
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('**/index.html', async route => {
    const response=await route.fetch();
    const body=(await response.text()).replace('window.__qi = {', `
      window.combo={
        perform, loadState, initialSnapshot,
        get pending(){ return [tweens.length,pendingSleeps.size,instantSkill,!!dance]; }
      };
      window.__qi = {`);
    await route.fulfill({response,body});
  });
  await page.goto('/index.html');
  await page.click('#mAi');
  await page.evaluate(() => {
    const s=combo.initialSnapshot(715521,{r:{name:'你'},b:{name:'电脑'}});
    const i=s.deck.r.indexOf('qmlw');
    if(i>=0) [s.hand.r[0].id,s.deck.r[i]]=['qmlw',s.hand.r[0].id];
    s.mana.r=s.maxMana.r=10;
    combo.loadState(s,{deal:false});
    combo.cast=()=>combo.perform({k:'cast',side:'r',uid:s.hand.r.find(c=>c.id==='qmlw').uid,seed:245});
  });
});

test('手机完整播放十连招，显示进度和历史并及时释放操作', async ({page}) => {
  await page.evaluate(() => {
    combo.done=combo.cast();
  });
  await expect(page.locator('#danceStep')).toContainText('/ 10');
  await expect(page.locator('#danceSkip')).toBeInViewport();
  await expect(page.locator('#danceBar')).toBeHidden({timeout:8000});
  await page.evaluate(()=>combo.done);
  await expect(page.locator('#log .logSkill').filter({hasText:'乱舞第'})).toHaveCount(10);
  expect(await page.evaluate(()=>[__qi.S.busy,...combo.pending])).toEqual([false,0,0,false,false]);
  await expect(page.locator('#bEnd')).toBeEnabled();
});

test('某张牌一直不返回时撤销整次连招，保留原棋局并可继续行动', async ({page}) => {
  const before=await page.evaluate(()=>__qi.snap());
  const result=await page.evaluate(async () => {
    __qi.SK.tsyd.run=()=>new Promise(()=>{});
    return combo.cast().then(()=>null,err=>err.message);
  });
  expect(result).toContain('连招结算超时 tsyd');
  expect(await page.evaluate(()=>__qi.snap())).toEqual(before);
  expect(await page.evaluate(()=>[__qi.S.busy,...combo.pending])).toEqual([false,0,0,false,false]);
  await expect(page.locator('#danceBar')).toBeHidden();
  await expect(page.locator('#bEnd')).toBeEnabled();
  await expect(page.locator('#log .logSkill').filter({hasText:'乱舞第'})).toHaveCount(0);
});
