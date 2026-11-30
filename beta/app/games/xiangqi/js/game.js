// 弹幕象棋：游戏状态 + 弹幕指令 + AI 应招
import { initialBoard, cloneBoard, makeMove, isInCheck, isCheckmated } from './rules.js';
import { parseMove, moveToNotation } from './notation.js';
import { bestMove } from './ai.js';
import { draw } from './draw.js';

const NOTATION_RE = /(?:前|中|后)?(?:车|马|炮|兵|卒|相|象|仕|士|帅|将)(?:[一二三四五六七八九1-9])?(?:平|进|退)[一二三四五六七八九1-9]/;

export class Game {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.aiDepth = opts.aiDepth || 4;
    this.demo = !!opts.demo;
    this.board = initialBoard();
    this.turn = 'r';
    this.history = [];
    this.lastMove = null;
    this.phase = 'idle';       // idle | thinking | over
    this.message = '红方（观众）先走';
    this.messageColor = '#ffd76a';
    this.undoStack = [];       // { board, historyLen }
    this._aiTimer = null;
  }

  setConn(s) { this.conn = s; this.render(); }

  restart() {
    this.board = initialBoard();
    this.turn = 'r';
    this.history = [];
    this.lastMove = null;
    this.phase = 'idle';
    this.undoStack = [];
    this.message = '重新开局，红方（观众）先走';
    this.messageColor = '#ffd76a';
    this.render();
  }

  undo() {
    if (this.phase === 'thinking') return;
    if (!this.undoStack.length) {
      this.message = '没有可悔的棋'; this.messageColor = '#ff7b6b'; this.render(); return;
    }
    const snap = this.undoStack.pop();
    this.board = snap.board;
    this.history.length = snap.historyLen;
    this.turn = 'r';
    this.phase = 'idle';
    this.lastMove = this.history.length ? this.history[this.history.length - 1] : null;
    this.message = '已悔棋，红方重新走';
    this.messageColor = '#ffd76a';
    this.render();
  }

  handleChat(user, text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (/^(?:象棋重开|重开|重新开局|新开局)$/.test(t)) { this.restart(); return; }
    if (/^(?:象棋悔棋|悔棋|退回)$/.test(t)) { this.undo(); return; }
    if (this.phase !== 'idle' || this.turn !== 'r') return;
    const nm = NOTATION_RE.exec(t);
    if (!nm) return;
    const mv = parseMove(this.board, 'r', nm[0]);
    if (!mv) {
      this.message = '「' + nm[0] + '」走不了，换个着法';
      this.messageColor = '#ff7b6b';
      this.render();
      return;
    }
    this.undoStack.push({ board: cloneBoard(this.board), historyLen: this.history.length });
    this.applyMove(mv, 'r', user);
  }

  applyMove(mv, color, user) {
    const notation = moveToNotation(this.board, mv);
    this.history.push({ ...mv, notation, color, user });
    this.board = makeMove(this.board, mv.r, mv.c, mv.tr, mv.tc);
    this.lastMove = { r: mv.r, c: mv.c, tr: mv.tr, tc: mv.tc };

    const enemy = color === 'r' ? 'b' : 'r';
    const who = color === 'r' ? '红方' : '黑方';
    if (isCheckmated(this.board, enemy)) {
      this.phase = 'over';
      this.turn = null;
      this.message = who + '绝杀！' + (color === 'r' ? '观众' : '小汐') + '胜';
      this.messageColor = '#ffd76a';
      this.render();
      return;
    }
    this.message = who + ' ' + notation + (isInCheck(this.board, enemy) ? '，将军！' : '');
    this.messageColor = isInCheck(this.board, enemy) ? '#ff7b6b' : '#ffd76a';
    this.turn = enemy;

    if (enemy === 'b') {
      this.phase = 'thinking';
      this.render();
      this._aiTimer = setTimeout(() => this.aiMove(), 650);
    } else {
      this.phase = 'idle';
      this.render();
    }
  }

  aiMove() {
    this._aiTimer = null;
    if (this.phase !== 'thinking') return;
    const mv = bestMove(this.board, 'b', this.aiDepth);
    if (!mv) { this.phase = 'idle'; this.render(); return; }
    this.phase = 'idle';
    this.applyMove(mv, 'b', '小汐');
  }

  render() {
    draw(this.ctx, {
      board: this.board,
      lastMove: this.lastMove,
      turn: this.turn,
      phase: this.phase,
      message: this.message,
      messageColor: this.messageColor,
      statusText: '红 ' + this.history.filter((h) => h.color === 'r').length + ' 手 · 黑 ' + this.history.filter((h) => h.color === 'b').length + ' 手',
    });
  }

  start() {
    this.render();
  }
}
