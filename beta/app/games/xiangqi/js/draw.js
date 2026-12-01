import { avatarReady, avatarSize } from './avatar.js';
// 弹幕象棋：渲染（1920×1080 canvas）—— 抢座版
//
// 版式（不重叠）：
//   y  10..122  顶部口令条（居中）
//   y 132..948  棋盘（左右留白给标题/座位/玩法面板）
//   y 952..1014 播报条
//   y 1052      底部提示
export const W = 1920, H = 1080;
const CELL = 80;
const PAD = 48;
const X0 = (W - 8 * CELL) / 2;          // 640
const Y0 = (H - 9 * CELL) / 2;          // 180
const R = Math.round(CELL * 0.44);      // 子半径 35

const CHAR = {
  r: { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵' },
  b: { K: '将', A: '士', B: '象', N: '马', R: '车', C: '炮', P: '卒' },
};

const px = (c) => X0 + c * CELL;
const py = (r) => Y0 + r * CELL;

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
  for (let r = 0; r < 10; r++) {
    ctx.beginPath(); ctx.moveTo(px(0), py(r)); ctx.lineTo(px(8), py(r)); ctx.stroke();
  }
  for (let c = 0; c < 9; c++) {
    if (c === 0 || c === 8) {
      ctx.beginPath(); ctx.moveTo(px(c), py(0)); ctx.lineTo(px(c), py(9)); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(px(c), py(0)); ctx.lineTo(px(c), py(4)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px(c), py(5)); ctx.lineTo(px(c), py(9)); ctx.stroke();
    }
  }
  for (const [r0, r1] of [[0, 2], [7, 9]]) {
    ctx.beginPath(); ctx.moveTo(px(3), py(r0)); ctx.lineTo(px(5), py(r1)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(5), py(r0)); ctx.lineTo(px(3), py(r1)); ctx.stroke();
  }
  ctx.fillStyle = '#7c5a2e';
  ctx.font = 'bold 36px "KaiTi","STKaiti","Microsoft YaHei",serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('楚 河', px(2), py(4) + CELL / 2);
  ctx.fillText('汉 界', px(6), py(4) + CELL / 2);
}

function drawPiece(ctx, piece, r, c, highlight) {
  const x = px(c), y = py(r);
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
  ctx.font = 'bold ' + Math.round(R * 1.1) + 'px "KaiTi","STKaiti","Microsoft YaHei",serif';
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
  ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.globalAlpha = .8; ctx.fill(); ctx.globalAlpha = 1;
}

function drawPanel(ctx, x, y, w, h, title, lines, titleColor = '#f5c542') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(20,16,12,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 28px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x + 22, y + 42);
  ctx.font = '22px "Microsoft YaHei",sans-serif';
  lines.forEach((ln, i) => {
    ctx.fillStyle = ln.color || '#e8e2f2';
    ctx.fillText(ln.text, x + 22, y + 80 + i * 32);
  });
}

/* 座位卡片：谁抢到了就在这儿，并且只认这个人的弹幕 */
function drawSeatCard(ctx, view, x, y, w, h) {
  const seated = view.phase === 'play' && view.seatUser;
  const over = view.phase === 'over';

  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = seated ? 'rgba(24,44,32,.92)' : 'rgba(20,16,12,.86)';
  ctx.fill();
  ctx.strokeStyle = seated ? '#7bffb0' : 'rgba(255,255,255,.16)';
  ctx.lineWidth = seated ? 2 : 1;
  ctx.stroke();

  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

  // 小标题
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.font = '20px "Microsoft YaHei",sans-serif';
  ctx.fillText('当前座位', x + 24, y + 40);

  // 昵称（长了截断）
  let name = view.seatUser || '';
  if (seated) {
    if ([...name].length > 11) name = [...name].slice(0, 11).join('') + '…';
    ctx.fillStyle = '#7bffb0';
    ctx.font = 'bold 40px "Microsoft YaHei",sans-serif';
    ctx.fillText(name, x + 24, y + 94);
    // 说明：只认他的弹幕
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.font = '20px "Microsoft YaHei",sans-serif';
    ctx.fillText('只听他一个人的弹幕', x + 24, y + 128);

    // 步时进度条
    const bw = w - 48, bx = x + 24, by = y + h - 34;
    roundRect(ctx, bx, by, bw, 10, 5);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
    const total = view.stepTotal || 45;
    const left = Math.max(0, Math.min(total, view.secsLeft == null ? total : view.secsLeft));
    const ratio = left / total;
    ctx.save();
    roundRect(ctx, bx, by, Math.max(2, bw * ratio), 10, 5);
    ctx.fillStyle = left <= 10 ? '#ff6b6b' : '#7bffb0';
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = left <= 10 ? '#ff6b6b' : 'rgba(255,255,255,.75)';
    ctx.font = 'bold 22px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('剩 ' + left + ' 秒', x + w - 24, y + 128);
  } else if (over) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 34px "Microsoft YaHei",sans-serif';
    ctx.fillText('本局结束', x + 24, y + 92);
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.font = '20px "Microsoft YaHei",sans-serif';
    ctx.fillText('马上换新口令', x + 24, y + 126);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    ctx.font = 'bold 40px "Microsoft YaHei",sans-serif';
    ctx.fillText('空　座', x + 24, y + 94);
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.font = '20px "Microsoft YaHei",sans-serif';
    ctx.fillText('打出顶部口令就能上座', x + 24, y + 128);
  }
}

function drawTokenBanner(ctx, token, playing) {
  const bw = 480, bh = 104, bx = W / 2 - bw / 2, by = 6;
  roundRect(ctx, bx, by, bw, bh, 16);
  ctx.fillStyle = playing ? 'rgba(26,19,13,.92)' : 'rgba(52,34,10,.95)';
  ctx.fill();
  ctx.strokeStyle = playing ? 'rgba(255,255,255,.14)' : '#f5c542';
  ctx.lineWidth = playing ? 1 : 3;
  ctx.stroke();

  ctx.textAlign = 'center';
  if (playing) {
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.font = '20px "Microsoft YaHei",sans-serif';
    ctx.fillText('这局打完换人', W / 2, by + 38);
    ctx.fillStyle = '#9a92a6';
    ctx.font = '18px "Microsoft YaHei",sans-serif';
    ctx.fillText('下一局会有新口令', W / 2, by + 72);
  } else {
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.font = '20px "Microsoft YaHei",sans-serif';
    ctx.fillText('打出下面几个字抢座', W / 2, by + 32);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 50px "KaiTi","STKaiti","Microsoft YaHei",serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(token, W / 2, by + 72);
  }
}

/* 弹幕区：最近几条观众弹幕（上座者的高亮） */
function drawChatPanel(ctx, log, x, y, w, h, seatUser) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(16,12,9,.86)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 1; ctx.stroke();

  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.font = 'bold 22px "Microsoft YaHei",sans-serif';
  ctx.fillText('弹幕', x + 18, y + 32);

  const list = log || [];
  if (!list.length) {
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.font = '18px "Microsoft YaHei",sans-serif';
    ctx.fillText('还没有人说话…', x + 18, y + 74);
    return;
  }
  // 从下往上排，最新的在最下面
  const lineH = 30;
  const maxRows = Math.floor((h - 52) / lineH);
  const rows = list.slice(-maxRows);
  const startY = y + h - 18 - (rows.length - 1) * lineH;
  ctx.font = '19px "Microsoft YaHei",sans-serif';
  rows.forEach((m, i) => {
    const yy = startY + i * lineH;
    const mine = seatUser && m.user === seatUser;
    let name = String(m.user || '');
    if ([...name].length > 8) name = [...name].slice(0, 8).join('') + '…';
    let text = String(m.text || '').replace(/\s+/g, ' ');
    if ([...text].length > 15) text = [...text].slice(0, 15).join('') + '…';
    ctx.textAlign = 'left';
    ctx.fillStyle = mine ? '#7bffb0' : 'rgba(143,211,255,.9)';
    ctx.fillText(name + '：', x + 18, yy);
    const nameW = ctx.measureText(name + '：').width;
    ctx.fillStyle = mine ? 'rgba(180,255,210,.95)' : 'rgba(255,255,255,.82)';
    ctx.fillText(text, x + 18 + nameW, yy);
  });
}

/* 左下角主播形象：立绘 + 舞台光 + 思考气泡 */
function drawAvatar(ctx, img, x, y, w, h, thinking) {
  ctx.save();

  // 舞台光
  const cx = x + w / 2, cy = y + h * 0.45;
  const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.62);
  glow.addColorStop(0, 'rgba(255,214,120,.15)');
  glow.addColorStop(0.55, 'rgba(255,180,90,.06)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 60, y - 60, w + 120, h + 120);

  let headY = y + 120;

  if (avatarReady(img)) {
    const _sz = avatarSize(img);
    const ratio = _sz.w / _sz.h;
    let dh = h, dw = dh * ratio;
    if (dw > w) { dw = w; dh = dw / ratio; }
    const dx = x + (w - dw) / 2;
    const dy = y + h - dh;
    ctx.drawImage(img, dx, dy, dw, dh);
    headY = dy + dh * 0.16;

    // 脚底投影（不要矩形渐隐，硬边会像被裁切）
    const shR = dw * 0.42;
    const sh = ctx.createRadialGradient(x + w / 2, y + h - 4, 4, x + w / 2, y + h - 4, shR);
    sh.addColorStop(0, 'rgba(0,0,0,.55)');
    sh.addColorStop(0.65, 'rgba(0,0,0,.22)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h - 4, shR, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 没图就画个占位剪影，别让左下角空掉
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.5, Math.min(w, h) * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x + w / 2 - Math.min(w, h) * 0.2, y + h * 0.72, Math.min(w, h) * 0.4, h * 0.28);
    ctx.fillStyle = 'rgba(255,255,255,.32)';
    ctx.font = '22px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('小汐', x + w / 2, y + h - 18);
  }

  // 思考气泡
  if (thinking) {
    const bw = 168, bh = 46;
    const bx = x + w / 2 - bw / 2;
    const by = Math.max(y + 8, headY - bh - 14);
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
    // 小尾巴
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 8, by + bh - 1);
    ctx.lineTo(x + w / 2 + 8, by + bh - 1);
    ctx.lineTo(x + w / 2, by + bh + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2a18';
    ctx.font = 'bold 22px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('让我想想…', x + w / 2, by + bh / 2 + 1);
  }

  ctx.restore();
}

/** view: { board, lastMove, turn, phase, message, messageColor, token, seatUser, secsLeft, moves } */
export function draw(ctx, view) {
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a1f14'); g.addColorStop(1, '#17110a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // 棋盘底
  const bw = 8 * CELL + PAD * 2, bh = 9 * CELL + PAD * 2;
  roundRect(ctx, X0 - PAD, Y0 - PAD, bw, bh, 18);
  ctx.fillStyle = '#e7c892'; ctx.fill();
  ctx.strokeStyle = '#8a6230'; ctx.lineWidth = 4; ctx.stroke();
  drawBoard(ctx);

  if (view.lastMove) {
    drawMark(ctx, view.lastMove.r, view.lastMove.c, '#f5c542');
    drawMark(ctx, view.lastMove.tr, view.lastMove.tc, '#f5c542');
  }

  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
    const p = view.board[r][c];
    if (!p) continue;
    const isDst = view.lastMove && view.lastMove.tr === r && view.lastMove.tc === c;
    drawPiece(ctx, p, r, c, isDst);
  }

  // 左上：标题 + 座位卡片
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f5c542';
  ctx.font = 'bold 34px "Microsoft YaHei",sans-serif';
  ctx.fillText('弹幕象棋', 44, 60);
  ctx.fillStyle = '#9a92a6';
  ctx.font = '20px "Microsoft YaHei",sans-serif';
  ctx.fillText('抢座版', 44, 92);

  drawSeatCard(ctx, view, 44, 112, 500, 168);

  // 左下：主播形象（棋盘左侧的空白正好放）
  drawAvatar(ctx, view.avatarImg, 44, 300, 500, 720, view.phase === 'play' && view.turn === 'b');

  // 顶部口令条
  drawTokenBanner(ctx, view.token || '', view.phase === 'play' || view.phase === 'over');

  // 底部播报条（棋盘下方，不再压棋盘）
  if (view.message) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const mw = Math.min(1100, Math.max(560, view.message.length * 24 + 80));
    roundRect(ctx, W / 2 - mw / 2, 954, mw, 60, 12);
    ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fill();
    ctx.fillStyle = view.messageColor || '#ffd76a';
    ctx.font = 'bold 30px "Microsoft YaHei",sans-serif';
    ctx.fillText(view.message, W / 2, 985);
  }

  // 右侧玩法
  const rx = X0 + 8 * CELL + PAD + 24;      // 1336
  const lines = [
    { text: view.phase === 'seat' ? '① 打出顶部口令抢座' : '① 你就是红方，小汐黑方', color: '#ffd76a' },
    { text: '② 发棋谱走子，例如：' },
    { text: '　 炮二平五', color: '#8fd3ff' },
    { text: '　 马二进三', color: '#8fd3ff' },
    { text: '　 车一进二', color: '#8fd3ff' },
    { text: '③ 每步 60 秒，超时下庄' },
    { text: '④ 不想下了发「认输」' },
    { text: '⑤ 一局一人，打完换新口令' },
    { text: '' },
    { text: '这局已走 ' + (view.moves || 0) + ' 手', color: '#9a92a6' },
  ];
  drawPanel(ctx, rx, Y0, 392, 430, '玩法', lines);

  // 右侧下方：弹幕区
  drawChatPanel(ctx, view.chatLog, rx, Y0 + 452, 392, H - (Y0 + 452) - 24, view.seatUser);

  // 底部提示
  ctx.fillStyle = '#6f6880';
  ctx.font = '20px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('口令 2~3 个字，第一个打出来的人上座', W / 2, H - 16);
  // 后台「结束」时的停播遮罩
  if (view.phase === 'stopped') {
    ctx.fillStyle = 'rgba(10,8,6,.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5c542';
    ctx.font = 'bold 84px "Microsoft YaHei",sans-serif';
    ctx.fillText('游戏已结束', W / 2, H / 2 - 40);
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.font = '32px "Microsoft YaHei",sans-serif';
    ctx.fillText('等主播开始下一局', W / 2, H / 2 + 50);
  }
}