const { test, expect } = require('@playwright/test');

test('巨子从选斜角到横扫，黑方、观战和重连都只有一枚四格棋子', async ({page,context}) => {
  test.setTimeout(60000);
  await context.route('https://fonts.googleapis.com/**', r=>r.abort());
  const guest=await context.newPage(), viewer=await context.newPage();
  // A reproducible mid-game board, delivered only in the local test server's opening deal.
  await page.route('**/api/send?*',async route=>{
    const body=route.request().postDataJSON();
    if (body.t!=='start') return route.continue();
    const s=body.state;
    s.mana.r=s.maxMana.r=5;
    s.hand.r[0].id='tdld';
    s.pieces=[['r','K',9,4],['b','K',0,4],['r','P',6,4],['b','R',5,5],['b','P',4,4],['b','H',4,5]];
    await route.continue({postData:JSON.stringify(body)});
  });
  await page.goto('/');
  await page.click('#mNet'); await page.click('#bCreate');
  await page.waitForFunction(()=>window.__qi.net.seat===0);
  const link=await page.inputValue('#roomLink');
  await guest.goto(link);await guest.click('#bJoin');
  await page.waitForFunction(()=>window.__qi.net.started);
  await viewer.goto(link);await viewer.click('#bWatch');
  await viewer.waitForFunction(()=>window.__qi.net.started);
  const clickCell=async (r,c)=>{
    const [x,y]=await page.evaluate(([i,j])=>window.__qi.cellPage(i,j),[r,c]);
    await page.mouse.click(x,y);
  };
  const card=page.locator('#cards .cardEl').first();
  await card.hover();
  const [x,y]=await page.evaluate(()=>window.__qi.cellPage(6,4));
  await page.mouse.down(); await page.mouse.move(x,y,{steps:8}); await page.mouse.up();
  await page.waitForFunction(()=>window.__qi.S.targeting?.picks.length===1);
  await clickCell(5,5);
  for (const p of [page,guest,viewer]) {
    await p.waitForFunction(()=>window.__qi.S.n===1 && !window.__qi.net.waiting);
    expect(await p.evaluate(()=>[__qi.S.mana.r,__qi.B.flat().filter(x=>x?.size===1).length,__qi.snap().pieces.length]))
      .toEqual([0,4,5]);
  }
  await guest.reload(); await guest.waitForFunction(()=>window.__qi.net.started);
  await clickCell(5,5);
  await clickCell(4,4);
  for(const p of [page,guest,viewer]) {
    await p.waitForFunction(()=>window.__qi.S.n>=2);
    expect(await p.evaluate(()=>[__qi.B[4][4]?.size,__qi.B[4][4]===__qi.B[5][5],__qi.snap().pieces.length]))
      .toEqual([1,true,3]);
  }
});
