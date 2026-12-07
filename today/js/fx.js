// 天上路过的东西（12-04 他要「画画时不定时出现彩虹、流星、飞鸟」，B 档破例，只做网页）
//
// 规矩（12-04 跟他说好的）：
// - 只在天上：按照片算出哪里是云，过客从云后面过（画在线的下面，盖不住你画的）；
// - 下了第一笔才开始，停笔 2.5 秒以后才来；画框得在屏幕上、页面在前台；一回之后隔 35–70 秒；
// - 稀有：一次打开最多 6 回，彩虹最多 1 回，流星最多 3 回；流星只在看的人当地晚上（19 点到 5 点）；
// - 照片里没多少蓝天（阴天、满天云）就不放；系统开了「减少动态效果」一律不放；
// - 画完点 Done，一只鸟从你的画里飞出去（这只在云前面）。
// - 12-07 节日：平安夜、圣诞（12-24/25）天上过一架雪橇，跨年夜、元旦（12-31/1-1）放烟花；这两天头一回就是它，一次打开最多 2 回。
// 测试：?fx=birds（四种鸟轮着）| flock | geese | swallows | raptor | rainbow | meteor | sleigh | fireworks | flyout | all —— 不用下笔，载入后就轮着放（这样的访问不计数）。

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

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
  return { mask: c, rows, half, skyFrac: skyN / n, aspect: gh / gw, sky, gw, gh };
}

// 在天多的高度里挑一行（v：0 顶 1 底），只看上面 70%
function skyRow(info) {
  const n = info.rows.length, ok = [];
  for (let y = Math.floor(n * 0.06); y < n * 0.7; y++) if (info.rows[y] > 0.55) ok.push((y + 0.5) / n);
  return ok.length ? ok[Math.floor(Math.random() * ok.length)] : 0.15;
}

// ---------- 鸟（12-04 第二版：第一版两道弧被嫌「太假、轨迹单一」） ----------
// 每只鸟是个三维的小模型：身体＋两只翅膀，翅膀分内外两段、外段慢半拍、往上抬时外段收拢；
// 鸟在三维里飞（有的斜着往远处去、有的朝近处来），转弯时侧倾，所以同一只鸟一会儿是「m」一会儿是「十」字。
// 四种飞法随机挑：一小群在弯曲的航线上松散地飞、远处一行人字雁、两三只燕子乱窜、一只鹰在热气流里盘旋着过去。
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// 翅膀：展向 a（0 肩 → 1 翅尖）、前后 b（正的往前）；身体：[前后, 半宽]，左右对称
const SHAPES = {
  common: {
    wing: [[0.05, 0.11], [0.3, 0.14], [0.52, 0.12], [0.76, 0.05], [1, -0.07], [0.84, -0.1], [0.62, -0.11], [0.4, -0.14], [0.16, -0.16], [0.05, -0.13]],
    body: [[0.38, 0], [0.32, 0.035], [0.15, 0.065], [-0.08, 0.06], [-0.26, 0.035], [-0.42, 0.065], [-0.47, 0.03], [-0.45, 0]],
  },
  swallow: {
    wing: [[0.05, 0.12], [0.3, 0.16], [0.56, 0.1], [0.8, -0.05], [1, -0.22], [0.74, -0.14], [0.45, -0.12], [0.2, -0.14], [0.05, -0.14]],
    body: [[0.34, 0], [0.27, 0.04], [0.1, 0.06], [-0.12, 0.05], [-0.3, 0.03], [-0.6, 0.13], [-0.38, 0.02], [-0.42, 0]],
  },
  raptor: {
    wing: [[0.07, 0.15], [0.35, 0.19], [0.62, 0.17], [0.84, 0.13], [0.97, 0.08], [1, 0.03], [0.95, 0], [1.01, -0.035], [0.94, -0.06], [0.97, -0.09], [0.86, -0.11], [0.6, -0.14], [0.3, -0.16], [0.07, -0.14]],
    body: [[0.3, 0], [0.25, 0.045], [0.1, 0.07], [-0.12, 0.065], [-0.26, 0.05], [-0.42, 0.1], [-0.48, 0.06], [-0.48, 0]],
  },
};
const BIRD_RGB = '36, 38, 44';

/** 画一只鸟。X、Y、s 是像素（s≈半个翼展）；hx、hy 是画面上的前进方向，hz 是往远处（正）还是近处的分量 */
export function drawBird(g, X, Y, s, o) {
  const sh = SHAPES[o.shape || 'common'];
  const f = norm3([o.hx, o.hy, o.hz || 0]);
  const up = [0, -Math.cos(o.elev ?? 1.15), Math.sin(o.elev ?? 1.15)];   // 「天上」那个方向：画面往上、再往里一点（我们仰着头看）
  let u = up.map((v, i) => v - f[i] * dot3(f, up));
  if (Math.hypot(...u) < 0.05) u = [0, 0, 1];
  u = norm3(u);
  const fu = cross3(f, u), cb = Math.cos(o.bank || 0), sb = Math.sin(o.bank || 0);
  u = [0, 1, 2].map(i => u[i] * cb + fu[i] * sb);                       // 转弯侧倾
  const r = cross3(f, u);
  const amp = o.amp ?? 1, ph = o.phase || 0, dih = o.dihedral ?? 0.14;
  const t1 = dih + amp * 0.85 * Math.sin(ph), t2 = dih + amp * 1.15 * Math.sin(ph - 0.6);
  const fold = 1 - 0.4 * amp * Math.max(0, Math.cos(ph));               // 往上抬的半拍：外段收拢
  const wingPt = (side, a, b) => {
    let sx, sy;
    if (a <= 0.45) { sx = a * Math.cos(t1); sy = a * Math.sin(t1); }
    else { const k = (a - 0.45) * fold; sx = 0.45 * Math.cos(t1) + k * Math.cos(t2); sy = 0.45 * Math.sin(t1) + k * Math.sin(t2); }
    sx *= side;
    return [X + (r[0] * sx + u[0] * sy + f[0] * b) * s, Y + (r[1] * sx + u[1] * sy + f[1] * b) * s];
  };
  const bodyPt = (b, w) => [X + (f[0] * b + r[0] * w) * s, Y + (f[1] * b + r[1] * w) * s];
  g.beginPath();
  for (const side of [1, -1]) {
    sh.wing.forEach(([a, b], i) => { const p = wingPt(side, a, b); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
    g.closePath();
  }
  sh.body.forEach(([b, w], i) => { const p = bodyPt(b, w); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
  for (let i = sh.body.length - 1; i >= 0; i--) { const p = bodyPt(sh.body[i][0], -sh.body[i][1]); g.lineTo(p[0], p[1]); }
  g.closePath();
  g.fillStyle = `rgba(${BIRD_RGB}, ${o.alpha ?? 0.9})`; g.fill('nonzero');
  g.strokeStyle = g.fillStyle; g.lineJoin = 'round'; g.lineWidth = Math.max(0.7, s * 0.035); g.stroke();
}

// ---------- 航线：过几个点的平滑曲线（单位：画框宽 = 1），能按走过的长度取位置和方向，两头往外延 ----------
function makePath(pts, n = 20) {
  const P = [pts[0], ...pts, pts[pts.length - 1]], out = [];
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < n; k++) {
    const t = k / n, p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const q = j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t);
    out.push([q(0), q(1)]);
  }
  out.push(pts[pts.length - 1]);
  const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, L, len: L[L.length - 1] };
}
function along(path, d) {
  const N = path.pts.length;
  const seg = i => { const a = path.pts[i], b = path.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  if (d <= 0) { const [a, dx, dy] = seg(0); return { x: a[0] + dx * d, y: a[1] + dy * d, dx, dy }; }
  if (d >= path.len) { const [, dx, dy] = seg(N - 2), e = path.pts[N - 1]; return { x: e[0] + dx * (d - path.len), y: e[1] + dy * (d - path.len), dx, dy }; }
  let lo = 0, hi = N - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path.L[m] <= d) lo = m; else hi = m; }
  const [a, dx, dy] = seg(lo), t = d - path.L[lo];
  return { x: a[0] + dx * t, y: a[1] + dy * t, dx, dy };
}
// 走到这儿时每走一个单位转了多少弧度（带正负），用来算侧倾
function turnAt(path, d) {
  const a = along(path, d - 0.02), b = along(path, d + 0.02);
  let da = Math.atan2(b.dy, b.dx) - Math.atan2(a.dy, a.dx);
  if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  return da / 0.04;
}
const skyY = (info, j = 0) => Math.min(0.72, Math.max(0.04, skyRow(info) + j)) * info.aspect;
// 横穿：从一边进、过两三个弯、从另一边（或顶上）出去
function crossPath(info, mids, wig) {
  const dir = Math.random() < 0.5 ? 1 : -1, x0 = dir > 0 ? -0.15 : 1.15, x1 = -x0 + 1;
  const pts = [[x0, skyY(info)]];
  for (let i = 1; i <= mids; i++) pts.push([lerp(x0, x1, i / (mids + 1)) + rnd(-0.12, 0.12) * wig, skyY(info, rnd(-0.12, 0.12) * wig)]);
  pts.push(Math.random() < 0.25 ? [lerp(0.4, x1, Math.random()), -0.12] : [x1, skyY(info)]);
  return makePath(pts);
}
// 乱窜：在天上东一下西一下（燕子）
function dartPath(info) {
  const edge = () => { const k = Math.floor(Math.random() * 3); return k === 0 ? [-0.1, skyY(info)] : k === 1 ? [1.1, skyY(info)] : [rnd(0.1, 0.9), -0.1]; };
  const pts = [edge()];
  for (let i = 0, n = 3 + Math.floor(Math.random() * 3); i < n; i++) pts.push([rnd(0.08, 0.92), skyY(info, rnd(-0.08, 0.08))]);
  let e = edge(); if (Math.hypot(e[0] - pts[0][0], e[1] - pts[0][1]) < 0.4) e = [1 - pts[0][0], pts[0][1]];
  pts.push(e);
  return makePath(pts);
}
function pickKind(list) { let r = Math.random() * list.reduce((s, o) => s + o[1], 0); for (const [k, w] of list) if ((r -= w) <= 0) return k; return list[0][0]; }

// 一回鸟：返回 { dur, masked, draw }；每只鸟是个 at(t) → 位置、方向、扇翅
export function flock(info, kind = pickKind([['flock', 0.35], ['geese', 0.2], ['swallows', 0.25], ['raptor', 0.2]])) {
  const elev = rnd(0.95, 1.35), birds = [];   // 仰着头看：多半看到鸟的肚皮
  let dur = 0;
  if (kind === 'flock') {                       // 一小群，在弯曲的航线上松散地飞，扇一阵、滑一阵
    const path = crossPath(info, 2, 1), v = rnd(0.09, 0.13), n = 5 + Math.floor(Math.random() * 5);
    const hz0 = (Math.random() < 0.5 ? 1 : -1) * rnd(0.4, 1.1), base = rnd(0.011, 0.015);
    for (let i = 0; i < n; i++) {
      const lag = i ? rnd(0.15, 1.4) : 0, lat = i ? rnd(-0.06, 0.06) : 0, p = Math.random() * 7, fq = rnd(4.6, 6), wg = rnd(0.5, 1), sz = base * rnd(0.82, 1.15);
      birds.push(t => {
        const d = v * (t - lag), a = along(path, d), w = lat + 0.012 * Math.sin(t * 0.8 + p);
        return { x: a.x - a.dy * w, y: a.y + a.dx * w + 0.006 * Math.sin(t * 1.7 + p), hx: a.dx, hy: a.dy, hz: hz0 + 0.3 * Math.sin(t * 0.4 + p),
          bank: Math.max(-1, Math.min(1, turnAt(path, d) * v * 0.5)), s: sz, phase: t * fq * 2 * Math.PI + p,
          amp: smooth(-0.35, 0.25, Math.sin(t * wg + p)), dihedral: 0.12, shape: 'common', alpha: 0.88 };
      });
      dur = Math.max(dur, path.len / v + lag + 0.3);
    }
  } else if (kind === 'geese') {                // 远处一行人字雁，慢慢地、一直扇，扇的拍子从头往后传
    const path = crossPath(info, 1, 0.45), v = rnd(0.05, 0.068), n = 7 + Math.floor(Math.random() * 7);
    const hz0 = (Math.random() < 0.5 ? 1 : -1) * rnd(0.25, 0.8), base = rnd(0.011, 0.014), fq = rnd(2.5, 3);
    const lop = Math.random() < 0.5 ? 1 : 0.55;  // 有时两边一样长，有时一边长
    for (let i = 0; i < n; i++) {
      const k = Math.ceil(i / 2), side = i % 2 ? 1 : -1, lag = k * 0.42 * (side > 0 ? 1 : lop + 0.45), lat = side * k * 0.021, p = Math.random() * 6, sz = base * rnd(0.94, 1.06);
      birds.push(t => {
        const d = v * (t - lag), a = along(path, d), w = lat + 0.003 * Math.sin(t * 0.6 + p);
        return { x: a.x - a.dy * w, y: a.y + a.dx * w, hx: a.dx, hy: a.dy, hz: hz0, bank: Math.max(-0.6, Math.min(0.6, turnAt(path, d) * v * 0.5)),
          s: sz, phase: t * fq * 2 * Math.PI - k * 0.5, amp: 0.85, dihedral: 0.08, shape: 'common', alpha: 0.72 };
      });
      dur = Math.max(dur, path.len / v + lag + 0.3);
    }
  } else if (kind === 'swallows') {             // 两三只燕子，快、急转弯，扇几下就滑
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const path = dartPath(info), v = rnd(0.24, 0.32), lag = i * rnd(0.2, 0.8), p = Math.random() * 6, fq = rnd(7, 9), wg = rnd(1.6, 2.6), sz = rnd(0.01, 0.013);
      const hz0 = (Math.random() < 0.5 ? 1 : -1) * rnd(0.3, 0.9);
      birds.push(t => {
        const d = v * (t - lag), a = along(path, d);
        return { x: a.x, y: a.y, hx: a.dx, hy: a.dy, hz: hz0 + 0.6 * Math.sin(t * 1.3 + p), bank: Math.max(-1.2, Math.min(1.2, turnAt(path, d) * v * 0.6)),
          s: sz, phase: t * fq * 2 * Math.PI + p, amp: smooth(0.05, 0.6, Math.sin(t * wg + p)), dihedral: 0.04, shape: 'swallow', alpha: 0.9 };
      });
      dur = Math.max(dur, path.len / v + lag + 0.3);
    }
  } else {                                      // 一只鹰：几乎不扇，一圈一圈盘旋着从天上过去
    const dir = Math.random() < 0.5 ? 1 : -1, T = rnd(18, 24), x0 = dir > 0 ? -0.22 : 1.22, vx = (-2 * x0 + 1) / T;
    const R = rnd(0.09, 0.12), w = (Math.random() < 0.5 ? 1 : -1) * 2 * Math.PI / rnd(5, 6.2), p0 = Math.random() * 6, yc = skyY(info) + 0.04, sq = rnd(0.38, 0.5);
    const sz = rnd(0.026, 0.034), p = Math.random() * 6;
    birds.push(t => {
      const a = w * t + p0;
      const hx = vx - R * w * Math.sin(a), hy = sq * R * w * Math.cos(a), l = Math.hypot(hx, hy) || 1;
      return { x: x0 + vx * t + R * Math.cos(a), y: yc + sq * R * Math.sin(a) + 0.01 * Math.sin(t * 0.3), hx: hx / l, hy: hy / l, hz: 0.9 * Math.cos(a),
        bank: Math.sign(w) * (0.45 + 0.1 * Math.sin(t * 0.7)), s: sz * (1 + 0.1 * Math.sin(a)), phase: t * 3 * 2 * Math.PI + p,
        amp: smooth(0.8, 0.97, Math.sin(t * 0.55 + p)), dihedral: 0.2, shape: 'raptor', alpha: 0.9 };
    });
    dur = T;
  }
  return {
    dur, masked: true, kind,
    draw(g, t, W) {
      for (const at of birds) {
        const b = at(t);
        if (b.x < -0.2 || b.x > 1.2 || b.y < -0.2) continue;
        drawBird(g, b.x * W, b.y * W, b.s * W, { ...b, elev });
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

// ---------- 流星（12-04 第二版：再亮些、金色）：天先暗下来（只暗天，云还亮着），冒出星星，
// 一道金色的流星划过——外面一层宽的金色光晕、中间金色、芯是白金，头上一团亮光，尾巴上掉几粒金屑——天再亮回去 ----------
function meteor(info) {
  const dur = 5, T0 = 1.2, T1 = 1.15;   // 往下斜着划，1.15 秒划完
  // 挑一条尽量走在蓝天上的路线（试 16 条，取头经过的地方天最多的那条），别整颗躲在云后面
  const skyAt = (x, y) => { const i = Math.min(info.gw - 1, Math.max(0, Math.floor(x * info.gw))), j = Math.min(info.gh - 1, Math.max(0, Math.floor(y * info.gh))); return info.sky[j * info.gw + i]; };
  let best = null;
  for (let k = 0; k < 16; k++) {
    const dir = Math.random() < 0.5 ? 1 : -1, x0 = dir > 0 ? rnd(0.08, 0.4) : rnd(0.6, 0.92), y0 = rnd(0.04, 0.22), len = rnd(0.42, 0.55), ang = rnd(0.35, 0.65);
    const asp = 1 / info.aspect; let sc = 0;   // 路线在宽、高各自的比例里
    for (let q = 0.15; q <= 1; q += 0.085) sc += skyAt(x0 + Math.cos(ang) * dir * len * q * Math.max(1, info.aspect), y0 + Math.sin(ang) * len * q * Math.max(1, asp));
    if (!best || sc > best.sc) best = { sc, dir, x0, y0, len, ang };
  }
  const { dir, x0, y0, len, ang } = best;
  const stars = Array.from({ length: 22 }, () => ({ x: Math.random(), y: Math.random() * 0.75, r: rnd(0.6, 1.7), p: Math.random() * 6 }));
  const sparks = Array.from({ length: 14 }, () => ({ q: Math.random(), dx: rnd(-1, 1), dy: rnd(0.4, 1.6), r: rnd(0.6, 1.4), p: Math.random() }));
  return {
    dur, masked: true,
    draw(g, t, W, H) {
      const dusk = smooth(0, 1, t) * smooth(0, 1.2, dur - t);
      g.fillStyle = `rgba(14, 20, 58, ${0.46 * dusk})`; g.fillRect(0, 0, W, H);
      const px = Math.max(1.2, W / 600);
      for (const s of stars) {
        g.fillStyle = `rgba(255, 246, 220, ${dusk * (0.55 + 0.45 * Math.sin(t * 5 + s.p))})`;
        g.beginPath(); g.arc(s.x * W, s.y * H, s.r * px * 0.8, 0, Math.PI * 2); g.fill();
      }
      const u = (t - T0) / T1; if (u <= 0) return;
      const L = len * Math.max(W, H), cx = Math.cos(ang) * dir, cy = Math.sin(ang);
      const e = Math.min(1, u), out = u > 1 ? Math.max(0, 1 - (u - 1) * 2.2) : 1;   // 划完以后尾巴缩回去、慢慢灭
      if (out <= 0) return;
      const hx = x0 * W + cx * L * e, hy = y0 * H + cy * L * e;
      const tail = L * 0.5 * Math.min(1, e * 2.2) * out;
      const tx = hx - cx * tail, ty = hy - cy * tail;
      g.lineCap = 'round';
      for (const [w, c0, a] of [[12, '255, 190, 70', 0.28], [5, '255, 200, 90', 0.75], [2.2, '255, 248, 222', 1]]) {
        const gr = g.createLinearGradient(tx, ty, hx, hy);
        gr.addColorStop(0, `rgba(${c0}, 0)`); gr.addColorStop(0.7, `rgba(${c0}, ${a * 0.55 * out})`); gr.addColorStop(1, `rgba(${c0}, ${a * out})`);
        g.strokeStyle = gr; g.lineWidth = w * px;
        g.beginPath(); g.moveTo(tx, ty); g.lineTo(hx, hy); g.stroke();
      }
      const R = 22 * px * (0.8 + 0.2 * Math.sin(t * 40));
      const glow = g.createRadialGradient(hx, hy, 0, hx, hy, R);
      glow.addColorStop(0, `rgba(255, 253, 240, ${out})`); glow.addColorStop(0.18, `rgba(255, 226, 140, ${0.85 * out})`);
      glow.addColorStop(0.5, `rgba(255, 180, 60, ${0.3 * out})`); glow.addColorStop(1, 'rgba(255, 170, 50, 0)');
      g.fillStyle = glow; g.beginPath(); g.arc(hx, hy, R, 0, Math.PI * 2); g.fill();
      for (const k of sparks) {                       // 金屑：从尾巴上掉下来，往下飘、变暗
        const born = k.q * Math.min(1, u), age = Math.min(1, u) - born; if (age <= 0) continue;
        const sx = x0 * W + cx * L * born + k.dx * age * 18 * px, sy = y0 * H + cy * L * born + k.dy * age * 26 * px;
        const a = Math.max(0, 1 - age * 1.6) * out;
        g.fillStyle = `rgba(255, 214, 120, ${a})`; g.beginPath(); g.arc(sx, sy, k.r * px, 0, Math.PI * 2); g.fill();
      }
    },
  };
}

// ---------- 雪橇（12-24/25）：四头鹿拉着一架雪橇，从天上斜着往上跑过去，后面撒一路金粉；剪影和鸟一个颜色 ----------
function deer(g, x, y, s, ph) {
  // 一头鹿（朝右）：x、y 是身体中间，s 是身长；ph 是跑步的拍子
  const leg = (bx, k) => {   // 前腿、后腿两两一伙，一前一后地摆
    const a = Math.sin(ph + k) * 0.7;
    g.beginPath(); g.moveTo(x + bx * s, y + 0.08 * s);
    g.lineTo(x + bx * s + Math.sin(a) * 0.28 * s, y + 0.08 * s + Math.cos(a) * 0.28 * s); g.stroke();
  };
  g.lineWidth = Math.max(1, s * 0.07); g.lineCap = 'round';
  leg(0.3, 0); leg(0.24, Math.PI); leg(-0.3, Math.PI); leg(-0.24, 0);
  g.beginPath(); g.ellipse(x, y, 0.42 * s, 0.14 * s, -0.05, 0, Math.PI * 2); g.fill();              // 身子
  g.beginPath(); g.moveTo(x + 0.3 * s, y - 0.06 * s); g.lineTo(x + 0.46 * s, y - 0.34 * s); g.lineTo(x + 0.56 * s, y - 0.3 * s); g.lineTo(x + 0.42 * s, y + 0.02 * s); g.fill();   // 脖子
  g.beginPath(); g.ellipse(x + 0.58 * s, y - 0.34 * s, 0.13 * s, 0.07 * s, 0.35, 0, Math.PI * 2); g.fill();   // 头
  g.lineWidth = Math.max(0.8, s * 0.04);
  for (const dx of [0, 0.06]) {                                                                        // 鹿角
    g.beginPath(); g.moveTo(x + (0.5 + dx) * s, y - 0.4 * s); g.lineTo(x + (0.44 + dx) * s, y - 0.6 * s); g.lineTo(x + (0.36 + dx) * s, y - 0.68 * s);
    g.moveTo(x + (0.46 + dx) * s, y - 0.54 * s); g.lineTo(x + (0.56 + dx) * s, y - 0.66 * s); g.stroke();
  }
  g.beginPath(); g.moveTo(x - 0.4 * s, y - 0.06 * s); g.lineTo(x - 0.5 * s, y - 0.14 * s); g.stroke();   // 小尾巴
}
function sleighShape(g, x, y, s) {
  // 雪橇（朝右）＋坐着的人：x、y 是雪橇底中间，s 是雪橇长
  g.lineWidth = Math.max(1, s * 0.05); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - 0.5 * s, y + 0.12 * s); g.lineTo(x + 0.42 * s, y + 0.12 * s); g.quadraticCurveTo(x + 0.62 * s, y + 0.12 * s, x + 0.56 * s, y - 0.06 * s); g.stroke();   // 滑板
  g.beginPath(); g.moveTo(x - 0.2 * s, y + 0.12 * s); g.lineTo(x - 0.2 * s, y); g.moveTo(x + 0.25 * s, y + 0.12 * s); g.lineTo(x + 0.25 * s, y); g.stroke();
  g.beginPath(); g.moveTo(x - 0.5 * s, y - 0.42 * s); g.quadraticCurveTo(x - 0.34 * s, y - 0.1 * s, x - 0.38 * s, y); g.lineTo(x + 0.36 * s, y);
  g.quadraticCurveTo(x + 0.5 * s, y - 0.06 * s, x + 0.44 * s, y - 0.24 * s); g.lineTo(x - 0.12 * s, y - 0.22 * s); g.quadraticCurveTo(x - 0.3 * s, y - 0.28 * s, x - 0.5 * s, y - 0.42 * s); g.fill();   // 车身
  g.beginPath(); g.arc(x - 0.02 * s, y - 0.36 * s, 0.17 * s, 0, Math.PI * 2); g.fill();                        // 人：圆滚滚的身子
  g.beginPath(); g.arc(x + 0.02 * s, y - 0.58 * s, 0.09 * s, 0, Math.PI * 2); g.fill();                        // 头
  g.beginPath(); g.moveTo(x - 0.06 * s, y - 0.64 * s); g.quadraticCurveTo(x - 0.02 * s, y - 0.86 * s, x - 0.22 * s, y - 0.78 * s); g.lineTo(x + 0.1 * s, y - 0.62 * s); g.fill();   // 帽子
  g.beginPath(); g.ellipse(x - 0.26 * s, y - 0.34 * s, 0.14 * s, 0.17 * s, 0.3, 0, Math.PI * 2); g.fill();      // 一袋礼物
}
function sleigh(info) {
  const dir = Math.random() < 0.5 ? 1 : -1, x0 = dir > 0 ? -0.35 : 1.35, x1 = dir > 0 ? 1.35 : -0.35;
  const y0 = skyY(info) + 0.06 * info.aspect, rise = rnd(0.12, 0.2) * info.aspect;
  const path = makePath([[x0, y0], [lerp(x0, x1, 0.35), y0 - rise * 0.2], [lerp(x0, x1, 0.7), y0 - rise * 0.6], [x1, y0 - rise]]);
  const v = rnd(0.09, 0.115), dur = path.len / v + 1.2, sz = rnd(0.04, 0.048);
  const dust = Array.from({ length: 70 }, (_, i) => ({ t: i * dur / 70, dx: rnd(-1, 1), dy: rnd(0.3, 1.2), r: rnd(0.5, 1.3), tw: Math.random() * 6 }));
  return {
    dur, masked: true,
    draw(g, t, W) {
      const px = Math.max(1.2, W / 600), S = sz * W;
      const at = tt => along(path, v * tt);
      for (const d of dust) {   // 金粉：从雪橇后面撒下来，往下飘、一闪一闪地灭
        const age = t - d.t; if (age < 0 || age > 2.4) continue;
        const a = at(d.t), x = a.x * W - a.dx * S * 0.6 + d.dx * age * 6 * px, y = a.y * W + d.dy * age * 10 * px + S * 0.1;
        g.fillStyle = `rgba(255, 214, 120, ${Math.max(0, 1 - age / 2.4) * (0.6 + 0.4 * Math.sin(t * 9 + d.tw))})`;
        g.beginPath(); g.arc(x, y, d.r * px, 0, Math.PI * 2); g.fill();
      }
      const a = at(t), ang = Math.atan2(a.dy, a.dx);
      g.save(); g.translate(a.x * W, a.y * W); g.rotate(dir > 0 ? ang : ang - Math.PI); if (dir < 0) g.scale(-1, 1);
      // 现在朝右画：雪橇在原点，四头鹿两两一排在前面
      g.fillStyle = g.strokeStyle = `rgba(${BIRD_RGB}, 0.9)`;
      sleighShape(g, 0, 0, S * 1.5);
      const lead = [[1.6, 0], [2.55, -0.06], [3.5, -0.12], [4.45, -0.18]];
      g.lineWidth = Math.max(0.7, S * 0.03);
      g.beginPath(); g.moveTo(S * 0.75, -S * 0.15); for (const [k, dy] of lead) g.lineTo(S * (k + 0.25), S * (dy - 0.02)); g.stroke();   // 缰绳
      lead.forEach(([k, dy], i) => deer(g, S * k, S * dy, S * 0.95, t * 9 + i * 0.8));
      g.restore();
    },
  };
}

// ---------- 烟花（12-31/1-1）：天先暗下来，一朵接一朵地在蓝天那块炸开，往下垂、慢慢灭 ----------
const FIRE = [[255, 90, 90], [255, 200, 70], [90, 210, 130], [100, 170, 255], [255, 120, 210], [255, 245, 220]];
function fireworks(info) {
  const dur = 9;
  const skyAt = (x, y) => { const i = Math.min(info.gw - 1, Math.max(0, Math.floor(x * info.gw))), j = Math.min(info.gh - 1, Math.max(0, Math.floor(y * info.gh))); return info.sky[j * info.gw + i]; };
  const spots = [];
  for (let k = 0; k < 7; k++) {   // 每一朵试 12 个位置，挑天最多的那个
    let best = null;
    for (let q = 0; q < 12; q++) { const x = rnd(0.12, 0.88), y = rnd(0.1, 0.45); const sc = skyAt(x, y) - spots.reduce((m, o) => m + (Math.hypot(o.x - x, o.y - y) < 0.18 ? 0.6 : 0), 0); if (!best || sc > best.sc) best = { x, y, sc }; }
    const col = FIRE[Math.floor(Math.random() * FIRE.length)], col2 = Math.random() < 0.4 ? FIRE[Math.floor(Math.random() * FIRE.length)] : col;
    const n = 80 + Math.floor(Math.random() * 40), R = rnd(0.09, 0.14);
    spots.push({ x: best.x, y: best.y, t0: 1.1 + k * rnd(0.7, 1.0), col, col2, R, ring: Math.random() < 0.3,
      ps: Array.from({ length: n }, (_, i) => ({ a: i / n * Math.PI * 2 * 3 + rnd(-0.08, 0.08), v: Math.random() < 0.25 ? 1 : 0.3 + 0.68 * Math.sqrt(Math.random()), tw: Math.random() * 6 })) });   // 一团实的，不是一圈
  }
  const stars = Array.from({ length: 18 }, () => ({ x: Math.random(), y: Math.random() * 0.7, r: rnd(0.6, 1.5), p: Math.random() * 6 }));
  return {
    dur, masked: true,
    draw(g, t, W, H) {
      const dusk = smooth(0, 1, t) * smooth(0, 1.4, dur - t), px = Math.max(1.2, W / 600);
      g.fillStyle = `rgba(14, 20, 58, ${0.5 * dusk})`; g.fillRect(0, 0, W, H);
      for (const s of stars) { g.fillStyle = `rgba(255, 246, 220, ${dusk * (0.5 + 0.4 * Math.sin(t * 4 + s.p))})`; g.beginPath(); g.arc(s.x * W, s.y * H, s.r * px * 0.8, 0, Math.PI * 2); g.fill(); }
      g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';   // 叠在一起的地方更亮
      for (const f of spots) {
        const u = t - f.t0, cx = f.x * W, cy = f.y * H, up = 0.7;
        if (u < 0) continue;
        if (u < up) {   // 往上窜的那一道
          const e = u / up, y = lerp(H * 1.02, cy, 1 - (1 - e) ** 2);
          g.strokeStyle = `rgba(255, 230, 170, ${0.8 * (1 - e * 0.3)})`; g.lineWidth = 1.6 * px;
          g.beginPath(); g.moveTo(cx, y + 18 * px); g.lineTo(cx, y); g.stroke(); continue;
        }
        const k = u - up, life = 2.2; if (k > life) continue;
        const grow = 1 - (1 - Math.min(1, k / 0.9)) ** 3, fade = Math.max(0, 1 - k / life), R = f.R * W, drop = k * k * 0.05 * W;
        if (k < 0.25) { const fl = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.6); fl.addColorStop(0, `rgba(255,250,235,${0.7 * (1 - k / 0.25)})`); fl.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = fl; g.beginPath(); g.arc(cx, cy, R * 0.6, 0, Math.PI * 2); g.fill(); }
        for (const p of f.ps) {
          const r = R * (f.ring ? 1 : p.v) * grow, x = cx + Math.cos(p.a) * r, y = cy + Math.sin(p.a) * r * 0.92 + drop;
          const tail = R * 0.22 * (1 - grow * 0.45), c = p.v > 0.97 ? f.col2 : f.col;
          const a = fade * (k > 1.2 ? 0.55 + 0.45 * Math.sin(t * 22 + p.tw) : 1);   // 后半段一闪一闪
          g.strokeStyle = `rgba(${c.join(',')}, ${a * 0.55})`; g.lineWidth = 2.2 * px;
          g.beginPath(); g.moveTo(x - Math.cos(p.a) * tail, y - Math.sin(p.a) * tail * 0.92 - drop * 0.15); g.lineTo(x, y); g.stroke();
          g.fillStyle = `rgba(${c.join(',')}, ${a})`; g.beginPath(); g.arc(x, y, 1.4 * px, 0, Math.PI * 2); g.fill();
        }
      }
      g.globalCompositeOperation = 'source-over';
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
  const dur = 3.4, ex = at.u < 0.5 ? 1.15 : -0.15, ey = -0.15, cx = lerp(at.u, ex, 0.25), cy = at.v - 0.35, p = Math.random() * 6;
  const pos = e => [(1 - e) ** 2 * at.u + 2 * (1 - e) * e * cx + e * e * ex, (1 - e) ** 2 * at.v + 2 * (1 - e) * e * cy + e * e * ey];
  return {
    dur, masked: false,
    draw(g, t, W, H) {
      const u = t / dur, e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;   // 先慢后快地起飞
      const [x, y] = pos(e), [x2, y2] = pos(Math.min(1, e + 0.01)), hx = (x2 - x) * W, hy = (y2 - y) * H, l = Math.hypot(hx, hy) || 1;
      drawBird(g, x * W, y * H, lerp(0.05, 0.02, e) * W, { hx: hx / l, hy: hy / l, hz: 0.3 + 0.8 * e, elev: 1.1, bank: 0.25 * Math.sin(t * 2),
        phase: t * 5.5 * 2 * Math.PI + p, amp: 1 - 0.3 * e, dihedral: 0.12, shape: 'common', alpha: 0.92 * smooth(0, 0.06, u) * smooth(0, 0.1, 1 - u) });
    },
  };
}

/**
 * @param {object} o
 * @param {import('./board.js?v=2').Board} o.board  画板；过客那层插在照片上面、线的下面，跟着放大平移
 * @param {HTMLElement} o.figure  画框（看它在不在屏幕上）
 * @param {() => boolean} o.canRun  现在能不能来（在画画那一步、已经下过笔、是真云）
 * @param {(name: string) => void} o.count
 * @param {string|null} o.force  测试用：?fx=…
 */
export function startFx({ board, figure, canRun, count = () => {}, force = null, holiday = null }) {
  const none = { flyout() { return false; }, play() {} };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return none;
  const photo = board.photo, c = document.createElement('canvas'), off = document.createElement('canvas');
  c.className = 'layer fx'; c.setAttribute('aria-hidden', 'true');
  board.box.insertBefore(c, board.fill);
  let info = null, active = [], raf = 0, lastTouch = 0, inView = true, next = 0, total = 0;
  const shown = { birds: 0, rainbow: 0, meteor: 0, sleigh: 0, fireworks: 0 }, counted = new Set();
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
    const BIRDS = ['flock', 'geese', 'swallows', 'raptor'];
    const fx = kind === 'birds' ? flock(inf) : BIRDS.includes(kind) ? flock(inf, kind) : kind === 'rainbow' ? rainbow(inf) : kind === 'meteor' ? meteor(inf)
      : kind === 'sleigh' ? sleigh(inf) : kind === 'fireworks' ? fireworks(inf) : null;
    if (!fx) return false;
    const name = BIRDS.includes(kind) ? 'birds' : kind;
    shown[name]++; total++; run(fx, name); return true;
  }
  function choose() {
    const inf = look(); if (!inf || inf.skyFrac < 0.12 || total >= 6) return null;
    const h = new Date().getHours(), night = h >= 19 || h < 5;
    if (holiday && total === 0) return holiday;                // 节日那两天：头一回就是雪橇 / 烟花
    if (total === 0) return night ? 'meteor' : 'birds';        // 头一回：白天来群鸟，晚上来颗流星
    const opts = [['birds', 0.6]];
    if (holiday && shown[holiday] < 2) opts.push([holiday, 0.7]);
    if (night && shown.meteor < 3) opts.push(['meteor', 0.6]);
    if (!shown.rainbow) opts.push(['rainbow', night ? 0.2 : 0.4]);
    let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
    for (const [k, w] of opts) if ((r -= w) <= 0) return k;
    return 'birds';
  }

  if (force) {   // 测试：载入后就轮着放，一个放完歇 2 秒再来下一个
    const list = force === 'all' ? ['flock', 'meteor', 'geese', 'rainbow', 'sleigh', 'swallows', 'fireworks', 'raptor', 'flyout'] : force === 'birds' ? ['flock', 'geese', 'swallows', 'raptor'] : [force];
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
