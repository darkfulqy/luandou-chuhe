// Shared by the browser and the server. Only collectible cards can enter a deck.
(function(root) {
  'use strict';
  const MAX = 40;
  const ordinary = new Set((
    'szdt nzsx dntq jctq ccjj yydl gagh csjl kmfc tdld xqll ' +
    'wjqf hsly tsyd ltwj hsqj srpz zlwm psdh dhls dgxx hdwl fdcx blcx smcg ygzq hldj ' +
    'adcc ldtj yfdg btxd hpjs mheg gzyz hbcj yjxr jzey wzsy pzyy ssqy tlhz dsxp'
  ).split(' '));
  const legendary = new Set(['cmjb','tfdf','pfcz','jtcl','qmlw']);
  // Cards that widen or narrow the board. Nobody picks these: each game has
  // exactly one of each, in opposite decks.
  const fields = ['kjtt','sdcc'];
  const isField = id => fields.includes(id);
  function limit(id) {
    return legendary.has(id) ? 1 : ordinary.has(id) ? 2 : 0;
  }
  function valid(cards) {
    if (!Array.isArray(cards) || !cards.length || cards.length > MAX) return false;
    const counts = new Map();
    for (const id of cards) {
      const n = (counts.get(id) || 0) + 1;
      if (n > limit(id)) return false;
      counts.set(id,n);
    }
    return true;
  }
  // Deal only the submitted cards. Never seed a constructed deck with classic opening cards.
  function deal(state,side,ids,randomIndex) {
    if (!valid(ids)) throw new Error('不合法的自选牌组');
    const deck=ids.slice();
    for (let i=deck.length-1;i>0;i--) {
      const j=randomIndex(i+1);
      [deck[i],deck[j]]=[deck[j],deck[i]];
    }
    const hand=[];
    while(hand.length<4 && deck.length) {
      hand.push({uid:side+(hand.length+1),id:deck.pop()});
    }
    state.hand[side]=hand;
    state.drawn[side]=hand.length;
    state.deck[side]=deck;
    state.constructed[side]=ids.length;
  }
  // Call once per game, after both opening hands are dealt, so neither card is in them.
  function dealFields(state,randomIndex) {
    const sides=randomIndex(2) ? ['r','b'] : ['b','r'];
    fields.forEach((id,i)=>{
      const deck=state.deck[sides[i]].filter(card=>!isField(card));
      deck.splice(randomIndex(deck.length+1),0,id);
      state.deck[sides[i]]=deck;
    });
  }
  const api=Object.freeze({MAX, limit, valid, deal, isField, dealFields});
  if (typeof module!=='undefined') module.exports=api;
  else root.DeckRules=api;
})(globalThis);
