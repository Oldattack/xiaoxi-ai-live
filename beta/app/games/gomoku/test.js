// 五子棋：棋理 + AI 单测（node test.js）
import { SIZE, EMPTY, BLACK, WHITE, createBoard, winLine, isFull, bestMove, parseCell, cellName } from './js/gomoku.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };

// 1. 横五
{
  const b = createBoard();
  for (let c = 3; c <= 7; c++) b[7][c] = BLACK;
  ok(!!winLine(b, 7, 5), '横向五连能判出来');
}
// 2. 竖五
{
  const b = createBoard();
  for (let r = 2; r <= 6; r++) b[r][4] = WHITE;
  ok(!!winLine(b, 4, 4), '竖向五连能判出来');
}
// 3. 斜五（\）
{
  const b = createBoard();
  for (let i = 0; i < 5; i++) b[3 + i][3 + i] = BLACK;
  ok(!!winLine(b, 5, 5), '斜向五连能判出来');
}
// 4. 斜五（/）
{
  const b = createBoard();
  for (let i = 0; i < 5; i++) b[3 + i][7 - i] = WHITE;
  ok(!!winLine(b, 5, 5), '反斜五连能判出来');
}
// 5. 四连不算赢
{
  const b = createBoard();
  for (let c = 3; c <= 6; c++) b[7][c] = BLACK;
  ok(!winLine(b, 7, 4), '四连不算赢');
}
// 6. 坐标解析
ok(JSON.stringify(parseCell('H8')) === JSON.stringify({ r: 7, c: 7 }), "parseCell('H8') = r7 c7，实际 " + JSON.stringify(parseCell('H8')));
ok(JSON.stringify(parseCell('8-8')) === JSON.stringify({ r: 7, c: 7 }), "parseCell('8-8') = r7 c7（先列后行），实际 " + JSON.stringify(parseCell('8-8')));
ok(JSON.stringify(parseCell('a1')) === JSON.stringify({ r: 0, c: 0 }), "parseCell('a1') 小写也行");
ok(parseCell('P16') === null, 'parseCell 越界返回 null');
ok(parseCell('你好') === null, 'parseCell 非坐标返回 null');
ok(cellName(7, 7) === 'H8', "cellName(7,7) = H8，实际 " + cellName(7, 7));

// 7. AI 能赢就赢
{
  const b = createBoard();
  for (let c = 3; c <= 6; c++) b[7][c] = WHITE;   // 白有四连，右端 (7,7) 空
  b[7][2] = BLACK;                                 // 左端堵住
  const mv = bestMove(b, WHITE);
  ok(mv && mv.r === 7 && mv.c === 7, 'AI 有四连时直接连五，实际 ' + JSON.stringify(mv));
}
// 8. AI 会堵对方的四
{
  const b = createBoard();
  for (let c = 3; c <= 6; c++) b[7][c] = BLACK;    // 黑有四连
  b[6][6] = WHITE;
  const mv = bestMove(b, WHITE);
  const ok1 = mv && mv.r === 7 && (mv.c === 2 || mv.c === 7);
  ok(ok1, 'AI 会堵黑棋四连（堵 7,2 或 7,7），实际 ' + JSON.stringify(mv));
}
// 9. AI 会走空盘天元
{
  const b = createBoard();
  b[7][7] = BLACK;                                 // 人先下天元
  const mv = bestMove(b, WHITE);
  ok(mv && Math.abs(mv.r - 7) <= 2 && Math.abs(mv.c - 7) <= 2, 'AI 第一手贴着中心下，实际 ' + JSON.stringify(mv));
}
// 10. 棋盘下满
{
  const b = createBoard();
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) b[r][c] = ((r + c) % 2) ? BLACK : WHITE;
  ok(isFull(b), 'isFull 能判断下满');
}
// 11. AI 不会下在已有的子上
{
  const b = createBoard();
  b[7][7] = BLACK; b[6][6] = WHITE; b[8][8] = BLACK;
  const mv = bestMove(b, WHITE);
  ok(mv && b[mv.r][mv.c] === EMPTY, 'AI 不落在已有棋子上');
}

console.log(`\n通过 ${pass} / ${pass + fail}`);
process.exit(fail ? 1 : 0);
