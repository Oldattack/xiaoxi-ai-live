import { Game } from './game.js';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const game = new Game(canvas, {
  demo: q.has('demo'),
  aiDepth: Number(q.get('depth')) || 6,
});
window.__xq = game;
game.start();

// 后台如果已经「结束」，进来就是停播态
fetch('/api/state', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null))
  .then((st) => {
    const g = st && st.config && st.config.games && st.config.games['xiangqi'];
    if (g && g.running === false) game.onControl('stop');
  })
  .catch(() => {});

function connect(url) {
  let es;
  try { es = new EventSource(url); } catch (e) { return; }
  es.onopen = () => game.setConn('on');
  es.onerror = () => game.setConn('off');
  es.onmessage = (ev) => {
    let d;
    try { d = JSON.parse(ev.data); } catch { return; }
    if (!d) return;
    if (d.kind === 'chat') game.handleChat(d.user, d.text);
    else if (d.kind === 'game' && d.name === 'xiangqi') game.onControl(d.action);
  };
}

if (!game.demo && !q.has('nosse')) {
  connect(q.get('events') || '/events');
}

console.log('[弹幕象棋] 已启动', game.demo ? '(演示)' : '(等待弹幕)');
