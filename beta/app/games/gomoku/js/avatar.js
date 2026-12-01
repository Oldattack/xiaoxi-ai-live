// 主播表情：复用平台的 config.emotions（name / sprite / priority / holdMs / keywords）
//
// sprite 解析优先级：
//   1) 客户为该表情单独配的 avatar.sources[sprite]（可能是 .webm 视频，也可能是 png）
//   2) 内置默认：idle→idle.png  welcome→happy.png  angry→angry.png  sad→sad.png  gift→happy.png
//
// 视频表情用 <video> 元素承载，canvas 每帧 drawImage 画上去（<img> 加载 webm 一定失败）。
export const DEFAULT_SPRITE = {
  idle: '/sprites_hd/idle.png',
  welcome: '/sprites_hd/happy.png',
  angry: '/sprites_hd/angry.png',
  sad: '/sprites_hd/sad.png',
  gift: '/sprites_hd/happy.png',
};

const FALLBACK_EMOTIONS = [
  { name: '平静', sprite: 'idle', priority: 0, holdMs: 4200, keywords: '' },
  { name: '开心', sprite: 'welcome', priority: 1, holdMs: 4200, keywords: '哈哈,笑死,好可爱,好看,厉害,666,绝了,谢谢,加油' },
  { name: '生气', sprite: 'angry', priority: 4, holdMs: 6000, keywords: '丑,难听,闭嘴,滚,傻,蠢,垃圾,骗子,举报,恶心,无语,服了' },
  { name: '难过', sprite: 'sad', priority: 3, holdMs: 6000, keywords: '难过,伤心,不开心,失落,孤单,再见,晚安' },
];

function isVideoSrc(u) { return /\.(mp4|webm)(\?|$)/i.test(String(u || '')); }

/** 元素能不能画：img 看 complete，video 看 readyState */
export function avatarReady(el) {
  if (!el) return false;
  if (el.tagName === 'VIDEO') return el.readyState >= 2 && el.videoWidth > 0;
  return el.complete && el.naturalWidth > 0;
}

export function avatarSize(el) {
  if (!el) return { w: 0, h: 0 };
  if (el.tagName === 'VIDEO') return { w: el.videoWidth, h: el.videoHeight };
  return { w: el.naturalWidth, h: el.naturalHeight };
}

export function createAvatar(onChange) {
  const st = {
    emotions: FALLBACK_EMOTIONS,
    sources: {},
    base: '/sprites_hd/idle.png',
    curName: '平静',
    priority: 0,
    until: 0,
    img: new Image(),
    video: null,
    useVideo: false,
    bad: new Set(),
  };
  const fire = () => { try { onChange && onChange(); } catch { } };

  st.img.onload = fire;
  st.img.onerror = () => {
    if (st.img.getAttribute('data-fallback') !== '1') {
      st.img.setAttribute('data-fallback', '1');
      st.img.src = '/sprites_hd/normal.png';
    }
  };
  st.img.src = st.base;

  function findEmotion(name) {
    return st.emotions.find((e) => e.name === name) || null;
  }

  function spriteUrl(sprite) {
    const custom = st.sources && st.sources[sprite];
    if (custom && !st.bad.has(custom)) return custom;
    if (sprite === 'idle') return st.base || DEFAULT_SPRITE.idle;
    return DEFAULT_SPRITE[sprite] || DEFAULT_SPRITE.idle;
  }

  function stopVideo() {
    if (!st.video) return;
    try { st.video.pause(); } catch { }
  }

  function playVideo(url) {
    if (!st.video) {
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
      v.setAttribute('playsinline', '');
      v.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      document.body.appendChild(v);
      v.addEventListener('loadeddata', () => {
        st.useVideo = true;
        startLoop();
        fire();
      });
      v.addEventListener('error', () => {
        // 这个视频播不了 → 记下来，退回静态图
        st.bad.add(url);
        st.useVideo = false;
        st.img.removeAttribute('data-fallback');
        st.img.src = DEFAULT_SPRITE.idle;
        fire();
      });
      st.video = v;
    }
    const v = st.video;
    if (v.getAttribute('data-src') !== url) {
      v.setAttribute('data-src', url);
      v.src = url;
    }
    const p = v.play();
    if (p && p.catch) p.catch(() => { /* 自动播放被拦，等用户交互也不影响画面 */ });
    st.useVideo = true;
  }

  // 视频播放时持续重绘（限制到 ~15fps，省 CPU）
  let loopOn = false;
  function startLoop() {
    if (loopOn) return;
    loopOn = true;
    let last = 0;
    const step = () => {
      if (!st.useVideo) { loopOn = false; return; }
      const t = Date.now();
      if (t - last > 66) { last = t; fire(); }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** 切换表情：高优先级没结束前，低优先级打不断 */
  function apply(name, force) {
    const def = findEmotion(name) || { name, sprite: 'idle', priority: 0, holdMs: 4200 };
    const now = Date.now();
    if (now < st.until && !force && (def.priority || 0) < st.priority) return false;

    st.curName = def.name;
    st.priority = def.priority || 0;
    st.until = now + (def.holdMs || 4200);

    const url = spriteUrl(def.sprite);
    if (isVideoSrc(url)) {
      playVideo(url);
    } else {
      stopVideo();
      st.useVideo = false;
      st.img.removeAttribute('data-fallback');
      if (st.img.src.indexOf(url) < 0) st.img.src = url;
    }

    const ms = def.holdMs || 4200;
    clearTimeout(st._t);
    st._t = setTimeout(() => { if (Date.now() >= st.until) apply('平静', true); }, ms + 40);
    return true;
  }

  /** 弹幕命中触发词就换表情（和直播画面同一套词表） */
  function chat(text) {
    const t = String(text || '');
    if (!t) return null;
    let hit = null;
    for (const e of st.emotions) {
      if (!e.keywords || e.name === '平静') continue;
      const kws = String(e.keywords).split(/[,，、\s]+/).filter(Boolean);
      if (kws.some((k) => k && t.indexOf(k) >= 0)) {
        if (!hit || (e.priority || 0) > (hit.priority || 0)) hit = e;
      }
    }
    if (hit) { apply(hit.name); return hit.name; }
    return null;
  }

  /** 拉设置里的表情表 + 立绘地址，并预加载静态图 */
  async function load() {
    try {
      const r = await fetch('/api/state', { cache: 'no-store' });
      if (r.ok) {
        const stx = await r.json();
        const cfg = (stx && stx.config) || {};
        if (Array.isArray(cfg.emotions) && cfg.emotions.length) st.emotions = cfg.emotions;
        const av = cfg.avatar || {};
        if (av.sources && typeof av.sources === 'object') st.sources = av.sources;
        if (av.model) st.base = av.model;
      }
    } catch { /* 用内置默认 */ }

    const urls = new Set([st.base, DEFAULT_SPRITE.idle]);
    for (const e of st.emotions) {
      const u = spriteUrl(e.sprite || 'idle');
      if (!isVideoSrc(u)) urls.add(u);
    }
    for (const u of urls) { try { const im = new Image(); im.src = u; } catch { } }

    st.img.src = spriteUrl('idle');
  }

  return {
    st, apply, chat, load,
    get el() { return st.useVideo && avatarReady(st.video) ? st.video : st.img; },
    get img() { return this.el; },
    get name() { return st.curName; },
    get emotions() { return st.emotions; },
  };
}
