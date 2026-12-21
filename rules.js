// Shared deterministic rules. Only the server (or offline game) holds both players' plans.
(function (root) {
  'use strict';
  const ids = ['szdt', 'dntq', 'jctq', 'ccjj', 'yydl', 'gagh'];
  const blank = () => ({ r: [], b: [] });
  const other = s => s === 'r' ? 'b' : 'r';
  const isPlan = id => ids.includes(id);
  // The anchor is the only square serialized for a giant. Its two signed
  // offsets also allow a footprint to extend upwards or to the left.
  function footprint(q, r = q[2], c = q[3]) {
    if (q[10] !== 1) return [[r,c]];
    const dr = q[12] ?? 1, dc = q[13] ?? 1;
    return [[r,c], [r+dr,c], [r,c+dc], [r+dr,c+dc]];
  }
  function pieceAt(s, r, c) {
    return s.pieces.find(q => footprint(q).some(([row,col]) => row === r && col === c));
  }
  function path(a) {
    const { fr, fc, r, c } = a, dr = r - fr, dc = c - fc;
    const nr = Math.abs(dr), nc = Math.abs(dc), dy = Math.sign(dr), dx = Math.sign(dc);
    const cells = [];
    if (nr === 0 || nc === 0 || nr === nc) {
      for (let i = 1; i < Math.max(nr, nc); i++) cells.push([fr + i * dy, fc + i * dx]);
    } else if (nr + nc === 3) {
      cells.push([fr + (nr === 2 ? dy : 0), fc + (nc === 2 ? dx : 0)]);
    }
    cells.push([r, c]);
    return cells;
  }
  // Resolve only one reaction per action. Don't remove the target of an intercepted capture.
  function reaction(s, plans, a, cost) {
    const side = s.turn, list = plans[other(side)];
    const has = id => list.some(p => p.id === id);
    if (a.k === 'cast') {
      if (has('dntq')) return { id: 'dntq' };
      if (cost >= 4 && has('gagh')) return { id: 'gagh' };
    }
    if (a.k !== 'move') return null;
    const at = (r,c) => pieceAt(s,r,c);
    const piece = at(a.fr, a.fc);
    if (!piece || piece[0] !== side) return null;
    const entered = footprint(piece, a.r, a.c).filter(([r,c]) => at(r,c) !== piece);
    const trap = list.find(p => p.id === 'szdt');
    if (trap && piece[10] === 1) {
      // The leading edge hits the trap before the giant can sweep any targets.
      if (entered.some(([r,c]) => r === trap.r && c === trap.c)) {
        return { id: 'szdt', stop:[a.fr,a.fc], r:trap.r, c:trap.c };
      }
    } else if (trap) {
      let stop = [a.fr, a.fc];
      for (const [r,c] of path(a)) {
        if (!at(r,c)) stop = [r,c];
        if (r === trap.r && c === trap.c) return { id: 'szdt', stop, r, c };
      }
    }
    if (has('jctq') && entered.some(([r,c]) => {
      const target = at(r,c);
      return target && target[0] !== side && target[1] !== 'K';
    })) return { id: 'jctq' };
    if (piece[1] === 'C' && has('ccjj')) return { id: 'ccjj' };
    const crossed = side === 'r' ? a.fr >= 5 && a.r < 5 : a.fr < 5 && a.r >= 5;
    if (crossed && has('yydl')) return { id: 'yydl' };
    return null;
  }
  function change(plans, side, trigger, placed) {
    if (trigger) plans[other(side)] = plans[other(side)].filter(x => x.id !== trigger.id);
    if (placed && trigger?.id !== 'dntq') plans[side].push(placed);
  }
  function resize(plans, before, after) {
    for (const p of [...plans.r,...plans.b]) {
      if (p.id === 'szdt') p.c = Math.min(after - 1, Math.max(0, p.c + (after - before) / 2));
    }
  }
  const api = { ids, isPlan, footprint, pieceAt, path, reaction, blank, change, resize };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Strategy = api;
})(globalThis);
