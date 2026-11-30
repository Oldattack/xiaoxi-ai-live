// 象棋棋谱记法 ↔ 走子（纯函数）
//
// 支持：炮二平五 / 马8进7 / 前炮进二 / 后兵平四 / 车一进二 等
// 红方用中文数字（一~九），黑方用阿拉伯数字（1~9）
import { ROWS, COLS, genPseudoMoves, tryMove } from './rules.js';

const CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const PIECE_TYPE = { 帅: 'K', 将: 'K', 仕: 'A', 士: 'A', 相: 'B', 象: 'B', 马: 'N', 车: 'R', 炮: 'C', 兵: 'P', 卒: 'P' };
const PIECE_COLOR = { 帅: 'r', 仕: 'r', 相: 'r', 兵: 'r', 将: 'b', 士: 'b', 象: 'b', 卒: 'b' };
const PIECE_NAME = {
  r: { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵' },
  b: { K: '将', A: '士', B: '象', N: '马', R: '车', C: '炮', P: '卒' },
};

function digit(v, color) { return color === 'r' ? CN_DIGITS[v] : String(v); }
function colToFile(tc, color) { return color === 'r' ? 9 - tc : tc + 1; }
function fileToCol(v, color) { return color === 'r' ? 9 - v : v - 1; }

function val(s) {
  if (s in CN) return CN[s];
  if (/^[1-9]$/.test(s)) return Number(s);
  return NaN;
}

function targetMatches(t, r, c, tr, tc, mv, v, color) {
  const dr = tr - r, dc = tc - c;
  if (mv === '平') {
    return dr === 0 && dc !== 0 && colToFile(tc, color) === v;
  }
  const fwd = color === 'r' ? -1 : 1;
  const dir = mv === '进' ? fwd : -fwd;
  if (dr * dir <= 0) return false;                    // 垂直方向要对
  if (t === 'R' || t === 'C' || t === 'K' || t === 'P') {
    return dc === 0 && Math.abs(dr) === v;             // 车炮帅兵：进/退按步数
  }
  return colToFile(tc, color) === v;                   // 马象士：进/退按目标路
}

/** 把一条棋谱文本解析成 { r,c,tr,tc,board,name,t }，解析不出返回 null */
export function parseMove(board, color, raw) {
  let s = String(raw || '').replace(/\s+/g, '');
  if (!s) return null;
  const m = /^(前|中|后)?(车|马|炮|兵|卒|相|象|仕|士|帅|将)([一二三四五六七八九1-9])?(平|进|退)([一二三四五六七八九1-9])$/.exec(s);
  if (!m) return null;
  const rel = m[1], name = m[2], fileStr = m[3], mv = m[4], tgtStr = m[5];
  const t = PIECE_TYPE[name];
  const explicit = PIECE_COLOR[name];
  if (explicit && explicit !== color) return null;
  const v = val(tgtStr);
  if (!v || v < 1 || v > 9) return null;

  let cands = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = board[r][c];
    if (p && p.c === color && p.t === t) cands.push([r, c]);
  }
  if (!cands.length) return null;

  if (rel) {
    const need = rel === '中' ? 3 : 2;
    const byCol = new Map();
    for (const [r, c] of cands) { if (!byCol.has(c)) byCol.set(c, []); byCol.get(c).push([r, c]); }
    const entry = [...byCol.entries()].find(([, list]) => list.length >= need);
    if (!entry) return null;
    const list = entry[1].sort((a, b) => a[0] - b[0]);
    let idx;
    if (rel === '前') idx = color === 'r' ? 0 : list.length - 1;
    else if (rel === '后') idx = color === 'r' ? list.length - 1 : 0;
    else idx = 1;
    cands = [list[idx]];
  } else if (fileStr) {
    const col = fileToCol(val(fileStr), color);
    const same = cands.filter(([, c]) => c === col);
    if (!same.length) return null;
    cands = same;
  }

  for (const [r, c] of cands) {
    for (const [tr, tc] of genPseudoMoves(board, r, c)) {
      if (!targetMatches(t, r, c, tr, tc, mv, v, color)) continue;
      const nb = tryMove(board, r, c, tr, tc);
      if (nb) return { r, c, tr, tc, board: nb, name, t };
    }
  }
  return null;
}

function relLabel(sameCol, myRow, color) {
  const idx = sameCol.indexOf(myRow);
  const n = sameCol.length;
  if (color === 'r') {
    if (idx === 0) return '前';
    if (idx === n - 1) return '后';
    return '中';
  } else {
    if (idx === n - 1) return '前';
    if (idx === 0) return '后';
    return '中';
  }
}

/** 把一步走子生成棋谱文本（如「炮二平五」「马8进7」） */
export function moveToNotation(board, move) {
  const { r, c, tr, tc } = move;
  const p = board[r][c];
  const color = p.c;
  const dr = tr - r, dc = tc - c;
  const fwd = color === 'r' ? -1 : 1;

  let mv, v;
  const linear = p.t === 'R' || p.t === 'C' || p.t === 'K' || p.t === 'P';
  if (linear) {
    if (dc === 0) { mv = dr * fwd > 0 ? '进' : '退'; v = Math.abs(dr); }
    else { mv = '平'; v = colToFile(tc, color); }
  } else {
    // 马/象/士：只有进/退，按目标路
    mv = dr * fwd > 0 ? '进' : '退';
    v = colToFile(tc, color);
  }

  const sameCol = [];
  for (let rr = 0; rr < ROWS; rr++) {
    const pp = board[rr][c];
    if (pp && pp.c === color && pp.t === p.t) sameCol.push(rr);
  }
  sameCol.sort((a, b) => a - b);

  let pos;
  if (sameCol.length >= 2) pos = relLabel(sameCol, r, color);
  else pos = digit(colToFile(c, color), color);

  return PIECE_NAME[color][p.t] + pos + mv + digit(v, color);
}
