// 节日（12-07 他定，见 artifact「开始页的圣诞树（四版）」选了 A）：
// - 首屏右下角一棵金线描的树（和 app 开屏金鸟同一种笔），灯跟跨年云历走：12-1 亮 1 颗…12-24 树顶亮星…1-1 32 颗全亮；
// - 首屏飘雪（只在北半球的时区）；
// - 12-1 到 1-6 才有，1-7 起自己收掉。?d=2026-12-24 换日期测。
// 雪橇、烟花在 fx.js，彩灯笔在 board.js，节日贴纸在 stickers.js。

const NS = 'http://www.w3.org/2000/svg';

/** 这天在不在节日里；在的话亮几颗灯、有没有星、有没有节日过客 */
export function seasonOf(day) {
  const y = day.getMonth() === 0 ? day.getFullYear() - 1 : day.getFullYear();
  const d = Math.round((day - new Date(y, 11, 1)) / 864e5) + 1;   // 12-1 是 1，1-1 是 32，1-6 是 37
  if (d < 1 || d > 37) return null;
  return {
    d, lit: Math.min(32, d), star: d >= 24,
    holiday: d === 24 || d === 25 ? 'sleigh' : d === 31 || d === 32 ? 'fireworks' : null,
  };
}

// 南半球这时候是夏天，不下雪（app 里 SeasonSnow 也只在北半球）
export function northern() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) {}
  return !/^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Tahiti)|^America\/(Sao_Paulo|Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|Punta_Arenas)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Blantyre)|^Indian\/(Mauritius|Reunion|Antananarivo)/.test(tz);
}

// ---------- 树：三层松的轮廓、灯串、32 颗灯的位置（和 artifact 里 A 版同一套数） ----------
const PINE = 'M736 184 Q712 222 702 236 L721 220 Q696 262 686 276 L709 258 Q682 306 670 322 Q736 330 802 322 Q790 306 763 258 L786 276 Q776 262 751 220 L770 236 Q760 222 736 184 Z';
const TRUNK = 'M729.5 324 L729.5 344 M742.5 324 L742.5 344';
const ROWS = [[5, 214], [7, 242], [9, 270], [11, 298]];
const BULBS = [], WIRES = [];
for (const [n, y0] of ROWS) {
  const w = (y0 - 184) / 146 * 66 * 0.92, pts = [];
  for (let i = 0; i < n; i++) { const t = i / (n - 1); pts.push([736 - w + 2 * w * t, y0 - 5 + 10 * t + 7 * Math.sin(Math.PI * t)]); }
  BULBS.push(...pts);
  WIRES.push(`M${pts[0][0] - 4} ${pts[0][1] - 2} ` + pts.map(p => `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ') + ` L${pts[n - 1][0] + 4} ${pts[n - 1][1] + 1}`);
}
// 第几天亮哪一颗：隔 13 个跳着亮，免得从上往下一排排亮
const RANK = new Array(32); for (let k = 0; k < 32; k++) RANK[(k * 13 + 5) % 32] = k;
const COLORS = ['#ff5a5a', '#ffc23d', '#4fd17a', '#5aa8ff', '#ff7ad1'];
const STAR = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 4.6 : 11, a = Math.PI * i / 5; return `${(736 + r * Math.sin(a)).toFixed(1)},${(181 - r * Math.cos(a)).toFixed(1)}`; }).join(' ');

function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

/** 画一棵树（SVG），lit 颗灯亮着、star 有没有星；fresh=true 时最新亮的那颗轻轻闪一下 */
export function treeSVG({ lit, star, fresh = true }) {
  const svg = el('svg', { viewBox: '656 164 160 186', 'aria-hidden': 'true', class: 'xmas-svg' });
  const defs = el('defs', {}, svg);
  const f = el('filter', { id: 'xg', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  el('feGaussianBlur', { stdDeviation: '2.2', result: 'b' }, f);
  const m = el('feMerge', {}, f); el('feMergeNode', { in: 'b' }, m); el('feMergeNode', { in: 'SourceGraphic' }, m);
  const g = el('g', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
  // 两道金线：外面一道宽的淡金（光晕），里面一道细的亮金；先压一道深一点的金，浅色天上也看得清
  el('path', { d: PINE, stroke: '#b9812a', 'stroke-opacity': '0.55', 'stroke-width': '3.4' }, g);
  el('path', { d: PINE, stroke: '#ffcf6b', 'stroke-opacity': '0.45', 'stroke-width': '7' }, g);
  el('path', { d: PINE, stroke: '#ffe8a8', 'stroke-width': '1.7' }, g);
  el('path', { d: TRUNK, stroke: '#b9812a', 'stroke-width': '2.6', 'stroke-opacity': '0.6' }, g);
  el('path', { d: TRUNK, stroke: '#ffe8a8', 'stroke-width': '1.4' }, g);
  const wires = el('g', { stroke: '#d9a548', 'stroke-opacity': '0.7', 'stroke-width': '0.8' }, g);
  for (const d of WIRES) el('path', { d }, wires);
  const lights = el('g', {}, svg);
  BULBS.forEach(([x, y], i) => {
    const r = RANK[i];
    if (r < lit) {
      const c = el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: '3.1', fill: COLORS[r % COLORS.length], filter: 'url(#xg)', class: 'xmas-on' }, lights);
      c.style.animationDelay = `${-((r * 0.37) % 3).toFixed(2)}s`;
      if (fresh && r === lit - 1) c.classList.add('xmas-new');
    } else el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: '1.6', fill: '#fffaf0', 'fill-opacity': '0.75', stroke: '#b9812a', 'stroke-opacity': '0.35', 'stroke-width': '0.6' }, lights);
  });
  if (star) el('polygon', { points: STAR, fill: '#ffd34d', stroke: '#fff3c4', 'stroke-width': '1', filter: 'url(#xg)', class: 'xmas-star' }, svg);
  return svg;
}

/** 首屏右下角放一棵树；点一下说今天亮了第几颗 */
export function mountTree(host, s, { zh = false, count = () => {} } = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'xmas-tree';
  const line = s.d >= 32 ? (zh ? '32 颗全亮了 · 新年快乐' : 'All 32 lights on · Happy New Year')
    : zh ? `今天亮了第 ${s.lit} 颗灯 · 一天亮一颗，元旦全亮${s.star ? ' · 星星点上了' : ''}`
      : `Light ${s.lit} of 32 is on today — one more each day until New Year${s.star ? ' · the star is lit' : ''}`;
  b.setAttribute('aria-label', line); b.title = line;
  b.appendChild(treeSVG(s));
  const tip = document.createElement('span'); tip.className = 'xmas-tip'; tip.textContent = line; tip.hidden = true;
  let t;
  b.onclick = () => { tip.hidden = false; clearTimeout(t); t = setTimeout(() => { tip.hidden = true; }, 3200); count('tree'); };
  host.append(b, tip);
  return b;
}

/** 首屏飘雪：一层 canvas 垫在字下面、不挡拖动；首屏不在屏幕上就停 */
export function startSnow(host) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.className = 'xmas-snow'; c.setAttribute('aria-hidden', 'true');
  const sky = host.querySelector('canvas'); sky ? sky.after(c) : host.prepend(c);
  const g = c.getContext('2d');
  let W = 0, H = 0, dpr = 1, flakes = [], raf = 0, last = 0, on = true;
  const make = (y) => ({ x: Math.random() * W, y: y ?? Math.random() * H, r: (0.8 + Math.random() ** 2 * 2.4) * dpr, v: (14 + Math.random() * 30) * dpr, p: Math.random() * 6.28, sw: (6 + Math.random() * 16) * dpr });
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(host.clientWidth * dpr), h = Math.round(host.clientHeight * dpr);
    if (w === W && h === H) return;
    W = c.width = w; H = c.height = h;
    const n = Math.round(Math.min(140, Math.max(40, host.clientWidth * host.clientHeight / 9000)));
    flakes = Array.from({ length: n }, () => make());
  }
  function frame(now) {
    raf = 0; if (!on || document.hidden) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    g.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.v * dt; f.p += dt * 0.9;
      if (f.y - f.r > H) Object.assign(f, make(-f.r * 2));
      const x = f.x + Math.sin(f.p) * f.sw;
      g.fillStyle = 'rgba(120,140,170,0.22)'; g.beginPath(); g.arc(x, f.y + f.r * 0.25, f.r * 1.25, 0, 6.29); g.fill();   // 一圈淡影，浅色天上也看得见
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(x, f.y, f.r, 0, 6.29); g.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  const go = () => { if (!raf && on && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  size(); go();
  addEventListener('resize', () => { size(); });
  document.addEventListener('visibilitychange', go);
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { for (const e of es) { on = e.isIntersecting; go(); } }, { threshold: 0.02 }).observe(host);
}
