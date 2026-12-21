const { test, expect } = require('@playwright/test');

test('回传未到时先起步，收到确认后只走一次，迟到的 HTTP 回复不阻塞换手',async ({page,context})=>{
  test.setTimeout(65000);
  await context.route('https://fonts.googleapis.com/**',r=>r.abort());
  const other=await context.newPage();
  const sends=[];
  let releaseAct, releaseSync;
  const actGate=new Promise(r=>releaseAct=r);
  const syncGate=new Promise(r=>releaseSync=r);
  await context.route('**/api/send?*',async route=>{
    const message=route.request().postDataJSON();
    if(message.t==='act') sends.push(message.n);
    if(message.n===1 && message.t==='act') await actGate;
    if(message.n===1 && message.t==='sync'){
      // Deliver the request normally but withhold both HTTP responses.
      // The authoritative SSE snapshot should be sufficient on its own.
      const response=await route.fetch();
      await syncGate;
      await route.fulfill({response});
    }else await route.continue();
  });
  try {
    await page.goto('/');
    await page.click('#mNet');await page.click('#bCreate');
    await page.waitForFunction(()=>__qi.net.seat===0);
    await other.goto(await page.inputValue('#roomLink'));await other.click('#bJoin');
    for(const p of [page,other]) await p.waitForFunction(()=>__qi.net.started);
    const before=await page.evaluate(()=>__qi.B[6][4].y);
    for(const r of [6,5])await page.mouse.click(...await page.evaluate(row=>__qi.cellPage(row,4),r));
    await page.waitForFunction(y=>__qi.B[6][4]?.y<y,before);
    expect(await page.evaluate(()=>[__qi.S.n,__qi.B[5][4],__qi.S.movesLeft])).toEqual([0,null,1]);
    expect(await other.evaluate(()=>__qi.S.n)).toBe(0);
    await expect(page.locator('#bEnd')).toBeDisabled();
    releaseAct();
    await page.waitForFunction(()=>__qi.S.n>=1 && !__qi.net.waiting);
    if (await page.isEnabled('#bEnd')) await page.click('#bEnd');
    await other.waitForFunction(()=>__qi.S.n===2&&__qi.S.turn==='b'&&!__qi.net.waiting);
    expect(sends).toEqual([1,2]);
    expect(await other.evaluate(()=>__qi.snap().pieces)).toEqual(await page.evaluate(()=>__qi.snap().pieces));
  } finally {releaseAct();releaseSync();}
});

test('3D 选子使用独立高亮层，静止棋盘不重复上传整张纹理',async({page})=>{
  await page.route('https://fonts.googleapis.com/**', r=>r.abort());
  await page.goto('/');
  await page.click('#mAi');
  await page.waitForFunction(()=>__qi.S && (document.querySelector('#model').width>300||document.querySelector('#model').hidden));
  test.skip(await page.locator('#model').isHidden(), '当前浏览器只支持平面模式');
  await page.evaluate(()=>{
    const gl=document.querySelector('#model').getContext('webgl2');
    window.largeUploads=0;
    for(const name of ['texImage2D','texSubImage2D']){
      const fn=gl[name];
      gl[name]=function(...args) {
        if (args.at(-1)?.width>500) ++window.largeUploads;
        return fn.apply(this,args);
      };
    }
  });
  await page.mouse.click(...await page.evaluate(()=>__qi.cellPage(6,4)));
  await page.waitForFunction(()=>__qi.S.sel?.type==='P');
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  expect(await page.evaluate(()=>window.largeUploads)).toBe(0);
});

test('被拒的走棋预览会撤回，重新连上原局后仍能继续走',async ({page,context})=>{
  test.setTimeout(65000);
  const guest=await context.newPage();
  await context.route('https://fonts.googleapis.com/**', r=>r.abort());
  let gate, requests=0;
  const release=new Promise(r=>gate=r);
  await page.route('**/api/send?*',async route=>{
    if(route.request().postDataJSON().t!=='act' || requests++>0) return route.continue();
    await release;
    await route.fulfill({status:409,json:{err:'stale'}});
  });
  await page.goto('/');await page.click('#mNet');await page.click('#bCreate');
  await page.waitForFunction(()=>__qi.net.seat===0);
  await guest.goto(await page.inputValue('#roomLink'));await guest.click('#bJoin');
  for(const p of [page,guest]) await p.waitForFunction(()=>__qi.net.started);
  const move=()=>page.evaluate(()=>__qi.submit({k:'move',fr:6,fc:4,r:5,c:4}));
  const original=await page.evaluate(()=>[__qi.S.gid,__qi.B[6][4].y]);
  try {
    await move();
    await page.waitForFunction(y=>__qi.B[6][4]?.y<y,original[1]);
  } finally {gate();}
  await page.waitForFunction(()=>!__qi.net.waiting && __qi.net.conn);
  expect(await page.evaluate(()=>[__qi.S.gid,__qi.B[6][4].y,__qi.S.n,__qi.B[5][4]])).toEqual([...original,0,null]);
  expect(requests).toBe(1);
  await move();
  await guest.waitForFunction(()=>__qi.S.n===1 && !__qi.net.waiting);
  expect(await guest.evaluate(()=>__qi.B[5][4].type)).toBe('P');
  expect(requests).toBe(2);
});
