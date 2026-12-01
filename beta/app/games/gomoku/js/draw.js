import { avatarReady, avatarSize } from './avatar.js';
// 弹幕五子棋：渲染（1920×1080）
//
// 版式：
//   y   6..110   顶部口令条（居中）
//   x  44..424   左上标题 + 座位卡片
//   x 470..1226  棋盘（15×15，格子 54）
//   x1286..1706  右侧玩法
//   y 984..1038  底部播报
export const W = 1920, H = 1080;
const SIZE = 15;
const CELL = 54;
const BX = 470;                       // 棋盘左起
const BY = 175;                       // 棋盘上起
const GRID = (SIZE - 1) * CELL;        // 756
const PR = 22;                         // 子半径

const px = (c) => BX + c * CELL;
const py = (r) => BY + r * CELL;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const STARS = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]];

function drawBoardBase(ctx) {
  const pad = 34;
  roundRect(ctx, BX - pad, BY - pad, GRID + pad * 2, GRID + pad * 2, 16);
  ctx.fillStyle = '#e2bd8a'; ctx.fill();
  ctx.strokeStyle = '#8a6230'; ctx.lineWidth = 4; ctx.stroke();

  // 网格
  ctx.strokeStyle = 'rgba(90,60,25,.75)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < SIZE; i++) {
    ctx.beginPath(); ctx.moveTo(px(0), py(i)); ctx.lineTo(px(SIZE - 1), py(i)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px(i), py(0)); ctx.lineTo(px(i), py(SIZE - 1)); ctx.stroke();
  }
  // 外框加粗
  ctx.strokeStyle = 'rgba(90,60,25,.95)';
  ctx.lineWidth = 3;
  ctx.strokeRect(px(0), py(0), GRID, GRID);

  // 星位
  ctx.fillStyle = 'rgba(80,50,20,.9)';
  for (const [r, c] of STARS) {
    ctx.beginPath(); ctx.arc(px(c), py(r), 5, 0, Math.PI * 2); ctx.fill();
  }

  // 坐标：上边字母、左边数字
  ctx.fillStyle = 'rgba(70,45,18,.8)';
  ctx.font = '16px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let c = 0; c < SIZE; c++) ctx.fillText(String.fromCharCode(65 + c), px(c), BY - 22);
  ctx.textAlign = 'right';
  for (let r = 0; r < SIZE; r++) ctx.fillText(String(r + 1), BX - 22, py(r));
}

function drawStone(ctx, r, c, player, isLast) {
  const x = px(c), y = py(r);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.4)';
  ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
  const g = ctx.createRadialGradient(x - PR * 0.35, y - PR * 0.35, PR * 0.15, x, y, PR * 1.05);
  if (player === 1) {
    g.addColorStop(0, '#6b6b74'); g.addColorStop(0.55, '#232329'); g.addColorStop(1, '#0b0b0e');
  } else {
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#e6e6ea'); g.addColorStop(1, '#b9b9c2');
  }
  ctx.beginPath(); ctx.arc(x, y, PR, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = player === 1 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.18)';
  ctx.lineWidth = 1; ctx.stroke();

  if (isLast) {
    ctx.beginPath(); ctx.arc(x, y, PR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.restore();
}

function drawWinLine(ctx, line) {
  if (!line || line.length < 2) return;
  const a = line[0], b = line[line.length - 1];
  ctx.save();
  ctx.strokeStyle = 'rgba(255,90,60,.95)';
  ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px(a[1]), py(a[0])); ctx.lineTo(px(b[1]), py(b[0])); ctx.stroke();
  ctx.restore();
}

function drawPanel(ctx, x, y, w, h, title, lines, titleColor = '#f5c542') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(20,16,12,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 26px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x + 20, y + 40);
  ctx.font = '21px "Microsoft YaHei",sans-serif';
  lines.forEach((ln, i) => {
    ctx.fillStyle = ln.color || '#e8e2f2';
    ctx.fillText(ln.text, x + 20, y + 76 + i * 31);
  });
}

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
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.font = '18px "Microsoft YaHei",sans-serif';
  ctx.fillText('当前座位', x + 20, y + 34);

  if (seated) {
    let name = view.seatUser;
    if ([...name].length > 9) name = [...name].slice(0, 9).join('') + '…';
    ctx.fillStyle = '#7bffb0';
    ctx.font = 'bold 32px "Microsoft YaHei",sans-serif';
    ctx.fillText(name, x + 20, y + 78);
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.font = '18px "Microsoft YaHei",sans-serif';
    ctx.fillText('只听他一个人的弹幕', x + 20, y + 108);

    const bw = w - 40, bx = x + 20, by = y + h - 28;
    roundRect(ctx, bx, by, bw, 9, 5);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
    const total = view.stepTotal || 60;
    const thinking = view.turn === 2;              // 白棋 = 小汐在想
    const left = Math.max(0, Math.min(total, view.secsLeft == null ? total : view.secsLeft));
    roundRect(ctx, bx, by, Math.max(2, bw * (left / total)), 9, 5);
    ctx.fillStyle = thinking ? 'rgba(255,255,255,.25)' : (left <= 10 ? '#ff6b6b' : '#7bffb0');
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = thinking ? 'rgba(255,255,255,.5)' : (left <= 10 ? '#ff6b6b' : 'rgba(255,255,255,.75)');
    ctx.font = 'bold 19px "Microsoft YaHei",sans-serif';
    ctx.fillText(thinking ? '小汐思考中' : '剩 ' + left + ' 秒', x + w - 20, y + 108);
  } else if (over) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 30px "Microsoft YaHei",sans-serif';
    ctx.fillText('本局结束', x + 20, y + 80);
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.font = '18px "Microsoft YaHei",sans-serif';
    ctx.fillText('马上换新口令', x + 20, y + 110);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    ctx.font = 'bold 32px "Microsoft YaHei",sans-serif';
    ctx.fillText('空　座', x + 20, y + 80);
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.font = '18px "Microsoft YaHei",sans-serif';
    ctx.fillText('打出顶部口令就能上座', x + 20, y + 110);
  }
}

function drawTokenBanner(ctx, token, playing) {
  const bw = 460, bh = 104, bx = W / 2 - bw / 2, by = 6;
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
    ctx.font = '19px "Microsoft YaHei",sans-serif';
    ctx.fillText('这局打完换人', W / 2, by + 38);
    ctx.fillStyle = '#9a92a6';
    ctx.font = '17px "Microsoft YaHei",sans-serif';
    ctx.fillText('下一局会有新口令', W / 2, by + 72);
  } else {
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.font = '19px "Microsoft YaHei",sans-serif';
    ctx.fillText('打出下面几个字抢座', W / 2, by + 32);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 48px "KaiTi","STKaiti","Microsoft YaHei",serif';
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
  const lineH = 28;
  const maxRows = Math.floor((h - 50) / lineH);
  const rows = list.slice(-maxRows);
  const startY = y + h - 16 - (rows.length - 1) * lineH;
  ctx.font = '18px "Microsoft YaHei",sans-serif';
  rows.forEach((m, i) => {
    const yy = startY + i * lineH;
    const mine = seatUser && m.user === seatUser;
    let name = String(m.user || '');
    if ([...name].length > 7) name = [...name].slice(0, 7).join('') + '…';
    let text = String(m.text || '').replace(/\s+/g, ' ');
    if ([...text].length > 13) text = [...text].slice(0, 13).join('') + '…';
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
  const cx = x + w / 2, cy = y + h * 0.45;
  const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.6);
  glow.addColorStop(0, 'rgba(255,214,120,.15)');
  glow.addColorStop(0.55, 'rgba(255,180,90,.06)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 50, y - 50, w + 100, h + 100);

  let headY = y + 110;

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

  if (thinking) {
    const bw = 160, bh = 44;
    const bx = x + w / 2 - bw / 2;
    const by = Math.max(y + 6, headY - bh - 12);
    roundRect(ctx, bx, by, bw, bh, 13);
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 8, by + bh - 1);
    ctx.lineTo(x + w / 2 + 8, by + bh - 1);
    ctx.lineTo(x + w / 2, by + bh + 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2a18';
    ctx.font = 'bold 21px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('让我想想…', x + w / 2, by + bh / 2 + 1);
  }

  ctx.restore();
}

/** view: { board, lastMove, phase, message, messageColor, token, seatUser, secsLeft, stepTotal, moves, winLine } */
export function draw(ctx, view) {
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a1f14'); g.addColorStop(1, '#17110a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  drawBoardBase(ctx);

  // 棋子
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const p = view.board[r][c];
    if (!p) continue;
    const isLast = !view.winLine && view.lastMove && view.lastMove.r === r && view.lastMove.c === c;
    drawStone(ctx, r, c, p, isLast);
  }
  if (view.winLine) drawWinLine(ctx, view.winLine);

  // 标题
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f5c542';
  ctx.font = 'bold 34px "Microsoft YaHei",sans-serif';
  ctx.fillText('弹幕五子棋', 44, 60);
  ctx.fillStyle = '#9a92a6';
  ctx.font = '20px "Microsoft YaHei",sans-serif';
  ctx.fillText('抢座版', 44, 92);

  drawSeatCard(ctx, view, 44, 140, 380, 168);
  drawTokenBanner(ctx, view.token || '', view.phase === 'play' || view.phase === 'over');

  // 你执黑 / 小汐执白 图例
  const lx = 44, ly = 340;
  roundRect(ctx, lx, ly, 380, 76, 12);
  ctx.fillStyle = 'rgba(20,16,12,.7)'; ctx.fill();
  ctx.beginPath(); ctx.arc(lx + 34, ly + 38, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1a20'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#e8e2f2'; ctx.font = '20px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('你（黑先）', lx + 60, ly + 38);
  ctx.beginPath(); ctx.arc(lx + 210, ly + 38, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#f2f2f5'; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.stroke();
  ctx.fillStyle = '#e8e2f2'; ctx.fillText('小汐（白）', lx + 236, ly + 38);

  // 左下：主播形象
  drawAvatar(ctx, view.avatarImg, 44, 432, 380, 600, view.phase === 'play' && view.turn === 2);

  // 底部播报（棋盘下方，不压棋盘）
  if (view.message) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const mw = Math.min(1100, Math.max(520, view.message.length * 24 + 80));
    roundRect(ctx, W / 2 - mw / 2, 976, mw, 58, 12);
    ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fill();
    ctx.fillStyle = view.messageColor || '#ffd76a';
    ctx.font = 'bold 28px "Microsoft YaHei",sans-serif';
    ctx.fillText(view.message, W / 2, 1005);
  }

  // 右侧玩法
  const rx = 1286;
  const lines = [
    { text: view.phase === 'seat' ? '① 打顶部口令抢座' : '① 你执黑，先落子', color: '#ffd76a' },
    { text: '② 发坐标落子，两种写法都行：' },
    { text: '　 H8', color: '#8fd3ff' },
    { text: '　 8-8（先列后行）', color: '#8fd3ff' },
    { text: '③ 横竖斜连成 5 个就赢' },
    { text: '④ 每步 60 秒，超时下庄' },
    { text: '⑤ 不想下了发「认输」' },
    { text: '' },
    { text: '列 A~O 左→右，行 1~15 上→下', color: '#8fd3ff' },
  ];
  drawPanel(ctx, rx, 140, 420, 368, '玩法', lines);

  // 局势卡片（补右侧空白）
  const blackN = view.history ? view.history.filter((h) => h.player === 1).length : 0;
  const whiteN = view.history ? view.history.filter((h) => h.player === 2).length : 0;
  const last = view.history && view.history.length ? view.history[view.history.length - 1] : null;
  const stateLines = [
    { text: '黑（你）  ' + blackN + ' 子', color: '#c9d4e3' },
    { text: '白（小汐）' + whiteN + ' 子', color: '#c9d4e3' },
    { text: '上一手  ' + (last ? last.name : '—'), color: '#9a92a6' },
    { text: '', },
    { text: view.phase === 'play' ? '该你落子' : (view.phase === 'over' ? '本局结束' : '等人上座'), color: view.phase === 'play' ? '#7bffb0' : '#9a92a6' },
  ];
  drawPanel(ctx, rx, 528, 420, 254, '局势', stateLines, '#8fd3ff');

  // 右下：弹幕区
  drawChatPanel(ctx, view.chatLog, rx, 802, 420, 254, view.seatUser);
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