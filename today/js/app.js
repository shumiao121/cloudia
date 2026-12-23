// 网页「今天这朵」的页面逻辑（11-17 第二版，11-18 第三版「工作台」）：
// 挑图 → 画（12 支笔 / 形状 / 填色 / 对称 / 贴纸 / 文字）→ 起名 → 揭晓「我们看见的」→ 两张图分享 → 屋子里换一张。
import { Board, PENS, FUN_PENS, PEN_NAMES, SHAPES, COLORS, sizeToWidth, drawStroke } from './board.js?v=3';
import { STICKERS, PACKS, FONTS, icon, textRatio } from './stickers.js?v=2';
import { stepInside } from './inside.js?v=2';
import { enterWorld } from './world.js';
import { enterSky } from './sky.js?v=49';
import { startFx } from './fx.js?v=3';
import { startBand } from './band.js?v=1';
import { seasonOf, northern, mountTree, startSnow } from './season.js?v=1';
import { zh, T, W, toEn, WORDS_ZH, startI18n } from './i18n.js?v=4';
import { seal, open as openLetter, codeIn, packDrawing } from './letter.js?v=3';
startI18n();   // 11-21 中英两版：默认英文，首屏右上角切换   // sky.js 常改，带版本号免得浏览器用旧的

const $ = id => document.getElementById(id);
const M = window.MANIFEST;
const params = new URLSearchParams(location.search);
const store = (() => { try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; } catch (_) { return null; } })();

// ---------- 计数器：只数动作，不带任何个人信息（11-21 开了 GoatCounter，站点 getcloudia） ----------
// 渠道标记：发帖的链接带 ?s=threads / ?s=ig 等。这一趟里点进别的云也带着（存在本标签页的 sessionStorage，关掉就没）；
// 商店按钮的 ct 变成 web-<渠道>-<哪个按钮>，App Store Connect 里按渠道看下载；GoatCounter 里按 ref 看来访
const GC = 'getcloudia';
const SRC = (() => {
  let s = (params.get('s') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  try { if (s) sessionStorage.setItem('cloudia-src', s); else s = sessionStorage.getItem('cloudia-src') || ''; } catch (_) {}
  return s;
})();
const ctOf = feature => SRC ? `web-${SRC}-${feature}` : `web-${feature}`;
// 11-22：自己测的不算——本机预览（localhost、127.0.0.1、局域网 IP、file://）、带 ?debug / ?promo 的都不发（原来本机测一回就进了统计）
const NOCOUNT = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.local)$|^(192\.168|10)\.|^$/.test(location.hostname) || params.has('debug') || params.has('promo') || params.has('fx');
function beacon(path, event) {
  if (!GC || NOCOUNT) return;
  const q = SRC ? `&q=${encodeURIComponent('?ref=' + SRC)}` : '', r = !event && document.referrer ? `&r=${encodeURIComponent(document.referrer)}` : '';
  try { navigator.sendBeacon(`https://${GC}.goatcounter.com/count?p=${encodeURIComponent(path)}${event ? '&e=true' : ''}${q}${r}&rnd=${Math.random().toString(36).slice(2)}`); } catch (_) {}
}
function count(name) { beacon('/today/' + name, true); }
beacon('/today/', false);   // 一次打开算一次访问

// ---------- 今天是哪张 ----------
function today() {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(params.get('d') || '');
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
const day = today();
const n = Math.round((day - new Date(2026, 10, 19)) / 864e5);
// 跨年云历（12-01–01-01，和 app 的 Countdown 同一张表）：这些天里今天那朵照日历
const CD = M.countdown;
const cdDay = CD ? Math.round((day - new Date(2026, 11, 1)) / 864e5) + 1 : 0;   // 1…32
const inCountdown = CD && cdDay >= 1 && cdDay <= CD.ids.length;
const daily = inCountdown ? CD.ids[cdDay - 1] : M.daily[((n % M.daily.length) + M.daily.length) % M.daily.length];
function countdownLine(d) {
  const Y = CD.newYear, left = CD.ids.length - d;
  const special = zh
    ? { 21: '冬至 · 一年里最长的夜', 24: '平安夜', 25: '圣诞节', 31: `跨年夜 · 今晚就是 ${Y}`, 32: `${Y} · 新年第一天` }
    : { 21: 'Solstice · the longest night', 24: 'Christmas Eve', 25: 'Christmas Day', 31: `New Year's Eve · ${Y} tonight`, 32: `Hello, ${Y}` };
  if (special[d]) return special[d];
  if (zh) return `离 ${Y} 还有 ${left} 天`;
  return left === 1 ? `1 day to ${Y}` : `${left} days to ${Y}`;
}
// 12-07 节日（12-1 到 1-6）：首屏一棵金线树、飘雪；彩灯笔和节日贴纸摆出来；24/25 雪橇、31/1-1 烟花（js/season.js）
const SEASON = seasonOf(day);
if (SEASON && $('hero')) { mountTree($('hero'), SEASON, { zh, count }); if (northern()) startSnow($('hero')); }
const asked = params.get('i') || params.get('c');
const id = asked && M.items[asked] ? asked : daily;
const isToday = id === daily;
const meta = M.items[id];
// 白纸（11-18）：纸是现画的，没有图片文件、没有「我们看见的」；画完带到一朵真云上
const paperMode = meta.kind === 'paper';
const PAPERS = {
  warm: { name: 'Warm', bg: '#F6F1E6' }, white: { name: 'White', bg: '#FFFFFF' },
  dots: { name: 'Dots', bg: '#F8F5EE', dot: '#C9C1B1' }, grid: { name: 'Grid', bg: '#FFFFFF', line: '#CFE0F2', major: '#A9C6E6' },
  night: { name: 'Night', bg: '#151C2C', dark: true },
};
const ASPECTS = { wide: [1600, 1200, 'Wide'], square: [1400, 1400, 'Square'], tall: [1200, 1600, 'Tall'] };
let paperKind = paperMode ? id.replace('paper-', '') : null, aspect = 'wide';
function makePaper(kind, asp, scale = 1) {
  const P = PAPERS[kind] || PAPERS.warm, [W0, H0] = ASPECTS[asp] || ASPECTS.wide, W = Math.round(W0 * scale), H = Math.round(H0 * scale);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
  const step = 40 * scale;
  if (P.dot) { g.fillStyle = P.dot; for (let y = step; y < H; y += step) for (let x = step; x < W; x += step) { g.beginPath(); g.arc(x, y, Math.max(1, 2.2 * scale), 0, 7); g.fill(); } }
  if (P.line) { for (let i = 1, x = step; x < W; x += step, i++) { g.fillStyle = i % 5 ? P.line : P.major; g.fillRect(Math.round(x), 0, Math.max(1, scale * 1.5), H); }
    for (let i = 1, y = step; y < H; y += step, i++) { g.fillStyle = i % 5 ? P.line : P.major; g.fillRect(0, Math.round(y), W, Math.max(1, scale * 1.5)); } }
  return c.toDataURL('image/png');
}
$('date').textContent = isToday && inCountdown
  ? day.toLocaleDateString(zh ? 'zh-CN' : 'en-US', zh ? { month: 'long', day: 'numeric' } : { month: 'short', day: 'numeric' }) + ' · ' + countdownLine(cdDay)
  : isToday ? day.toLocaleDateString(zh ? 'zh-CN' : 'en-US', zh ? { month: 'long', day: 'numeric', weekday: 'short' } : { weekday: 'short', month: 'short', day: 'numeric' }) : ({ oldsky: 'Old skies', paper: 'Blank page' }[meta.kind] || 'Clouds');

const touchy = matchMedia('(pointer: coarse)').matches;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/.test(navigator.userAgent);
if (meta.kind === 'oldsky') { $('ask').textContent = 'What do you see in this sky?'; document.title = 'What do you see in this sky? · Cloudia'; }
if (paperMode) { $('ask').textContent = 'Draw anything — then put it on a real sky.'; document.title = 'Blank page · Cloudia'; }
$('how').textContent = paperMode ? 'Start on paper. When you’re done, your drawing can move onto a cloud.' : touchy ? 'Trace it with your finger — then give it some eyes.' : 'Trace it with your mouse or trackpad. Hold space to move around, ⌘/Ctrl + scroll to zoom.';
if (android) for (const s of [$('store'), $('storePlay')]) { s.removeAttribute('href'); s.textContent = 'Cloudia is on iPhone & iPad'; s.style.opacity = .6; }
if (ios) $('notIOS').hidden = true;
$('store').addEventListener('click', () => count('store'));
$('storePlay').addEventListener('click', () => count('store-play'));
// 带了渠道标记：几个商店链接的 ct 换成 web-<渠道>-…
for (const [eid, f] of [['store', 'v2'], ['appNoteLink', 'note'], ['storePlay', 'play']]) { const a = $(eid); if (a && a.href && SRC) a.href = a.href.replace(/ct=[^&]+/, 'ct=' + ctOf(f)); }
for (const w of window.WORDS) { const o = document.createElement('option'); o.value = zh ? WORDS_ZH[w] || w : w; $('words').appendChild(o); }

// ---------- 画板 ----------
const photo = $('photo'), fig = $('mine');
const key = paperMode ? 'cloudia-v2-paper' : `cloudia-v2-${id}`;
let stage = 'draw', said = '', started = false, focused = false, tabNow = 'draw', lastTool = 'pen';
const board = new Board(fig, photo, {
  onChange: changed,
  onZoom: z => { $('zoomReset').hidden = z <= 1.01; },
  onPick: c => { setColor(c); setTool(lastTool); toast('Picked a color from the picture'); },
  onNote: what => { if (what === 'fill') toast('Close the shape first — the color would spill out.'); },
});
if (location.hostname === 'localhost' || params.has('debug')) window.__board = board;   // 测试、做宣传片时直接往画板里放画
// 12-04：画画时天上偶尔路过一群鸟、一道彩虹、晚上一颗流星；画完一只鸟从画里飞出去（js/fx.js）
const FX = ['birds', 'flock', 'geese', 'swallows', 'raptor', 'rainbow', 'meteor', 'sleigh', 'fireworks', 'flyout', 'all'].includes(params.get('fx')) ? params.get('fx') : null;
const fx = paperMode ? null : startFx({ board, figure: fig, count, force: FX, holiday: SEASON?.holiday || null,
  canRun: () => stage === 'draw' && started && ITEM.kind === 'cloud' });
// 12-23：点 Done 以后，小乐手从你画的线后面冒出来奏一句（js/band.js，和 app 同一套）
const band = startBand({ board, figure: fig, count });
if (window.__board) window.__band = band;
$('zoomReset').onclick = () => board.resetZoom();
$('zoomIn').onclick = () => board.zoomBy(1.5);
$('zoomOut').onclick = () => board.zoomBy(1 / 1.5);

let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200); }

// ---------- 画框多大：电脑上按窗口高度铺满；手机上横图贴边；「Bigger」整屏 ----------
const wide = () => innerWidth >= 980;
function fitFigure(f, w, h) {
  const maxH = wide() ? Math.max(360, innerHeight - 150) : Math.max(300, innerHeight * 0.6);
  f.style.maxWidth = Math.round(maxH * w / h) + 'px';   // 只按高度限；宽度交给 CSS 的 100%
}
function bleed() { for (const f of [fig, $('ours')]) f.classList.toggle('bleed', !focused && innerWidth < 600 && ITEM.w >= ITEM.h); }
function fitFocus() {
  const a = $('canvasArea');
  fig.style.maxWidth = 'none';
  fig.style.width = Math.floor(Math.min(a.clientWidth, a.clientHeight * ITEM.w / ITEM.h)) + 'px';
}
function focusTip() {
  const wideImg = ITEM.w > ITEM.h * 1.15, upright = innerHeight > innerWidth;
  if (!touchy) return 'Hold space and drag to move · ⌘/Ctrl + scroll to zoom · Esc to close';
  return wideImg && upright ? 'Turn your phone sideways for more room · pinch to zoom' : 'Pinch with two fingers to zoom in';
}
function setFocus(on) {
  focused = on;
  $('stage').classList.toggle('focus', on); document.body.classList.toggle('focus', on);
  board.resetZoom();
  if (on) { $('focusTip').textContent = focusTip(); fitFocus(); }
  else { fig.style.width = ''; fitFigure(fig, ITEM.w, ITEM.h); }
  bleed();
  requestAnimationFrame(() => { board.resize(1); previews(); });
  if (!on) setTimeout(() => fig.scrollIntoView({ block: 'center' }), 30);
  count(on ? 'focus' : 'focus-close');
}
$('bigBtn').onclick = () => setFocus(true);
$('focusClose').onclick = () => setFocus(false);

function changed() {
  const empty = board.isEmpty();
  $('undo').disabled = !board.canUndo() || stage !== 'draw';
  $('redo').disabled = !board.canRedo() || stage !== 'draw';
  $('clear').disabled = empty || stage !== 'draw';
  $('done').disabled = empty || stage !== 'draw';
  $('exportBtn').disabled = empty;
  $('hint').style.opacity = empty && stage === 'draw' ? 1 : 0;
  $('bigBtn').hidden = stage !== 'draw';
  const objTab = tabNow === 'stickers' || tabNow === 'text';
  $('objTools').hidden = !objTab || board.selected < 0;
  $('objTip').hidden = !objTab || board.selected >= 0 || !board.stickers.length;
  if (paperMode) for (const b of $('aspects').children) { b.disabled = !empty; b.title = empty ? '' : 'Start over to change the shape'; }
  if (!empty && !started) { started = true; count('first-stroke'); }
  if (!empty && stage === 'draw') band.warm();
  save();
}

// ---------- 工具：笔 / 填色 / 形状（按钮上画一小段样子） ----------
const cssVar = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function previewColor() { return board.color === '#FFFFFF' ? '#9AA3AD' : board.color === COLORS[0] ? cssVar('--ink') : board.color; }
function wave() { const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push([0.1 + t * 0.8, 0.5 + Math.sin(t * Math.PI * 2) * 0.24, 0]); } return pts; }
const PREVIEW_W = { ink: 0.05, pencil: 0.03, brush: 0.08, marker: 0.11, highlighter: 0.14, crayon: 0.08, calligraphy: 0.11, airbrush: 0.22, neon: 0.05, rainbow: 0.07, dashed: 0.045,
  sparkle: 0.13, hearts: 0.12, bubbles: 0.13, confetti: 0.2, paws: 0.15, fur: 0.11, watercolor: 0.14, chalk: 0.1, lights: 0.15 };
function toolButton(parent, label, data) {
  const b = document.createElement('button'); b.className = 'pen'; Object.assign(b.dataset, data); b.title = label;
  const c = document.createElement('canvas'); const dpr = Math.min(devicePixelRatio || 1, 2); c.width = 44 * dpr; c.height = 20 * dpr;
  b.append(c, document.createTextNode(label)); parent.appendChild(b); return b;
}
for (const p of PENS) toolButton($('pens'), PEN_NAMES[p], { pen: p }).onclick = () => { board.pen = p; setTool('pen'); };
toolButton($('pens'), 'Fill', { tool: 'fill' }).onclick = () => setTool('fill');
for (const p of SEASON ? ['lights', ...FUN_PENS] : FUN_PENS) toolButton($('funPens'), PEN_NAMES[p], { pen: p }).onclick = () => { board.pen = p; setTool('pen'); };
for (const k of SHAPES) toolButton($('shapes'), { line: 'Line', arrow: 'Arrow', rect: 'Box', ellipse: 'Circle' }[k], { shape: k }).onclick = () => { board.shape = k; setTool('shape'); };
$('shapeFill').onchange = e => { board.shapeFilled = e.target.checked; previews(); };

function previews() {
  const col = previewColor();
  for (const b of document.querySelectorAll('#pens .pen, #funPens .pen, #shapes .pen')) {
    const c = b.querySelector('canvas'), g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
    if (b.dataset.pen === 'eraser' || b.dataset.tool === 'fill') {
      g.fillStyle = b.dataset.tool === 'fill' ? col : cssVar('--ink-soft'); g.font = `${H * 0.82}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(b.dataset.tool === 'fill' ? '◉' : '⌫', W / 2, H / 2); continue;
    }
    if (b.dataset.shape) { drawStroke(g, { t: 'shape', kind: b.dataset.shape, c: col, w: 0.05, p: [[0.22, 0.22], [0.78, 0.8]], filled: board.shapeFilled }, W, H); continue; }
    const p = b.dataset.pen;
    g.save(); g.globalAlpha = { marker: 0.55, highlighter: 0.45, watercolor: 0.6 }[p] || 1;
    drawStroke(g, { t: p, c: p === 'rainbow' ? '#000' : col, w: PREVIEW_W[p] || 0.06, p: wave(), h0: 0, seed: 3 }, W, H); g.restore();
  }
  const d = $('sizeDot'), px = Math.max(2, Math.min(30, sizeToWidth(board.sizeN) * (fig.offsetWidth || 340)));
  d.style.width = d.style.height = px + 'px'; d.style.background = col; d.style.opacity = board.opacity;
}

function setTool(t) {
  if (t !== 'pick') lastTool = t;
  board.setTool(t);
  for (const b of document.querySelectorAll('#pens .pen, #funPens .pen')) b.setAttribute('aria-pressed', t === 'pen' ? b.dataset.pen === board.pen : (t === 'fill' && b.dataset.tool === 'fill'));
  for (const b of document.querySelectorAll('#shapes .pen')) b.setAttribute('aria-pressed', t === 'shape' && b.dataset.shape === board.shape);
  $('pickBtn').setAttribute('aria-pressed', t === 'pick');
  if (t === 'pick') toast('Tap the picture to pick its color');
}

// ---------- 颜色、粗细、透明度、对称、照片淡化 ----------
function setColor(c) {
  board.color = c;
  for (const b of document.querySelectorAll('#colors .sw')) b.setAttribute('aria-pressed', b.dataset.c === c);
  const custom = !COLORS.includes(c), lab = $('customColor').parentElement;
  lab.setAttribute('aria-pressed', custom);
  if (custom) { $('customColor').value = c.toLowerCase(); lab.style.background = c; }
  if (board.pen === 'eraser' || board.pen === 'rainbow') { board.pen = 'ink'; if (board.tool === 'pen') setTool('pen'); }
  const s = board.stickers[board.selected];   // 正选着的文字跟着换色
  if (s && s.k === 'text' && s.c !== c) { const before = board._stk(); s.c = c; board._push({ kind: 'stickers', before, after: board._stk() }); board.renderStickers(); }
  previews();
}
for (const col of COLORS) {
  const b = document.createElement('button'); b.className = 'sw'; b.style.background = col; b.dataset.c = col; b.setAttribute('aria-label', 'Color ' + col);
  b.onclick = () => setColor(col); $('colors').appendChild(b);
}
$('customColor').oninput = e => setColor(e.target.value.toUpperCase());
$('pickBtn').onclick = () => setTool(board.tool === 'pick' ? lastTool : 'pick');
$('size').oninput = e => { board.sizeN = +e.target.value; previews(); };
$('opacity').oninput = e => { board.opacity = +e.target.value / 100; $('opNum').textContent = e.target.value + '%'; previews(); };
$('fade').oninput = e => { board.setPhotoFade(+e.target.value / 100); $('fadeNum').textContent = e.target.value + '%'; };
for (const [k, label, title] of [['off', 'Off', 'No mirror'], ['m2', '⇆', 'Mirror left and right'], ['m4', '✣', 'Mirror four ways'], ['r6', '❋', 'Six-petal kaleidoscope']]) {
  const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.dataset.sym = k; b.textContent = label; b.title = title; b.setAttribute('aria-label', title);
  b.setAttribute('aria-selected', k === 'off');
  b.onclick = () => { board.sym = k; for (const x of $('syms').children) x.setAttribute('aria-selected', x === b); if (k !== 'off') toast(title); };
  $('syms').appendChild(b);
}

// ---------- 贴纸 ----------
let packNow = 'faces';
function tray() {
  const dpr = Math.min(devicePixelRatio || 1, 2); $('tray').innerHTML = '';
  for (const st of STICKERS.filter(s => s.pack === packNow)) {
    const b = document.createElement('button'); b.setAttribute('aria-label', st.name); b.title = st.name;
    b.appendChild(icon(st, 44, dpr));
    b.onclick = () => { board.addSticker(st.id); count('sticker'); changed(); };
    $('tray').appendChild(b);
  }
  for (const b of $('packs').children) b.setAttribute('aria-pressed', b.dataset.pack === packNow);
}
for (const p of SEASON ? [PACKS[0], PACKS.find(q => q.id === 'holiday'), ...PACKS.slice(1).filter(q => !q.season)] : PACKS.filter(q => !q.season)) { const b = document.createElement('button'); b.className = 'chip'; b.dataset.pack = p.id; b.textContent = p.name; b.onclick = () => { packNow = p.id; tray(); }; $('packs').appendChild(b); }
$('objFront').onclick = () => board.arrangeSelected('front');
$('objBack').onclick = () => board.arrangeSelected('back');
$('objCopy').onclick = () => board.arrangeSelected('copy');
$('objFlip').onclick = () => board.arrangeSelected('flip');
$('objDel').onclick = () => { board.removeSelected(); changed(); };

// ---------- 文字 ----------
let fontNow = 'serif';
for (const [k, f] of Object.entries(FONTS)) {
  const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.textContent = f.name; b.style.font = f.css.replace('100px', '15px');
  b.setAttribute('aria-selected', k === fontNow);
  b.onclick = () => {
    fontNow = k; for (const x of $('fonts').children) x.setAttribute('aria-selected', x === b);
    const s = board.stickers[board.selected];   // 正选着的文字换字体，高度不变
    if (s && s.k === 'text' && s.f !== k) {
      const before = board._stk(), h = s.w / s.ratio; s.f = k; s.ratio = textRatio(s); s.w = h * s.ratio;
      board._push({ kind: 'stickers', before, after: board._stk() }); board.renderStickers();
    }
  };
  $('fonts').appendChild(b);
}
$('textForm').onsubmit = async e => {
  e.preventDefault();
  const t = $('textIn').value.trim(); if (!t) { $('textIn').focus(); return; }
  try { await document.fonts.load(FONTS[fontNow].css.replace('100px', '40px'), t); } catch (_) {}
  board.addText(t, fontNow, board.color);
  $('textIn').value = ''; $('textIn').blur(); count('text'); changed();
};

$('appNoteLink').addEventListener('click', () => count('store-note'));
if (android) { const a = $('appNoteLink'); a.removeAttribute('href'); }

// ---------- 页签 ----------
function tab(which) {
  tabNow = which;
  for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === which);
  for (const t of ['draw', 'shapes', 'stickers', 'text']) $('pane-' + t).hidden = t !== which;
  for (const r of document.querySelectorAll('#shared [data-for]')) r.hidden = !r.dataset.for.split(' ').includes(which);
  $('shared').querySelector('.colorrow').hidden = which === 'stickers';
  if (which === 'shapes') setTool('shape'); else if (which === 'draw' && board.tool === 'shape') setTool('pen');
  board.setMode(stage !== 'draw' ? 'locked' : (which === 'stickers' || which === 'text') ? 'stickers' : 'draw');
  changed();
}
for (const b of $('tabs').children) b.onclick = () => tab(b.dataset.tab);
$('undo').onclick = () => board.undo();
$('redo').onclick = () => board.redo();
$('clear').onclick = () => board.clear();
$('done').onclick = () => {
  if (focused) setFocus(false);
  board.resetZoom();
  const show = band.play();
  if (show) {   // 小乐手来了：先看画，他们躺回去（或点一下跳过）再往下滚到起名；这会儿已经在下面打字的不打扰
    setStage('name'); count('done'); setTimeout(() => fig.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    show.then(() => { if (stage !== 'name' || document.activeElement === $('word')) return; $('word').focus({ preventScroll: true }); $('naming').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    return;
  }
  const flew = !!fx && fx.flyout();   // 没地方站：一只鸟从画里飞出去，等它飞一会儿再往下滚到起名
  setStage('name'); count('done'); setTimeout(() => $('word').focus({ preventScroll: true }), flew ? 1300 : 60);
  setTimeout(() => $('naming').scrollIntoView({ behavior: 'smooth', block: 'center' }), flew ? 1200 : 0);
};
$('back').onclick = () => setStage('draw');
$('drawMore').onclick = () => { setStage('draw'); setTimeout(() => $('ask').scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };
$('skip').onclick = () => { said = ''; setStage('reveal'); };
$('askForm').onsubmit = e => {
  e.preventDefault();
  said = $('word').value.trim().replace(/\s+/g, ' ').replace(/^(a|an)\s+/i, '').replace(/[.!。！]+$/, '').slice(0, 32);
  if (!said) { $('word').focus(); return; }
  $('word').blur(); setStage('reveal');
};

// ---------- 键盘（电脑上） ----------
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(range|checkbox|color)$/.test(a.type); };
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (board.tool === 'pick') setTool(lastTool); else if (focused) setFocus(false); return; }
  if (stage !== 'draw' || typing()) return;
  const cmd = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (cmd && k === 'z') { e.preventDefault(); e.shiftKey ? board.redo() : board.undo(); return; }
  if (cmd && k === 'y') { e.preventDefault(); board.redo(); return; }
  if (cmd || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); if (!board.spaceDown) { board.spaceDown = true; board._cursor(); } return; }
  const penKeys = { b: 'ink', p: 'pencil', m: 'marker', h: 'highlighter', e: 'eraser', n: 'neon', a: 'airbrush', c: 'crayon' };
  if (penKeys[k]) { tab('draw'); board.pen = penKeys[k]; setTool('pen'); }
  else if (k === 'g') { tab('draw'); setTool('fill'); }
  else if (k === 'i') setTool('pick');
  else if (k === 'u') tab('shapes');
  else if (k === 's') tab('stickers');
  else if (k === 't') { tab('text'); setTimeout(() => $('textIn').focus(), 0); e.preventDefault(); }
  else if (k === '[' || k === ']') { board.sizeN = Math.max(1, Math.min(100, board.sizeN + (k === ']' ? 6 : -6))); $('size').value = board.sizeN; previews(); }
  else if (k === '=' || k === '+') board.zoomBy(1.5);
  else if (k === '-') board.zoomBy(1 / 1.5);
  else if (k === '0') board.resetZoom();
  else if ((k === 'backspace' || k === 'delete') && board.selected >= 0) { e.preventDefault(); board.removeSelected(); changed(); }
});
addEventListener('keyup', e => { if (e.key === ' ') { board.spaceDown = false; board._cursor(); } });

function setStage(s, quiet = false) {   // quiet：读档时恢复到揭晓，不自动滚过去（11-20：首屏在上面，回来的人先看到首屏和画板）
  stage = s;
  if (s !== 'name') band.stop();
  $('dock').hidden = s !== 'draw';
  $('naming').hidden = s !== 'name';
  $('reveal').hidden = paperMode || s !== 'reveal';
  $('paperOut').hidden = !paperMode || s !== 'reveal';
  $('paperbar').hidden = !paperMode || s !== 'draw';
  tab(tabNow);
  if (s === 'reveal' && paperMode) { paperExits(); setTimeout(() => $('paperOut').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
  else if (s === 'reveal') {
    showYou(); showOurs(Math.max(0, (ITEM.saw || []).findIndex(x => x.word.toLowerCase() === toEn(said).toLowerCase())));
    letterReveal();
    $('stepWrap').hidden = board.isEmpty();
    $('stepLabel').textContent = ITEM.kind === 'oldsky' ? 'Step inside the painting' : 'Step inside your cloud';
    makePair();
    if (!quiet) setTimeout(() => $('reveal').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }
  changed();
}

// ---------- 揭晓 ----------
const article = w => /^[aeiou]/i.test(w) ? 'an' : 'a';
// 11-20 整体测试发现：输入框示例是「a whale, a dog…」，人照着打「a bird」就成了「You saw an a bird.」。
// 存的时候把开头的 a/an 去掉（和我们看见的词对得上），自带 the/my/two… 的整句原样用
const named = w => zh ? W(w) : /s$/i.test(w) || /^(the|my|our|your|his|her|their|this|that|some|two|three|lots of)\s/i.test(w) ? w : `${article(w)} ${w}`;
function showYou() {
  const ours = (ITEM.saw || []).map(s => s.word.toLowerCase());
  if (!said) { $('you').textContent = 'You kept it to yourself. Fair.'; return; }
  const same = ours.includes(toEn(said).toLowerCase());
  $('you').textContent = zh ? (same ? `你看见了${said}——我们也是。` : `你看见了${said}。`) : same ? `You saw ${named(said)} — so did we.` : `You saw ${named(said)}.`;
}
let showing = 0;
function showOurs(i) {
  showing = i;
  [...$('chips').children].forEach((c, j) => c.setAttribute('aria-pressed', String(j === i)));
  const c = $('ourInk'), r = $('photo2').getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2.5);
  if (!r.width) return;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  for (const p of (ITEM.saw[i] || { strokes: [] }).strokes) drawStroke(g, { t: 'ink', c: '#1A1B24', w: 0.0058, p }, c.width, c.height);
  c.animate && c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
}

// ---------- 两张 4:5：先问，再答 ----------
const PW = 1080, PH = 1350;
function footerLine() { return ITEM.kind === 'oldsky' ? `${ITEM.credit.artist}, ${ITEM.credit.date} · The Met` : T('A real cloud · Cloudia'); }
async function picture(answer) {
  const c = document.createElement('canvas'); c.width = PW; c.height = PH;
  const g = c.getContext('2d');
  g.fillStyle = '#F7F4EC'; g.fillRect(0, 0, PW, PH);
  // 图和底下三行字合成一组，整组在 4:5 里上下居中，留白不堆在一头
  const TEXT = 250, maxW = PW - 96, maxH = PH - 96 - TEXT;
  const k = Math.min(maxW / ITEM.w, maxH / ITEM.h), w = ITEM.w * k, h = ITEM.h * k;
  const top = Math.max(48, (PH - h - TEXT) / 2);
  const x = (PW - w) / 2, y = top;
  const base = y + h;
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, 18); g.clip();
  board.composeInto(g, x, y, w, h, { lines: answer, stickers: answer });
  g.restore();
  try { await document.fonts.load('600 64px Fraunces'); } catch (_) {}
  g.fillStyle = '#28343E'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = '600 76px Fraunces, Georgia, serif';
  const line = answer ? (said ? (zh ? `我看见了${said}。` : `I saw ${named(said)}.`) : T('Here’s what I saw.')) : T('What do you see?');
  fitText(g, line, PW / 2, base + 110, PW - 120, 76);
  g.font = '28px -apple-system, system-ui, sans-serif'; g.fillStyle = '#5D6771';
  g.fillText(answer ? footerLine() : T(ITEM.kind === 'oldsky' ? 'A sky from an old painting. Guess first →' : 'A real cloud. Guess first →'), PW / 2, base + 168);
  g.font = '600 26px Fraunces, Georgia, serif'; g.fillStyle = '#945D16';
  g.fillText(T('Cloudia'), PW / 2, base + 222);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}
function fitText(g, t, x, y, maxW, size) {
  while (g.measureText(t).width > maxW && size > 30) { size -= 4; g.font = g.font.replace(/\d+px/, size + 'px'); }
  g.fillText(t, x, y);
}
let pair = null, urls = [];
async function makePair() {
  const [q, a] = await Promise.all([picture(false), picture(true)]);
  pair = [new File([q], 'cloudia-1-guess.jpg', { type: 'image/jpeg' }), new File([a], 'cloudia-2-answer.jpg', { type: 'image/jpeg' })];
  urls.forEach(u => URL.revokeObjectURL(u)); urls = pair.map(f => URL.createObjectURL(f));
  $('pairPreview').innerHTML = '';
  for (const u of urls) { const im = new Image(); im.src = u; im.alt = ''; $('pairPreview').appendChild(im); }
}
function sheet() {
  $('sheetPics').innerHTML = '';
  for (const u of urls) { const im = new Image(); im.src = u; im.alt = 'Your picture'; $('sheetPics').appendChild(im); }
  $('sheet').hidden = false;
}
$('share').onclick = async () => {
  if (!pair) await makePair();
  count('share');
  if (navigator.canShare && navigator.canShare({ files: pair })) {
    try { await navigator.share({ files: pair, text: T('What do you see?') }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  sheet();   // Threads、Instagram 自带的浏览器里常常没有分享单：给图，长按存
};
// ---------- 云来信（12-13）：把这朵云和你的画装进链接寄给朋友；朋友先画，再并排揭晓；还能寄回来 ----------
// 画在链接 # 后面（js/letter.js），不经过服务器。统计：letter-send / letter-open / letter-done / letter-reply / reply-open
const LETTER_CODE = paperMode ? '' : codeIn(location.hash);
let LETTER = null;   // 收到的信：{ c, a: 寄信人, b?: 回信人 }
// 同一页里点开另一封信（地址只换了 # 后面）浏览器不会重新加载：自己重载一次
addEventListener('hashchange', () => { const c = codeIn(location.hash); if (c && c !== LETTER_CODE) { leaving = true; location.reload(); } });
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const sawLine = w => w ? (zh ? `看见了${W(w)}。` : `${cap(named(w))}.`) : T('Didn’t say.');
function paintPic(c, d) {
  const box = c.parentElement.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  const Wd = Math.round((box.width || 480) * dpr), Hd = Math.round(Wd * ITEM.h / ITEM.w);
  c.width = Wd; c.height = Hd;
  const g = c.getContext('2d');
  // 借画板的合成：照片 + 填色 + 线 + 贴纸，和导出的图一样
  Board.prototype.composeInto.call({ photo, strokes: d.strokes || [], stickers: d.stickers || [], _paintObj: Board.prototype._paintObj, renderStickers() {} }, g, 0, 0, Wd, Hd);
}
/** 两张并排：左边 left，右边 right，各是 { who, s, d } */
function showBoth(title, left, right, buttons) {
  $('bothTitle').textContent = title;
  $('bothLCap').innerHTML = ''; $('bothRCap').innerHTML = '';
  for (const [el, x] of [[$('bothLCap'), left], [$('bothRCap'), right]]) { const sm = document.createElement('small'); sm.textContent = x.who; el.append(sm, sawLine(x.s)); }
  $('bothBar').innerHTML = '';
  for (const [label, fn, primary] of buttons) { const b = document.createElement('button'); b.textContent = label; if (primary) b.className = 'primary'; b.onclick = fn; $('bothBar').appendChild(b); }
  $('both').hidden = false;
  const paint = () => { paintPic($('bothL'), left.d); paintPic($('bothR'), right.d); };
  requestAnimationFrame(paint);
  $('both')._paint = paint;
}
addEventListener('resize', () => { if (!$('both').hidden && $('both')._paint) $('both')._paint(); });
const same = (x, y) => x && y && toEn(x).toLowerCase() === toEn(y).toLowerCase();
const mine = () => ({ s: said, d: packDrawing(board.toJSON()) });
const repack = x => ({ s: x.s, d: packDrawing(x.d) });
const letterURL = code => `${location.origin}${location.pathname}?c=${encodeURIComponent(ITEM.id)}&s=letter#L=${code}`;
/** 寄出去：手机和 Mac 上走系统分享单，不行就复制链接 */
async function post(text, url) {
  if (navigator.share) {
    try { await navigator.share({ text, url }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast(T('Link copied — paste it to a friend.')); return true; }
  catch (_) { window.prompt(T('Copy this link and send it to a friend:'), url); return true; }
}
$('sendLetter').onclick = async () => {
  if (board.isEmpty()) return;
  const code = await seal({ v: 1, c: ITEM.id, a: mine() });
  const ok = await post(T(ITEM.kind === 'oldsky' ? 'I saw something in this sky. What do you see? Draw yours first, then see mine.' : 'I saw something in this cloud. What do you see? Draw yours first, then see mine.'), letterURL(code));
  if (ok) { count('letter-send'); exportedSig = sigOf(); }
};
async function sendBack() {
  const code = await seal({ v: 1, c: ITEM.id, a: repack(LETTER.a), b: mine() });
  const ok = await post(T('I drew mine — here’s what I saw in your cloud.'), letterURL(code));
  if (ok) { count('letter-reply'); exportedSig = sigOf(); }
}
/** 收信的人画完、起完名：两张并排 */
function letterReveal() {
  if (!LETTER || LETTER.b) return;
  const title = same(said, LETTER.a.s) ? (zh ? `你们都看见了${W(said)}！` : `You both saw ${named(said)}!`) : T('What you each saw');
  showBoth(title, { who: T('You'), s: said, d: board.toJSON() }, { who: T('Your friend'), s: LETTER.a.s, d: LETTER.a.d },
    [[T('↩ Send yours back'), sendBack, true]]);
  $('letterSendTitle').textContent = T('Send this cloud to someone else');
  $('you').hidden = true;   // 「你看见了…」上面那两张已经写了
  if (!letterReveal.counted) { letterReveal.counted = true; count('letter-done'); }
}
/** 读图以后拆信：只有 a 就是收信（先画），有 b 就是回信（直接看两张） */
async function letterBoot() {
  if (!LETTER_CODE) return;
  const L = await openLetter(LETTER_CODE);
  if (!L || L.c !== ITEM.id) { count('letter-bad'); toast(T('This letter couldn’t be opened — but you can still draw on the cloud.')); return; }
  LETTER = L;
  if (L.b) {
    // 寄信人打开回信：两张挪到最上面
    count('reply-open');
    const host = $('both'); $('letterNote').after(host); host.classList.add('reply');   // 字条 → 两张 → 标题
    $('letterNote').hidden = false; $('letterNote').textContent = T('✉ Your friend wrote back');
    const title = same(L.a.s, L.b.s) ? (zh ? `你们都看见了${W(L.a.s)}！` : `You both saw ${named(L.a.s)}!`) : T('Your friend answered');
    showBoth(title, { who: T('You'), s: L.a.s, d: L.a.d }, { who: T('Your friend'), s: L.b.s, d: L.b.d },
      [[T('Send them another cloud ↓'), () => $('rooms').scrollIntoView({ behavior: 'smooth', block: 'start' }), true]]);
    $('ask').textContent = T('Draw on this cloud too');
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    requestAnimationFrame(() => $('letterNote').scrollIntoView({ block: 'start' }));
    return;
  }
  count('letter-open');
  $('letterNote').hidden = false;
  $('how').textContent = T('Draw what you see first — then see what your friend saw.');
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  requestAnimationFrame(() => $('letterNote').scrollIntoView({ block: 'start' }));
}

// ---------- 走进云里：一段十几秒的小片子（js/inside.js） ----------
$('stepIn').onclick = () => {
  count('inside');
  const opts = {
    photo, board, count, realCloud: ITEM.kind === 'cloud',
    // 录宣传片用（本机 ?promo）：结尾写网址，叫人来网页画
    outro: params.has('promo') ? ['getcloudia.com', T('Draw on a real cloud. Free, in your browser.')] : null,
    line: said ? (zh ? `我看见了${said}。` : `I saw ${named(said)}.`) : T(ITEM.kind === 'oldsky' ? 'Inside my sky.' : 'Inside my cloud.'),
    sub: T(ITEM.kind === 'oldsky' ? 'Drawn on a sky from an old painting' : 'Drawn on a real cloud'),
    storeHref: `https://apps.apple.com/app/apple-store/id6818406818?pt=129298723&ct=${ctOf('inside')}&mt=8`,
  };
  // 天空之镜（全景图 + 浮在空中的 3D 画卡片）；没有 WebGL 或素材没加载上，退回粒子云，再退回平面推近
  const go = enterSky(opts).then(w => w || enterWorld(opts)).then(w => w || stepInside(opts));
  if (location.hostname === 'localhost' || params.has('debug')) go.then(c => { window.__inside = c; });   // 测试时留个把手（本机或 ?debug）   // 本机预览时留个把手，测试能定格看某一秒
};
$('save').onclick = async () => { if (!pair) await makePair(); count('save'); sheet(); };
$('closeSheet').onclick = () => { $('sheet').hidden = true; };

// ---------- 屋子 ----------
function rooms() {
  const lines = { clouds: 'Real clouds, photographed and given to the public domain.', oldskies: 'Painters’ skies, 1770s–1910s, from the Met’s open collection.', blank: 'Start on paper, then put your drawing on a real sky.' };
  let cur = M.rooms.find(r => r.items.includes(id))?.id || M.rooms[0].id;
  const draw = () => {
    $('roomTabs').innerHTML = '';
    for (const r of M.rooms) {
      const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.textContent = r.title; b.setAttribute('aria-selected', r.id === cur);
      b.onclick = () => { cur = r.id; draw(); count('room-' + r.id); }; $('roomTabs').appendChild(b);
    }
    $('roomLine').textContent = lines[cur] || '';
    const room = M.rooms.find(r => r.id === cur); $('grid').innerHTML = '';
    for (const i of room.items) {
      // 11-20 他说点下面别的云，打开还得先看最上面的动画：链接带 #ask，打开就停在画画区域（首屏等滚上去看见了才开始放）
      const a = document.createElement('a'); a.href = '?i=' + encodeURIComponent(i) + '#ask'; if (i === id) a.setAttribute('aria-current', 'true');
      const im = new Image(); im.loading = 'lazy'; im.alt = M.items[i].label || '';
      im.src = M.items[i].kind === 'paper' ? makePaper(i.replace('paper-', ''), 'wide', 0.18) : `thumbs/${i}.webp`;
      if (M.items[i].kind === 'paper') { im.alt = zh ? T(PAPERS[i.replace('paper-', '')].name) + '纸' : PAPERS[i.replace('paper-', '')].name + ' paper'; a.classList.add('paperthumb'); a.dataset.name = T(PAPERS[i.replace('paper-', '')].name); }
      a.appendChild(im); $('grid').appendChild(a);
    }
  };
  draw();
}

// ---------- 不存（11-20 他定：网页不做保留，给一个导出键让人自己存——也推人去用 app） ----------
// 以前把画存在浏览器本地；现在一律不存，顺手把以前存下的清掉。离开页面前画了没导出过，浏览器会问一句
let restored = false;
function save() {}
function restore() {
  try { if (store) for (const k of Object.keys(store)) if (k.startsWith('cloudia-v2-') && k !== 'cloudia-v2-carry') store.removeItem(k); } catch (_) {}
  restored = true;
}
let exportedSig = '', leaving = false;
const sigOf = () => { try { return JSON.stringify(board.toJSON()); } catch (_) { return ''; } };
addEventListener('beforeunload', e => {
  if (leaving || !board || board.isEmpty() || sigOf() === exportedSig) return;
  e.preventDefault(); e.returnValue = '';
});
// 导出：原图那么大的一张 JPEG（云 + 你的画 + 角上一个小小的 Cloudia）；手机上走系统分享单（能存到相册），电脑上直接下载
$('exportBtn').onclick = async () => {
  if (board.isEmpty()) return;
  count('export');
  const W = ITEM.w, H = ITEM.h, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); board.composeInto(g, 0, 0, W, H);
  const fs = Math.round(Math.max(W, H) * 0.022);
  g.font = `600 ${fs}px Fraunces, Georgia, serif`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = fs * 0.4; g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillText(T('Cloudia'), W - fs * 0.9, H - fs * 0.8);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); if (!blob) return;
  const name = `cloudia-${said ? said.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' : ''}${(ITEM.id || 'drawing')}.jpg`;
  const file = new File([blob], name, { type: 'image/jpeg' });
  exportedSig = sigOf();
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') { exportedSig = ''; return; } }
  }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
  toast('Saved to your downloads.');
};

// ---------- 白纸：换纸、换画幅（下笔以前） ----------
function paperControls() {
  $('papers').innerHTML = '';
  for (const [k, P] of Object.entries(PAPERS)) {
    const b = document.createElement('button'); b.className = 'chip'; b.setAttribute('role', 'tab'); b.setAttribute('aria-pressed', k === paperKind);
    const sw = document.createElement('i'); sw.style.background = P.bg; b.append(sw, P.name);
    b.onclick = () => setPaper(k); $('papers').appendChild(b);
  }
  $('aspects').innerHTML = '';
  for (const [k, A] of Object.entries(ASPECTS)) {
    const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.textContent = A[2]; b.setAttribute('aria-selected', k === aspect);
    b.disabled = !board.isEmpty(); b.title = board.isEmpty() ? '' : 'Start over to change the shape';
    b.onclick = () => setAspect(k); $('aspects').appendChild(b);
  }
  $('paperbar').hidden = stage !== 'draw';
  if (PAPERS[paperKind]?.dark && board.color === COLORS[0]) setColor('#FFFFFF');
}
function setPaper(k) {
  const wasDark = PAPERS[paperKind]?.dark;
  paperKind = k; photo.src = makePaper(k, aspect);
  history.replaceState(null, '', '?i=paper-' + k);
  if (PAPERS[k].dark && board.color === COLORS[0]) setColor('#FFFFFF');
  else if (!PAPERS[k].dark && wasDark && board.color === '#FFFFFF') setColor(COLORS[0]);
  paperControls(); save(); count('paper-' + k);
}
function setAspect(k) {
  if (!board.isEmpty()) return;
  aspect = k; const [W, H] = ASPECTS[k]; ITEM.w = W; ITEM.h = H;
  fitFigure(fig, W, H); bleed(); photo.src = makePaper(paperKind, k); paperControls(); save();
}

// ---------- 白纸画完：放到一朵真云上 / 我们也看见过它 ----------
function allSkies() { return M.rooms.filter(r => r.id !== 'blank').flatMap(r => r.items); }
function thumbLink(i, onClick) {
  const a = document.createElement('a'); a.href = '?i=' + encodeURIComponent(i) + '#ask';
  const im = new Image(); im.loading = 'lazy'; im.src = `thumbs/${i}.webp`; im.alt = M.items[i].label ? (zh ? `我们在这片天里看见了${W(M.items[i].label)}` : `A sky where we saw ${named(M.items[i].label)}`) : (zh ? '一片天' : 'A sky'); a.appendChild(im);
  if (onClick) a.onclick = e => { e.preventDefault(); onClick(i); };
  return a;
}
function paperExits() {
  $('youPaper').textContent = said ? (zh ? `你画了${said}。` : `You drew ${named(said)}.`) : 'Nice one.';
  const skies = [daily, ...allSkies().filter(i => i !== daily)];
  const fill = n => { $('skyPick').innerHTML = ''; for (const i of skies.slice(0, n)) $('skyPick').appendChild(thumbLink(i, carryOut)); $('moreSkies').hidden = n >= skies.length; };
  fill(8); $('moreSkies').onclick = () => fill(skies.length);
  const w = toEn(said).toLowerCase(), hits = w ? allSkies().filter(i => (M.items[i].words || []).includes(w)) : [];
  $('sawToo').hidden = !hits.length;
  if (hits.length) {
    $('sawTooTitle').textContent = zh ? `我们也看见过${said}——在${hits.length === 1 ? '这片天' : '这几片天'}里` : `We saw ${named(said)} too — in ${hits.length === 1 ? 'this sky' : 'these skies'}`;
    $('sawTooGrid').innerHTML = ''; for (const i of hits.slice(0, 6)) $('sawTooGrid').appendChild(thumbLink(i, carryOut));
  }
}
/** 白纸上的画（线和贴纸，不要纸）裁到刚好包住，出一张透明 PNG */
function artPNG(maxLong = 1200) {
  const W = ITEM.w, H = ITEM.h, c = document.createElement('canvas'); c.width = W; c.height = H;
  board.composeInto(c.getContext('2d'), 0, 0, W, H, { photo: false });
  const d = c.getContext('2d').getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const pad = 14; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, maxLong / Math.max(cw, ch));
  const o = document.createElement('canvas'); o.width = Math.round(cw * k); o.height = Math.round(ch * k);
  o.getContext('2d').drawImage(c, x0, y0, cw, ch, 0, 0, o.width, o.height);
  return { canvas: o, ratio: cw / ch };
}
function carryOut(skyId) {
  const art = artPNG(900); if (!art) { leaving = true; location.href = '?i=' + skyId + '#ask'; return; }
  try { localStorage.setItem('cloudia-v2-carry', JSON.stringify({ src: art.canvas.toDataURL('image/png'), ratio: art.ratio, said })); } catch (_) { toast('Your browser would not hold the drawing — try Save image instead.'); return; }
  count('paper-to-sky'); leaving = true; location.href = '?i=' + encodeURIComponent(skyId) + '#ask';
}
/** 到了云这页：把带来的画当贴纸摆上去，选中，让人拖到合适的地方 */
function carryIn() {
  let c = null; try { c = JSON.parse(localStorage.getItem('cloudia-v2-carry') || 'null'); localStorage.removeItem('cloudia-v2-carry'); } catch (_) {}
  if (!c || !c.src) return;
  if (stage !== 'draw') setStage('draw');
  const w = Math.max(0.25, Math.min(0.62, c.ratio >= 1 ? 0.55 : 0.5 * c.ratio));
  board.addImage(c.src, c.ratio, w); tab('stickers');
  if (c.said) $('word').value = c.said;
  toast('Your drawing is on the sky — drag it into place, then tap Done.');
  setTimeout(() => fig.scrollIntoView({ block: 'center', behavior: 'smooth' }), 100);
}
$('backPaper').onclick = () => setStage('draw');
$('savePaper').onclick = async () => {
  const W = ITEM.w, H = ITEM.h, c = document.createElement('canvas'); c.width = W; c.height = H;
  board.composeInto(c.getContext('2d'), 0, 0, W, H);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [URL.createObjectURL(blob)]; count('save-paper'); sheet();
};
$('saveLines').onclick = async () => {
  const art = artPNG(2048); if (!art) return;
  const blob = await new Promise(r => art.canvas.toBlob(r, 'image/png'));
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [URL.createObjectURL(blob)]; count('save-lines'); sheet();
};

// ---------- 起步 ----------
function credit() {
  if (paperMode) { $('credit').textContent = 'The paper is drawn by this page.'; return; }
  const c = ITEM.credit, el = $('credit'); el.textContent = '';
  const a = document.createElement('a'); a.href = c.url; a.target = '_blank'; a.rel = 'noopener';
  if (ITEM.kind === 'oldsky') {
    a.textContent = `${c.title}`; el.append(a, zh ? `，${c.artist}，${c.date}。大都会艺术博物馆开放资源（CC0）。` : `, ${c.artist}, ${c.date}. The Metropolitan Museum of Art, Open Access (CC0).`);
    $('caption').textContent = `${c.title} — ${c.artist}, ${c.date} · The Met`; $('caption').hidden = false;
  } else {
    a.textContent = c.title.replace(/\.(jpe?g|png)$/i, ''); el.append(zh ? '照片：' : 'Photo: ', a, zh ? '（CC0，维基共享资源）' : ' (CC0, Wikimedia Commons)');
  }
}
function boot() {
  credit(); rooms(); tray(); tab('draw'); setTool('pen'); setColor(COLORS[0]);
  (ITEM.saw || []).forEach((s, i) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = named(s.word); b.onclick = () => showOurs(i); $('chips').appendChild(b); });
  if (!paperMode) for (const f of [fig, $('ours')]) { f.style.backgroundImage = `url(thumbs/${ITEM.id}.webp)`; f.style.aspectRatio = `${ITEM.w} / ${ITEM.h}`; }
  fig.classList.add('loading');
  photo.alt = ITEM.kind === 'oldsky' ? (zh ? `${ITEM.credit.title}，一幅画天空的画` : `${ITEM.credit.title}, a painting of the sky`) : T('A real cloud');
  fitFigure(fig, ITEM.w, ITEM.h); fitFigure($('ours'), ITEM.w, ITEM.h); bleed();
  photo.onload = () => {
    fig.classList.remove('loading');
    board.resize(); restore(); changed(); previews();
    photo.onload = () => { board.resize(); previews(); };   // 之后换纸、换画幅只重排，不再读档
    if (paperMode) paperControls(); else { carryIn(); letterBoot(); }
  };
  photo.src = ITEM.src; $('photo2').src = ITEM.src;
  $('photo2').onload = () => { if (stage === 'reveal') showOurs(showing); };
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => {
    board.resetZoom();
    if (focused) { $('focusTip').textContent = focusTip(); fitFocus(); } else fitFigure(fig, ITEM.w, ITEM.h);
    fitFigure($('ours'), ITEM.w, ITEM.h); bleed(); board.resize(1); previews(); if (stage === 'reveal') showOurs(showing);
  }, 150); });
  count(isToday ? 'view-today' : 'view-' + ITEM.kind);
  // 从下面点了别的云（网址带 #ask）：直接停在画画区域。浏览器刷新时会把旧的滚动位置恢复回来盖掉锚点，所以自己再滚一次
  if (location.hash === '#ask' || LETTER_CODE) { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; requestAnimationFrame(() => $('ask').scrollIntoView({ block: 'start' })); }
}
// ---------- 首屏：云世界（11-20）。页面先照常出来，等今天这朵的图加载完再起，免得抢带宽 ----------
// 11-20 晚他说「加载慢」「先勾勒一个简单的图，转动后看到彩色的图」：首屏先在 cloud_21 那张真云上勾一条简单的鲸鱼
// （sky/demo-line.json 几 KB），线画完亮一圈暖光；镜头摆过去才看到评审台那几幅彩色插画（sky.js 在后台下好再挂）
async function startHero() {
  const host = document.getElementById('hero'); if (!host) return;
  if ('IntersectionObserver' in window) await new Promise(r => { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); r(); } }); io.observe(host); });
  try {
    // 11-21 他嫌那条简单的鲸鱼丑、要「不要彩色的，一笔一笔勾勒」：换成评审台 90 分那幅鲸鱼妈妈驮村子的墨线（280 笔，不带上色）
    const rd = await fetch('sky/demo-ink.json?v=1').then(r => r.json());
    const img = new Image(); img.src = `items/${rd.id}.webp`; await img.decode();
    const ops = rd.strokes.map(s => ({ t: 'ink', c: '#1A1B24', w: Math.max(0.0026, s.w * 1.9), p: s.p }));
    const fake = { strokes: ops, composeInto(ctx, x, y, w, h) { ctx.save(); ctx.translate(x, y); for (const op of ops) drawStroke(ctx, op, w, h); ctx.restore(); } };
    const w = await enterSky({ photo: img, board: fake, line: '', sub: '', host });
    if (!w) return;
    host.querySelector('canvas').classList.add('on'); setTimeout(() => host.classList.add('live'), 1200);
    if (location.hostname === 'localhost' || params.has('debug')) window.__hero = w;
    for (const b of host.querySelectorAll('[data-turn]')) b.onclick = () => { w.turn(+b.dataset.turn * Math.PI / 3); host.classList.add('touched'); count('hero-turn'); };
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { for (const e of es) e.isIntersecting ? w.resume() : w.pause(); }, { threshold: 0.05 }).observe(host);
  } catch (_) {}
}
if (document.readyState === 'complete') setTimeout(startHero, 200); else addEventListener('load', () => setTimeout(startHero, 200), { once: true });
// ---------- app 里还有别的玩法（12-11）：两段短片 ----------
// 离得近了才挂地址（一段 2.5MB），看得见一半才放，滚走就停；「减少动态效果」或省流量时不自己放，点一下才放。
// 声音默认关；点开从头放（云谣的声音就是雨落下来的音），开一段就关另一段
{
  // 节日（12-1 到 1-6，和首屏金线树同一段）放捏圣诞老人；平常放捏兔耳朵、几种料起反应那段（12-11 他定 1-7 起换）
  const evergreen = $('playBabies');
  if (!SEASON && evergreen) {
    evergreen.dataset.clip = 'ears';
    evergreen.querySelector('video').setAttribute('aria-label', 'A cloud gets two ears and wakes up as a bunny; fire and thunder turn it into a firework kitty, then an octopus, a lava bear, an aurora bunny and more');
    evergreen.closest('.playcard').querySelector('p').textContent = 'Shape a cloud, drop on fire, thunder, ice or fluff, then wake it up. Every pair of ingredients does something different.';
  }
  const boxes = [...document.querySelectorAll('.playvid')], still = matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData;
  const hook = b => { const v = b.querySelector('video'); if (!v.src) { v.poster = `play/${b.dataset.clip}.webp?v=1`; v.src = `play/${b.dataset.clip}.mp4?v=2`; } return v; };
  const label = b => { const v = b.querySelector('video'), s = b.querySelector('.playsnd'), on = !v.muted && !v.paused; s.textContent = on ? 'Mute' : v.paused && still ? '▶ Play' : '♪ Play with sound'; s.setAttribute('aria-pressed', on); };
  const go = v => v.play()?.catch(() => {});
  for (const b of boxes) {
    const v = b.querySelector('video'), name = b.dataset.clip;
    const tap = () => {
      hook(b);
      if (!v.muted && !v.paused) { v.muted = true; if (still) v.pause(); }
      else { for (const o of boxes) if (o !== b) o.querySelector('video').muted = true; v.muted = false; v.currentTime = 0; go(v); count('play-sound-' + name); }
      boxes.forEach(label);
    };
    b.onclick = tap;   // 键在框里，点哪儿都算
    for (const e of ['play', 'pause']) v.addEventListener(e, () => label(b));
    label(b);
  }
  if ('IntersectionObserver' in window) {
    const near = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { hook(e.target); near.unobserve(e.target); } }, { rootMargin: '500px 0px' });
    const seen = new Set(), view = new IntersectionObserver(es => { for (const e of es) {
      const v = e.target.querySelector('video');
      if (e.intersectionRatio >= .5) { hook(e.target); if (!still) go(v); if (!seen.has(e.target)) { seen.add(e.target); count('play-view-' + e.target.dataset.clip); } }
      else if (!v.paused) { v.pause(); v.muted = true; }
    } }, { threshold: [0, .5] });
    for (const b of boxes) { near.observe(b); view.observe(b); }
  } else boxes.forEach(hook);
  document.querySelector('.hero-more')?.addEventListener('click', () => count('hero-more'));
}
// 首屏按钮：回到画板（11-20 他说「之前画过的，没看到画画的页面」——读档后停在揭晓那一步、画笔收起来了）。
// 已经画过：画留着、画笔亮出来，接着画或者 Start over
document.querySelector('.hero-go')?.addEventListener('click', e => {
  count('hero-go');
  // 画完了（停在揭晓）再点：新的一张画布
  if (stage !== 'draw' && !paperMode) { e.preventDefault(); said = ''; board.clear(); setStage('draw'); setTimeout(() => $('ask').scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }
});

let ITEM;
if (paperMode) {
  // 存着的那张纸先读出来：纸色以网址为准（从屋子里点了别的纸），画幅以存档为准
  try { const old = store && JSON.parse(store.getItem(key) || 'null'); if (old && ASPECTS[old.aspect]) aspect = old.aspect; } catch (_) {}
  const [W, H] = ASPECTS[aspect];
  ITEM = { id: 'paper', kind: 'paper', src: makePaper(paperKind, aspect), w: W, h: H, saw: [] };
  boot();
} else if (window.ITEM && window.ITEM.id === id) { ITEM = window.ITEM; boot(); }
else {
  const s = window.__item || Object.assign(document.createElement('script'), { src: `items/${id}.js` });
  s.addEventListener('load', () => { ITEM = window.ITEM; boot(); });
  if (!s.parentNode) document.head.appendChild(s);
}
