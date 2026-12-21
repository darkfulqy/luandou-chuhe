const { test, expect } = require('@playwright/test');
const Strategy = require('../rules');

test.beforeEach(async ({context}) => {
  await context.route('https://fonts.googleapis.com/**', r=>r.abort());
});

// Only test pages expose the controlled setup needed for particular positions.
async function fixture(page) {
  await page.route('**/index.html',async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace('window.__qi = {', 'window.fixture={perform,loadState,initialSnapshot,refreshUI,get plans(){return plans}}; window.__qi = {');
    await route.fulfill({ response,body });
  });
  await page.goto('/index.html');
  await page.click('#mAi');
  await page.waitForFunction(()=>window.fixture && window.__qi?.S);
}

test('直线、象眼、马腿与落点均算路径，先中埋伏再判吃子',()=>{
  const a={k:'move',fr:7,fc:1,r:0,c:1};
  expect(Strategy.path(a)).toEqual([[6,1],[5,1],[4,1],[3,1],[2,1],[1,1],[0,1]]);
  expect(Strategy.path({fr:1,fc:1,r:2,c:3})).toEqual([[1,2],[2,3]]);
  expect(Strategy.path({fr:7,fc:2,r:5,c:4})).toEqual([[6,3],[5,4]]);
  const s={turn:'r',pieces:[['r','C',7,1],['b','C',2,1],['b','H',0,1]]};
  const plans={b:[{id:'szdt',r:4,c:1},{id:'jctq'},{id:'ccjj'}],r:[]};
  const hit=Strategy.reaction(s,plans,a);
  expect(hit.stop).toEqual([4,1]);
  Strategy.change(plans,'r',hit);
  expect(Strategy.reaction(s,plans,a).id).toBe('jctq');
  expect(Strategy.reaction(s,plans,{...a,r:3}).id).toBe('ccjj');
  plans.b=[{id:'dntq'},{id:'gagh'}];
  const counter=Strategy.reaction(s,plans,{k:'cast'},5);
  expect(counter.id).toBe('dntq');
  Strategy.change(plans,'r',counter,{id:'szdt',r:3,c:4});
  expect(plans.r).toHaveLength(0);
  expect(Strategy.reaction(s,plans,{k:'cast'},4).id).toBe('gagh');
  plans.b=[{id:'yydl'}];
  expect(Strategy.reaction(s,plans,{...a,r:4}).id).toBe('yydl');
});

test('守株待兔在中途禁锢，炮、炮架、目标均存活，禁锢只持续下一回合', async ({page})=>{
  await fixture(page);
  const result=await page.evaluate(async ()=>{
    const q=window.__qi, f=window.fixture;
    f.plans.b.push({id:'szdt',r:4,c:1});
    await f.perform({k:'move',fr:7,fc:1,r:0,c:1,seed:11});
    const cannon=q.B[4][1], counters=[cannon.frozen];
    const count=q.snap().pieces.length;
    for(let i=0;i<3;i++){
      await f.perform({k:'end',seed:7});
      counters.push(cannon.frozen);
    }
    return [cannon.type, q.B[0][1].type,q.B[2][1].type,count,counters,f.plans.b.length];
  });
  expect(result).toEqual(['C','H','C',32,[2,1,1,0],0]);
});

test('7、9、11 路切换不丢子，山地阻断车炮，体型、泥潭与泉眼可结算',async({page})=>{
  await fixture(page);
  const warnings=[];
  page.on('console',m=>{ if(m.text().includes('GL_INVALID')) warnings.push(m.text()); });
  const result=await page.evaluate(async()=>{
    const q=window.__qi, f=window.fixture;
    const dims=[];
    for (const id of ['sdcc','kjtt','kjtt']) {
      await q.SK[id].run('r');
      const s=q.snap(); dims.push([s.cols,s.pieces.length,s.pieces.find(x=>x[1]==='K')[3]]);
      f.loadState(s);
    }
    await q.SK.csjl.run('r',[{r:5,c:2}]);
    const cannonBlocked=!q.movesOf(q.B[7][2]).some(([r,c])=>r<=5&&c===2);
    const pawn=q.B[6][5];
    await q.SK.tdld.run('r',[{r:6,c:5},{r:5,c:6}]);
    const diagonal=q.movesOf(pawn).some(([r,c])=>r===5&&c===6);
    await q.SK.xqll.run('r',[{r:6,c:5}]);
    const horse=q.movesOf(pawn).some(([r,c])=>r===4&&c===6);
    await q.SK.nzsx.run('r',[{r:5,c:5}]);
    const save=q.snap(); f.loadState(save);
    await f.perform({k:'move',fr:6,fc:5,r:5,c:5,seed:4});
    const stuck=q.B[5][5].frozen;
    f.loadState(save);
    await q.SK.kmfc.run('r',[{r:5,c:5}]);
    q.S.mana.r=0;
    await f.perform({k:'move',fr:6,fc:5,r:5,c:5,seed:5});
    const energy=q.S.mana.r,hand=q.S.hand.r.length;
    await f.perform({k:'end',seed:5});
    await f.perform({k:'end',seed:5});
    await f.perform({k:'end',seed:5});
    await f.perform({k:'end',seed:5});
    await f.perform({k:'end',seed:5});
    return {dims,cannonBlocked,diagonal,horse,stuck,energy,hand,terrain:q.S.terrain.length,size:q.B[5][5].size};
  });
  expect(warnings).toEqual([]);
  expect(result).toEqual({dims:[[7,32,3],[9,32,4],[11,32,5]],cannonBlocked:true,diagonal:true,horse:true,stuck:2,energy:2,hand:5,terrain:0,size:0});
});

test('棋盘正对玩家，拖动只调俯角，切换俯视后落点准确',async({page})=>{
  await fixture(page);
  await page.waitForFunction(()=>document.querySelector('#perspective').disabled || document.querySelector('#model').width>300);
  const el=page.locator('#cv');
  const b=await el.boundingBox();
  const edges=()=>page.evaluate(()=>[0,9].map(r=>[0,8].map(c=>__qi.cellPage(r,c))));
  const front=await edges();
  for (const [left,right] of front) expect(left[1]).toBeCloseTo(right[1],5);
  expect(front[0][0][0]).toBeCloseTo(front[1][0][0],5);
  if (await page.isEnabled('#perspective')) {
    await page.mouse.move(b.x+100,b.y+100);await page.mouse.down();
    await page.mouse.move(b.x+210,b.y+100,{steps:4});
    expect(await edges()).toEqual(front);
    await page.mouse.move(b.x+240,b.y+144,{steps:4});await page.mouse.up();
    const tilted=await edges();
    for(const [left,right] of tilted) expect(left[1]).toBeCloseTo(right[1],5);
    expect(tilted[1][0][1]-tilted[0][0][1]).toBeLessThan(front[1][0][1]-front[0][0][1]);
    await page.click('#camReset');
    expect(await edges()).toEqual(front);
  }
  await page.mouse.click(...await page.evaluate(()=>__qi.cellPage(6,6)));
  expect(await page.evaluate(()=>__qi.S.sel?.c)).toBe(6);
  if (await page.isEnabled('#perspective')) await page.click('#perspective');
  await page.mouse.click(...await page.evaluate(()=>__qi.cellPage(5,6)));
  await page.waitForFunction(()=>window.__qi.B[5][6]?.type==='P');
  await page.click('#guide');
  await expect(page.locator('#book article')).toHaveCount(13);
});

test('暗谋对玩家和观众保密，刷新后本人仍能查看',async({page,context})=>{
  // Three independent WebGL contexts each reload the entire board once.
  test.setTimeout(65000);
  const other=await context.newPage(), viewer=await context.newPage();
  const messages=[];
  for(const p of [other,viewer]) {
    await p.addInitScript(()=>{
      window.packets=[];
      const original=window.EventSource;
      window.EventSource=class extends original {
        constructor(...args){super(...args);this.addEventListener('message',e=>window.packets.push(JSON.parse(e.data)));}
      };
    });
  }
  await page.goto('/');await page.click('#mNet');await page.click('#bCreate');
  await page.waitForFunction(()=>__qi.net.seat===0);
  const link=await page.inputValue('#roomLink');
  await other.goto(link);await other.click('#bJoin');
  await page.waitForFunction(()=>__qi.net.started);
  await viewer.goto(link); await viewer.click('#bWatch');
  await viewer.waitForFunction(()=>__qi.net.started);
  const own=await page.evaluate(()=>{
    const card=__qi.S.hand.r.find(c=>Strategy.isPlan(c.id));
    __qi.submit({k:'cast',side:'r',uid:card.uid,picks:card.id==='szdt'?[{r:4,c:2}]:[]});
    return __qi.SK[card.id].name;
  });
  await expect(page.locator('#minePlans')).toContainText(own);
  for(const p of [other, viewer]){
    await p.waitForFunction(()=>__qi.S.n===1);
    messages.push(...await p.evaluate(()=>window.packets));
    await p.reload();
    await p.waitForFunction(()=>__qi.net.started && __qi.S.n===1);
    messages.push(...await p.evaluate(()=>window.packets));
    await expect(p.locator('#log')).not.toContainText(own);
  }
  for(const m of messages) {
    if(m.t==='act') {expect(m.act.picks).toBeUndefined();expect(m.act.mask).toBe(true);}
    if(m.info?.kind==='cast') expect(m.info.cardId).toBe('mask');
    if(m.t==='resume' && m.n===1) {
      expect(m.history).toHaveLength(1);
      expect(m.history[0].cardId).toBe('mask');
      expect(m.history[0]).not.toHaveProperty('picks');
    }
    if(m.state){
      expect(m.plans.r.every(x=>Object.keys(x).length===0)).toBeTruthy();
      expect(m.state.hand.r.every(x=>!x || !Strategy.isPlan(x.id))).toBeTruthy();
      expect(m.state.deck.r.every(x=>!Strategy.isPlan(x))).toBeTruthy();
    }
  }
  await page.reload();
  await expect(page.locator('#minePlans')).toContainText(own);
});
