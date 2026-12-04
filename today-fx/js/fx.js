// 天上路过的东西（12-04 他要「画画时不定时出现彩虹、流星、飞鸟」，B 档破例，只做网页）
//
// 规矩（12-04 跟他说好的）：
// - 只在天上：按照片算出哪里是云，过客从云后面过（画在线的下面，盖不住你画的）；
// - 下了第一笔才开始，停笔 2.5 秒以后才来；画框得在屏幕上、页面在前台；一回之后隔 35–70 秒；
// - 稀有：一次打开最多 6 回，彩虹最多 1 回，流星最多 3 回；流星只在看的人当地晚上（19 点到 5 点）；
// - 照片里没多少蓝天（阴天、满天云）就不放；系统开了「减少动态效果」一律不放；
// - 画完点 Done，一只鸟从你的画里飞出去（这只在云前面）。
// 测试：?fx=birds | rainbow | meteor | flyout | all —— 不用下笔，载入后就轮着放（这样的访问不计数）。

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const INK = '28, 34, 48';

// ---------- 读照片：哪里是蓝天、哪里是云（和 world.js 一样的判法：偏蓝、够亮的是天） ----------
function analyse(photo) {
  const gw = 96, A = photo.naturalWidth / photo.naturalHeight, gh = Math.max(8, Math.round(gw / A));
  const c = mk(gw, gh), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(photo, 0, 0, gw, gh);
  const d = g.getImageData(0, 0, gw, gh).data, n = gw * gh, sky = new Float32Array(n), m = g.createImageData(gw, gh);
  let skyN = 0;
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
    const s = smooth(12, 40, b - (r + gg) / 2) * smooth(45, 95, b);
    sky[i] = s; if (s > 0.6) skyN++;
    m.data[i * 4] = m.data[i * 4 + 1] = m.data[i * 4 + 2] = 255;
    m.data[i * 4 + 3] = Math.round(255 * smooth(0.12, 0.45, 1 - s));   // 云：不透明，等会儿拿它把过客「挖掉」
  }
  g.putImageData(m, 0, 0);
  // 每一行有多少天（鸟挑天多的高度飞），左右两半哪边天多（彩虹挂那边）
  const rows = [], half = [0, 0];
  for (let y = 0; y < gh; y++) {
    let s = 0; for (let x = 0; x < gw; x++) { const v = sky[y * gw + x]; s += v; if (y < gh * 0.75) half[x < gw / 2 ? 0 : 1] += v; }
    rows.push(s / gw);
  }
  return { mask: c, rows, half, skyFrac: skyN / n };
}

// 在天多的高度里挑一行（v：0 顶 1 底），只看上面 70%
function skyRow(info) {
  const n = info.rows.length, ok = [];
  for (let y = Math.floor(n * 0.06); y < n * 0.7; y++) if (info.rows[y] > 0.55) ok.push((y + 0.5) / n);
  return ok.length ? ok[Math.floor(Math.random() * ok.length)] : 0.15;
}

// ---------- 一只鸟：两道弧，翅尖跟着扇 ----------
function bird(g, x, y, s, flap, alpha = 0.85) {
  const tip = s * (0.05 - 0.5 * flap);          // flap 1 = 翅膀抬到最高
  g.strokeStyle = `rgba(${INK}, ${alpha})`; g.lineWidth = Math.max(1, s * 0.2);
  g.beginPath();
  g.moveTo(x - s, y + tip);
  g.quadraticCurveTo(x - s * 0.42, y - s * 0.32 + tip * 0.35, x, y + s * 0.1);
  g.quadraticCurveTo(x + s * 0.42, y - s * 0.32 + tip * 0.35, x + s, y + tip);
  g.stroke();
}

// 一群 3–6 只，排个松散的人字从一边飞到另一边
function flock(info) {
  const n = 3 + Math.floor(Math.random() * 4), dir = Math.random() < 0.5 ? 1 : -1, v0 = skyRow(info);
  const dur = rnd(10, 14), size = rnd(0.016, 0.024), rise = rnd(-0.06, 0.04), ph = Math.random() * 6;
  const birds = Array.from({ length: n }, (_, i) => {
    const k = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
    return { dx: -k * 2.4 * dir, dy: side * k * 1.3, f: rnd(3.2, 4.2), p: Math.random() * 6, w: Math.random() * 6, s: rnd(0.85, 1.1) };
  });
  return {
    dur, masked: true,
    draw(g, t, W, H) {
      const u = t / dur, s = size * W;
      const x = lerp(dir > 0 ? -0.12 : 1.12, dir > 0 ? 1.12 : -0.12, u) * W;
      const y = (v0 + rise * u + 0.02 * Math.sin(u * 4 + ph)) * H;
      const fade = smooth(0, 0.06, u) * smooth(0, 0.06, 1 - u);
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const b of birds) {
        const glide = 0.55 + 0.45 * Math.sin(t * 0.9 + b.w);   // 扇一阵、滑一阵
        const flap = Math.sin(t * b.f * Math.PI * 2 + b.p) * glide;
        bird(g, x + b.dx * s + Math.sin(t * 1.3 + b.w) * s * 0.4, y + b.dy * s + Math.cos(t * 1.1 + b.p) * s * 0.3, s * b.s, flap, 0.85 * fade);
      }
    },
  };
}

// ---------- 彩虹：圆心在画框下面，挂在天多的那一边；淡进来、停一会儿、淡出去 ----------
const BOW = [[255, 64, 64], [255, 150, 40], [255, 226, 60], [70, 200, 90], [60, 150, 255], [80, 80, 220], [150, 80, 210]];
function rainbow(info) {
  const left = info.half[0] >= info.half[1], dur = 17;
  return {
    dur, masked: true,
    draw(g, t, W, H) {
      const a = 0.3 * smooth(0, 4, t) * smooth(0, 5, dur - t);
      const cx = (left ? 0.3 : 0.7) * W, top = 0.16 * H, R = Math.max(W, H) * 0.95, cy = top + R, band = R * 0.085, N = 40;
      g.lineWidth = band / N * 1.7;
      for (let k = 0; k < N; k++) {
        const q = k / (N - 1), p = q * (BOW.length - 1), i = Math.floor(p), f = p - i;
        const c0 = BOW[i], c1 = BOW[Math.min(i + 1, BOW.length - 1)];
        const col = c0.map((v, j) => Math.round(lerp(v, c1[j], f))).join(',');
        g.strokeStyle = `rgba(${col}, ${a * (0.3 + 0.7 * Math.sin(Math.PI * q))})`;
        g.beginPath(); g.arc(cx, cy, R - q * band, Math.PI, Math.PI * 2); g.stroke();
      }
    },
  };
}

// ---------- 流星：天先暗下来一点（只暗天，云还亮着），出几颗星，一道流星划过，天再亮回去 ----------
function meteor(info) {
  const dur = 4.6, dir = Math.random() < 0.5 ? 1 : -1;
  const x0 = (dir > 0 ? rnd(0.12, 0.4) : rnd(0.6, 0.88)), y0 = rnd(0.06, 0.2);
  const len = rnd(0.38, 0.5), ang = rnd(0.42, 0.62);           // 往下斜着划
  const stars = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random() * 0.7, r: rnd(0.6, 1.6), p: Math.random() * 6 }));
  return {
    dur, masked: true,
    draw(g, t, W, H) {
      const dusk = smooth(0, 1, t) * smooth(0, 1.2, dur - t);
      g.fillStyle = `rgba(16, 24, 64, ${0.38 * dusk})`; g.fillRect(0, 0, W, H);
      const px = Math.max(1, W / 900);
      for (const s of stars) {
        g.fillStyle = `rgba(255, 252, 240, ${dusk * (0.55 + 0.45 * Math.sin(t * 5 + s.p))})`;
        g.beginPath(); g.arc(s.x * W, s.y * H, s.r * px, 0, Math.PI * 2); g.fill();
      }
      const u = (t - 1.2) / 0.9; if (u <= 0 || u >= 1.25) return;
      const e = Math.min(1, u), L = len * Math.max(W, H);
      const hx = x0 * W + dir * Math.cos(ang) * L * e, hy = y0 * H + Math.sin(ang) * L * e;
      const tail = L * 0.42 * (u > 1 ? 1 - (u - 1) * 4 : 1);
      const tx = hx - dir * Math.cos(ang) * tail, ty = hy - Math.sin(ang) * tail;
      const fade = u > 1 ? 1 - (u - 1) * 4 : 1;
      const gr = g.createLinearGradient(tx, ty, hx, hy);
      gr.addColorStop(0, 'rgba(255, 236, 190, 0)'); gr.addColorStop(1, `rgba(255, 250, 235, ${0.95 * fade})`);
      g.strokeStyle = gr; g.lineCap = 'round'; g.lineWidth = 2.6 * px;
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(hx, hy); g.stroke();
      const glow = g.createRadialGradient(hx, hy, 0, hx, hy, 9 * px);
      glow.addColorStop(0, `rgba(255, 255, 245, ${0.9 * fade})`); glow.addColorStop(1, 'rgba(255, 240, 200, 0)');
      g.fillStyle = glow; g.beginPath(); g.arc(hx, hy, 9 * px, 0, Math.PI * 2); g.fill();
    },
  };
}

// ---------- 画完：一只鸟从你的画里飞出去 ----------
function bboxOf(art) {
  const s = 160 / Math.max(art.width, art.height), w = Math.max(1, Math.round(art.width * s)), h = Math.max(1, Math.round(art.height * s));
  const c = mk(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(art, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { u: (x0 + x1 + 1) / 2 / w, v: (y0 + y1 + 1) / 2 / h };
}
function flyout(at) {
  const dur = 3.4, ex = at.u < 0.5 ? 1.15 : -0.15, ey = -0.15, cx = lerp(at.u, ex, 0.25), cy = at.v - 0.35;
  return {
    dur, masked: false,
    draw(g, t, W, H) {
      const u = t / dur, e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;   // 先慢后快地起飞
      const x = ((1 - e) ** 2 * at.u + 2 * (1 - e) * e * cx + e * e * ex) * W;
      const y = ((1 - e) ** 2 * at.v + 2 * (1 - e) * e * cy + e * e * ey) * H;
      const s = lerp(0.045, 0.018, e) * W, flap = Math.sin(t * 7.5 * Math.PI) * (1 - 0.4 * e);
      g.lineCap = 'round'; g.lineJoin = 'round';
      bird(g, x, y, s, flap, 0.92 * smooth(0, 0.08, u) * smooth(0, 0.1, 1 - u));
    },
  };
}

/**
 * @param {object} o
 * @param {import('./board.js').Board} o.board  画板；过客那层插在照片上面、线的下面，跟着放大平移
 * @param {HTMLElement} o.figure  画框（看它在不在屏幕上）
 * @param {() => boolean} o.canRun  现在能不能来（在画画那一步、已经下过笔、是真云）
 * @param {(name: string) => void} o.count
 * @param {string|null} o.force  测试用：?fx=…
 */
export function startFx({ board, figure, canRun, count = () => {}, force = null }) {
  const none = { flyout() { return false; }, play() {} };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return none;
  const photo = board.photo, c = document.createElement('canvas'), off = document.createElement('canvas');
  c.className = 'layer fx'; c.setAttribute('aria-hidden', 'true');
  board.box.insertBefore(c, board.fill);
  let info = null, active = [], raf = 0, lastTouch = 0, inView = true, next = 0, total = 0;
  const shown = { birds: 0, rainbow: 0, meteor: 0 }, counted = new Set();
  for (const ev of ['pointerdown', 'pointermove']) board.touch.addEventListener(ev, () => { lastTouch = performance.now(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { for (const e of es) inView = e.intersectionRatio > 0.4; }, { threshold: [0, 0.4, 1] }).observe(figure);

  const look = () => {
    if (!info && photo.complete && photo.naturalWidth) { try { info = analyse(photo); } catch (_) { info = { failed: true }; } }
    return info && !info.failed ? info : null;
  };
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(photo.offsetWidth * dpr), h = Math.round(photo.offsetHeight * dpr);
    if (!w || !h) return false;
    if (c.width !== w || c.height !== h) { c.width = off.width = w; c.height = off.height = h; }
    return true;
  }
  function frame(now) {
    if (!size()) { active = []; raf = 0; return; }
    const W = c.width, H = c.height, g = c.getContext('2d'), o = off.getContext('2d');
    g.clearRect(0, 0, W, H);
    active = active.filter(e => (now - e.t0) / 1000 < e.fx.dur);
    const inf = look(), back = active.filter(e => e.fx.masked);
    if (back.length) {
      o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, W, H);
      for (const e of back) e.fx.draw(o, (now - e.t0) / 1000, W, H);
      if (inf) { o.globalCompositeOperation = 'destination-out'; o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high'; o.drawImage(inf.mask, 0, 0, W, H); o.globalCompositeOperation = 'source-over'; }
      g.drawImage(off, 0, 0);
    }
    for (const e of active) if (!e.fx.masked) e.fx.draw(g, (now - e.t0) / 1000, W, H);
    raf = active.length ? requestAnimationFrame(frame) : 0;
    if (!raf) g.clearRect(0, 0, W, H);
  }
  function run(fx, name) {
    active.push({ fx, t0: performance.now() });
    if (!counted.has(name)) { counted.add(name); count('fx-' + name); }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function play(kind) {
    const inf = look(); if (!inf) return false;
    const fx = kind === 'birds' ? flock(inf) : kind === 'rainbow' ? rainbow(inf) : kind === 'meteor' ? meteor(inf) : null;
    if (!fx) return false;
    shown[kind]++; total++; run(fx, kind); return true;
  }
  function choose() {
    const inf = look(); if (!inf || inf.skyFrac < 0.12 || total >= 6) return null;
    const h = new Date().getHours(), night = h >= 19 || h < 5;
    if (total === 0) return night ? 'meteor' : 'birds';        // 头一回：白天来群鸟，晚上来颗流星
    const opts = [['birds', 0.6]];
    if (night && shown.meteor < 3) opts.push(['meteor', 0.6]);
    if (!shown.rainbow) opts.push(['rainbow', night ? 0.2 : 0.4]);
    let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
    for (const [k, w] of opts) if ((r -= w) <= 0) return k;
    return 'birds';
  }

  if (force) {   // 测试：载入后就轮着放，一个放完歇 2 秒再来下一个
    const list = force === 'all' ? ['birds', 'rainbow', 'meteor', 'flyout'] : [force];
    let i = 0;
    const go = () => {
      if (document.hidden || active.length) return setTimeout(go, 800);
      const k = list[i++ % list.length];
      if (k === 'flyout') { if (!api.flyout(true)) return setTimeout(go, 800); }
      else if (!play(k)) return setTimeout(go, 800);
      setTimeout(go, ((active[active.length - 1]?.fx.dur) || 3) * 1000 + 2000);
    };
    setTimeout(go, 1500);
  } else {
    setInterval(() => {
      if (active.length || document.hidden || !inView || !canRun()) return;
      const now = performance.now();
      if (!next) { next = now + rnd(6000, 12000); return; }   // 下了第一笔：6–12 秒以后才可能来第一回
      if (now < next || now - lastTouch < 2500) return;
      const k = choose(); if (k) play(k);
      next = now + rnd(35000, 70000);
    }, 1000);
  }

  const api = {
    play,
    /** 画完点 Done：一只鸟从画里飞出去。test=true 时没画也从中间飞 */
    flyout(test = false) {
      if (!size()) return false;
      const at = bboxOf(board.ink) || bboxOf(board.fill) || bboxOf(board.stk) || (test ? { u: 0.5, v: 0.55 } : null);
      if (!at) return false;
      run(flyout(at), 'flyout'); return true;
    },
  };
  return api;
}
