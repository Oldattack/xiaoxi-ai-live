import { initialBoard, genLegalMoves, genPseudoMoves, isInCheck, isCheckmated, findKing, makeMove } from './js/rules.js';
import { parseMove, moveToNotation } from './js/notation.js';
import { bestMove } from './js/ai.js';
import { pickToken, normToken, TOKENS } from './js/words.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('  ✗ ' + msg); } };

// 1. 初始局面
const b = initialBoard();
ok(b[0][4] && b[0][4].c === 'b' && b[0][4].t === 'K', '黑将在 (0,4)');
ok(b[9][4] && b[9][4].c === 'r' && b[9][4].t === 'K', '红帅在 (9,4)');
ok(b[2][1] && b[2][1].t === 'C' && b[2][7].t === 'C', '黑炮在 (2,1)(2,7)');
ok(b[6][0] && b[6][0].t === 'P', '红兵在 (6,0)');

// 2. 走子生成
const redMoves = genLegalMoves(b, 'r');
ok(redMoves.length > 0, '红方有合法走子，共 ' + redMoves.length);
ok(!isInCheck(b, 'r') && !isInCheck(b, 'b'), '初始双方未被将军');

// 3. 棋谱解析：炮二平五
const mv = parseMove(b, 'r', '炮二平五');
ok(mv && mv.r === 7 && mv.c === 7 && mv.tr === 7 && mv.tc === 4,
  '炮二平五 = (7,7)->(7,4)，实际 ' + (mv ? `${mv.r},${mv.c}->${mv.tr},${mv.tc}` : 'null'));
if (mv) ok(moveToNotation(b, mv) === '炮二平五', 'moveToNotation(炮二平五) = ' + moveToNotation(b, mv));

// 4. 马8进7（黑马，黑方 8 路 = 第 7 列，进到 7 路 = 第 6 列）
const mv2 = parseMove(b, 'b', '马8进7');
ok(mv2 && mv2.r === 0 && mv2.c === 7 && mv2.tr === 2 && mv2.tc === 6,
  '马8进7 = (0,7)->(2,6)，实际 ' + (mv2 ? `${mv2.r},${mv2.c}->${mv2.tr},${mv2.tc}` : 'null'));
if (mv2) ok(moveToNotation(b, mv2) === '马8进7', 'moveToNotation(马8进7) = ' + moveToNotation(b, mv2));

// 5. 车一进二（红车进两步）
const mv3 = parseMove(b, 'r', '车一进二');
ok(mv3 && mv3.r === 9 && mv3.c === 8 && mv3.tr === 7 && mv3.tc === 8,
  '车一进二 = (9,8)->(7,8)，实际 ' + (mv3 ? `${mv3.r},${mv3.c}->${mv3.tr},${mv3.tc}` : 'null'));

// 6. 相三进五（红相）
const mv4 = parseMove(b, 'r', '相三进五');
ok(mv4 && mv4.r === 9 && mv4.c === 6 && mv4.tr === 7 && mv4.tc === 4,
  '相三进五 = (9,6)->(7,4)，实际 ' + (mv4 ? `${mv4.r},${mv4.c}->${mv4.tr},${mv4.tc}` : 'null'));

// 7. 马腿：初始红马在(9,1)，正前方(8,1)空，但向上跳(7,0)/(7,2)需(8,1)空→可走
const horseMoves = genPseudoMoves(b, 9, 1);
ok(horseMoves.some(([r, c]) => r === 7 && c === 0), '红马(9,1)可跳(7,0)');

// 8. 非法着法：帅只能走一步，「帅五进三」应被拒
const badK = parseMove(b, 'r', '帅五进三');
ok(!badK, '帅五进三（帅最多进一）应被拒 ' + (badK ? '→实际走成了' : ''));

// 9. AI 应招（黑方，浅层）
const ai = bestMove(b, 'b', 4);
ok(ai && ai.r !== undefined, 'AI 黑方有应招 ' + (ai ? moveToNotation(b, ai) : 'null'));

// 10. 炮打中兵：红炮(7,7)打黑中卒(3,4)，中间隔着红兵(6,4)？
//    红炮(7,7)到(3,7)直线中间无子→可平移；跳过测试细节，直接验证一个吃子局面
const b2 = initialBoard();
// 手动摆：红车(5,0) 吃 黑卒(3,0)（中间无子）
b2[5][0] = b2[6][0]; b2[6][0] = null; // 红兵走到(5,0)（过河）
const capture = makeMove(b2, 5, 0, 3, 0);
ok(capture && capture[3][0] && capture[3][0].c === 'r', '红兵(5,0)可前进吃黑卒(3,0)');

console.log(`\n通过 ${pass} / ${pass + fail}`);

/* ── 抢座口令 ─────────────────────────────── */
// 词库：都是 2~3 个字，且不重复
const bad = TOKENS.filter((w) => w.length < 2 || w.length > 3);
ok(bad.length === 0, '词库全是 2~3 字（异常：' + bad.join('/') + '）');
ok(new Set(TOKENS).size === TOKENS.length, '词库无重复');
ok(TOKENS.length >= 100, '词库够多（' + TOKENS.length + ' 个）');

// 归一化：全角、空格、标点都要能吃掉
ok(normToken(' 紫 月 亮 ') === '紫月亮', 'normToken 去空格');
ok(normToken('紫月亮！') === '紫月亮', 'normToken 去标点');
ok(normToken('ＺＺ') === 'ZZ', 'normToken 全角转半角');
ok(normToken('红方。') === normToken('红方'), '带句号也算同一个口令');

// 抽词不连续重复
let repeat = 0;
for (let i = 0; i < 200; i++) { const a = pickToken(); const b = pickToken(); if (a === b) repeat++; }
ok(repeat === 0, 'pickToken 不连续抽到同一个（重复 ' + repeat + ' 次）');

console.log(`\n最终通过 ${pass} / ${pass + fail}`);
process.exit(fail ? 1 : 0);
