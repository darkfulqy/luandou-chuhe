/* Local deck workshop. The active deck is always a saved copy, never an unfinished draft. */
window.createDeckBuilder = function createDeckBuilder({ root, skills, art }) {
  const { MAX, valid, limit, isField } = window.DeckRules;
  const byId = new Map(skills.map(sk => [sk.id, sk]));
  const storageKey = 'luandou.deck-workshop.v1';
  const $ = id => document.getElementById(id);
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const stored = load();
  let saved = stored.decks, active = stored.active, editing = active;
  let draft, noticeTimer;
  const drafts = new Map();
  const tiles = new Map();

  function load() {
    try {
      const state = JSON.parse(localStorage.getItem(storageKey));
      const decks = state.decks.filter(d => d && typeof d.id === 'string' && d.id &&
        typeof d.name === 'string' && d.name.trim() && Array.isArray(d.cards))
        // The game now deals the two board-size cards itself. Drop them from
        // older decks and keep the rest, rather than discarding the whole deck.
        .map(d => ({ ...d, cards:d.cards.filter(id => !isField(id)) }))
        .filter(d => d.cards.every(id => byId.has(id)) && valid(d.cards));
      return { decks, active: decks.some(d => d.id === state.active) ? state.active : '' };
    } catch { return { decks: [], active: '' }; }
  }
  function store() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ decks:saved, active }));
      $('deckStorage').hidden = true;
    } catch {
      $('deckStorage').hidden = false;
    }
  }
  function selected() {
    return saved.find(d => d.id === active)?.cards.slice() || null;
  }

  root.innerHTML = `
    <div class="deck-entry-row">
      <label for="deckSelect">出战牌组</label>
      <select id="deckSelect" aria-label="出战牌组"></select>
      <button type="button" id="deckOpen" aria-haspopup="dialog" aria-controls="deckBuilder">
        <svg viewBox="0 0 22 22" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="8" y="3" width="11" height="16" rx="2"/><path d="M6 5 2 6l3 14 4-1M13.5 7.5l2.5 3.5-2.5 3.5L11 11z"/></g></svg>自选牌组
      </button>
    </div>
    <small id="deckStorage" role="status" hidden>浏览器未允许本地存储，牌组仅在本页生效。</small>`;
  const dialog = make('dialog');
  dialog.id = 'deckBuilder';
  dialog.setAttribute('aria-labelledby', 'deckHeading');
  dialog.innerHTML = `
    <header class="db-top">
      <i aria-hidden="true">策</i>
      <h2 id="deckHeading">自选牌组</h2>
      <span>同名牌最多两张，传说牌限一张</span>
      <select id="deckSaved" aria-label="编辑已存牌组"></select>
      <button type="button" id="deckNew">＋ 新建</button>
      <button type="button" id="deckClose" aria-label="关闭组牌界面" title="返回大厅">×</button>
    </header>
    <div class="db-content">
      <section class="db-library" aria-label="卡牌库">
        <div class="db-filters">
          <label class="db-search">
            <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>
            <input id="deckSearch" type="search" aria-label="搜索牌名或效果" placeholder="牌名或效果" autocomplete="off">
          </label>
          <select id="deckType" aria-label="筛选类型"><option value="">全部类型</option></select>
          <select id="deckCost" aria-label="筛选费用"><option value="">全部费用</option></select>
          <small id="deckMatches"></small>
        </div>
        <div id="deckWall" aria-label="点牌加入牌组"></div>
        <div class="db-empty" id="deckNoResults" hidden>没有符合条件的牌<button type="button" id="deckReset">重置筛选</button></div>
      </section>
      <section class="db-side" aria-label="已选牌组">
        <div class="db-name">
          <input id="deckName" aria-label="牌组名" autocomplete="off" placeholder="输入牌组名" maxlength="16">
          <button type="button" id="deckDelete" aria-label="删除这套牌组" title="删除这套牌组"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/></svg></button>
        </div>
        <div class="db-total"><span>已选 <strong id="deckCount">0</strong> / ${MAX}</span><button type="button" id="deckClear">清空</button></div>
        <div class="db-track"><i></i></div>
        <div id="deckPicked" aria-label="已选卡牌，点击移除一张"></div>
        <div class="db-actions">
          <div class="db-help">同名最多 2 张 · 传说限 1 张</div>
          <p>起手至多 4 张，抽完不补，建议带满。放大、缩小棋盘的牌由系统每局各发一张，不占名额。</p>
          <div><button type="button" id="deckFill">补满 ${MAX} 张</button>
          <button type="button" id="deckSave" class="db-gold">保存并使用</button></div>
        </div>
      </section>
    </div>
    <span id="deckNotice" role="status" hidden></span>
    <dialog id="deckDetail" class="db-popup" aria-labelledby="deckDetailTitle">
      <div class="db-detail-head"><div></div><section><h3 id="deckDetailTitle"></h3><span></span></section></div>
      <p id="deckEffect"></p><p id="deckLore"></p>
      <div class="db-popup-actions"><button type="button" id="deckDetailClose">返回</button><button type="button" id="deckDetailAdd" class="db-gold">加入牌组</button></div>
    </dialog>
    <dialog id="deckConfirm" class="db-popup" aria-labelledby="deckDeleteTitle">
      <h3 id="deckDeleteTitle">删除牌组？</h3>
      <p></p>
      <div class="db-popup-actions"><button type="button" id="deckCancelDelete">取消</button><button type="button" id="deckConfirmDelete">确定删除</button></div>
    </dialog>`;
  document.body.append(dialog);
  const wall = $('deckWall'), picked = $('deckPicked'), name = $('deckName');
  const detail = $('deckDetail'), confirm = $('deckConfirm');
  const type = $('deckType'), cost = $('deckCost'), search = $('deckSearch');
  for (const cat of new Set(skills.map(sk => sk.cat))) type.add(new Option(cat,cat));
  for (let n=0; n<7; n++) cost.add(new Option(n + ' 费',String(n)));
  cost.add(new Option('7+ 传说','7+'));

  function options() {
    const use = $('deckSelect'), edit = $('deckSaved');
    use.replaceChildren(new Option('经典牌库 · 73 张',''));
    edit.replaceChildren(new Option('新牌组',''));
    for (const d of saved) {
      use.add(new Option(d.name+' · '+d.cards.length+' 张',d.id));
      edit.add(new Option(d.name,d.id));
    }
    use.value = active;
    edit.value = editing;
  }
  function notify(text) {
    const notice = $('deckNotice');
    clearTimeout(noticeTimer);
    notice.textContent = text; notice.hidden = false;
    noticeTimer = setTimeout(() => { notice.hidden = true; },2000);
  }
  function illustration(sk, width=200) {
    const canvas = make('canvas');
    canvas.width = width; canvas.height = Math.round(width * .69);
    canvas.setAttribute('aria-hidden','true');
    canvas.getContext('2d').drawImage(art(sk.id),0,0,canvas.width,canvas.height);
    return canvas;
  }
  function count(id) { return draft.cards.filter(x=>x===id).length; }
  function reason(sk) {
    if (count(sk.id) >= limit(sk.id)) return limit(sk.id)===1 ? '传说牌只能带一张' : '同名牌最多带两张';
    return draft.cards.length >= MAX ? '牌组已满，请先移除一张' : '';
  }
  function inspect(sk, source) {
    const artBox = detail.querySelector('.db-detail-head > div');
    artBox.replaceChildren(illustration(sk,330));
    detail.style.setProperty('--ink',sk.color);
    $('deckDetailTitle').textContent = sk.name;
    detail.querySelector('section span').textContent = sk.cat+' · '+sk.cost+' 费 · '+(limit(sk.id)===1?'传说 · ':'')+'已选 '+count(sk.id)+'/'+limit(sk.id);
    $('deckEffect').textContent = sk.desc;
    $('deckLore').textContent = sk.lore || '';
    const add = $('deckDetailAdd');
    const blocked = reason(sk);
    add.disabled = !!blocked;
    add.textContent = blocked || '加入牌组';
    add.onclick = () => { detail.close(); addCard(sk, source); };
    detail.showModal();
  }
  function makeTile(sk) {
    const tile = make('article','db-tile');
    tile.style.setProperty('--ink',sk.color);
    const card = make('button','deck-card');
    card.type='button'; card.dataset.id = sk.id;
    const picture = make('span','db-picture');
    picture.append(illustration(sk,260),make('strong','db-fee',sk.cost),make('span','db-kind',sk.cat));
    const title = make('b','',sk.name);
    card.append(picture,title,make('span','db-short',sk.short));
    const status = make('span','db-status');
    card.append(status);
    const info = make('button','db-info','详情');
    info.type='button';
    info.setAttribute('aria-label',sk.name+' 详情');
    info.onclick = () => inspect(sk,card);
    card.onclick = () => addCard(sk,card);
    tile.append(card,info); wall.append(tile);
    tiles.set(sk.id,{tile,card,status,sk});
  }
  function filter() {
    const query = search.value.trim().toLowerCase();
    let shown=0;
    for (const {tile,sk} of tiles.values()) {
      tile.hidden = !!((type.value && sk.cat!==type.value) ||
        (cost.value && (cost.value==='7+' ? sk.cost<7 : sk.cost!==Number(cost.value))) ||
        (query && ![sk.name,sk.cat,sk.short,sk.desc].join(' ').toLowerCase().includes(query)));
      if (!tile.hidden) shown++;
    }
    $('deckMatches').textContent = shown+' 种';
    wall.scrollTop=0; wall.hidden=!shown; $('deckNoResults').hidden=!!shown;
  }
  function resetFilters() {
    search.value=type.value=cost.value=''; filter();
  }
  function fly(sk, source, target) {
    if (!source || !target || !source.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start=source.querySelector('canvas').getBoundingClientRect();
    const end=target.getBoundingClientRect();
    const dx=end.left+end.width/2-start.left-start.width/2;
    const dy=end.top+end.height/2-start.top-start.height/2;
    const card=illustration(sk);
    card.className='db-flight';
    Object.assign(card.style,{ left:start.left+'px',top:start.top+'px',width:start.width+'px',height:start.height+'px',borderColor:sk.color });
    dialog.append(card);
    card.animate([
      { transform:'rotate(-5deg) scale(1)' },
      { transform:`translate(${dx*.5}px,${dy*.5-45}px) rotate(8deg) scale(.82)`, offset:.5 },
      { transform:`translate(${dx}px,${dy}px) scale(.34)`, opacity:.35 }
    ],{duration:310,easing:'cubic-bezier(.22,.55,.36,1)'}).finished.then(()=>card.remove(),()=>card.remove());
  }
  function addCard(sk, source) {
    const blocked=reason(sk);
    if (blocked) return notify(blocked);
    draft.cards.push(sk.id);
    const target=render(sk.id);
    picked.scrollTop=0; picked.scrollLeft=0;
    fly(sk,source,target);
  }
  function render(latest) {
    const n=draft.cards.length;
    $('deckCount').textContent=String(n);
    dialog.querySelector('.db-track i').style.width=(100*n/MAX)+'%';
    $('deckSave').disabled=!n;
    $('deckClear').disabled=!n;
    $('deckFill').disabled=n>=MAX;
    $('deckDelete').hidden=!editing;
    for (const {tile,card,status,sk} of tiles.values()) {
      const copies=count(sk.id), max=limit(sk.id);
      tile.classList.toggle('has-card',copies>0);
      tile.classList.toggle('is-legend',max===1);
      status.textContent=(max===1?'传说 ':'') + copies+'/'+max;
      card.setAttribute('aria-label',sk.name+'，'+sk.cost+' 费，已选 '+copies+' / '+max);
      card.setAttribute('aria-disabled',String(!!reason(sk)));
    }
    const oldTop=picked.scrollTop, oldLeft=picked.scrollLeft;
    picked.replaceChildren();
    let target;
    for (const id of new Set(draft.cards.slice().reverse())) {
      const sk=byId.get(id);
      const item=make('button','deck-picked');
      item.type='button'; item.dataset.id=id;
      item.style.setProperty('--ink',sk.color);
      item.setAttribute('aria-label',sk.name+'，已选 '+count(id)+' 张，点按移除一张');
      item.append(illustration(sk,128),make('span','',sk.name),make('b','','×'+count(id)),make('i','','−'));
      item.onclick=()=>{
        const i=draft.cards.lastIndexOf(id);
        draft.cards.splice(i,1); render();
      };
      if (id===latest) target=item;
      picked.append(item);
    }
    if (!n) {
      const empty=make('div','db-blank');
      empty.append(make('b','','点选卡牌加入牌组'),make('span','','点击已选的牌可移除一张'));
      picked.append(empty);
    }
    picked.scrollTop=oldTop; picked.scrollLeft=oldLeft;
    return target;
  }
  function editDeck(id) {
    editing=id;
    const d=saved.find(d=>d.id===id);
    let next=saved.length+1;
    while (saved.some(d=>d.name==='牌组 '+next)) next++;
    if (!drafts.has(id)) drafts.set(id,d?{name:d.name,cards:[...d.cards]}:{name:'牌组 '+next,cards:[]});
    draft=drafts.get(id);
    name.value=draft.name;
    $('deckSaved').value=id;
    $('deckNotice').hidden=true;
    render();
    picked.scrollTop=0; picked.scrollLeft=0;
  }
  function close() {
    if (confirm.open) confirm.close();
    if (detail.open) detail.close();
    if (dialog.open) dialog.close();
  }
  $('deckSelect').onchange=e=>{active=editing=e.target.value; store();};
  $('deckOpen').onclick=()=>{
    if (!tiles.size) for (const sk of skills.slice().sort((a,b)=>a.cost-b.cost)) makeTile(sk);
    editDeck(editing); resetFilters();
    dialog.showModal();
  };
  $('deckClose').onclick=close;
  dialog.onclick=e=>{
    if(e.target!==dialog) return;
    const {left, right, top, bottom}=dialog.getBoundingClientRect();
    if(e.clientX<left || e.clientX>=right || e.clientY<top || e.clientY>=bottom) close();
  };
  $('deckDetailClose').onclick=()=>detail.close();
  $('deckSaved').onchange=e=>{editDeck(e.target.value);resetFilters();};
  $('deckNew').onclick=()=>{
    editDeck('');resetFilters();
    name.focus();name.select();
  };
  name.oninput=()=>{draft.name=name.value;};
  $('deckClear').onclick=()=>{draft.cards=[];render();};
  $('deckFill').onclick=()=>{
    const pool=skills.flatMap(sk=>Array(limit(sk.id)-count(sk.id)).fill(sk.id));
    while (draft.cards.length<MAX && pool.length) {
      const i=Math.floor(Math.random()*pool.length);
      draft.cards.push(pool.splice(i,1)[0]);
    }
    render();picked.scrollTop=0;picked.scrollLeft=0;
    notify('已保留你的选择，补至 '+draft.cards.length+' 张');
  };
  $('deckSave').onclick=()=>{
    if (!valid(draft.cards)) return notify('请选择 1 到 '+MAX+' 张牌');
    const title=name.value.trim();
    if (!title) { name.focus(); return notify('请填写牌组名'); }
    if (saved.some(d=>d.id!==editing && d.name===title)) return notify('已有同名牌组，请换个名字');
    const id=editing || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
    const d={id,name:title,cards:[...draft.cards]};
    if (editing) saved=saved.map(old=>old.id===id?d:old);
    else saved.push(d);
    drafts.delete(editing);
    editing=active=id;
    store();options();close();
  };
  $('deckDelete').onclick=()=>{
    const d=saved.find(d=>d.id===editing);
    if (!d) return;
    confirm.querySelector('p').textContent='删除「'+d.name+'」后无法恢复。'+(active===editing?'本次出战将改用经典牌库。':'');
    confirm.showModal();
  };
  $('deckCancelDelete').onclick=()=>confirm.close();
  $('deckConfirmDelete').onclick=()=>{
    saved=saved.filter(d=>d.id!==editing);
    drafts.delete(editing);
    if(active===editing) active='';
    confirm.close();store();options();editDeck('');
  };
  search.oninput=type.onchange=cost.onchange=filter;
  $('deckReset').onclick=resetFilters;
  options();
  return { selected,close };
};
