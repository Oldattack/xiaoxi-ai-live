// 中国象棋规则引擎（纯函数，浏览器与 node 通用）
//
// 棋盘：10 行 × 9 列，row 0 = 黑方底线（顶），row 9 = 红方底线（底）
// 棋子：{ c: 'r'|'b', t: 'K'|'A'|'B'|'N'|'R'|'C'|'P' }
//   K=帅/将  A=仕/士  B=相/象  N=马  R=车  C=炮  P=兵/卒

export const ROWS = 10, COLS = 9;

const K = 'K', A = 'A', B = 'B', N = 'N', R = 'R', C = 'C', P = 'P';

export function piece(c, t) { return { c, t }; }

export function initialBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const back = [R, N, B, A, K, A, B, N, R];
  for (let i = 0; i < 9; i++) {
    b[0][i] = piece('b', back[i]);
    b[9][i] = piece('r', back[i]);
  }
  b[2][1] = piece('b', C); b[2][7] = piece('b', C);
  b[7][1] = piece('r', C); b[7][7] = piece('r', C);
  for (const col of [0, 2, 4, 6, 8]) {
    b[3][col] = piece('b', P);
    b[6][col] = piece('r', P);
  }
  return b;
}

export function cloneBoard(b) { return b.map((row) => row.slice()); }

export function inBoard(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }

export function inPalace(r, c, color) {
  if (c < 3 || c > 5) return false;
  return color === 'r' ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2);
}

export function crossedRiver(r, color) {
  return color === 'r' ? r <= 4 : r >= 5;
}

// 该方棋子在 (r,c) 的伪合法走子（不考虑自己王被将）
export function genPseudoMoves(b, r, c) {
  const p = b[r][c];
  if (!p) return [];
  const out = [];
  const add = (tr, tc) => { if (inBoard(tr, tc)) out.push([tr, tc]); };
  const en = (tr, tc) => inBoard(tr, tc) && b[tr][tc] && b[tr][tc].c !== p.c; // enemy
  const empty = (tr, tc) => inBoard(tr, tc) && !b[tr][tc];

  switch (p.t) {
    case R: {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        let tr = r + dr, tc = c + dc;
        while (inBoard(tr, tc) && !b[tr][tc]) { out.push([tr, tc]); tr += dr; tc += dc; }
        if (en(tr, tc)) out.push([tr, tc]);
      }
      break;
    }
    case C: {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        let tr = r + dr, tc = c + dc;
        while (inBoard(tr, tc) && !b[tr][tc]) { out.push([tr, tc]); tr += dr; tc += dc; }
        // 跳过第一个子（炮架），再找第一个子：是敌子则可吃
        if (inBoard(tr, tc) && b[tr][tc]) { tr += dr; tc += dc; }
        while (inBoard(tr, tc) && !b[tr][tc]) { tr += dr; tc += dc; }
        if (en(tr, tc)) out.push([tr, tc]);
      }
      break;
    }
    case N: {
      const jumps = [
        [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [-1, 2, 0, 1], [1, -2, 0, -1], [1, 2, 0, 1],
      ];
      for (const [dr, dc, lr, lc] of jumps) {
        if (empty(r + lr, c + lc)) {
          const tr = r + dr, tc = c + dc;
          if (inBoard(tr, tc) && (!b[tr][tc] || b[tr][tc].c !== p.c)) out.push([tr, tc]);
        }
      }
      break;
    }
    case B: {
      for (const [dr, dc] of [[-2, -2], [-2, 2], [2, -2], [2, 2]]) {
        const tr = r + dr, tc = c + dc;
        if (!inBoard(tr, tc)) continue;
        if (crossedRiver(tr, p.c)) continue;          // 不能过河
        if (!empty(r + dr / 2, c + dc / 2)) continue; // 塞象眼
        if (!b[tr][tc] || b[tr][tc].c !== p.c) out.push([tr, tc]);
      }
      break;
    }
    case A: {
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const tr = r + dr, tc = c + dc;
        if (!inPalace(tr, tc, p.c)) continue;
        if (!b[tr][tc] || b[tr][tc].c !== p.c) out.push([tr, tc]);
      }
      break;
    }
    case K: {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const tr = r + dr, tc = c + dc;
        if (!inPalace(tr, tc, p.c)) continue;
        if (!b[tr][tc] || b[tr][tc].c !== p.c) out.push([tr, tc]);
      }
      break;
    }
    case P: {
      const fwd = p.c === 'r' ? -1 : 1;
      if (inBoard(r + fwd, c) && (!b[r + fwd][c] || b[r + fwd][c].c !== p.c)) out.push([r + fwd, c]);
      if (crossedRiver(r, p.c)) {
        for (const dc of [-1, 1]) {
          const tr = r, tc = c + dc;
          if (inBoard(tr, tc) && (!b[tr][tc] || b[tr][tc].c !== p.c)) out.push([tr, tc]);
        }
      }
      break;
    }
  }
  return out;
}

export function findKing(b, color) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = b[r][c];
    if (p && p.c === color && p.t === K) return [r, c];
  }
  return null;
}

// 某子是否攻击 (tr,tc)（用于将军判定，不考虑王自身是否被将）
export function attacks(b, r, c, tr, tc) {
  const p = b[r][c];
  if (!p) return false;
  const dr = tr - r, dc = tc - c;
  switch (p.t) {
    case R: {
      if (dr !== 0 && dc !== 0) return false;
      const sdr = Math.sign(dr), sdc = Math.sign(dc);
      let rr = r + sdr, cc = c + sdc;
      while (rr !== tr || cc !== tc) {
        if (b[rr][cc]) return false;
        rr += sdr; cc += sdc;
      }
      return true;
    }
    case C: {
      if (dr !== 0 && dc !== 0) return false;
      const sdr = Math.sign(dr), sdc = Math.sign(dc);
      let rr = r + sdr, cc = c + sdc, count = 0;
      while (rr !== tr || cc !== tc) {
        if (b[rr][cc]) count++;
        rr += sdr; cc += sdc;
      }
      return count === 1; // 中间恰好一个炮架
    }
    case N: {
      return (Math.abs(dr) === 2 && Math.abs(dc) === 1 && !b[r + dr / 2][c]) ||
             (Math.abs(dr) === 1 && Math.abs(dc) === 2 && !b[r][c + dc / 2]);
    }
    case P: {
      const fwd = p.c === 'r' ? -1 : 1;
      if (dr === fwd && dc === 0) return true;
      if (dr === 0 && Math.abs(dc) === 1 && crossedRiver(r, p.c)) return true;
      return false;
    }
    case K: {
      return Math.abs(dr) + Math.abs(dc) === 1;
    }
    case A: {
      return Math.abs(dr) === 1 && Math.abs(dc) === 1;
    }
    case B: {
      if (Math.abs(dr) === 2 && Math.abs(dc) === 2) return !b[r + dr / 2][c + dc / 2];
      return false;
    }
  }
  return false;
}

// color 的王是否被将军（含将帅对脸）
export function isInCheck(b, color) {
  const k = findKing(b, color);
  if (!k) return true; // 王没了，视为被将（用于局面合法性）
  const [kr, kc] = k;
  const enemy = color === 'r' ? 'b' : 'r';
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = b[r][c];
    if (p && p.c === enemy && attacks(b, r, c, kr, kc)) return true;
  }
  // 将帅对脸
  const ek = findKing(b, enemy);
  if (ek && ek[1] === kc) {
    const lo = Math.min(ek[0], kr), hi = Math.max(ek[0], kr);
    let blocked = false;
    for (let rr = lo + 1; rr < hi; rr++) if (b[rr][kc]) { blocked = true; break; }
    if (!blocked) return true;
  }
  return false;
}

export function makeMove(b, r, c, tr, tc) {
  const nb = cloneBoard(b);
  nb[tr][tc] = nb[r][c];
  nb[r][c] = null;
  return nb;
}

// color 的所有合法走子（走完自己王不被将）
export function genLegalMoves(b, color) {
  const moves = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = b[r][c];
    if (!p || p.c !== color) continue;
    for (const [tr, tc] of genPseudoMoves(b, r, c)) {
      const nb = makeMove(b, r, c, tr, tc);
      if (!isInCheck(nb, color)) moves.push({ r, c, tr, tc });
    }
  }
  return moves;
}

export function isCheckmated(b, color) {
  return genLegalMoves(b, color).length === 0;
}

// 走一步后的局面是否合法（用于棋谱解析时验证）
export function tryMove(b, r, c, tr, tc) {
  if (!inBoard(r, c) || !inBoard(tr, tc)) return null;
  const p = b[r][c];
  if (!p) return null;
  if (b[tr][tc] && b[tr][tc].c === p.c) return null;
  if (!genPseudoMoves(b, r, c).some(([x, y]) => x === tr && y === tc)) return null;
  const nb = makeMove(b, r, c, tr, tc);
  if (isInCheck(nb, p.c)) return null;
  return nb;
}
