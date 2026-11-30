// 象棋 AI：negamax + alpha-beta + 迭代加深（带时间上限，绝不卡死）
import { genLegalMoves, makeMove } from './rules.js';

const VAL = { K: 100000, R: 900, C: 450, N: 400, A: 200, B: 200, P: 100 };
const other = (c) => (c === 'r' ? 'b' : 'r');

function evaluateFor(board, color) {
  let s = 0;
  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
    const p = board[r][c];
    if (!p) continue;
    let v = VAL[p.t];
    if (p.t === 'P') {
      const crossed = p.c === 'r' ? r <= 4 : r >= 5;
      if (crossed) v += 100;
      if (p.c === 'r') v += (6 - r) * 4;
      else v += (r - 3) * 4;
    } else if (p.t === 'N' || p.t === 'C') {
      v += (c >= 2 && c <= 6 ? 6 : 0);
    }
    s += p.c === 'r' ? v : -v;
  }
  return color === 'r' ? s : -s;
}

function orderMoves(board, moves) {
  return moves
    .map((m) => ({ m, s: board[m.tr][m.tc] ? VAL[board[m.tr][m.tc].t] * 10 - VAL[board[m.r][m.c].t] : 0 }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m);
}

let deadline = 0, aborted = false, nodes = 0;

function negamax(board, color, depth, alpha, beta) {
  const moves = genLegalMoves(board, color);
  if (depth === 0 || moves.length === 0) {
    if (moves.length === 0) return -1000000 - depth;
    return evaluateFor(board, color);
  }
  let best = -Infinity;
  for (const m of orderMoves(board, moves)) {
    const nb = makeMove(board, m.r, m.c, m.tr, m.tc);
    const val = -negamax(nb, other(color), depth - 1, -beta, -alpha);
    if (val > best) best = val;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
    if ((++nodes & 1023) === 0 && Date.now() > deadline) { aborted = true; break; }
  }
  return best;
}

function searchRoot(board, color, depth, timeBudget) {
  const moves = genLegalMoves(board, color);
  if (!moves.length) return null;
  deadline = Date.now() + timeBudget;
  aborted = false;
  let best = null, bestVal = -Infinity, alpha = -Infinity;
  for (const m of orderMoves(board, moves)) {
    const nb = makeMove(board, m.r, m.c, m.tr, m.tc);
    const val = -negamax(nb, other(color), depth - 1, -Infinity, -alpha);
    if (aborted) return null; // 这一层没搜完，作废
    if (val > bestVal) { bestVal = val; best = m; }
    if (val > alpha) alpha = val;
  }
  return best;
}

/** 给 color 选最好的一步：迭代加深，最多 maxDepth 层，总耗时不超过 timeLimitMs */
export function bestMove(board, color, maxDepth = 4, timeLimitMs = 1500) {
  const start = Date.now();
  let best = null;
  for (let d = 1; d <= maxDepth; d++) {
    const remain = timeLimitMs - (Date.now() - start);
    if (remain < 120) break;
    nodes = 0;
    const r = searchRoot(board, color, d, remain);
    if (r) best = r;
    if (Date.now() - start > timeLimitMs * 0.65) break;
  }
  return best;
}
