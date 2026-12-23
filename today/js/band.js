// 小乐手（12-23，和 app 的 CloudSketch/Views/SkyBand.swift 同一套，照着搬的；改一边记得改另一边）：
// 点「Done」以后，一到三个线条小人从你自己画的那条线后面冒头，跳上来奏一句《蓝色多瑙河》，敲三角铁的散场后又多敲一下，一齐躺回线里。
// 站哪儿只看笔迹（findSpots）：脚下一段线够平、头顶没有别的线和贴纸、不出画面；找不到就不来。画一笔不动，也不进保存的图。
// 点一下画就跳过；系统开了「减弱动态效果」不来。声音走 WebAudio：iPhone 拨到静音就不响；放不出来就只看不听。
const { sin, cos, abs, PI, min, max, hypot, sqrt, exp, round, floor } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), sm = x => (x = clamp(x), x * x * (3 - 2 * x)), mix = (a, b, k) => a + (b - a) * k;
const back = x => { x = clamp(x) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };

// 谱：和 sfx/band-1/2/3.m4a 同一份（tools/promo/dancers/app_score.py 出的，别手改）。起奏以后的秒数
const S = { start: 1.35, beat: 0.3, end: 3.45, extra: 4.45, length: 5.17, leave: 6.62, total: 7.23, popGap: 0.12, peek: 0.42, air: 0.4, grab: 0.06, drawOut: 0.36, leaveGap: 0.08, sink: 0.45 };
const TUNE = [[0, 0.27], [0.3, 0.276], [0.6, 0.276], [0.9, 0.276], [1.2, 0.57]], TING = [[1.8, 0.5], [2.1, 0.5], [2.7, 0.5], [3, 0.5], [4.45, 1.2]];
const SCORE = {
  1: [[...TUNE, [1.8, 0.16], [2.1, 0.16], [2.7, 0.16], [3, 0.16], [3.45, 0.72], [3.45, 0.72], [4.45, 0.16]]],
  2: [[...TUNE, [3.45, 0.72], [3.45, 0.72]], TING],
  3: [[...TUNE, [3.45, 0.72]], [[0.3, 0.24], [0.6, 0.15], [0.9, 0.15], [1.2, 0.24], [1.5, 0.15], [1.8, 0.15], [2.1, 0.24], [2.4, 0.15], [2.7, 0.15], [3.45, 0.72]], TING],
};
const CAST = { 1: ['accordion'], 2: ['accordion', 'triangle'], 3: ['violin', 'accordion', 'triangle'] };
const REACH = 0.8;

// ---------- 站哪儿 ----------
const DARK = [0.13, 0.17, 0.24], PALE = [0.99, 0.97, 0.92];
const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const light = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a, b) => (max(a, b) + 0.05) / (min(a, b) + 0.05);
// 小人的线色：脚下画着的真颜色里挑和背后反差最大的，不取平均；都不清楚就换墨色或奶白
function tint(near, behind) {
  let best = null, k = 0;
  for (const c of near) { const v = contrast(light(c), behind); if (v > k) { k = v; best = c; } }
  if (best && k >= 2.4) return best;
  return contrast(light(DARK), behind) >= contrast(light(PALE), behind) ? DARK : PALE;
}
// px：笔迹（线＋填色）的 RGBA；stk：贴纸的 RGBA（只挡人，不给站）；sky：照片的 RGBA
export function findSpots(px, stk, sky, w, h) {
  const on = new Uint8Array(w * h), sum = new Int32Array(w * (h + 1));
  for (let i = 0; i < w * h; i++) on[i] = px[i * 4 + 3] > 44 ? 1 : 0;
  const all = new Int32Array(w * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; sum[i + w] = sum[i] + on[i]; all[i + w] = all[i] + (on[i] || (stk && stk[i * 4 + 3] > 44) ? 1 : 0);
  }
  let best = null;
  for (const tall of [0.24, 0.19, 0.15]) {
    const p = places(on, sum, all, w, h, h * tall);
    if (p.length > (best ? best.at.length : 0)) best = { tall, at: p };
    if (p.length >= 2) break;
  }
  if (!best) return null;
  const r = floor(h * best.tall * REACH);
  const spots = best.at.sort((a, b) => a[0] - b[0]).map(([x, y]) => {
    const walk = dir => {                         // 从脚下往一边走，贴着那条线；断了就平着接下去
      let at = y; const out = [], give = max(3, floor(r / 8));
      for (let d = 1; d <= r; d++) {
        const cx = x + dir * d;
        if (cx >= 0 && cx < w) {
          find: for (let k = 0; k <= give; k++) for (const yy of [at - k, at + k]) if (yy > 0 && yy < h && on[yy * w + cx] && !on[(yy - 1) * w + cx]) { at = yy; break find; }
        }
        out.push(at / h);
      }
      return out;
    };
    const near = [];
    for (let yy = max(0, y - 2); yy <= min(h - 1, y + 5); yy++) for (let xx = max(0, x - 8); xx <= min(w - 1, x + 8); xx++) {
      const i = (yy * w + xx) * 4; if (px[i + 3] > 150) near.push([px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]);
    }
    const tall = floor(h * best.tall), half = floor(tall / 4); let s = 0, n = 0;
    for (let yy = max(0, y - tall); yy < y; yy += 3) for (let xx = max(0, x - half); xx < min(w, x + half); xx += 3) { const i = (yy * w + xx) * 4; s += light([sky[i] / 255, sky[i + 1] / 255, sky[i + 2] / 255]); n++; }
    const c = tint(near, s / max(1, n));
    return { x: (x + 0.5) / w, y: y / h, line: [...walk(-1).reverse(), y / h, ...walk(1)], color: `rgb(${c.map(v => round(min(1, v) * 255)).join(',')})`, rgb: c };
  });
  return { spots, tall: best.tall };
}
function places(on, sum, all, w, h, tall) {
  const foot = floor(tall * 0.25), wide = floor(tall * 0.42), give = floor(tall * 0.14), room = floor(tall * 1.15);
  if (foot <= 2 || w <= wide * 2 + 8) return [];
  const found = [];
  for (let x = wide + 3; x < w - wide - 3; x += 3) for (let y = room + 3; y < h - 2; y++) {
    if (!on[y * w + x] || on[(y - 1) * w + x]) continue;
    const lo = y - give, hi = min(h, y + give); let n = 0, s = 0, s2 = 0;      // 脚下半个身高宽：每一列都得有线，起伏要小
    for (let cx = x - foot; cx < x + foot; cx++) if (sum[hi * w + cx] > sum[lo * w + cx]) { let yy = lo; while (!on[yy * w + cx]) yy++; const v = yy - lo; n++; s += v; s2 += v * v; }
    if (n < foot * 2 * 0.95) continue;
    const m = s / n, rough = sqrt(max(0, s2 / n - m * m)) / tall; if (rough >= 0.055) continue;
    const top = y - room, bot = y - floor(tall * 0.16); let ink = 0;            // 头顶到小腿这一块不能有别的线、贴纸
    for (let cx = x - wide; cx < x + wide && ink <= 2; cx++) ink += all[bot * w + cx] - all[top * w + cx];
    if (ink > 2) continue;
    found.push([rough + (sum[top * w + x] > 0 ? 0.03 : 0), x, y]);              // 站在画的外沿比站在肚子里好
  }
  found.sort((a, b) => a[0] - b[0]);
  const pick = [];
  for (const [, x, y] of found) if (pick.every(p => abs(x - p[0]) > tall * 0.95 || abs(y - p[1]) > tall * 1.3)) { pick.push([x, y]); if (pick.length === 3) break; }
  return pick;
}

// ---------- 一位小乐手的一帧（身体坐标：脚底 0、头顶 .88、身高 1） ----------
// 返回 { ops, clip, notes }；ops 里坐标是照片在画布上的像素
export function figure(spot, kind, index, count, W, H, h, t) {
  const notes = SCORE[count][index], X = spot.x * W, ground = spot.y * H, dir = kind === 'accordion' ? 1 : -1, fat = kind === 'accordion' ? 1.3 : 1, pen = max(1.5 * W / 926, h * 0.0215);
  const hat = (kind === 'triangle' ? 1.08 : 0.995) + pen / h / 2, free = max(0, ground / h - hat);    // 帽子顶到照片上沿还空几个身高
  let Y, sq = 1, lean = 0, sway = 0, bob = 0, tilt = 0, drag = 0, off = 0, look = 0, lookY = 0, eyes = null, mouth = 'smile', footR = 0, footL = 0, hl = null, hr = null, up = 0, env = 0;
  let frog, bow, bellows = 0.16, fan = 0.04, drop = 0, swing = 0, struck = 9;
  const mt = t - S.start; let k = -1; notes.forEach((n, i) => { if (n[0] <= mt) k = i; });
  const since = k < 0 ? 9 : mt - notes[k][0], until = k + 1 < notes.length ? notes[k + 1][0] - mt : 9;

  const tp = index * S.popGap, tj = tp + S.peek, tl = tj + S.air, tg = tl + S.grab, td = S.leave + index * S.leaveGap;
  const out = { ops: [], clip: null, notes: floating() };
  if (t < tp || t > td + S.sink) return out;
  const on = mt >= -0.05 && mt < S.length;
  if (t < tj) { off = mix(-1.08, -0.60, back((t - tp) / 0.28)); const u = t - tp; look = u < 0.2 ? -0.9 : u < 0.34 ? 0.9 : 0; }          // 冒出半个头，左右看看
  else if (t < tl) {                                                                                                           // 蹲一下，跳上来；离上沿近的跳矮一点
    const u = (t - tj) / S.air, q = min(1, free / 0.27);
    if (u < 0.22) off = -0.60 - 0.12 * sin(u / 0.22 * PI / 2); else { const v = (u - 0.22) / 0.78; off = -0.72 + 2.605 * v - 1.885 * v * v; }
    if (off > 0) off *= q;
    sq = 1 + 0.10 * q * sin(u * PI); mouth = 'grin'; eyes = 'happy';
  } else { const a = t - tl; sq = 1 - 0.17 * exp(-7 * a) * cos(17 * a); }                                                         // 落地弹两下
  const has = t > tg; up = has ? back((t - tg) / S.drawOut) : 0;
  if (t > tl && t < tg + S.drawOut) { bob -= 0.05 * sin(clamp((t - tg) / S.drawOut) * PI); lookY = -0.8; }
  env = on ? sm((mt + 0.05) / 0.4) * sm((S.length - mt) / 0.3) : 0;
  if (on) { const bar = (mt - S.beat) / (S.beat * 3) * PI; sway = env * 0.035 * sin(bar + index * 0.5); lean = sway * 1.6; drag = -env * cos(bar + index * 0.5); bob += env * 0.016 * abs(sin(bar)); }
  const inViolin = ([x, y]) => { const c = cos(-0.12), s = sin(-0.12); return [0.03 + x * c - y * s, 0.505 + drop + x * s + y * c]; };
  if (has) {
    drop = -(1 - up) * 0.5;
    if (kind === 'violin') {
      const len = k >= 0 ? notes[k][1] : 1, u = !on || k < 0 ? 0 : sm(since / max(0.16, min(len * 1.05, 0.9))), s = on && k >= 0 ? (k % 2 ? 1 - u : u) : 0.35, o = mix(-0.06, -0.30, s);
      bow = [cos(1), sin(1)]; frog = [0.145 + bow[0] * o, 0.012 + bow[1] * o]; hr = inViolin([0.335, -0.01]); hl = inViolin(frog);
      if (on) { eyes = 'shut'; tilt = 0.20 + 0.05 * sin(mt * 3); }
    } else if (kind === 'accordion') {
      const b = S.beat, ph = on ? (mt - b) / (b * 6) * 2 * PI : -PI / 2;
      bellows = mix(0.16, 0.25 + 0.11 * sin(ph), env); fan = mix(0.04, 0.16 + 0.16 * sin(ph), env);
      if (count === 1 && mt > S.extra) bellows -= 0.05 * exp(-(mt - S.extra) * 6);
      hl = [-bellows * 0.98 - 0.02, 0.36 + drop]; hr = [bellows * 0.98 + 0.02, 0.36 + drop];
      if (on) { mouth = 'grin'; eyes = sin(mt * 0.9) > 0.1 ? 'happy' : null; tilt = 0.13 * sin(ph / 2); footR = 0.05 * max(0, sin((mt - b) / b * PI)) * env; }
    } else {
      const a = since, b = until, hit = on && b < 0.22 ? sm(1 - b / 0.22) : on ? exp(-a * 9) : 0, raise = on ? max(sm((0.75 - b) / 0.4), a < 0.5 ? 1 - sm((a - 0.25) / 0.25) : 0) : 0.2;
      swing = on ? 0.5 * exp(-a * 1.6) * sin(a * 11) : 0; struck = a; hr = [0.315, 0.56 + drop + 0.02 * raise];
      hl = [mix(mix(-0.16, 0.02, raise), 0.13, hit), mix(mix(0.27, 0.22, raise), 0.30, hit) + drop];
      if (on) {
        if (a > 0.7 && b > 0.8) { look = sin(mt * 3.4) > 0 ? 0.9 : -0.7; mouth = 'flat'; footL = 0.05 * max(0, sin((mt - S.beat) / S.beat * 2 * PI)) * env; }   // 没他的事：东张西望，跺跺脚
        else { look = 0.9; lookY = 0.1; mouth = a < 0.55 ? 'grin' : 'o'; eyes = a < 0.55 ? 'happy' : null; }
        if (b < 0.2) bob -= 0.02; if (a < 0.18) bob += 0.05 * sin(a / 0.18 * PI);
      }
    }
  }
  const culprit = kind === 'triangle' || count === 1;                                                                           // 散场以后又多响的那一声：都一愣
  if (mt > S.end + 0.75 && mt < S.length + 0.4) {
    if (!culprit) { tilt = 0; if (mt < S.extra) { eyes = 'happy'; mouth = 'smile'; } else { eyes = 'wide'; look = 1; mouth = 'o'; } }
    else if (mt > S.extra + (count === 1 ? 0.06 : 0.30)) { eyes = 'wide'; mouth = 'wavy'; look = count === 1 ? 0 : 0.8; sq = 0.94; }
  }
  if (t > td) { const u = (t - td) / S.sink; off = u < 0.25 ? 0.06 * sin(u / 0.25 * PI) : -1.35 * sm((u - 0.25) / 0.75); }
  if (t < tj) { hl = [-0.15, 0.575]; hr = [0.15, 0.575]; } else if (!hl) { const j = t < tl; hl = j ? [-0.27, 0.62] : [-0.135, 0.26]; hr = j ? [0.27, 0.62] : [0.135, 0.26]; }
  tilt *= env;
  if (off >= 0) bob -= max(0, hat * sq + bob + off - ground / h);                                                                // 顶到上沿为止
  Y = ground - off * h;
  if (off < 0 || (has && up < 0.99)) {                                                                                         // 半截身子在线后面、乐器还没掏出来：线以下的不画
    const r = REACH * h, n = spot.line.length, p = [[X - r, ground - h * 4]];
    spot.line.forEach((y, i) => p.push([X - r + 2 * r * i / max(1, n - 1), y * H - pen * 0.2])); p.push([X + r, ground - h * 4]); out.clip = p;
  }

  // 坐标
  const at = (x, y) => [X + dir * x * h, Y - y * h];
  const body = ([x, y]) => { const c = clamp(y / 0.2), yy = y * sq + bob * c, xx = x * (1 + (1 - sq) * 0.8), a = lean * c, dy = yy - 0.2; return at(xx * cos(a) + dy * sin(a) * c + sway * c, 0.2 + dy * cos(a) - xx * sin(a) * c); };
  const head = ([x, y]) => { const dy = y - 0.53; return body([x * cos(tilt) + dy * sin(tilt), 0.53 - x * sin(tilt) + dy * cos(tilt)]); };
  const local = (ox, oy, a) => ([x, y]) => body([ox + x * cos(a) - y * sin(a), oy + x * sin(a) + y * cos(a)]);
  // 落笔。op：{ p 点, smooth, shut, w 线宽, erase, fill, dot 半径 }
  const add = o => out.ops.push(o);
  const line = (p, q = 1, place = body, smooth = true) => add({ p: p.map(place), smooth: smooth && p.length > 2, w: pen * q * 0.92 });
  const shape = (p, q = 1, place = body, smooth = true, erase = true) => add({ p: p.map(place), smooth, shut: true, w: pen * q, erase });
  const oval = (x, y, rx, ry, q = 1, place = body, erase = true) => shape(Array.from({ length: 12 }, (_, i) => [x + cos(i / 6 * PI) * rx, y + sin(i / 6 * PI) * ry]), q, place, true, erase);
  const dot = (x, y, r, place = body) => add({ p: [place([x, y])], dot: max(0.9 * W / 926, r * h) });
  const arm = (s, to) => {
    const a = [s * 0.078 * fat, 0.465], L = 0.335, d = hypot(to[0] - a[0], to[1] - a[1]), f = min(1, L / max(d, 0.001)), q = [mix(a[0], to[0], f), mix(a[1], to[1], f)], dd = max(0.001, min(d, L)), bend = sqrt(max(0, L * L - dd * dd)) / 2;
    const nx = -(q[1] - a[1]) / dd, ny = (q[0] - a[0]) / dd, w = 2 * sm(0.5 + 1.1 * (nx * s - ny * 0.25)) - 1;
    line([a, [(a[0] + q[0]) / 2 + nx * bend * w, (a[1] + q[1]) / 2 + ny * bend * w], q], 0.98); dot(q[0], q[1], 0.021);
  };
  for (const s of [-1, 1]) {                                                                                                     // 腿：两只脚各踩各的
    const lift = s < 0 ? footL : footR; let gap = 0;
    if (off === 0) { const u = (dir * s * 0.07 / REACH + 1) / 2 * (spot.line.length - 1); gap = clamp((Y - spot.line[round(u)] * H) / h, -0.12, 0.12); }
    const f = [s * 0.07, 0.012 + gap + lift];
    add({ p: [body([s * 0.05 * fat, 0.245]), at(s * 0.075 + sway * 0.45, 0.12 + bob * 0.5 + gap * 0.5 + lift * 0.6), at(...f)], smooth: true, w: pen * 0.92 });
    add({ p: [at(...f), at(f[0] + s * 0.045, f[1] + lift * 0.3)], w: pen * 1.05 });
  }
  shape([[-0.095, 0.245], [-0.118, 0.33], [-0.082, 0.47], [0, 0.53], [0.082, 0.47], [0.118, 0.33], [0.095, 0.245], [0, 0.225]].map(([x, y]) => [x * fat, y]));
  face();
  if (!has) { arm(-1, hl); arm(1, hr); }
  else if (kind === 'violin') {
    const V = local(0.03, 0.505 + drop, -0.12 - lean * 0.3); arm(1, hr);
    shape([[0, 0], [0.02, 0.05], [0.075, 0.045], [0.105, 0.028], [0.14, 0.05], [0.20, 0.045], [0.215, 0], [0.20, -0.045], [0.14, -0.05], [0.105, -0.028], [0.075, -0.045], [0.02, -0.05]], 0.9, V);
    line([[0.13, 0], [0.36, 0]], 1.2, V); oval(0.375, 0.004, 0.018, 0.018, 0.8, V); line([[0.09, -0.014], [0.105, 0], [0.09, 0.014]], 0.6, V);
    line([frog, [frog[0] + bow[0] * 0.43, frog[1] + bow[1] * 0.43]], 0.75, V); arm(-1, hl);
  } else if (kind === 'accordion') {
    const w = bellows, y = 0.36 + drop, n = 7, top = [], bot = [];
    for (let i = 0; i <= n * 2; i++) { const u = i / (n * 2) * 2 - 1, zig = i % 2 ? 0.016 : -0.004; top.push([u * w * 0.86, y + 0.105 + zig + fan * 0.11 * (1 - u * u) + fan * abs(u) * 0.02]); bot.push([u * w * 0.80, y - 0.105 - zig + fan * 0.07 * (1 - u * u)]); }
    shape([...top, ...[...bot].reverse()], 0.8, body, false); for (let i = 1; i < n * 2; i += 2) line([top[i], bot[i]], 0.5);
    for (const s of [-1, 1]) { const E = local(s * w * 0.92, y, -s * fan * 0.55); shape([[-0.032, -0.125], [-0.032, 0.125], [0.032, 0.125], [0.032, -0.125]], 1, E, false); for (const j of [-0.07, -0.025, 0.02, 0.065]) dot(0, j, 0.009, E); }
    arm(-1, hl); arm(1, hr);
  } else {
    const o = [0.325, 0.52 + drop], T = local(o[0], o[1], swing);
    line([[0, 0.06], [0, 0]], 0.6, T); line([[0.02, -0.155], [-0.095, -0.155], [0, -0.005], [0.095, -0.155], [0.045, -0.155]], 1.15, T, false);
    arm(1, hr); arm(-1, hl); line([hl, [hl[0] + 0.12, hl[1] + 0.05]], 1.2);
    if (struck < 0.3) { const q = struck / 0.3; for (let i = 0; i < 6; i++) { const a = -PI * 0.75 + i * PI * 0.3, r0 = 0.15 + q * 0.06, r1 = r0 + 0.06 * (1 - q); line([[o[0] + cos(a) * r0, o[1] - 0.09 + sin(a) * r0], [o[0] + cos(a) * r1, o[1] - 0.09 + sin(a) * r1]], 0.8); } }
  }
  return out;

  function face() {
    oval(0, 0.70, 0.185, 0.178, 1, head);
    const fx = look * 0.062, fy = 0.70 + lookY * 0.04, blink = !eyes && (t * 0.37 + index * 0.31) % 1 < 0.045, e = eyes || (blink ? 'shut' : 'dot');
    for (const s of [-1, 1]) {
      const x = fx + s * 0.066 * (1 - abs(look) * 0.15), y = fy + 0.012;
      if (e === 'dot') dot(x, y, 0.0165, head);
      else if (e === 'wide') { oval(x, y, 0.034, 0.038, 0.75, head, false); dot(x + look * 0.012, y + lookY * 0.012, 0.013, head); }
      else if (e === 'happy') line([[x - 0.032, y - 0.008], [x, y + 0.022], [x + 0.032, y - 0.008]], 0.85, head);
      else line([[x - 0.032, y + 0.008], [x, y - 0.014], [x + 0.032, y + 0.008]], 0.85, head);
      for (const d of [0, 0.02]) line([[fx + s * 0.118 + d - 0.01, fy - 0.042], [fx + s * 0.118 + d - 0.001, fy - 0.024]], 0.5, head);
    }
    const my = fy - 0.062;
    if (mouth === 'smile') line([[fx - 0.034, my + 0.008], [fx, my - 0.014], [fx + 0.034, my + 0.008]], 0.85, head);
    else if (mouth === 'grin') shape([[fx - 0.05, my + 0.014], [fx, my + 0.008], [fx + 0.05, my + 0.014], [fx + 0.028, my - 0.032], [fx - 0.028, my - 0.032]], 0.8, head, true, false);
    else if (mouth === 'o') oval(fx, my, 0.017, 0.02, 0.8, head, false);
    else if (mouth === 'flat') line([[fx - 0.026, my], [fx + 0.026, my]], 0.85, head);
    else line([[fx - 0.04, my], [fx - 0.02, my + 0.012], [fx, my - 0.006], [fx + 0.02, my + 0.012], [fx + 0.04, my]], 0.85, head);
    if (kind === 'violin') {                                                                                                      // 马尾
      line([[-0.02, 0.885], [0.05, 0.90], [0.11, 0.845], [0.125, 0.78]], 1, head);
      line([[-0.10, 0.86], [-0.21 + drag * 0.02, 0.93], [-0.30 + drag * 0.04, 0.86], [-0.27 + drag * 0.06, 0.72], [-0.31 + drag * 0.08, 0.64]], 1, head);
      line([[-0.12, 0.84], [-0.22 + drag * 0.02, 0.86], [-0.245 + drag * 0.04, 0.76], [-0.235 + drag * 0.06, 0.68]], 0.8, head);
    } else if (kind === 'accordion') {                                                                                            // 贝雷帽
      shape([[-0.17, 0.80], [-0.20, 0.87], [-0.10, 0.945], [0.06, 0.95], [0.19, 0.90], [0.205, 0.85], [0.14, 0.825], [0, 0.835]], 1, head); line([[0, 0.95], [0.012, 0.995]], 1.2, head);
    } else {                                                                                                                      // 毛线帽，顶上一颗球
      shape([[-0.165, 0.79], [-0.15, 0.90], [-0.05, 0.98], [0.05, 0.98], [0.15, 0.90], [0.165, 0.79]], 1, head); shape([[-0.185, 0.765], [-0.185, 0.82], [0.185, 0.82], [0.185, 0.765]], 1, head, false);
      oval(drag * 0.03, 1.03, 0.055, 0.05, 1, head); for (const x of [-0.09, 0, 0.09]) line([[x, 0.785], [x, 0.805]], 0.7, head);
    }
  }
  // 飘起来的音符：拉旋律的、敲叮叮的才冒；一个音一枚，往上飘 1.4 秒淡掉
  function floating() {
    if (kind === 'accordion' && count === 3) return [];
    const src = kind === 'triangle' ? [0.46, 0.66] : kind === 'violin' ? [0.40, 0.74] : [0.30, 0.80], res = [];
    notes.forEach((n, j) => {
      const u = (mt - n[0]) / 1.4; if (u <= 0 || u >= 1 || (j && notes[j - 1][0] === n[0])) return;
      const r = sin((j + index * 9) * 127.1) * 43758.5453, jig = r - floor(r) - 0.5, s = h * 0.09 * back(u * 5);
      const x = X + dir * src[0] * h + h * 0.11 * sin(u * 5 + j) + jig * h * 0.17, y = ground - src[1] * h - u * h * 0.56; if (y - s * 1.2 <= 0) return;
      const q = (a, b) => [x + a * s, y - b * s], blob = (dx, dy) => Array.from({ length: 10 }, (_, i) => { const a = i / 5 * PI; return q(cos(a) * 0.30 + dx, sin(a) * 0.21 + cos(a) * 0.08 + dy); });
      const heads = [blob(0, 0)], stems = [{ p: [q(0.28, 0.05), q(0.32, 1.05)] }];
      if ((j + index) % 2) stems.push({ p: [q(0.32, 1.05), q(0.55, 0.88), q(0.62, 0.60)], smooth: true }); else { heads.push(blob(0.70, 0.10)); stems.push({ p: [q(0.32, 1.05), q(1.02, 1.15), q(0.98, 0.15)] }); }
      res.push({ heads, stems, w: pen * 0.8, alpha: 1 - sm((u - 0.6) / 0.4) });
    });
    return res;
  }
}

// ---------- 画到画布上 ----------
function trace(g, q, smooth, shut) {              // 过每个点的圆滑线（Catmull-Rom，换成三次贝塞尔）
  g.beginPath(); g.moveTo(q[0][0], q[0][1]); const n = q.length;
  if (!smooth) for (let i = 1; i < n; i++) g.lineTo(q[i][0], q[i][1]);
  else { const v = i => shut ? q[(i + n) % n] : q[min(n - 1, max(0, i))]; for (let i = 0; i < (shut ? n : n - 1); i++) { const a = v(i - 1), b = v(i), c = v(i + 1), d = v(i + 2); g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } }
  if (shut) g.closePath();
}
export function drawBand(g, own, plan, W, H, t) {   // own：一位一层的离屏画布（擦掉身后的线只擦自己这一层）
  const kinds = CAST[plan.spots.length], h = plan.tall * H, o = own.getContext('2d');
  plan.spots.forEach((spot, i) => {
    const f = figure(spot, kinds[i], i, kinds.length, W, H, h, t), x0 = max(0, floor(spot.x * W - h)), y0 = max(0, floor(spot.y * H - h * 1.95)), bw = min(W - x0, floor(h * 2)), bh = min(H - y0, floor(h * 2.2));
    if (f.ops.length) {
      o.save(); o.clearRect(x0, y0, bw, bh); o.lineCap = o.lineJoin = 'round'; o.strokeStyle = o.fillStyle = spot.color;
      if (f.clip) { trace(o, f.clip, false, true); o.clip(); }
      for (const p of f.ops) {
        if (p.dot) { o.beginPath(); o.arc(p.p[0][0], p.p[0][1], p.dot, 0, 2 * PI); o.fill(); continue; }
        trace(o, p.p, p.smooth, p.shut);
        if (p.erase) { o.globalCompositeOperation = 'destination-out'; o.fill(); o.globalCompositeOperation = 'source-over'; }
        o.lineWidth = p.w; o.stroke();
      }
      o.restore(); g.drawImage(own, x0, y0, bw, bh, x0, y0, bw, bh);
    }
    g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = spot.color;
    for (const n of f.notes) { g.globalAlpha = n.alpha; g.lineWidth = n.w; for (const b of n.heads) { trace(g, b, true, true); g.fill(); } for (const s of n.stems) { trace(g, s.p, s.smooth, false); g.stroke(); } }
    g.restore();
  });
}

// ---------- 挂到画板上 ----------
export function startBand({ board, figure: fig, count = () => {} }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const files = {}; let ac = null, node = null, gain = null, raf = 0, over = null, layer = null, mute = null;
  // 声音先取回来（停笔两秒，照这会儿站得下几位取那一份），点 Done 那一下才开声音：浏览器只让手势里开
  const fetchOne = n => files[n] ||= fetch(new URL(`../sfx/band-${n}.m4a?v=1`, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  const grab = (list, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; for (const s of list) if (s.width || s.naturalWidth) g.drawImage(s, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  function look() {
    const p = board.photo; if (!p.naturalWidth || !board.strokes.length) return null;
    const w = 480, h = round(480 * p.naturalHeight / p.naturalWidth); if (h <= 60 || h >= 2000) return null;
    try { return findSpots(grab([board.fill, board.ink], w, h), board.stickers.length ? grab([board.stk], w, h) : null, grab([p], w, h), w, h); } catch (_) { return null; }
  }
  async function sound(n, t0) {
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume();
      const raw = await fetchOne(n), buf = raw && await ac.decodeAudioData(raw.slice(0)); if (!buf || !over || mute.hidden) return;
      const late = (performance.now() - t0) / 1000; node = ac.createBufferSource(); gain = ac.createGain(); gain.gain.value = 0.8; node.buffer = buf; node.connect(gain).connect(ac.destination);
      late < 0 ? node.start(ac.currentTime - late) : late < buf.duration ? node.start(0, late) : null;
    } catch (_) {}
  }
  function hush() { if (gain) { try { gain.gain.setTargetAtTime(0, ac.currentTime, 0.05); node.stop(ac.currentTime + 0.3); } catch (_) {} } node = gain = null; }
  function stop(skipped = false) {
    if (!over) return; const end = over; over = null; cancelAnimationFrame(raf); hush(); mute.hidden = true; fig.classList.remove('banding');
    if (skipped) count('band-skip');
    const c = layer; if (c.animate && skipped) c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 }).onfinish = () => { if (!over) c.width = 0; }; else c.width = 0;
    end();
  }
  // 站得下就开演，返回演完（或跳过）的 Promise；没地方站返回 null，照旧往下走
  function play() {
    if (over || still.matches) return null;
    const plan = look(); if (!plan) return null;
    if (!layer) {
      layer = document.createElement('canvas'); layer.className = 'layer band'; layer.setAttribute('aria-hidden', 'true'); board.box.append(layer);
      mute = document.createElement('button'); mute.type = 'button'; mute.className = 'bandmute'; mute.textContent = 'Mute'; mute.hidden = true; fig.append(mute);
      mute.onclick = e => { e.stopPropagation(); hush(); mute.hidden = true; };
      fig.addEventListener('click', e => { if (over && e.target !== mute) stop(true); });   // 点按才算，手指划过去滚页面不算
    }
    const own = document.createElement('canvas'), t0 = performance.now() + 750, done = new Promise(r => { over = r; });
    mute.hidden = false; fig.classList.add('banding'); count('band'); sound(plan.spots.length, t0);
    const frame = now => {
      if (!over) return; const t = (now - t0) / 1000; if (t > S.total) return stop();
      const dpr = min(devicePixelRatio || 1, 2), w = round(board.photo.offsetWidth * dpr), h = round(board.photo.offsetHeight * dpr);   // 转屏、改窗口大小跟着变
      if (w && h) { if (layer.width !== w || layer.height !== h) { layer.width = own.width = w; layer.height = own.height = h; } const g = layer.getContext('2d'); g.clearRect(0, 0, w, h); if (t >= 0) drawBand(g, own, plan, w, h, t); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return done;
  }
  let warmT = 0;
  function warm() { if (still.matches) return; clearTimeout(warmT); warmT = setTimeout(() => { if (over || board.cur) return; const p = look(); if (p) fetchOne(p.spots.length); }, 2000); }
  return { play, stop, look, warm, get playing() { return !!over; } };
}
