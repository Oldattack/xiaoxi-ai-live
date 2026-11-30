// 五子棋：棋盘、胜负、AI（无禁手，纯五连即胜）
export const SIZE = 15;
export const EMPTY = 0, BLACK = 1, WHITE = 2;   // 观众执黑先行，小汐执白

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

export function createBoard() {
  return Array.from({ length: SIZE }, () => new Array(SIZE).fill(EMPTY));
}

export function inRange(r, c) { return r >= 0 && r < SIZE && c >= 0 && c < SIZE; }

/** 落子后是否连成五（返回连成的坐标数组，否则 null） */
export function winLine(board, r, c) {
  const p = board[r][c];
  if (!p) return null;
  for (const [dr, dc] of DIRS) {
    const cells = [[r, c]];
    for (const sgn of [1, -1]) {
      let rr = r + dr * sgn, cc = c + dc * sgn;
      while (inRange(rr, cc) && board[rr][cc] === p) {
        cells.push([rr, cc]);
        rr += dr * sgn; cc += dc * sgn;
      }
    }
    if (cells.length >= 5) return cells;
  }
  return null;
}

export function isFull(board) {
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!board[r][c]) return false;
  return true;
}

/* ── 评估 ───────────────────────────────────────────────
   对一个空点，分别算「我下这里」和「对手下这里」的分，
   进攻分 + 略低于进攻的防守分，就是这点的价值。
   够用来：抢五、堵四、活三、双三这些基本棋形。 */

const SCORE = { 5: 10000000, 4: 100000, 3: 8000, 2: 400, 1: 10 };

/** 某点某方向：连续同色数 + 两端是否被堵 */
function lineInfo(board, r, c, dr, dc, p) {
  let count = 1;
  let openA = false, openB = false;
  // 正向
  let rr = r + dr, cc = c + dc;
  while (inRange(rr, cc) && board[rr][cc] === p) { count++; rr += dr; cc += dc; }
  if (inRange(rr, cc) && !board[rr][cc]) openA = true;
  // 反向
  rr = r - dr; cc = c - dc;
  while (inRange(rr, cc) && board[rr][cc] === p) { count++; rr -= dr; cc -= dc; }
  if (inRange(rr, cc) && !board[rr][cc]) openB = true;
  const opens = (openA ? 1 : 0) + (openB ? 1 : 0);
  return { count, opens };
}

function pointScore(board, r, c, p) {
  if (board[r][c]) return -1;
  let total = 0;
  for (const [dr, dc] of DIRS) {
    const { count, opens } = lineInfo(board, r, c, dr, dc, p);
    if (count >= 5) { total += SCORE[5]; continue; }
    if (opens === 0) continue;                       // 两头都被堵，没价值
    let base = SCORE[count] || 0;
    if (opens === 2) base *= 2.2;                    // 两头空（活三/活四）
    total += base;
  }
  return total;
}

/** 只考虑已有棋子附近 2 格内的空点，省时间 */
function candidates(board) {
  const out = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (board[r][c]) continue;
    let near = false;
    for (let dr = -2; dr <= 2 && !near; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const rr = r + dr, cc = c + dc;
        if (inRange(rr, cc) && board[rr][cc]) { near = true; break; }
      }
    }
    if (near) out.push([r, c]);
  }
  if (!out.length) out.push([7, 7]);                 // 空盘：天元
  return out;
}

/** 小汐落子：赢棋 > 堵对方五 > 综合评分 */
export function bestMove(board, me = WHITE) {
  const opp = me === WHITE ? BLACK : WHITE;
  const cands = candidates(board);

  // 1) 自己能连五，直接赢
  for (const [r, c] of cands) {
    board[r][c] = me;
    const w = winLine(board, r, c);
    board[r][c] = EMPTY;
    if (w) return { r, c };
  }
  // 2) 对方能连五，必须堵
  for (const [r, c] of cands) {
    board[r][c] = opp;
    const w = winLine(board, r, c);
    board[r][c] = EMPTY;
    if (w) return { r, c };
  }
  // 3) 评分：进攻 + 0.9 防守
  let best = null, bestVal = -1;
  for (const [r, c] of cands) {
    const atk = pointScore(board, r, c, me);
    const def = pointScore(board, r, c, opp) * 0.9;
    // 稍微偏向中心，开局不至于贴边
    const center = 20 - (Math.abs(r - 7) + Math.abs(c - 7));
    const v = atk + def + center;
    if (v > bestVal) { bestVal = v; best = { r, c }; }
  }
  return best;
}

/** 把「H8」「8-8」「h 8」之类解析成 {r,c}（列用字母或数字，行从 1 开始） */
export function parseCell(raw) {
  const s = String(raw || '')
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, '')
    .trim();
  let m = /^([A-Oa-o])(\d{1,2})$/.exec(s);
  if (m) {
    const c = m[1].toUpperCase().charCodeAt(0) - 65;
    const r = Number(m[2]) - 1;
    return inRange(r, c) ? { r, c } : null;
  }
  m = /^(\d{1,2})[-—,，.。\/](\d{1,2})$/.exec(s);
  if (m) {
    const c = Number(m[1]) - 1;     // 先列后行
    const r = Number(m[2]) - 1;
    return inRange(r, c) ? { r, c } : null;
  }
  return null;
}

export function cellName(r, c) {
  return String.fromCharCode(65 + c) + (r + 1);
}
