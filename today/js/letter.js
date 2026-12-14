// 云来信（12-13）：把一朵云和你在上面画的东西装进一条链接，寄给朋友。朋友先画自己看见的，再揭晓你的。
// 不上传、不存：画压缩以后放在链接 # 后面（浏览器不会把 # 后面发给服务器），这页照旧「不存你的画」。
// 链接：/today/?c=<云的编号>&s=letter#L=<数据>。数据 = { v, c, a: 寄信人 { s: 看见什么, d: 画 }, b?: 回信人 }
// 只有 a：收信，先猜；a 和 b 都有：回信，直接并排揭晓。
// 12-14 app 也寄（CloudSketch/Support/LetterLink.swift，同一个格式）：app 的笔换成网页的笔，填色是 t:'area'、r: 几圈边

const XY = 2000, WS = 1e5;   // 坐标存到 1/2000（1600 宽的图上不到一个像素），线宽存到 1e-5

/** 去掉几乎在一条直线上的点（Ramer–Douglas–Peucker），线看着一样、点少一大半 */
function simplify(p, eps) {
  if (p.length < 4) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const stack = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let far = -1, dmax = eps;
    const [ax, ay] = p[a], [bx, by] = p[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      // 带粗细的笔（毛笔、墨水笔按压力变粗细）：粗细变化大的点也留着
      // 首尾重合（画了个圈，比如眼睛）就量到起点的距离，不然整圈都算「在线上」被删光
      const d = (L < 1e-6 ? Math.hypot(p[i][0] - ax, p[i][1] - ay) : Math.abs(dy * p[i][0] - dx * p[i][1] + bx * ay - by * ax) / L)
        + (p[i].length > 2 && p[a].length > 2 ? Math.abs(p[i][2] - (p[a][2] + p[b][2]) / 2) * 0.5 : 0);
      if (d > dmax) { dmax = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** 点列 → 一串整数差值（压缩得动） */
function packPts(p) {
  const dim = p.some(q => q.length > 2) ? 3 : 2, out = [dim];
  let px = 0, py = 0, pw = 0;
  for (const q of p) {
    const x = Math.round(q[0] * XY), y = Math.round(q[1] * XY);
    out.push(x - px, y - py); px = x; py = y;
    if (dim === 3) { const w = Math.round((q[2] || 0) * WS); out.push(w - pw); pw = w; }
  }
  return out;
}
function unpackPts(a) {
  const dim = a[0], p = []; let x = 0, y = 0, w = 0;
  for (let i = 1; i + dim - 1 < a.length; i += dim) {
    x += a[i]; y += a[i + 1];
    if (dim === 3) { w += a[i + 2]; p.push([x / XY, y / XY, w / WS]); } else p.push([x / XY, y / XY]);
  }
  return p;
}
const r4 = v => typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v;

/** 画（board.toJSON()）→ 能放进链接的样子。贴上去的图片（白纸上画好挪过来的那张）太大，不带 */
export function packDrawing(d) {
  const strokes = (d.strokes || []).map(s => {
    const o = {};
    for (const [k, v] of Object.entries(s)) o[k] = k === 'p' ? packPts(simplify(v, 0.0006)) : k === 'r' ? v.map(r => packPts(simplify(r, 0.0006))) : r4(v);
    return o;
  });
  const stickers = (d.stickers || []).filter(s => s.k !== 'img').map(s => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, r4(v)])));
  return { strokes, stickers };
}
export function unpackDrawing(d) {
  return {
    strokes: (d?.strokes || []).map(s => {
      const o = Array.isArray(s.p) && typeof s.p[0] === 'number' ? { ...s, p: unpackPts(s.p) } : { ...s };
      // app 寄来的填色（12-14）：几圈边，每圈和 p 一样压过
      if (Array.isArray(s.r)) o.r = s.r.map(r => (Array.isArray(r) && typeof r[0] === 'number' ? unpackPts(r) : r));
      return o;
    }),
    stickers: (d?.stickers || []).filter(s => s && s.k !== 'img'),
  };
}

// ---------- 压缩 + base64url ----------
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
async function pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); }

/** 信 → 链接 # 后面那段。有 CompressionStream 就压（开头 1），没有就原样（开头 0） */
export async function seal(letter) {
  const raw = new TextEncoder().encode(JSON.stringify(letter));
  if (typeof CompressionStream === 'function') {
    try { return '1' + b64(await pipe(raw, new CompressionStream('deflate-raw'))); } catch (_) {}
  }
  return '0' + b64(raw);
}
/** 链接 # 后面那段 → 信；看不懂就是 null */
export async function open(code) {
  try {
    if (!code) return null;
    let u8 = unb64(code.slice(1));
    if (code[0] === '1') {
      if (typeof DecompressionStream !== 'function') return null;
      u8 = await pipe(u8, new DecompressionStream('deflate-raw'));
    } else if (code[0] !== '0') return null;
    const L = JSON.parse(new TextDecoder().decode(u8));
    if (!L || !L.a || !L.c) return null;
    for (const k of ['a', 'b']) if (L[k]) L[k] = { s: String(L[k].s || '').slice(0, 32), d: unpackDrawing(L[k].d) };
    return L;
  } catch (_) { return null; }
}
/** 从地址里读出 #L= 那段 */
export const codeIn = hash => (/^#L=([A-Za-z0-9_-]+)$/.exec(hash || '') || [])[1] || '';
