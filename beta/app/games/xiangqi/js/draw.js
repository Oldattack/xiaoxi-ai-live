// 弹幕象棋：渲染（1920×1080 canvas）
export const W = 1920, H = 1080;
const CELL = 92;
const X0 = (W - 8 * CELL) / 2;
const Y0 = (H - 9 * CELL) / 2;

const CHAR = {
  r: { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵' },
  b: { K: '将', A: '士', B: '象', N: '马', R: '车', C: '炮', P: '卒' },
};

function px(r) { return X0 + r * CELL; }
function py(c) { return Y0 + c * CELL; }

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBoard(ctx) {
  ctx.strokeStyle = '#7c5a2e';
  ctx.lineWidth = 2;
  // 横线
  for (let r = 0; r < 10; r++) {
    ctx.beginPath();
    ctx.moveTo(px(0), py(r));
    ctx.lineTo(px(8), py(r));
    ctx.stroke();
  }
  // 竖线（中间 7 条在楚河处断开）
  for (let c = 0; c < 9; c++) {
    if (c === 0 || c === 8) {
      ctx.beginPath(); ctx.moveTo(px(c), py(0)); ctx.lineTo(px(c), py(9)); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(px(c), py(0)); ctx.lineTo(px(c), py(4)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px(c), py(5)); ctx.lineTo(px(c), py(9)); ctx.stroke();
    }
  }
  // 九宫斜线
  for (const [r0, r1] of [[0, 2], [7, 9]]) {
    ctx.beginPath(); ctx.moveTo(px(3), py(r0)); ctx.lineTo(px(5), py(r1)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(5), py(r0)); ctx.lineTo(px(3), py(r1)); ctx.stroke();
  }
  // 楚河汉界
  ctx.fillStyle = '#7c5a2e';
  ctx.font = 'bold 44px "KaiTi","STKaiti","Microsoft YaHei",serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('楚 河', px(2), py(4) + CELL / 2);
  ctx.fillText('汉 界', px(6), py(4) + CELL / 2);
}

function drawPiece(ctx, piece, r, c, highlight) {
  const x = px(c), y = py(r);
  const R = 40;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)';
  ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fillStyle = '#f7e6c0'; ctx.fill();
  ctx.shadowColor = 'transparent';
  const col = piece.c === 'r' ? '#c0392b' : '#1f2937';
  ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, R - 5, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = col;
  ctx.font = 'bold 40px "KaiTi","STKaiti","Microsoft YaHei",serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(CHAR[piece.c][piece.t], x, y + 1);
  if (highlight) {
    ctx.beginPath(); ctx.arc(x, y, R + 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.restore();
}

function drawMark(ctx, r, c, color) {
  const x = px(c), y = py(r);
  ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.globalAlpha = .8; ctx.fill(); ctx.globalAlpha = 1;
}

function drawPanel(ctx, x, y, w, h, title, lines, titleColor = '#f5c542') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(20,16,12,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 30px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x + 24, y + 46);
  ctx.fillStyle = '#e8e2f2';
  ctx.font = '24px "Microsoft YaHei",sans-serif';
  lines.forEach((ln, i) => {
    ctx.fillStyle = ln.color || '#e8e2f2';
    ctx.fillText(ln.text, x + 24, y + 86 + i * 34);
  });
}

/** view: { board, lastMove, turn, phase, message, statusText, help } */
export function draw(ctx, view) {
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a1f14'); g.addColorStop(1, '#17110a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // 棋盘底
  const bw = 8 * CELL + 96, bh = 9 * CELL + 96;
  roundRect(ctx, X0 - 48, Y0 - 48, bw, bh, 18);
  ctx.fillStyle = '#e7c892'; ctx.fill();
  ctx.strokeStyle = '#8a6230'; ctx.lineWidth = 4; ctx.stroke();
  drawBoard(ctx);

  // 上一步 + 可走提示
  if (view.lastMove) {
    drawMark(ctx, view.lastMove.r, view.lastMove.c, '#f5c542');
    drawMark(ctx, view.lastMove.tr, view.lastMove.tc, '#f5c542');
  }

  // 棋子
  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
    const p = view.board[r][c];
    if (!p) continue;
    const isSrc = view.lastMove && (view.lastMove.tr === r && view.lastMove.tc === c);
    drawPiece(ctx, p, r, c, isSrc);
  }

  // 顶栏：标题 + 回合
  ctx.fillStyle = '#f5c542';
  ctx.font = 'bold 40px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('弹幕象棋 · 测试版', 48, 66);

  const turnTxt = view.turn === 'r' ? '红方（观众）行棋' : '黑方（小汐）思考中…';
  const turnColor = view.turn === 'r' ? '#ff7b6b' : '#7f9cf5';
  ctx.fillStyle = turnColor;
  ctx.font = 'bold 30px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(turnTxt, W - 48, 66);

  // 播报
  if (view.message) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    roundRect(ctx, W / 2 - 340, 96, 680, 64, 12);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill();
    ctx.fillStyle = view.messageColor || '#ffd76a';
    ctx.fillText(view.message, W / 2, 130);
  }

  // 右侧面板：状态 + 说明
  const px = X0 + 8 * CELL + 60;
  const lines = [
    { text: view.statusText || '' },
    { text: '观众发弹幕落子：' },
    { text: '「下棋 炮二平五」', color: '#ffd76a' },
    { text: '「下棋 马8进7」', color: '#ffd76a' },
    { text: '「下棋 前炮进二」', color: '#ffd76a' },
  ];
  drawPanel(ctx, px, Y0, 340, 240, '玩法', lines);

  // 底部：指令提示
  ctx.fillStyle = '#9a92a6';
  ctx.font = '22px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('落子：弹幕「下棋 + 棋谱」 · 重开：弹幕「象棋重开」 · 悔棋：弹幕「象棋悔棋」', W / 2, H - 40);
}
