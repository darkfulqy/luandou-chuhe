const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { EventEmitter } = require('node:events');

// Exercise server.js through its actual HTTP/SSE handlers. Only the transport
// and clock are replaced; no test ports, shorter production timeouts or sleeps.
function match(card='qmlw', timed=false) {
  const file = require.resolve('../server.js'), load = createRequire(file);
  let handle, now = 100000;
  const timers = new Map();
  const sandbox = {
    process:{env:{}}, URL, Buffer, __dirname:require('node:path').dirname(file),
    require: name => name === 'http' ? {
      createServer(fn) { handle=fn; return {listen(){}}; }
    } : load(name),
    Date:{now:()=>now},
    setTimeout(fn, ms) { timers.set(fn, now+ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
    setInterval:()=>({unref(){}}), clearInterval() {},
  };
  vm.runInNewContext(fs.readFileSync(file,'utf8'), sandbox, {filename:file});
  function advance(ms) {
    const until=now+ms;
    for (let i=0; i<100; i++) {
      const next=[...timers].sort((a,b)=>a[1]-b[1])[0];
      if (!next || next[1]>until) { now=until; return; }
      const [fn,at]=next; now=at; timers.delete(fn); fn();
    }
    throw Error('Server timer loop');
  }
  function request(url, body) {
    const req = Object.assign(new EventEmitter(), { url, method:body?'POST':'GET' });
    const res = Object.assign(new EventEmitter(), {
      messages:[],
      writeHead(status) { this.status=status; },
      write(chunk) { if(chunk.startsWith('data: ')) this.messages.push(JSON.parse(chunk.slice(6))); },
      end(payload) {
        if (payload) this.body=JSON.parse(payload);
        this.destroyed=true; this.emit('close');
      },
    });
    handle(req,res);
    if(body){ req.emit('data',Buffer.from(JSON.stringify(body))); req.emit('end'); }
    return res;
  }
  const {room}=request('/api/create'+(timed?'?timed=1':''),{}).body;
  const query=side=>'room='+room+'&pid='+side.repeat(16);
  const post=(side,body)=>request('/api/send?'+query(side),body).status;
  const join=side=>request('/api/events?'+query(side)+(side==='w'?'&watch=1':'&constructed=1'));
  const last=(stream,type)=>stream.messages.filter(m=>m.t===type).at(-1);
  const count=(stream,type)=>stream.messages.filter(m=>m.t===type).length;
  const red=join('r'), black=join('b');
  expect(post('r',{t:'deck',cards:[card]})).toBe(200);
  expect(post('b',{t:'deck',cards:['tdld']})).toBe(200);
  const base={gid:'game',turn:'r',n:0,players:{r:{seat:0},b:{seat:1}},cols:9,terrain:[],
    pieces:[['b','K',0,4],['r','K',9,4]],mana:{r:10,b:10},silence:{r:0,b:0},
    hand:{r:[],b:[]},deck:{r:[],b:[]},drawn:{r:0,b:0}};
  expect(post('r',{t:'start',state:base})).toBe(200);
  const state=last(red,'start').state;
  const viewer=join('w');
  function cast(quickCombo=true) {
    expect(post('r',{t:'act',gid:state.gid,n:1,quickCombo,
      act:{k:'cast',side:'r',uid:'r1',seed:99,picks:[{r:3,c:2}]}})).toBe(200);
    return last(red,'act');
  }
  function fail(side, m) {
    return post(side,{t:'failed',gid:m.gid,n:m.n,actionId:m.actionId});
  }
  function sync(side, m, changes={}) {
    return post(side,{t:'sync',gid:m.gid,n:m.n,actionId:m.actionId,
      state:{ ...state, n:m.n, hand:{r:[],b:state.hand.b}, ...changes }});
  }
  return {red, black, viewer, last, count, advance, post, join, cast, sync, fail, state};
}

test('一端失败仍可由另一端结算，成功、重连与观战消息都不透露暗桩位置', ()=>{
  const {red,black,viewer,cast,last,fail,sync,advance,count,join}=match('szdt');
  const event=cast();
  expect(event.actionId).toBeTruthy();
  expect(last(black,'act')).toEqual(event);
  expect(event.act.mask).toBe(true);
  expect(JSON.stringify(event)).not.toContain('"r":3');
  expect(count(viewer,'act')).toBe(0);
  expect(fail('r',event)).toBe(200);
  expect(fail('r',event)).toBe(200);
  expect(count(red,'resume')).toBe(0);
  black.end();
  // The only player still connected reported failure, so this move rolls back.
  expect(last(red,'resume').info.rollback).toBe(true);
  const returned=join('b');
  const retry=cast();
  expect(fail('b',retry)).toBe(200);
  expect(sync('r',retry)).toBe(200);
  advance(100000);
  expect(count(red,'resume')).toBe(1);
  expect(last(red,'sync').plans.r).toEqual([{id:'szdt',r:3,c:2}]);
  for (const client of [returned,viewer]) {
    expect(last(client,'sync').plans.r).toEqual([{}]);
    expect(last(client,'sync').info.cardId).toBe('mask');
    expect(JSON.stringify(client.messages)).not.toContain('"r":3');
  }
});

test('两端失败恢复最后完整快照，同一步重试拒绝旧包、无标识包及过期失败', ()=>{
  const {red,black,cast,sync,fail,state,last,count}=match();
  const first=cast();
  fail('r',first);
  sync('b',first,{turn:'b'}); // A cast cannot end the turn.
  for(const client of [red,black]) {
    const restored=last(client,'resume');
    expect(restored.state).toEqual(state);
    expect(restored.info).toMatchObject({rollback:true,actionId:first.actionId});
    expect(restored.history).toEqual([]);
  }
  const next=cast();
  expect(next.actionId).not.toBe(first.actionId);
  expect(sync('r',first)).toBe(409);
  expect(sync('b',{...next,actionId:undefined})).toBe(409);
  expect(fail('r',first)).toBe(409);
  fail('b',next);
  expect(count(red,'resume')).toBe(1);
  expect(count(red,'sync')).toBe(0);
  expect(sync('r',next)).toBe(200);
  expect(last(red,'sync').n).toBe(1);
});

test('连放结算超时只回滚一次，重连沿用原标识和剩余结算时间', ()=>{
  for (const card of ['qmlw','dsxp']) {
    const {red,black,cast,last,count,advance,join,sync}=match(card);
    const event=cast();
    black.end(); advance(17000);
    const other=join('b');
    expect(last(other,'act')).toEqual(event);
    advance(2999);
    expect(count(red,'resume')).toBe(0);
    advance(1);
    expect(last(other,'resume').info.rollback).toBe(true);
    const retry=cast();
    expect(sync('b',event)).toBe(409);
    sync('r',retry); advance(130000);
    expect(count(red,'resume')).toBe(1);
    expect(count(red,'sync')).toBe(1);
  }
});

test('旧版连放有 90 秒窗口，首轮仍可提交无标识的合法快照', ()=>{
  const {red,cast,sync,count,advance}=match();
  const event=cast(false);
  advance(89999);
  expect(count(red,'resume')).toBe(0);
  expect(sync('r',{...event,actionId:undefined})).toBe(200);
  advance(1);
  expect(count(red,'sync')).toBe(1);
  expect(count(red,'resume')).toBe(0);
});

test('重开局与离开清除旧结算，单方在线报告失败即可恢复', ()=>{
  const {red,black,cast,post,sync,fail,last,count,advance,state}=match();
  const first=cast();
  expect(post('r',{t:'start',rematch:state.gid,state:{...state,gid:'new'}})).toBe(200);
  advance(30000);
  expect(count(red,'resume')).toBe(0);
  expect(last(red,'start').gid).toBe('new');
  const act={t:'act',gid:'new',n:1,quickCombo:true,act:{k:'end',seed:5}};
  expect(post('r',act)).toBe(200);
  sync('b',first);
  expect(count(red,'sync')).toBe(0);
  black.end();
  fail('r',last(red,'act'));
  expect(last(red,'resume').info.rollback).toBe(true);
  expect(post('r',act)).toBe(200);
  post('r',{t:'leave'});
  advance(30000);
  expect(count(black,'resume')).toBe(0);
});

test('过时连放回滚不补时，强制换手失败不进入零延迟重试循环', ()=>{
  const {red,cast,last,advance,fail,count,sync}=match('qmlw',true);
  advance(39000);
  const first=cast();
  advance(20000);
  expect(last(red,'resume').remaining).toBe(0);
  const pass=last(red,'act');
  expect(pass.expired).toBe(true);
  expect(pass.actionId).not.toBe(first.actionId);
  fail('r',pass);fail('b',pass);
  advance(4999);
  expect(count(red,'act')).toBe(2);
  advance(1);
  const retry=last(red,'act');
  expect(retry.expired).toBe(true);
  expect(retry.actionId).not.toBe(pass.actionId);
  expect(sync('r',retry,{turn:'b'})).toBe(200);
  expect(last(red,'sync').remaining).toBe(40000);
});
