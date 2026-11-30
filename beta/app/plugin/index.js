/**
 * 小汐AI直播平台 · 插件 Host 半边。
 *
 * 除了给面板用，还负责**看住本地直播服务**：
 *   GET  /live-agent/status   → 服务在不在跑
 *   POST /live-agent/start    → 起一个（后台，不占终端）
 *   POST /live-agent/stop     → 停掉
 *
 * 服务本身是零依赖的 xiaoxi-live/server.mjs，这里负责拉起 supervisor.mjs（守护 + 自动重启）。
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const name = 'live-agent';
export const inject = ['webServer'];

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8792;

// 「本次 DSH 会话里用户点过启动」：只有它为 true，巡检才允许在崩溃后恢复。
// 放内存不放磁盘，所以重开 DSH 一定回到「不动手就不启动」。
let sessionStarted = false;

/** 直播服务目录：环境变量 > 插件目录旁的 agent-path.txt > 默认猜测 */
function agentDir() {
  const fromEnv = String(process.env.LIVE_AGENT_DIR || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const line = readFileSync(path.join(DIR, 'agent-path.txt'), 'utf8').trim();
    if (line) return line;
  } catch { /* 没配就用默认 */ }
  return path.join(DIR, '..', 'xiaoxi-live');
}

/**
 * 找一台机器上能用的 node.exe。
 *
 * 客户机不一定装了 Node，也不一定装在 Program Files（可能走 winget 用户目录、
 * nvm、便携版，或者只装了 DSH —— DSH 自己带一份 node 运行时）。
 * 按「环境变量 > 包内 runtime > DSH 自带运行时 > 常见安装位置 > PATH」逐个试。
 */
export function findNodeBin() {
  const trails = [];
  const env = String(process.env.LIVE_AGENT_NODE || '').trim();
  if (env) trails.push(env);

  const dir = agentDir();
  trails.push(path.join(dir, 'runtime', 'node.exe'), path.join(dir, 'node.exe'));

  // DSH 自带的 node 运行时（~/.dsh/dsh-runtimes/<运行时>/dependencies/node/...），取最新的一个
  const dshHome = String(process.env.DSH_HOME || '').trim() || path.join(os.homedir(), '.dsh');
  try {
    const root = path.join(dshHome, 'dsh-runtimes');
    for (const d of readdirSync(root).sort().reverse()) {
      trails.push(path.join(root, d, 'dependencies', 'node', 'bin', 'node.exe'));
      trails.push(path.join(root, d, 'dependencies', 'node', 'node.exe'));
    }
  } catch { /* 没装 DSH 运行时 */ }

  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  trails.push(path.join(pf, 'nodejs', 'node.exe'));
  trails.push(path.join(pf86, 'nodejs', 'node.exe'));
  if (process.env.LOCALAPPDATA) trails.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'nodejs', 'node.exe'));
  trails.push(path.join(String(process.env.NVM_SYMLINK || ''), 'node.exe'));
  trails.push(path.join(String(process.env.APPDATA || ''), 'nvm', 'node.exe'));

  // nvm-windows 的版本目录：%APPDATA%\nvm\v22.11.0\node.exe
  try {
    const nvm = String(process.env.NVM_HOME || '').trim() || path.join(String(process.env.APPDATA || ''), 'nvm');
    for (const d of readdirSync(nvm).sort().reverse()) {
      if (/^v\d/i.test(d)) trails.push(path.join(nvm, d, 'node.exe'));
    }
  } catch { /* 没用 nvm */ }

  for (const p of String(process.env.PATH || '').split(path.delimiter)) {
    if (p) trails.push(path.join(p, 'node.exe'));
  }

  for (const t of trails) {
    try { if (t && existsSync(t)) return t; } catch { /* 路径非法就跳过 */ }
  }
  return '';
}

const SERVER = () => path.join(agentDir(), 'supervisor.mjs');   // 守护进程：更新后自动重启
const PID_FILE = () => path.join(agentDir(), '.server.pid');

async function probe(timeoutMs = 1500) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/state`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

function readPid() {
  try { return Number(readFileSync(PID_FILE(), 'utf8').trim()) || 0; } catch { return 0; }
}

function pidAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function status() {
  const state = await probe();
  const pid = readPid();
  return {
    running: Boolean(state),
    pid: state ? pid : (pidAlive(pid) ? pid : 0),
    port: PORT,
    dir: agentDir(),
    source: state?.source?.type || '',
    stats: state?.stats
      ? { received: state.stats.received, replied: state.stats.replied, avg: state.stats.latency?.avg || 0 }
      : null
  };
}

async function start() {
  sessionStarted = true;   // 本次会话用户明确要它跑
  // 用户点「启动」= 明确要服务运行：先清掉上次的粘性停止标记
  try { unlinkSync(path.join(agentDir(), 'stop.flag')); } catch { /* 没有就算了 */ }
  const already = await probe(800);
  if (already) {
    // 已经在跑，用户又点了启动 = 确认要它跑
    try { writeFileSync(path.join(agentDir(), 'run.flag'), 'run', 'utf8'); } catch { /* ignore */ }
    return { ok: true, already: true, ...(await status()) };
  }

  /** 启动失败时把停止标记放回去：否则巡检会每分钟重试一个根本起不来的服务 */
  const failBack = (msg) => {
    try { writeFileSync(path.join(agentDir(), 'stop.flag'), 'stop', 'utf8'); } catch { /* ignore */ }
    return { ok: false, error: msg };
  };

  const server = SERVER();
  if (!existsSync(server)) {
    return failBack(`找不到 ${server}（改插件目录下的 agent-path.txt 指向 xiaoxi-live 目录）`);
  }

  // 注意：不能用 process.execPath —— 在 DSH 里它是 DSH 自己的 exe，
  // 会把服务当成第二个 DSH 进程跑（实测踩过），还可能被当成主程序误杀。
  const nodeBin = findNodeBin();
  if (!nodeBin) {
    return failBack(
      '没找到 node.exe：这台机器还没装 Node.js。装个 LTS 版（https://nodejs.org）重开一次就行；'
        + '也可以把 node.exe 放进程序目录的 runtime\\ 下，或设环境变量 LIVE_AGENT_NODE 指过去'
    );
  }
  const probeVer = spawnSync(nodeBin, ['-v'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  const verStr = String((probeVer.stdout || '').trim() || (probeVer.stderr || '').trim() || '');
  const major = Number((verStr.match(/^v(\d+)/) || [])[1] || 0);
  if (!major) {
    return failBack(`这个 node 跑不起来：${nodeBin}（${probeVer.error ? probeVer.error.message : '没输出版本号'}）`);
  }
  if (major < 18) {
    return failBack(`Node 版本太低（${verStr}），需要 v18 以上，去 https://nodejs.org 装个新版`);
  }

  const child = spawn(nodeBin, ['supervisor.mjs', '--hidden'], {
    cwd: agentDir(),
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env }
  });
  child.unref();
  try { writeFileSync(PID_FILE(), String(child.pid), 'utf8'); } catch { /* 只读目录就算了 */ }

  // 等它真的能响应，最多 15 秒
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (await probe(800)) {
      // 确实起来了，才记下「用户要它跑」：之后意外退出才允许巡检恢复
      try { writeFileSync(path.join(agentDir(), 'run.flag'), 'run', 'utf8'); } catch { /* ignore */ }
      return { ok: true, started: true, pid: child.pid, ...(await status()) };
    }
  }
  return { ok: false, error: '进程起来了但 15 秒内没响应，看看 xiaoxi-live 目录下有没有报错' };
}

async function stop() {
  // 先落粘性停止标记：即使后面 PID 对不上，supervisor 轮询也会自己停
  try { writeFileSync(path.join(agentDir(), 'stop.flag'), 'stop', 'utf8'); } catch { /* ignore */ }
  // 同时清掉「用户要它跑」的标记：下次 DSH 启动/巡检不再自动拉起
  try { unlinkSync(path.join(agentDir(), 'run.flag')); } catch { /* 没文件 */ }
  const pid = readPid();
  const state = await probe(800);
  if (!state && !pidAlive(pid)) {
    try { unlinkSync(PID_FILE()); } catch { /* 没文件 */ }
    return { ok: true, already: true, running: false };
  }
  if (pid) {
    // Windows 上用 taskkill 把子进程一起收掉
    try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }); }
    catch { try { process.kill(pid); } catch { /* 已经没了 */ } }
  }
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 400));
    if (!(await probe(600))) {
      try { unlinkSync(PID_FILE()); } catch { /* ignore */ }
      return { ok: true, stopped: true, running: false };
    }
  }
  return { ok: false, error: '进程还在响应，可能不是它（端口被别的程序占着）' };
}

/** 转发到本地直播服务 */
async function callService(pathname, method = 'GET', body) {
  try {
    const opt = { method, signal: AbortSignal.timeout(180000) };
    if (body !== undefined) {
      opt.headers = { 'content-type': 'application/json' };
      opt.body = JSON.stringify(body);
    }
    const r = await fetch(`http://127.0.0.1:${PORT}${pathname}`, opt);
    const text = await r.text();
    try { return JSON.parse(text); } catch { return { ok: r.ok, error: text.slice(0, 300) }; }
  } catch (e) {
    return { ok: false, error: (e && e.message) || '连不上本地服务' };
  }
}

function json(res, code, body) {
  try {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  } catch { /* 连接已断 */ }
}

async function handler(req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const p = url.pathname.replace(/^\/live-agent/, '') || '/';

  if (p === '/status' && req.method === 'GET') return json(res, 200, await status());

  // 更新：转发给本地服务（官方源写死在服务里，客户不用填地址）
  if (p === '/version' && req.method === 'GET') return json(res, 200, await callService('/api/update', 'GET'));
  if (p === '/update/check' && req.method === 'POST') return json(res, 200, await callService('/api/update/check', 'POST', {}));
  if (p === '/update/apply' && req.method === 'POST') return json(res, 200, await callService('/api/update/apply', 'POST', {}));
  if (p === '/start' && req.method === 'POST') return json(res, 200, await start());
  if (p === '/stop' && req.method === 'POST') return json(res, 200, await stop());
  return json(res, 404, { ok: false, error: 'no route' });
}

  /** 只在「本次会话用户点过启动」时才恢复；否则一动都不动（重开 DSH 绝不自动拉起） */
  async function ensureService() {
    if (!sessionStarted) return;
    if (!existsSync(path.join(agentDir(), 'run.flag'))) return;
    if (existsSync(path.join(agentDir(), 'stop.flag'))) return;
    if (await probe(1200)) return;
    try { await start(); } catch { /* 拉不起来等用户手动点 */ }
  }

export function apply(ctx) {
  const mount = (tries = 0) => {
    let ws = null;
    try { ws = (typeof ctx.get === 'function' ? ctx.get('webServer') : null) ?? ctx.webServer; } catch { ws = null; }
    if (!ws || typeof ws.register !== 'function') {
      if (tries < 150) setTimeout(() => mount(tries + 1), 2000);
      return;
    }
    try {
      ctx.effect(
        () => ws.register({ kind: 'prefix', path: '/live-agent', handler }),
        'live-agent: service control routes'
      );
    } catch { /* 挂不上也不影响客户端面板 */ }
  };
  mount();
  // 注意：这里**不再**在插件加载时拉起服务。
  // 只有用户在面板点「启动」（start）之后，下面的巡检才会在服务意外退出时恢复。
  setInterval(() => { ensureService(); }, 60000).unref?.();
}
