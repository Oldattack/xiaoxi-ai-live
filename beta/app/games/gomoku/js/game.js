// 弹幕五子棋：抢座 → 一人一局 → 小汐应招
import { SIZE, EMPTY, BLACK, WHITE, createBoard, winLine, isFull, bestMove, parseCell, cellName } from './gomoku.js';
import { pickToken, normToken } from './words.js';
import { draw } from './draw.js';

const STEP_MS = 60000;       // 上座者一步的限时（推流有延迟，给宽一点）
const RESULT_MS = 4000;
const COOLDOWN_MS = 30000;

export class Game {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cooldown = new Map();
    this.chatLog = [];            // 最近弹幕
    this.reset();
    this._timer = setInterval(() => this.tick(), 500);
  }

  reset() {
    this.board = createBoard();
    this.turn = BLACK;
    this.history = [];
    this.lastMove = null;
    this.win = null;               // 连成的坐标
    this.phase = 'seat';
    this.seat = null;
    this.token = pickToken();
    this.message = '打出口令，抢座位';
    this.messageColor = '#ffd76a';
    this.stepDeadline = 0;
    this.resultAt = 0;
    this._aiTimer = null;
    this.render();
  }

  toSeatPhase(msg) {
    this.board = createBoard();
    this.turn = BLACK;
    this.history = [];
    this.lastMove = null;
    this.win = null;
    this.seat = null;
    this.phase = 'seat';
    this.token = pickToken();
    this.stepDeadline = 0;
    this.message = msg || '打出口令，抢座位';
    this.messageColor = '#ffd76a';
    this.render();
  }

  setConn(s) { this.conn = s; this.render(); }

  handleChat(user, text) {
    const u = String(user || '').trim() || '观众';
    const raw = String(text || '');
    const t = normToken(raw);

    this.pushChat(u, raw);          // 不管是不是上座者，都进弹幕区

    if (this.phase === 'seat') {
      if (t === normToken(this.token)) this.takeSeat(u);
      return;
    }

    if (this.phase === 'play') {
      if (!this.seat || u !== this.seat.user) {
        const cell = parseCell(t) || parseCell(raw);
        if (cell && Date.now() > (this._outsiderHintAt || 0)) {
          this._outsiderHintAt = Date.now() + 20000;
          this.flashHint('现在是 ' + this.seat.user + ' 在下，等下一局');
        }
        return;
      }
      if (t === '认输' || t === '投降' || t === '不下了') { this.finish('认输', WHITE); return; }
      const cell = parseCell(t) || parseCell(raw);
      if (!cell) return;
      this.playSeatMove(cell.r, cell.c, u);
    }
  }

  pushChat(user, text) {
    const t = String(text || '').replace(/\\s+/g, ' ').trim();
    if (!t) return;
    this.chatLog.push({ user, text: t, at: Date.now() });
    if (this.chatLog.length > 12) this.chatLog.splice(0, this.chatLog.length - 12);
    this.render();
  }

  flashHint(text) {
    const prevMsg = this.message, prevColor = this.messageColor;
    this.message = text;
    this.messageColor = '#ff9a6b';
    this.render();
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => {
      if (this.message === text) { this.message = prevMsg; this.messageColor = prevColor; this.render(); }
    }, 4000);
  }

  takeSeat(user) {
    const until = this.cooldown.get(user) || 0;
    if (Date.now() < until) {
      this.message = user + ' 刚下过，先让别人';
      this.messageColor = '#ff9a6b';
      this.render();
      return;
    }
    this.seat = { user, since: Date.now() };
    this.phase = 'play';
    this.board = createBoard();
    this.turn = BLACK;
    this.history = [];
    this.lastMove = null;
    this.win = null;
    this.message = '「' + this.token + '」→ ' + user + ' 上座，黑棋先行';
    this.messageColor = '#7bffb0';
    this.stepDeadline = Date.now() + STEP_MS;
    this.render();
  }

  playSeatMove(r, c, user) {
    if (this.phase !== 'play' || this.turn !== BLACK) return;
    if (this.board[r][c] !== EMPTY) {
      this.message = cellName(r, c) + ' 已经有子了';
      this.messageColor = '#ff7b6b';
      this.render();
      return;
    }
    this.place(r, c, BLACK, user);
  }

  place(r, c, player, user) {
    this.board[r][c] = player;
    this.history.push({ r, c, player, user, name: cellName(r, c) });
    this.lastMove = { r, c };

    const w = winLine(this.board, r, c);
    if (w) {
      this.win = w;
      this.finish(player === BLACK ? '五连' : '被小汐五连', player === BLACK ? BLACK : WHITE);
      return;
    }
    if (isFull(this.board)) { this.finish('棋盘下满', 0); return; }

    if (player === BLACK) {
      this.message = user + ' 下 ' + cellName(r, c);
      this.messageColor = '#ffd76a';
      this.turn = WHITE;
      this.stepDeadline = 0;
      this.render();
      this._aiTimer = setTimeout(() => this.aiMove(), 500);
    } else {
      this.message = '小汐 下 ' + cellName(r, c);
      this.messageColor = '#c9d4e3';
      this.turn = BLACK;
      this.stepDeadline = Date.now() + STEP_MS;
      this.render();
    }
  }

  aiMove() {
    this._aiTimer = null;
    if (this.phase !== 'play' || this.turn !== WHITE) return;
    const mv = bestMove(this.board, WHITE);
    if (!mv) { this.finish('无子可下', BLACK); return; }
    this.place(mv.r, mv.c, WHITE, '小汐');
  }

  finish(reason, winner) {
    const u = this.seat ? this.seat.user : '';
    this.phase = 'over';
    this.resultAt = Date.now() + RESULT_MS;
    this.stepDeadline = 0;
    if (winner === BLACK) {
      this.message = u + ' 赢了小汐！' + (reason === '认输' ? '' : '（' + reason + '）');
      this.messageColor = '#7bffb0';
    } else if (winner === WHITE) {
      this.message = (u || '观众') + ' 输给小汐，' + reason;
      this.messageColor = '#ff9a6b';
    } else {
      this.message = '平局（' + reason + '）';
      this.messageColor = '#ffd76a';
    }
    if (u) this.cooldown.set(u, Date.now() + COOLDOWN_MS);
    this.render();
  }

  tick() {
    if (this.phase === 'over' && Date.now() >= this.resultAt) {
      this.toSeatPhase('打出口令，抢座位');
      return;
    }
    if (this.phase === 'play' && this.stepDeadline && Date.now() > this.stepDeadline) {
      this.finish('步时用完', WHITE);
      return;
    }
    if (this.phase === 'play') {
      const s = this.secsLeft();
      if (s !== this._lastSecs) { this._lastSecs = s; this.render(); }
    }
  }

  secsLeft() {
    if (this.phase !== 'play' || !this.stepDeadline) return null;
    return Math.max(0, Math.ceil((this.stepDeadline - Date.now()) / 1000));
  }

  render() {
    const secs = this.secsLeft();
    this._lastSecs = secs;
    draw(this.ctx, {
      board: this.board,
      lastMove: this.lastMove,
      phase: this.phase,
      turn: this.turn,
      message: this.message,
      messageColor: this.messageColor,
      token: this.token,
      seatUser: this.seat ? this.seat.user : '',
      secsLeft: secs,
      stepTotal: Math.round(STEP_MS / 1000),
      moves: this.history.length,
      history: this.history,
      chatLog: this.chatLog,
      winLine: this.win,
    });
  }

  start() { this.render(); }
}
