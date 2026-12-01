// 弹幕象棋：抢座 → 一人一局 → 小汐应招
//
// 流程：
//   ① 空座：屏幕出 2~3 字口令，观众第一个打出**完全一样**的字 → 上座
//   ② 上座：这个人下红方，弹幕直接发棋谱（炮二平五 / 马8进7）走子
//   ③ 小汐（黑方）自动应招；轮到上座者时开始计步时（默认 60 秒）
//   ④ 绝杀 / 认输 / 步时耗尽 → 结算，4 秒后回到空座，换新口令
import { initialBoard, makeMove, isInCheck, isCheckmated } from './rules.js';
import { parseMove, moveToNotation } from './notation.js';
import { bestMove } from './ai.js';
import { pickToken, normToken } from './words.js';
import { draw } from './draw.js';
import { createAvatar } from './avatar.js';

// 棋谱：可带「下棋」「走」前缀
const NOTATION_RE = /^(?:下棋|走棋|落子|走)?\s*((?:前|中|后)?(?:车|马|炮|兵|卒|相|象|仕|士|帅|将)(?:[一二三四五六七八九1-9])?(?:平|进|退)[一二三四五六七八九1-9])$/;

const STEP_MS = 60000;       // 上座者一步的限时（推流有延迟，给宽一点）
const RESULT_MS = 4000;      // 结算展示时长
const COOLDOWN_MS = 30000;   // 下庄后多久内不能再抢（让位给别人）
// 开局可走子多、算得慢（实测 4 层开局 1.5 秒会卡画面），前几手降一层
const AI_DEPTH_OPEN = 3;
const AI_DEPTH = 4;

export class Game {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.aiDepth = opts.aiDepth || AI_DEPTH;
    this.demo = !!opts.demo;

    this.cooldown = new Map();   // user -> 到期时间
    this.chatLog = [];           // 最近弹幕
    this.lastChatAt = 0;
    this.running = true;          // 后台「启动/结束」开关
    this.avatar = createAvatar(() => this.render());
    this.avatar.load();
    this.reset();
    this._timer = setInterval(() => this.tick(), 500);
  }

  /* ── 开局/重置 ───────────────────────────────────────── */
  reset() {
    this.board = initialBoard();
    this.turn = 'r';
    this.history = [];
    this.lastMove = null;
    this.phase = this.running === false ? 'stopped' : 'seat';   // seat | play | over | stopped
    this.seat = null;           // { user, since }
    this.token = pickToken();
    this.message = this.running === false ? '主播已结束，等下一局' : '打出口令，抢座位';
    this.messageColor = '#ffd76a';
    this.stepDeadline = 0;
    this.resultAt = 0;
    this._aiTimer = null;
    this.render();
  }

  /* ── 空座 → 出题 ─────────────────────────────────────── */
  toSeatPhase(msg) {
    this.board = initialBoard();
    this.turn = 'r';
    this.history = [];
    this.lastMove = null;
    this.seat = null;
    this.phase = this.running === false ? 'stopped' : 'seat';
    this.token = pickToken();
    this.stepDeadline = 0;
    this.message = msg || '打出口令，抢座位';
    this.messageColor = '#ffd76a';
    this.render();
  }

  setConn(s) { this.conn = s; this.render(); }

  /* 后台「启动 / 结束」：停播就冻结，启动就回到抢座 */
  onControl(action) {
    if (action === 'stop') {
      this.running = false;
      this.phase = 'stopped';
      this.stepDeadline = 0;
      clearTimeout(this._aiTimer);
      this.message = '主播已结束，等下一局';
      this.messageColor = '#9a92a6';
      this.render();
      return;
    }
    const wasStopped = this.phase === 'stopped';
    this.running = true;
    if (wasStopped || action === 'restart') {
      this.toSeatPhase(action === 'restart' ? '重新开局，抢座位' : '打出口令，抢座位');
    }
  }

  /* ── 弹幕入口 ─────────────────────────────────────────── */
  handleChat(user, text) {
    if (this.phase === 'stopped') return;
    const u = String(user || '').trim() || '观众';
    const raw = String(text || '');
    const t = normToken(raw);

    this.pushChat(u, raw);
    this.avatar.chat(raw);          // 不管是不是上座者，都进弹幕区

    if (this.phase === 'seat') {
      if (t === normToken(this.token)) this.takeSeat(u);
      return;
    }

    if (this.phase === 'play') {
      if (!this.seat || u !== this.seat.user) {
        // 不是上座的人：完全不碰棋局，但给个提示（20 秒最多一次，别刷屏）
        if (NOTATION_RE.test(t) && Date.now() > (this._outsiderHintAt || 0)) {
          this._outsiderHintAt = Date.now() + 20000;
          this.flashHint('现在是 ' + this.seat.user + ' 在下，等下一局');
        }
        return;
      }
      if (t === '认输' || t === '投降' || t === '不下了') { this.finish('认输', 'b'); return; }
      const m = NOTATION_RE.exec(t);
      if (!m) return;                                   // 不是棋谱就当我们没看见
      this.playSeatMove(m[1], u);
    }
  }

  /* ── 弹幕区 ───────────────────────────────────────────── */
  pushChat(user, text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return;
    this.chatLog.push({ user, text: t, at: Date.now() });
    if (this.chatLog.length > 12) this.chatLog.splice(0, this.chatLog.length - 12);
    this.render();
  }

  /* 临时提示：4 秒后把原来的播报放回去，不丢局面信息 */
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

  /* ── 上座 ─────────────────────────────────────────────── */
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
    this.board = initialBoard();
    this.turn = 'r';
    this.history = [];
    this.lastMove = null;
    this.message = '「' + this.token + '」→ ' + user + ' 上座，红方先行';
    this.messageColor = '#7bffb0';
    this.stepDeadline = Date.now() + STEP_MS;
    this.avatar.apply('开心');        // 有人上座：开心
    this.render();
  }

  /* ── 上座者走子 ───────────────────────────────────────── */
  playSeatMove(notation, user) {
    if (this.phase !== 'play' || this.turn !== 'r') return;
    const mv = parseMove(this.board, 'r', notation);
    if (!mv) {
      this.message = '「' + notation + '」走不了，换个着法';
      this.messageColor = '#ff7b6b';
      this.render();
      return;
    }
    this.applyMove(mv, 'r', user);
  }

  applyMove(mv, color, user) {
    const notation = moveToNotation(this.board, mv);
    this.history.push({ ...mv, notation, color, user });
    this.board = makeMove(this.board, mv.r, mv.c, mv.tr, mv.tc);
    this.lastMove = { r: mv.r, c: mv.c, tr: mv.tr, tc: mv.tc };

    const enemy = color === 'r' ? 'b' : 'r';
    if (isCheckmated(this.board, enemy)) {
      this.finish(color === 'r' ? '绝杀' : '被将死', color);
      return;
    }

    const checked = isInCheck(this.board, enemy);
    this.message = (color === 'r' ? '红方 ' : '小汐 ') + notation + (checked ? '，将军！' : '');
    this.messageColor = checked ? '#ff7b6b' : '#ffd76a';
    this.turn = enemy;

    if (enemy === 'b') {
      this.stepDeadline = 0;             // 等小汐想，不计步时
      this.render();
      this._aiTimer = setTimeout(() => this.aiMove(), 550);
    } else {
      // 轮到上座者：开始计步时
      this.stepDeadline = Date.now() + STEP_MS;
      this.render();
    }
  }

  aiMove() {
    this._aiTimer = null;
    if (this.phase !== 'play' || this.turn !== 'b') return;
    // 前 6 手用浅层搜索：开局可走子最多，4 层要 1.5 秒，会把画面和倒计时卡住
    const depth = this.history.length < 6 ? AI_DEPTH_OPEN : this.aiDepth;
    const mv = bestMove(this.board, 'b', depth);
    if (!mv) { this.finish('无子可动', 'r'); return; }
    this.applyMove(mv, 'b', '小汐');
  }

  /* ── 结束 ─────────────────────────────────────────────── */
  finish(reason, winner) {
    const u = this.seat ? this.seat.user : '';
    this.phase = 'over';
    this.resultAt = Date.now() + RESULT_MS;
    this.stepDeadline = 0;
    if (winner === 'r') {
      this.message = u + ' 赢了小汐！' + (reason === '认输' ? '' : '（' + reason + '）');
      this.messageColor = '#7bffb0';
      this.avatar.apply('难过', true);    // 小汐输了：难过
    } else {
      this.message = u ? (u + ' 输给小汐，' + reason) : ('小汐胜，' + reason);
      this.messageColor = '#ff9a6b';
      this.avatar.apply('开心', true);    // 小汐赢了：开心
    }
    if (u) this.cooldown.set(u, Date.now() + COOLDOWN_MS);
    this.render();
  }

  /* ── 心跳：步时倒计时 + 结算后换座 ───────────────────── */
  tick() {
    if (this.phase === 'stopped') return;
    if (this.phase === 'over' && Date.now() >= this.resultAt) {
      this.toSeatPhase('打出口令，抢座位');
      return;
    }
    if (this.phase === 'play' && this.stepDeadline && Date.now() > this.stepDeadline) {
      this.finish('步时用完', 'b');
      return;
    }
    // 只在秒数变化时重画：500ms 全屏重绘在 OBS 里很费 CPU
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
      turn: this.turn,
      phase: this.phase,
      message: this.message,
      messageColor: this.messageColor,
      token: this.token,
      seatUser: this.seat ? this.seat.user : '',
      secsLeft: secs,
      stepTotal: Math.round(STEP_MS / 1000),
      moves: this.history.length,
      chatLog: this.chatLog,
      avatarImg: this.avatar.img,
      emotionName: this.avatar.name,
    });
  }

  start() { this.render(); }
}
