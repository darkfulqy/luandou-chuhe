// Shared deterministic rules. Only the server (or offline game) holds both players' plans.
(function (root) {
  'use strict';
  const ids = ['szdt', 'nzsx', 'dntq', 'jctq', 'ccjj', 'yydl', 'gagh'];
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
  // Buried mud covers three squares of one file: its centre and the ones above and below.
  function mudCells({ r, c }, cols) {
    return [[r,c],[r-1,c],[r+1,c]].filter(([i,j]) => i >= 0 && i < 10 && j >= 0 && j < cols);
  }
  // The owner's record of a new plan. Only ambushes and mud have a position.
  function place(id, spot) {
    if (id === 'szdt') return { id, r:spot?.r, c:spot?.c };
    if (id === 'nzsx') return { id, r:spot?.r, c:spot?.c, life:4 };
    return { id };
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
    const find = id => list.find(p => p.id === id), has = id => !!find(id);
    if (a.k === 'cast') {
      if (has('dntq')) return { id: 'dntq' };
      if (cost >= 4 && has('gagh')) return { id: 'gagh' };
    }
    if (a.k !== 'move') return null;
    const at = (r,c) => pieceAt(s,r,c);
    const piece = at(a.fr, a.fc);
    if (!piece || piece[0] !== side) return null;
    const entered = footprint(piece, a.r, a.c).filter(([r,c]) => at(r,c) !== piece);
    const trap = find('szdt'), mud = find('nzsx');
    const wet = mud ? mudCells(mud, s.cols) : [], muddy = ([r,c]) => wet.some(([i,j]) => i === r && j === c);
    if (piece[10] === 1) {
      // The leading edge hits the trap before the giant can sweep any targets.
      // A giant moves one square at a time, so mud has no journey to cut short.
      if (trap && entered.some(([r,c]) => r === trap.r && c === trap.c)) {
        return { id: 'szdt', stop:[a.fr,a.fc], r:trap.r, c:trap.c };
      }
    } else if (trap || mud) {
      // Walk the route once: whichever hidden square comes first takes effect.
      const rock = (r,c) => s.terrain?.some(t => t.kind === 'rock' && t.r === r && t.c === c);
      let stop = [a.fr, a.fc];
      for (const [r,c] of path(a)) {
        const open = !at(r,c) && !rock(r,c);
        if (open) stop = [r,c];
        if (trap && r === trap.r && c === trap.c) return { id: 'szdt', stop, r, c };
        // Mud cuts the move short at the first open muddy square. A piece
        // already standing there is a stepping stone.
        if (open && (r !== a.r || c !== a.c) && muddy([r,c])) return { id: 'nzsx', stop };
      }
    }
    if (has('jctq') && entered.some(([r,c]) => {
      const target = at(r,c);
      return target && target[0] !== side && target[1] !== 'K';
    })) return { id: 'jctq' };
    if (piece[1] === 'C' && has('ccjj')) return { id: 'ccjj' };
    const crossed = side === 'r' ? a.fr >= 5 && a.r < 5 : a.fr < 5 && a.r >= 5;
    if (crossed && has('yydl')) return { id: 'yydl' };
    // A move that ends in mud loses nothing, but both players see the piece sink.
    // Checked last so that it never hides a plan with an effect of its own.
    if (entered.some(muddy)) return { id: 'nzsx', stop:[a.r,a.c] };
    return null;
  }
  function change(plans, side, trigger, placed) {
    // Mud keeps working until it dries up. Every other plan is spent once it fires.
    if (trigger && trigger.id !== 'nzsx') plans[other(side)] = plans[other(side)].filter(x => x.id !== trigger.id);
    if (placed && trigger?.id !== 'dntq') plans[side].push(placed);
  }
  // Buried mud lasts four hand-overs, the same as visible terrain.
  function pass(plans) {
    for (const side of ['r','b']) plans[side] = plans[side].filter(p => p.id !== 'nzsx' || --p.life > 0);
  }
  function resize(plans, before, after) {
    const shift = (after - before) / 2;
    for (const p of [...plans.r,...plans.b]) {
      if (p.id === 'szdt' || p.id === 'nzsx') p.c = Math.min(after - 1, Math.max(0, p.c + shift));
    }
  }
  const api = { ids, isPlan, footprint, pieceAt, path, mudCells, place, reaction, blank, change, pass, resize };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Strategy = api;
})(globalThis);
