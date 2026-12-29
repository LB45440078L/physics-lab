// Shared engine for the topic pages.
// A page calls Lab({...}) with modes. Each mode solves its whole motion up front into arrays
// sampled evenly from 0 to M.T, so the charts, the 3D view and the time slider all read the same data.
const { abs, sin, cos, tan, sqrt, PI, hypot, atan2, atan, exp, sign, cbrt } = Math;
const R = String.raw, T = window.THREE; if (T) T.ColorManagement.legacyMode = false; // colours are mixed as light, then shown as sRGB
const g0 = 9.81, DEG = PI / 180;
const C = { v: '#338ced', f: '#e76624', h: '#00a888', w: '#d5dade', g: '#5d656d', y: '#fbb315' };
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (v, n = 1) => {
  if (typeof v === 'string') return v; if (!Number.isFinite(v)) return '∞';
  const t = abs(v).toFixed(n), it = LANG === 'it', s = abs(v) >= 1e4 ? Number(t).toLocaleString(it ? 'it-IT' : 'en-US', { minimumFractionDigits: n, maximumFractionDigits: n }) : it ? t.replace('.', ',') : t;
  return (v < 0 && +t ? '−' : '') + s;
};
const auto = v => { v = abs(v); return v >= 100 ? 0 : v >= 10 ? 1 : v >= .995 ? 2 : 3; };
const sig = v => abs(v) < 5e-4 ? '0' : num(v, auto(v));

/* formulas */
const tex = (s, big) => { if (LANG === 'it') s = s.replace(/(\d)[.,](?=\d)/g, '$1{,}'); try { return katex.renderToString(s, { throwOnError: false, displayMode: !!big }); } catch { return `<code>${s}</code>`; } };
const rich = s => s.split('$').map((p, i) => i % 2 ? tex(p) : p).join('');

/* vectors and sampling */
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const n = hypot(...a) || 1; return mul(a, 1 / n); };
const range = (a, b, n, f = x => x) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
function sample(end, f, N = 400) {
  const M = { T: end, N };
  for (let i = 0; i <= N; i++) { const o = f(end * i / N, i); if ('N' in o || 'T' in o || 'p' in o) throw Error('N, T and p are reserved names'); for (const k in o) (M[k] ??= new Float64Array(N + 1))[i] = o[k]; }
  return M;
}
const val = (a, t, M) => { const u = clamp(t / M.T * M.N, 0, M.N), i = Math.min(M.N - 1, u | 0); return a[i] + (a[i + 1] - a[i]) * (u - i); };
const sum = (M, f) => { const o = new Float64Array(M.N + 1); for (let i = 1; i <= M.N; i++) o[i] = o[i - 1] + (f[i] + f[i - 1]) / 2 * M.T / M.N; return o; };
// Runge–Kutta 4. Stops early when stop(y) is true, then the caller samples what was reached.
function rk4(f, y, end, N = 400, sub = 8, stop) {
  const h = end / N / sub, out = [y], n = y.length, mv = (a, b, k) => a.map((v, i) => v + b[i] * k);
  let t = 0;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < sub; j++) {
      const a = f(t, y), b = f(t + h / 2, mv(y, a, h / 2)), c = f(t + h / 2, mv(y, b, h / 2)), d = f(t + h, mv(y, c, h));
      const z = new Array(n); for (let k = 0; k < n; k++) z[k] = y[k] + h / 6 * (a[k] + 2 * b[k] + 2 * c[k] + d[k]);
      y = z; t += h;
    }
    out.push(y); if (stop && stop(y)) break;
  }
  return { y: out, T: end * (out.length - 1) / N, N: out.length - 1 };
}
// Exact pendulum period from the arithmetic–geometric mean
const swing = (small, amp) => { let a = 1, b = cos(amp / 2); for (let i = 0; i < 12; i++) [a, b] = [(a + b) / 2, sqrt(a * b)]; return small / a; };

/* ---------- charts ---------- */
function nice(lo, hi, n = 4) {
  if (!(hi - lo > 1e-12)) hi = lo + 1;
  const raw = (hi - lo) / Math.max(1, n), e = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(k => k * e >= raw * .999) * e;
  return { lo: Math.floor(lo / step + 1e-9) * step, hi: Math.ceil(hi / step - 1e-9) * step, step };
}
const places = s => { let d = 0; while (d < 6 && abs(s * 10 ** d - Math.round(s * 10 ** d)) > 1e-6 * s * 10 ** d) d++; return d; };
const fmtTick = (v, dp) => {
  if (abs(v) < 1e-12) return '0';
  const a = abs(v);
  if (a >= 1e6) return num(v / 1e6, a >= 1e7 ? 0 : 1) + 'M';
  if (a >= 1e5) return num(v / 1e3, 0) + 'k';
  return num(v, dp);
};
const svgText = s => String(s || '').replace(/<sub>(.*?)<\/sub>/g, '<tspan dy="2.5" font-size="9.5">$1</tspan><tspan dy="-2.5"> </tspan>').replace(/<sup>(.*?)<\/sup>/g, '<tspan dy="-3" font-size="9.5">$1</tspan><tspan dy="3"> </tspan>');
const plainU = s => String(s || '').replace(/<[^>]+>/g, '');
let clipId = 0;
class Chart {
  constructor(box, o, api) {
    Object.assign(this, o); this.box = box; this.svg = box.querySelector('svg'); this.outEl = box.querySelector('output'); this.keyEl = box.querySelector('.key'); this.cid = 'k' + clipId++;
    this.t = 22; this.r = 14; this.b = 34; this.l = 42;
    const at = e => { const r = this.svg.getBoundingClientRect(), w = Math.max(1, r.width - this.l - this.r); return this.x0 + clamp((e.clientX - r.left - this.l) / w, 0, 1) * (this.x1 - this.x0); };
    if (!this.fn) {
      this.svg.style.cursor = 'crosshair';
      this.svg.onpointermove = e => api.hover(at(e)); this.svg.onpointerleave = () => api.hover(null);
      this.svg.onpointerdown = e => api.pin(at(e));
    } else this.svg.style.cursor = 'default';
  }
  X(x) { return this.l + (x - this.x0) / (this.x1 - this.x0) * (this.W - this.l - this.r); }
  Y(y) { return this.t + (this.hi - y) / (this.hi - this.lo) * (this.H - this.t - this.b); }
  data(M, p) {
    if (this.fn) { const d = this.fn(M, p); return { x0: d.xr ? d.xr[0] : d.x[0], x1: d.xr ? d.xr[1] : d.x.at(-1), xu: d.xu || '', xl: d.xl || '', x: d.x, s: d.s, yr: d.yr }; }
    const x = range(0, M.T, M.N), s = this.stack ? null : this.series ? this.series.map(k => ({ ...k, y: k.get(M, p) })) : [{ y: this.get(M, p), c: this.c }];
    if (s) return { x0: 0, x1: M.T, xu: M.xu || 's', xl: tl('Time', 'Tempo'), x, s };
    let acc = new Float64Array(M.N + 1); const st = [];
    for (const r of this.stack) { const y = r.get(M, p), b = acc; acc = b.map((v, i) => v + y[i]); st.push({ y: acc, base: b, raw: y, c: r.c, n: r.n }); }
    return { x0: 0, x1: M.T, xu: M.xu || 's', xl: tl('Time', 'Tempo'), x, s: st };
  }
  draw(M, p) {
    this.W = this.svg.clientWidth; this.H = this.svg.clientHeight; if (!this.W) return;
    const d = this.D = this.data(M, p); this.x0 = d.x0; this.x1 = d.x1;
    this.b = d.xu || d.xl ? 36 : 24;
    let dlo = Infinity, dhi = -Infinity;
    for (const s of d.s) for (const v of s.y) if (Number.isFinite(v)) { if (v < dlo) dlo = v; if (v > dhi) dhi = v; }
    if (!Number.isFinite(dlo)) { dlo = 0; dhi = 1; }
    const refs = this.refs ? this.refs(M, p).filter(r => Number.isFinite(r.y)) : [];
    let lo = this.free ? dlo : Math.min(0, dlo), hi = this.free ? dhi : Math.max(0, dhi);
    for (const q of refs) { lo = Math.min(lo, q.y); hi = Math.max(hi, q.y); }
    const span = dhi - dlo, isConst = span <= 1e-5 * Math.max(abs(dhi), abs(dlo), 1e-9);
    let zoomed = false;
    if (d.yr) [lo, hi] = d.yr;
    else if (!this.free && !this.stack && !this.loop && !isConst && dlo > 0 && dlo > .72 * dhi && refs.every(q => q.y >= dlo * .85)) {
      const pad = span * .18; lo = Math.max(0, dlo - pad); hi = dhi + pad; zoomed = true;
    }
    if (!zoomed) { if (abs(lo) < 1e-6 * hi) lo = 0; if (abs(hi) < 1e-6 * -lo) hi = 0; }
    if (hi - lo < 1e-9) { lo = lo ? lo * .8 : 0; hi = hi ? hi * 1.2 : 1; }
    const flat = !d.yr && !this.free && !zoomed && isConst && dhi > 0;
    const z = d.yr || zoomed ? 1 : 1.05, r = nice(lo * z, hi * (flat ? 1.38 : z), this.big ? 5 : 4); this.lo = r.lo; this.hi = r.hi;
    const dp = places(r.step), ticks = []; for (let t = r.lo; t <= r.hi + r.step * .51; t += r.step) ticks.push(abs(t) < r.step / 1e6 ? 0 : t);
    const yLabels = ticks.map(t => fmtTick(t, dp));
    this.l = Math.max(36, 16 + 7.2 * Math.max(...yLabels.map(s => s.length)));
    const W = this.W, H = this.H, xEnd = W - this.r, yBot = H - this.b, plotW = Math.max(40, xEnd - this.l);
    let h = `<clipPath id="${this.cid}"><rect x="${this.l}" y="${this.t - 2}" width="${plotW + 2}" height="${yBot - this.t + 4}"/></clipPath>`;
    // Y-axis unit badge cleanly above the Y-axis
    if (this.u) h += `<text class="ax-u" x="${this.l}" y="13" text-anchor="start">${svgText(this.u)}</text>`;
    if (zoomed) h += `<text class="ax-tag" x="${xEnd}" y="13" text-anchor="end">${tl('zoomed scale', 'scala ingrandita')}</text>`;
    // Horizontal gridlines, Y ticks, and Y labels
    ticks.forEach((t, i) => {
      const y = this.Y(t), isZero = !t && r.lo < 0 && r.hi > 0;
      h += `<line class="${isZero ? 'zero' : 'gl'}" x1="${this.l}" x2="${xEnd}" y1="${y}" y2="${y}"/>`;
      h += `<line class="tk" x1="${this.l - 4}" x2="${this.l}" y1="${y}" y2="${y}"/>`;
      h += `<text x="${this.l - 8}" y="${y + 4}" text-anchor="end">${yLabels[i]}</text>`;
    });
    // X ticks with automatic anti-overlap density
    const xProbe = nice(d.x0, d.x1, this.big ? 6 : 4), estChars = Math.max(fmtTick(d.x0, places(xProbe.step)).length, fmtTick(d.x1, places(xProbe.step)).length);
    const maxXT = Math.max(2, Math.min(this.big ? 7 : 5, Math.floor(plotW / (estChars * 7.6 + 22))));
    const xr = nice(d.x0, d.x1, maxXT), xd = places(xr.step), xt = [];
    for (let t = xr.lo; t <= d.x1 + xr.step * 1e-6; t += xr.step) if (t >= d.x0 - 1e-9) xt.push(abs(t) < xr.step / 1e6 ? 0 : t);
    let lastX = -1e9; const minGap = estChars * 7.2 + 14;
    xt.forEach(t => {
      const px = this.X(t);
      if (px - lastX < minGap) return;
      lastX = px;
      const isZero = !t && d.x0 < 0 && d.x1 > 0;
      h += `<line class="${isZero ? 'zero' : 'glv'}" x1="${px}" x2="${px}" y1="${this.t}" y2="${yBot}"/>`;
      h += `<line class="tk" x1="${px}" x2="${px}" y1="${yBot}" y2="${yBot + 4}"/>`;
      const anc = px > xEnd - 12 ? 'end' : px < this.l + 10 ? 'start' : 'middle';
      h += `<text x="${px}" y="${yBot + 16}" text-anchor="${anc}">${fmtTick(t, xd)}</text>`;
    });
    // Explicit X-axis label / unit below X ticks
    const xCap = d.xl && d.xu ? `${d.xl} (${d.xu})` : d.xl || d.xu;
    if (xCap) h += `<text class="ax-u" x="${(this.l + xEnd) / 2}" y="${H - 4}" text-anchor="middle">${svgText(xCap)}</text>`;
    // Axis spines
    h += `<line class="ax" x1="${this.l}" x2="${this.l}" y1="${this.t}" y2="${yBot}"/><line class="ax" x1="${this.l}" x2="${xEnd}" y1="${yBot}" y2="${yBot}"/>`;
    const line = (a, xs = d.x) => { let q = '', pen = false; for (let i = 0; i < a.length; i++) { if (!Number.isFinite(a[i])) { pen = false; continue; } q += (pen ? 'L' : 'M') + this.X(xs[i]).toFixed(1) + ' ' + this.Y(clamp(a[i], this.lo * 3 - this.hi * 2, this.hi * 3 - this.lo * 2)).toFixed(1); pen = true; } return q; };
    h += `<g clip-path="url(#${this.cid})">`;
    const draw = now => {
      let h = '';
      if (this.stack) for (const s of d.s) h += `<path d="${line(s.y)}${line(s.base).split(/(?=[ML])/).reverse().map(q => 'L' + q.slice(1)).join('')}Z" fill="color-mix(in srgb,${s.c} ${now ? 46 : 20}%,#000)"/>`;
      else if (this.loop) h += `<path d="${line(d.s[0].y, d.s[0].x)}Z" fill="${d.s[0].c}" opacity=".2"/>`;
      else if (d.s.length === 1 && !this.free && !this.nofill) { const y = this.Y(clamp(0, this.lo, this.hi)); h += `<path d="${line(d.s[0].y)}L${this.X(d.x1)} ${y}L${this.X(d.x0)} ${y}Z" fill="url(#${this.cid}g)" opacity="${now ? 1 : .38}"/>`; }
      for (const s of d.s) h += `<path d="${line(s.y, s.x)}" fill="none" stroke="${s.c}" stroke-width="${now ? 2.3 : 1.9}" stroke-linejoin="round" stroke-linecap="round"${now ? '' : ' opacity=".52"'}${s.dash ? ' stroke-dasharray="6 4"' : ''}/>`;
      return h;
    };
    if (d.s.length === 1) { const up = this.Y(this.hi), z = this.Y(clamp(0, this.lo, this.hi)), dn = this.Y(this.lo), c = d.s[0].c, st = (y, o) => `<stop offset="${((y - up) / (dn - up)).toFixed(3)}" stop-color="${c}" stop-opacity="${o}"/>`; h += `<linearGradient id="${this.cid}g" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${up}" y2="${dn}">${st(up, .32)}${st(z, .03)}${dn - z > 1 ? st(dn, .32) : ''}</linearGradient>`; }
    if (!this.fn) h = `<clipPath id="${this.cid}n"><rect x="${this.l}" y="${this.t - 2}" width="0" height="${yBot - this.t + 4}"/></clipPath>` + h;
    h += this.fn ? draw(1) : draw(0) + `<g clip-path="url(#${this.cid}n)">${draw(1)}</g>`;
    h += '</g>';
    // Reference lines with crisp pill badges
    for (const q of refs) {
      const y = this.Y(q.y), lbl = plainU(q.n), rw = Math.max(28, lbl.length * 6.8 + 12), ry = y < this.t + 18 ? y + 4 : y - 20;
      h += `<line x1="${this.l}" x2="${xEnd}" y1="${y}" y2="${y}" stroke="var(--soft)" stroke-width="1.35" stroke-dasharray="5 4"/>`;
      h += `<rect class="ref-bg" x="${xEnd - rw - 2}" y="${ry}" width="${rw}" height="17" rx="4"/><text class="ref-t" x="${xEnd - 8}" y="${ry + 12.5}" text-anchor="end">${q.n}</text>`;
    }
    const n = this.dot ? 6 : d.s.length;
    const guides = this.fn
      ? `<line class="cg cgx" y1="${this.t}" y2="${yBot}" visibility="hidden"/><line class="cg cgy" x1="${this.l}" x2="${xEnd}" visibility="hidden"/>`
      : `<line class="pl" y1="${this.t}" y2="${yBot}"/>`;
    const xPill = `<g class="xp" visibility="hidden"><rect y="${yBot + 2}" height="17" rx="4"/><text y="${yBot + 14}" text-anchor="middle"></text></g>`;
    const dots = Array.from({ length: n }, (_, i) => {
      const col = (!this.fn || d.s.length === n) && d.s[i]?.c ? d.s[i].c : d.s.at(-1)?.c || 'var(--ink)';
      return `<circle r="4.6" fill="#f2f4f6" stroke="${col}" stroke-width="2.4" visibility="hidden"/>`;
    }).join('');
    this.svg.innerHTML = h + guides + xPill + dots;
    this.line = this.svg.querySelector('.pl'); this.cgx = this.svg.querySelector('.cgx'); this.cgy = this.svg.querySelector('.cgy');
    this.xp = this.svg.querySelector('.xp'); this.xpr = this.xp?.querySelector('rect'); this.xpt = this.xp?.querySelector('text');
    this.now = this.svg.querySelector(`#${this.cid}n rect`); this.dots = [...this.svg.querySelectorAll('circle')];
    if (this.keyEl) {
      const named = d.s.map((s, i) => s.n ? [s, i] : null).filter(Boolean);
      const k = named.map(([s, i]) => `<span style="--c:${s.c}" data-si="${i}">${s.n}<b></b></span>`).join('');
      if (k !== this.k0) { this.keyEl.innerHTML = this.k0 = k; this.keyVals = [...this.keyEl.querySelectorAll('span')].map(el => [+el.dataset.si, el.querySelector('b')]); }
    }
  }
  mark(M, t, p) {
    if (!this.dots) return;
    let pts;
    const yBot = this.H - this.b, xEnd = this.W - this.r;
    if (this.fn) { pts = this.dot ? this.dot(M, t, p) : []; if (pts.length && !Array.isArray(pts[0])) pts = [pts]; }
    else { pts = this.D.s.map(s => [t, val(s.y, t, M)]); const x = this.X(t); this.line.setAttribute('x1', x); this.line.setAttribute('x2', x); this.now.setAttribute('width', Math.max(0, x - this.l)); }
    const ex = Math.max(1e-9, abs(this.x1 - this.x0) * 1e-6), ey = Math.max(1e-9, abs(this.hi - this.lo) * 1e-6);
    let primary = null;
    this.dots.forEach((c, i) => {
      const q = pts[i], ok = q && Number.isFinite(q[0]) && Number.isFinite(q[1]) && q[0] >= this.x0 - ex && q[0] <= this.x1 + ex && q[1] >= this.lo - ey && q[1] <= this.hi + ey;
      c.setAttribute('visibility', ok ? 'visible' : 'hidden');
      if (ok) { const cx = this.X(q[0]), cy = this.Y(q[1]); c.setAttribute('cx', cx); c.setAttribute('cy', cy); primary = [cx, cy, q[0], q[1]]; }
    });
    if (this.cgx && this.cgy) {
      if (primary && pts.length === 1) {
        this.cgx.setAttribute('visibility', 'visible'); this.cgx.setAttribute('x1', primary[0]); this.cgx.setAttribute('x2', primary[0]); this.cgx.setAttribute('y1', primary[1]); this.cgx.setAttribute('y2', yBot);
        this.cgy.setAttribute('visibility', 'visible'); this.cgy.setAttribute('x1', this.l); this.cgy.setAttribute('x2', primary[0]); this.cgy.setAttribute('y1', primary[1]); this.cgy.setAttribute('y2', primary[1]);
      } else { this.cgx.setAttribute('visibility', 'hidden'); this.cgy.setAttribute('visibility', 'hidden'); }
    }
    if (this.xp) {
      const xVal = this.fn ? primary?.[2] : t, xPx = this.fn ? primary?.[0] : this.X(t);
      if (xVal != null && Number.isFinite(xPx) && (this.fn || (xVal > this.x0 + ex && xVal < this.x1 - ex))) {
        const dpX = auto(Math.max(abs(this.x1 - this.x0), abs(this.x1)) * .7), txt = num(xVal, dpX) + (this.D.xu && this.D.xu.length <= 4 ? ' ' + this.D.xu : '');
        const pw = Math.max(30, txt.length * 6.8 + 10), px = clamp(xPx, this.l + pw / 2, xEnd - pw / 2);
        this.xp.setAttribute('visibility', 'visible');
        this.xpr.setAttribute('x', px - pw / 2); this.xpr.setAttribute('width', pw);
        this.xpt.setAttribute('x', px); this.xpt.textContent = txt;
      } else this.xp.setAttribute('visibility', 'hidden');
    }
    const ydp = this.dp ?? auto(Math.max(abs(this.hi), abs(this.lo)) * .7);
    if (this.keyVals?.length) {
      const show = !this.fn || pts.length === this.D.s.length;
      for (const [si, el] of this.keyVals) {
        if (!show) { el.textContent = ''; continue; }
        const s = this.D.s[si], v = !this.fn ? val(s.raw || s.y, t, M) : pts[si]?.[1];
        el.textContent = v != null && Number.isFinite(v) ? num(v, ydp) : '';
      }
    }
    if (this.outEl) {
      const v = this.out ? this.out(M, t, p) : pts.at(-1)?.[1];
      this.outEl.innerHTML = v == null ? '' : `${num(v, ydp)} <small>${this.u || ''}</small>`;
    }
  }
}

/* ---------- 3D stage ---------- */
class Stage {
  constructor(el) {
    this.el = el; this.u = .1; this.yaw = -.3; this.pitch = .15;
    const ren = this.ren = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!window.LABTEST }); ren.setClearColor(0); el.prepend(ren.domElement);
    this.cv = ren.domElement; this.cv.setAttribute('aria-hidden', 'true'); this.cv.style.cursor = 'grab';
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(26, 2, .1, 100); this.root = new T.Group(); this.scene.add(this.root);
    ren.outputEncoding = T.sRGBEncoding; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
    this.scene.environment = this.studio(); this.scene.background = this.backdrop();
    this.scene.add(new T.AmbientLight(0xffffff, .16)); const s = this.key = new T.DirectionalLight(0xffffff, 1.25); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.radius = 5; s.shadow.normalBias = .02; this.scene.add(s, s.target);
    const b = new T.DirectionalLight(0x6fa8ff, .55); b.position.set(-6, 2, -5); this.scene.add(b); this.spin = 0;
    this.labs = []; this.v = new T.Vector3();
    let turn = null;
    this.cv.onpointerdown = e => { this.spin = 0; turn = { x: e.clientX, y: e.clientY, a: this.yaw, b: this.pitch }; this.turning = true; this.cv.setPointerCapture(e.pointerId); };
    this.cv.onpointermove = e => { if (!turn) return; this.yaw = clamp(turn.a - (e.clientX - turn.x) * .006, -1.5, 1.5); this.pitch = clamp(turn.b + (e.clientY - turn.y) * .005, -.05, 1.5); this.spin = clamp((e.clientX - (turn.px ?? turn.x)) * -.006, -.08, .08); turn.px = e.clientX; this.intro = 0; this.aim(); };
    this.cv.onpointerup = this.cv.onpointercancel = () => { turn = null; this.turning = false; if (calm) this.spin = 0; };
  }
  studio() { // a dark room with three soft lamps, so that shiny things have something to reflect
    const s = new T.Scene(), lamp = (c, i, p, k) => { const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); m.position.set(...p); m.scale.set(...k); s.add(m); };
    const room = new T.Mesh(new T.BoxGeometry(20, 20, 20), new T.MeshBasicMaterial({ color: '#30373e', side: T.BackSide })); s.add(room);
    lamp('#ffffff', 9, [0, 9.5, 2], [9, .2, 5]); lamp('#dfeaff', 5, [9.5, 2, 3], [.2, 5, 7]); lamp('#9cc4ff', 3, [-9.5, 1, -2], [.2, 6, 5]);
    const g = new T.PMREMGenerator(this.ren), t = g.fromScene(s, .035).texture; g.dispose(); return t;
  }
  backdrop() { // black with a faint pool of light behind the scene; the noise hides banding
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), d = x.createImageData(512, 256); let q = 7;
    for (let i = 0; i < 512 * 256; i++) { const u = (i % 512) / 256 - 1, v = (Math.floor(i / 512) / 128 - 1.1) * .95, f = Math.max(0, 1 - hypot(u, v) / 1.02) ** 1.6; q = (q * 16807) % 2147483647; const n = q / 2147483647; d.data[i * 4] = 15 * f + n; d.data[i * 4 + 1] = 21 * f + n; d.data[i * 4 + 2] = 28 * f + n; d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  coast(dt) { // the view keeps turning a little after you let go, and swings in when an experiment opens
    if (this.intro > 0) { this.intro = Math.max(0, this.intro - dt / 1.1); const k = this.intro ** 3; this.yaw = this.goalYaw - .55 * k; this.pitch = this.goalPitch + .16 * k; this.aim(); }
    else if (abs(this.spin) > 2e-4 && !this.turning) { this.yaw = clamp(this.yaw + this.spin, -1.5, 1.5); this.spin *= exp(-dt * 5); this.aim(); }
  }
  clear() { this.root.traverse(o => { o.material?.map?.dispose?.(); o.geometry?.dispose(); o.material?.dispose?.(); }); this.root.clear(); this.labs.forEach(l => l.el.remove()); this.labs = []; }
  frame(box) { // u is about 1% of the stage width, so arrows and labels keep their size on screen
    const d = add(box.b, box.a, -1), k = 1.15 * this.el.clientWidth / (this.el.clientHeight || 1); this.box = box; this.u = Math.max(d[0], k * (d[1] * cos(this.pitch) + d[2] * abs(sin(this.pitch)))) / 100;
    const m = mul(add(box.a, box.b), .5), z = hypot(...d) || 1, c = this.key.shadow.camera; this.key.target.position.set(...m); this.key.position.set(m[0] + z * .35, m[1] + z * 1.25, m[2] + z * .75); // the shadow map covers just this box
    c.left = c.bottom = -z * .85; c.right = c.top = z * .85; c.near = z * .1; c.far = z * 3.2; c.updateProjectionMatrix(); this.key.shadow.normalBias = z * .004; }
  aim() { // back away until the whole box fits between the flag and the time bar, then centre it
    const W = this.W = this.el.clientWidth, H = this.H = this.el.clientHeight, { a, b } = this.box, cam = this.cam; if (!W) return;
    const r = Math.min(devicePixelRatio, 2); if (this.sw !== W || this.sh !== H || this.sr !== r) { this.ren.setPixelRatio(r); this.ren.setSize(W, H, false); this.sw = W; this.sh = H; this.sr = r; }
    cam.aspect = W / H; const mid = [0, 1, 2].map(i => (a[i] + b[i]) / 2), size = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const side = W < 600 ? 26 : 44, wide = 2 - 4 * side / W, tall = 2 - 2 * (56 + 70) / H, v = this.v; let q;
    const fit = far => {
      cam.near = far * .02; cam.far = far * 12;
      cam.position.set(mid[0] + far * sin(this.yaw) * cos(this.pitch), mid[1] + far * sin(this.pitch), mid[2] + far * cos(this.yaw) * cos(this.pitch));
      cam.lookAt(...mid); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9;
      for (let i = 0; i < 8; i++) { v.set(i & 1 ? a[0] : b[0], i & 2 ? a[1] : b[1], i & 4 ? a[2] : b[2]).project(cam); if (v.z > 1) return false; x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      q = [(x0 + x1) / 2, (y0 + y1) / 2]; return x1 - x0 <= wide && y1 - y0 <= tall;
    };
    let lo = size * .55, hi = size * 30; for (let i = 0; i < 26; i++) { const m = sqrt(lo * hi); fit(m) ? hi = m : lo = m; } fit(hi);
    const e = cam.projectionMatrix.elements; e[8] += q[0]; e[9] += q[1] - 14 / H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); this.moved = true;
  }
  proj(p) { this.v.set(p[0], p[1], p[2]).project(this.cam); return [(this.v.x + 1) / 2 * this.W, (1 - this.v.y) / 2 * this.H]; }
  pick(e, at, plane) { // pointer position on the vertical (xy) or horizontal (xz) plane through a point
    const r = this.cv.getBoundingClientRect(), ray = new T.Raycaster(), hit = new T.Vector3(), n = plane === 'xz' ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1);
    ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, this.cam);
    return ray.ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(n, new T.Vector3(...at)), hit) && hit.toArray();
  }
  render() { this.put = []; this.labs.forEach(l => l.place()); this.ren.render(this.scene, this.cam); }

  /* building blocks */
  add(o) { this.root.add(o); return o; }
  mat(c, o = {}) { return new T.MeshStandardMaterial({ color: c, roughness: .34, metalness: .1, envMapIntensity: .8, ...o }); }
  mesh(geo, c, o) { const m = this.add(new T.Mesh(geo, this.mat(c, o))); m.castShadow = m.receiveShadow = !o?.transparent; return m; }
  ball(c, o) { const m = this.mesh(new T.SphereGeometry(1, 48, 32), c, { roughness: .24, ...o }); if (o?.emissive) { m.castShadow = false; const h = this.glow(c); h.scale.setScalar(5.2); m.add(h); } m.set = (p, r) => { m.position.set(...p); m.scale.setScalar(r); }; return m; }
  box3(c, o) { const m = this.mesh(new T.BoxGeometry(1, 1, 1), c, o); m.set = (p, s, rz = 0) => { m.position.set(...p); m.scale.set(...s); m.rotation.z = rz; }; return m; }
  glass(geo, c = '#9fb8d0', base = .04) { // clear face-on, bright at the rim, like the pipe wall
    const k = new T.Color(c), m = this.add(new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: k }, b: { value: base } },
      vertexShader: 'varying vec3 n,e;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: 'uniform vec3 c;uniform float b;varying vec3 n,e;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(e))),2.4);gl_FragColor=vec4(c,b+f*.6);\n#include <encodings_fragment>\n}' }))); m.renderOrder = 2; return m;
  }
  edges(geo, c = '#77818a') { return this.add(new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: c }))); }
  rod(c, w = .35, abso) { // cylinder between two points; width in view units unless abso
    const m = this.mesh(new T.CylinderGeometry(1, 1, 1, 14), c), up = new T.Vector3(0, 1, 0), d = new T.Vector3();
    m.set = (a, b) => { d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = d.length(); m.visible = l > 1e-9; if (!m.visible) return; const r = abso ? w : w * this.u; m.scale.set(r, l, r); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.setFromUnitVectors(up, d.normalize()); };
    return m;
  }
  arrow(c, name) {
    const g = this.add(new T.Group()), m = this.mat(c, { emissive: c, emissiveIntensity: .5, envMapIntensity: .35 }), s = new T.Mesh(new T.CylinderGeometry(1, .62, 1, 16), m), k = new T.Mesh(new T.ConeGeometry(1, 1, 24), m), up = new T.Vector3(0, 1, 0), d = new T.Vector3(); g.add(s, k);
    const lab = name && this.label(name);
    g.set = (o, v) => {
      const l = hypot(...v), u = this.u; g.visible = l > .5 * u; if (lab) lab.at = null; if (!g.visible) return;
      const head = Math.min(l * .45, 2.6 * u); s.scale.set(.32 * u, l - head, .32 * u); s.position.y = (l - head) / 2; k.scale.set(.95 * u, head, .95 * u); k.position.y = l - head / 2;
      g.position.set(...o); g.quaternion.setFromUnitVectors(up, d.set(...v).normalize()); if (lab) { lab.at = add(o, v); lab.from = o; }
    };
    g.hide = () => { g.visible = false; if (lab) lab.at = null; };
    return g;
  }
  label(html, plain) {
    const el = document.createElement('div'); el.className = 'lab'; el.innerHTML = plain ? html : tex(html); this.el.insertBefore(el, $('bar'));
    const l = { el, at: null, from: null, place: () => {
      if (!l.at) { el.style.visibility = 'hidden'; return; } el.style.visibility = '';
      let [x, y] = this.proj(l.at); l.w ||= el.offsetWidth; l.h ||= el.offsetHeight;
      if (l.from) { const [a, b] = this.proj(l.from), d = hypot(x - a, y - b) || 1; x += (x - a) / d * (6 + l.w / 2); y += (y - b) / d * 14; }
      x = clamp(x - l.w / 2, 4, this.W - l.w - 4); y -= l.h / 2; const h = l.h * .8; // labels that would overlap step aside, up or down
      for (let i = 0; i < 4; i++) { const o = this.put.find(o => x < o.x + o.w + 3 && o.x < x + l.w + 3 && abs(y - o.y) < (h + o.h) / 2 - .01); if (!o) break; if (!i) l.s = y < o.y ? -1 : 1; y = o.y + l.s * (h + o.h) / 2; }
      this.put.push({ x, y, w: l.w, h }); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }, text: s => { if (el.innerHTML !== s) { el.innerHTML = s; l.w = 0; } } };
    this.labs.push(l); return l;
  }
  path(c, w = .22, n = 700) { // a tube through points; prog(f) lights only the first part of it
    const S = 6, pos = new Float32Array(n * S * 3), nor = new Float32Array(n * S * 3), idx = [], geo = new T.BufferGeometry();
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
    geo.setIndex(idx); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    const along = new Float32Array(n * S), un = { c: { value: new T.Color(c) }, h: { value: 1 }, k: { value: 0 } }; geo.setAttribute('along', new T.BufferAttribute(along, 1));
    const m = this.add(new T.Mesh(geo, new T.ShaderMaterial({ uniforms: un, vertexShader: 'attribute float along;varying float a;void main(){a=along;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', // k > 0 fades the tail behind the head at h
      fragmentShader: 'uniform vec3 c;uniform float h,k;varying float a;void main(){float f=mix(1.,.2+.8*exp((a-h)*7.),k);gl_FragColor=vec4(c*f,1.);\n#include <encodings_fragment>\n}' }))); m.frustumCulled = false; m.un = un; let cnt = 0;
    m.set = pts => {
      const r = w * this.u; cnt = Math.min(n, pts.length); let nx = [0, 1, 0], last = [1, 0, 0];
      for (let i = 0; i < cnt; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(cnt - 1, i + 1)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const L = hypot(...t); t = L > 1e-12 ? mul(t, 1 / L) : last; last = t;
        let k = dot(nx, t), q = add(nx, t, -k); if (hypot(...q) < .05) { q = abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; q = add(q, t, -dot(q, t)); } nx = unit(q); const bi = cross(t, nx);
        for (let j = 0; j < S; j++) { const h = j / S * 2 * PI, cs = cos(h), sn = sin(h), o = (i * S + j) * 3; for (let z = 0; z < 3; z++) { const d = nx[z] * cs + bi[z] * sn; nor[o + z] = d; pos[o + z] = p[z] + d * r; } along[i * S + j] = i / Math.max(1, cnt - 1); }
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.along.needsUpdate = true; m.prog(1);
    };
    m.prog = f => { un.h.value = f; geo.setDrawRange(0, Math.floor(clamp(f, 0, 1) * Math.max(0, cnt - 1)) * S * 6); };
    return m;
  }
  trail(c, w) { const a = this.path('#2c3339', w * .8 || .16), b = this.path(c, w || .26); b.un.k.value = 1; return { set(p) { a.set(p); b.set(p); }, prog(f) { b.prog(f); }, show(v) { a.visible = b.visible = v; } }; }
  spring(c, turns = 12) { const m = this.path(c, .28, 260); return Object.assign(m, { put: (a, b, r) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = unit(d); let n = abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; n = unit(add(n, t, -dot(n, t))); const q = cross(t, n);
    m.set(range(0, 1, 240, f => { const e = clamp(Math.min(f, 1 - f) / .06, 0, 1), h = f * turns * 2 * PI, p = add(a, d, f); return add(add(p, n, cos(h) * r * e), q, sin(h) * r * e); })); } }); }
  ring(c = '#77818a') { const m = this.add(new T.Line(new T.BufferGeometry().setFromPoints(range(0, 2 * PI, 96, a => new T.Vector3(cos(a), sin(a), 0))), new T.LineBasicMaterial({ color: c }))), z = new T.Vector3(0, 0, 1), d = new T.Vector3(); m.frustumCulled = false; m.set = (p, r, n) => { m.position.set(...p); m.scale.setScalar(r); m.quaternion.setFromUnitVectors(z, d.set(...n).normalize()); }; return m; }
  fan(c, o = .3) { const n = 80, pos = new Float32Array((n + 2) * 3), geo = new T.BufferGeometry(), idx = []; for (let i = 1; i <= n; i++) idx.push(0, i, i + 1); geo.setIndex(idx); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); const m = this.add(new T.Mesh(geo, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: T.DoubleSide, depthWrite: false }))); m.frustumCulled = false; m.set = (o0, f) => { pos.set(o0, 0); for (let i = 0; i <= n; i++) pos.set(f(i / n), (i + 1) * 3); geo.attributes.position.needsUpdate = true; }; return m; }
  floor() { // a dark table that catches shadows, with a grid that fades out towards its edge
    const g = this.add(new T.Group()), un = { s: { value: 1 }, r: { value: new T.Vector2(1, 1) }, c: { value: new T.Color('#5b6770') } };
    const top = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshStandardMaterial({ color: '#1b2126', roughness: .62, metalness: .25, envMapIntensity: .35, transparent: true })); top.receiveShadow = true; top.rotation.x = -PI / 2; top.renderOrder = -2;
    top.material.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 fp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfp=position.xy;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 fp;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a*=1.-smoothstep(.35,1.,length(fp));'); };
    const net = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: un, extensions: { derivatives: true }, vertexShader: 'varying vec2 q;varying vec3 w;void main(){q=position.xy;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: 'uniform float s;uniform vec3 c;varying vec2 q;varying vec3 w;void main(){vec2 g=w.xz/s,d=fwidth(g),l=1.-smoothstep(d*.6,d*1.5,abs(fract(g-.5)-.5));float a=max(l.x,l.y)*(1.-smoothstep(.3,1.,length(q)))*(1.-clamp(max(d.x,d.y)*2.2-.3,0.,1.));gl_FragColor=vec4(c,a*.75);\n#include <encodings_fragment>\n}' })); net.rotation.x = -PI / 2; net.renderOrder = -1; g.add(top, net);
    g.set = (x0, x1, z0, z1, y = 0, step) => { const st = step || nice(0, x1 - x0, 12).step, a = (x1 - x0) / 2, b = (z1 - z0) / 2, m = Math.max(a, b) * .35; un.s.value = st; for (const [p, e] of [[top, 0], [net, .0006]]) { p.position.set((x0 + x1) / 2, y - (a + b) * (.002 - e), (z0 + z1) / 2); p.scale.set(a * 1.18 + m, b * 1.18 + m, 1); } }; return g; }
  glow(c, o = .5) { // a soft halo; put it on anything that shines
    this.halo ||= (() => { const k = document.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); x.fillRect(0, 0, 128, 128); // black: the mask reads brightness, not transparency
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.22, 'rgba(255,255,255,.42)'); g.addColorStop(.55, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(k); })();
    const m = new T.Sprite(new T.SpriteMaterial({ alphaMap: this.halo, color: c, opacity: o, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); m.material.map = null; return m;
  }
  flash(c = '#fff') { // a burst at an impact: set(point, size, age from 0 to 1)
    const h = this.add(this.glow(c, 1)), n = 14, sp = this.add(new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color: c, transparent: true }), n)), M4 = new T.Matrix4(); sp.frustumCulled = false; h.visible = sp.visible = false;
    return { set: (p, r, a) => { const on = a >= 0 && a < 1; h.visible = sp.visible = on; if (!on) return; const e = 1 - (1 - a) ** 3; h.position.set(...p); h.scale.setScalar(r * (1.5 + 5 * e)); h.material.opacity = (1 - a) ** 2; sp.material.opacity = 1 - a;
      for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, q = i * 2.39996, w = sqrt(1 - y * y), d = r * (.6 + 2.6 * e * (.7 + .3 * sin(i * 7))), k = r * .085 * (1 - a); M4.makeScale(k, k, k).setPosition(p[0] + w * cos(q) * d, p[1] + y * d, p[2] + w * sin(q) * d); sp.setMatrixAt(i, M4); } sp.instanceMatrix.needsUpdate = true; } };
  }
  stars(n = 500) { // a far sky for scenes in space
    const p = new Float32Array(n * 3), k = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + sin(i * 91.7) * 2, r = sqrt(1 - y * y), b = .12 + .6 * ((sin(i * 12.9898) * 43758.5453) % 1) ** 6; p.set([r * cos(a), y, r * sin(a)], i * 3); k.set([b, b, b * 1.12], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(k, 3)); const m = this.add(new T.Points(g, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, depthWrite: false }))); m.frustumCulled = false; m.renderOrder = -3; m.onBeforeRender = (a, b, cam) => { m.position.copy(cam.position); m.scale.setScalar(cam.far * .8); m.updateMatrixWorld(); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); }; return m;
  }
  planet(kind = 'earth', cut) { // a sphere with a painted surface and a thin bright rim of air
    const K = { earth: [['#0c2f5e', '#17508f', '#2f7a4d', '#8d7a4e', '#f1f5f8'], '#7db8ff'], moon: [['#4c5055', '#6d7277', '#8b9095', '#a9adb1', '#c9ccce'], '#8f979f'], mars: [['#5a2413', '#8a3a1c', '#b5532a', '#cf7747', '#ecd3bd'], '#ffb38a'], jupiter: [['#7c5236', '#b58358', '#e0c39c', '#c99b6d', '#f2e2c8'], '#ffd9ae'] }[kind], [ramp, air] = K;
    const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), d = x.createImageData(W, H), col = ramp.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    const rnd = (a, b, e) => { const s = sin(a * 127.1 + b * 311.7 + e * 74.7) * 43758.5453; return s - Math.floor(s); }, sm = t => t * t * (3 - 2 * t);
    const noise = (a, b, e) => { const i = Math.floor(a), j = Math.floor(b), k = Math.floor(e), u = sm(a - i), v = sm(b - j), w = sm(e - k), f = (p, q, r) => rnd(i + p, j + q, k + r); return mix(mix(mix(f(0, 0, 0), f(1, 0, 0), u), mix(f(0, 1, 0), f(1, 1, 0), u), v), mix(mix(f(0, 0, 1), f(1, 0, 1), u), mix(f(0, 1, 1), f(1, 1, 1), u), v), w); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const la = (j / H - .5) * PI, lo = i / W * 2 * PI, X = cos(la) * cos(lo), Y = sin(la), Z = cos(la) * sin(lo); let n = 0, a = .5; for (let o = 0, f = 2.1; o < 5; o++, f *= 2.05, a *= .5) n += a * noise(X * f + 9, Y * f + 9, Z * f + 9);
      let v = kind === 'jupiter' ? .5 + .45 * sin(Y * 17 + (n - .5) * 3.2) : clamp((n - .27) * 2.1, 0, 1); if (kind === 'earth') v = v < .5 ? v * .5 : .5 + (v - .5) * .75; if (kind === 'earth' || kind === 'mars') v = mix(v, 1, sm(clamp((abs(Y) + (n - .5) * .3 - .94) / .04, 0, 1)));
      const q = clamp(v, 0, .999) * 4, g = q | 0, t = kind === 'earth' && g === 1 ? (q - g > .93 ? 1 : 0) : q - g, o = (j * W + i) * 4; for (let z = 0; z < 3; z++) d.data[o + z] = mix(col[g][z], col[g + 1][z], t); d.data[o + 3] = 255; }
    x.putImageData(d, 0, 0); const tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding; tx.wrapS = T.RepeatWrapping;
    const g = this.add(new T.Group()), b = new T.Mesh(cut ? new T.SphereGeometry(1, 72, 48, PI, PI) : new T.SphereGeometry(1, 72, 48), new T.MeshStandardMaterial({ map: tx, roughness: .85, envMapIntensity: .25, side: T.DoubleSide })), rim = new T.Mesh(new T.SphereGeometry(1.035, 64, 40), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(air) } }, vertexShader: 'varying vec3 n,e;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 c;varying vec3 n,e;void main(){float d=dot(normalize(n),normalize(e));gl_FragColor=vec4(c,pow(1.-abs(d),3.)*.75);\n#include <encodings_fragment>\n}' })); g.add(b, rim); g.body = b;
    if (cut) { const k = document.createElement('canvas'); k.width = k.height = 256; const y = k.getContext('2d'), q = y.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, '#ffd9a0'], [.19, '#f3a45c'], [.21, '#b8562a'], [.54, '#7a3420'], [.56, '#4a2a22'], [.96, '#2f2321'], [.97, ramp[1]], [1, ramp[2]]].forEach(([o, h]) => q.addColorStop(o, h)); y.fillStyle = q; y.fillRect(0, 0, 256, 256); const t = new T.CanvasTexture(k); t.encoding = T.sRGBEncoding; const f = new T.Mesh(new T.CircleGeometry(1, 72), new T.MeshBasicMaterial({ map: t, color: '#8d8d8d' })); f.position.z = -.012; g.add(f); }
    return g;
  }

  /* thermodynamics */
  heat(k) { // colour of a temperature from 0 (cold, blue) through white to 1 (hot, orange)
    this.hc ||= ['#2f86ee', '#cfd8e0', '#f06a24'].map(c => new T.Color(c)); const o = this.ho ||= new T.Color(); k = clamp(k, 0, 1); return k < .5 ? o.copy(this.hc[0]).lerp(this.hc[1], k * 2) : o.copy(this.hc[1]).lerp(this.hc[2], k * 2 - 1);
  }
  gas(n, r = 1) { // n free molecules. Each position follows from the distance flown so far, so time can run both ways
    const m = this.add(new T.InstancedMesh(new T.SphereGeometry(1, 16, 12), this.mat('#fff', { roughness: .4 }), n)), M4 = new T.Matrix4(), cols = new Float32Array(n * 3).fill(1); m.instanceColor = new T.InstancedBufferAttribute(cols, 3); m.frustumCulled = false; m.castShadow = true;
    let q = 11; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, gs = () => sqrt(-2 * Math.log(rnd() + 1e-9)) * cos(2 * PI * rnd());
    m.q = range(1, n, Math.max(1, n - 1), () => { const v = [gs(), gs(), gs()].map(x => sign(x) * Math.max(.12, abs(x))); return { p: [rnd() * 2, rnd() * 2, rnd() * 2], v, s: hypot(...v) / sqrt(3) }; });
    const tri = x => { x = ((x % 2) + 2) % 2; return x < 1 ? x : 2 - x; };
    m.at3 = (i, a, b, s, e) => { const o = m.q[i]; return [0, 1, 2].map(j => a[j] + e + (b[j] - a[j] - 2 * e) * tri(o.p[j] + o.v[j] * (s[j] ?? s))); };
    m.put = (i, p, e, k) => { M4.makeScale(e, e, e).setPosition(p[0], p[1], p[2]); m.setMatrixAt(i, M4); const c = this.heat(k); cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; };
    m.done = c => { m.count = c ?? n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; };
    // box from a to b, s = distance flown on each axis in box lengths, k = temperature from 0 to 1, c = how many to show
    m.set = (a, b, s, k, c = n, e = r * this.u) => { c = Math.min(n, Math.round(c)); for (let i = 0; i < c; i++) m.put(i, m.at3(i, a, b, s, e), e, k * (.55 + .45 * m.q[i].s) + .12 * (m.q[i].s - 1)); m.done(c); };
    return m;
  }
  atoms(nx, ny, nz) { // a crystal whose atoms shake harder when hot
    const n = nx * ny * nz, m = this.gas(n); m.name = 'atoms';
    m.shake = (a, b, t, k, e) => { const d = [0, 1, 2].map(j => (b[j] - a[j]) / [nx, ny, nz][j]), w = .055 * Math.min(...d) * sqrt(.15 + 3.2 * clamp(k, 0, 1.5)); let i = 0; for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++, i++) { const o = m.q[i]; m.put(i, [x, y, z].map((v, j) => a[j] + (v + .5) * d[j] + w * 1.6 * sin(t * (17 + 6 * o.v[j]) + o.p[j] * PI)), e || Math.min(...d) * .33, k); } m.done(); };
    return m;
  }
  flow(n = 14, c = C.f) { // grains of energy that travel from a to b. s = how far the stream has moved, k = its strength
    const m = this.add(new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: c }), n)), M4 = new T.Matrix4(); m.frustumCulled = false;
    m.set = (a, b, s, k, w = 1.2 * this.u) => { m.visible = abs(k) > .004; if (!m.visible) return; const d = add(b, a, -1), e = unit(abs(d[1]) > abs(d[0]) ? [1, 0, 0] : [0, 1, 0]), z = unit(cross(d, e)), r = this.u * (.35 + .6 * sqrt(Math.min(1, abs(k)))); for (let i = 0; i < n; i++) { const f = (((i / n + s) % 1) + 1) % 1, y = i * 2.4, q = r * Math.min(1, 8 * Math.min(f, 1 - f)) * (i / n < .25 + .75 * Math.min(1, abs(k) * 1.6) ? 1 : 0); M4.makeScale(q, q, q).setPosition(...add(add(add(a, d, f), e, cos(y) * w * (1 + .3 * sin(f * 9 + i))), z, sin(y) * w)); m.setMatrixAt(i, M4); } m.instanceMatrix.needsUpdate = true; }; return m;
  }
  vessel(o = {}) { // a clear box with a base plate, and a piston unless o.shut
    const E = [], g = this.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: '#9fb8d0', transparent: true, opacity: .07, roughness: .05, metalness: 0, envMapIntensity: 1.4, depthWrite: false }))); g.renderOrder = 3; for (let i = 0; i < 4; i++) E.push(this.rod('#8fa3b5', .16)); const rims = [0, 1, 2, 3].map(() => this.rod('#8fa3b5', .16));
    const base = this.box3('#3b4249', { emissive: '#000' }), pis = o.shut ? null : this.box3('#aeb7bf', { metalness: .75, roughness: .3 }), rod = o.shut ? null : this.rod('#aeb7bf', .9), halo = this.add(this.glow(C.f, 0)); halo.material.depthTest = false; halo.renderOrder = -1;
    // a, b = inside corners up to the piston; top = where the walls end; q from -1 (cooling) to 1 (heating)
    return { base, pis, set: (a, b, top, q = 0) => { const w = b[0] - a[0], d = b[2] - a[2], h = top - a[1], u = this.u, y = b[1]; g.position.set((a[0] + b[0]) / 2, a[1] + h / 2, (a[2] + b[2]) / 2); g.scale.set(w, h, d); const P = [[a[0], a[2]], [b[0], a[2]], [b[0], b[2]], [a[0], b[2]]]; P.forEach(([x, z], i) => { E[i].set([x, a[1], z], [x, top, z]); const [X, Z] = P[(i + 1) % 4]; rims[i].set([x, top, z], [X, top, Z]); });
      const t = 2.2 * u; base.set([(a[0] + b[0]) / 2, a[1] - t / 2, (a[2] + b[2]) / 2], [w * 1.12, t, d * 1.12]); base.material.emissive.set(q > 0 ? C.f : C.v); base.material.emissiveIntensity = Math.min(1, abs(q)) * .9; halo.position.set((a[0] + b[0]) / 2, a[1] - t, b[2]); halo.scale.set(w * 2, w * .7, 1); halo.material.color.set(q > 0 ? C.f : C.v); halo.material.opacity = .4 * Math.min(1, abs(q));
      if (pis) { pis.set([(a[0] + b[0]) / 2, y + 1.1 * u, (a[2] + b[2]) / 2], [w * .985, 2.2 * u, d * .985]); rod.set([(a[0] + b[0]) / 2, y + 2 * u, (a[2] + b[2]) / 2], [(a[0] + b[0]) / 2, Math.max(top, y) + 5 * u, (a[2] + b[2]) / 2]); } } };
  }
  solid(geo) { // a mesh whose points are moved by f(x, y, z) -> [x, y, z, stress from -1 to 1]
    const src = geo.attributes.position.array.slice(), n = src.length / 3, col = new Float32Array(n * 3); geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const m = this.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .15, envMapIntensity: .8 }))); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const a = new T.Color('#aab3bb'), p = new T.Color(C.f), q = new T.Color(C.v), k = new T.Color();
    m.set = f => { const P = geo.attributes.position; for (let i = 0; i < n; i++) { const [x, y, z, s] = f(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]); P.setXYZ(i, x, y, z); k.copy(a).lerp(s > 0 ? p : q, clamp(abs(s), 0, 1)); col.set([k.r, k.g, k.b], i * 3); } P.needsUpdate = geo.attributes.color.needsUpdate = true; geo.computeVertexNormals(); };
    return m; }
}

/* ---------- the page ---------- */
function Lab(cfg) {
  const { modes } = cfg, topic = TOPICS.find(t => t.id === cfg.id);
  const card = (o, id, big) => `<div class="ch" id="${id}" style="--c:${o.c || o.series?.at(-1).c || 'transparent'}"><header><h3${!o.c ? ' class="nc"' : ''}>${o.t}</h3>${big ? '' : '<output></output>'}</header>${o.series || o.stack || o.fn ? '<div class="key"></div>' : ''}<svg role="img" aria-label="${o.t.replace(/<[^>]+>|\$/g, '')}"></svg>${o.tex ? `<p class="eq">${rich(o.tex)}</p>` : ''}</div>`;
  const ic = d => `<svg class="ic" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  document.title = topic.n;
  document.body.insertAdjacentHTML('afterbegin', `
<div class="w"><header>${BACK}<h1>${topic.n}</h1>
  <div class="row" id="pre" role="group" aria-label="${tl('Experiments', 'Esperimenti')}">${modes.map((m, i) => `<button data-i="${i}">${m.name}</button>`).join('')}</div>
  <div class="row"><button class="sq" id="undo" aria-label="${tl('Undo', 'Annulla')}" title="${tl('Undo', 'Annulla')} (Ctrl+Z)">${ic('m9 4-5 5 5 5M4 9h10a6 6 0 0 1 0 12')}</button><button class="sq" id="redo" aria-label="${tl('Redo', 'Ripeti')}" title="${tl('Redo', 'Ripeti')} (Ctrl+Y)">${ic('m15 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12')}</button><button id="reset">${tl('Reset', 'Reimposta')}</button>${SWITCH()}</div>
</header><div id="ctl"></div></div>
<div id="stage"><div id="flag"><u></u><b></b></div>
  <div id="bar"><button class="sq" id="play"></button><input type="range" id="time" min="0" max="1" step="0.001" aria-label="${tl('Moment shown', 'Istante mostrato')}"><output id="now"></output>
  <select id="rate" aria-label="${tl('Playback speed', 'Velocità di riproduzione')}"><option value="0.25">¼×</option><option value="0.5">½×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
  <button class="sq" id="home" aria-label="${tl('Reset the view', 'Ripristina la vista')}" title="${tl('Reset the view', 'Ripristina la vista')}">${ic('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}</button></div></div>
<div class="w"><p id="note"></p></div>
<div class="w" id="four"></div>
<div class="w">
<section class="two" id="budget"></section>
<section><h2>${tl('The ideas behind it', 'Le idee fondamentali')}</h2><div id="theory">${cfg.theory.map(t => `<article><h3>${t.h}</h3><div class="f">${tex(t.f, 1)}</div><p>${rich(t.p)}</p>${t.why ? `<details><summary>${tl('Show where it comes from', 'Mostra da dove viene')}</summary>${t.why.map(l => l.startsWith('=') ? `<div class="f">${tex(l.slice(1), 1)}</div>` : `<p>${rich(l)}</p>`).join('')}</details>` : ''}</article>`).join('')}</div></section>
<section><h2>${tl('Predict first, then look', 'Prima prevedi, poi guarda')}</h2><div id="quiz">${cfg.quiz.map((q, i) => `<div class="q"><h3>${rich(q.q)}</h3><div class="o">${q.o.map((o, j) => `<button data-q="${i}" data-j="${j}">${o}</button>`).join('')}</div><p class="a" aria-live="polite" hidden></p><button data-show="${i}" hidden>${tl('Show it above', 'Mostralo sopra')}</button></div>`).join('')}</div></section>
${cfg.ex ? `<section><h2>${tl('Exercises', 'Esercizi')}</h2><p class="lead">${tl('Work them out on paper and type the result. Answers within 2% count as right, and every exercise can be repeated with new numbers.', 'Svolgili su carta e scrivi il risultato. Sono giuste le risposte entro il 2%, e ogni esercizio si può ripetere con numeri nuovi.')}</p><div id="ex">${cfg.ex.map((e, i) => `<form class="x" data-x="${i}"></form>`).join('')}</div></section>` : ''}
<p class="fine">${rich(cfg.fine)}</p>${pager(cfg.id)}</div>`);

  const stage = $('stage'), key = 'lab-' + cfg.id;
  const fresh = m => Object.fromEntries(m.params.map(q => [q.k, q.v]));
  const tidy = (m, p) => { for (const q of m.params) if (q.o) { if (!q.o.some(o => o[0] === p[q.k])) p[q.k] = q.v; } else p[q.k] = Number.isFinite(p[q.k]) ? +clamp(Math.round(p[q.k] / q.s) * q.s, q.a, q.b).toFixed(4) : q.v; return p; };
  let S = { m: 0, p: modes.map(fresh) }, saved, past = [], next = [];
  try { const d = JSON.parse(localStorage.getItem(key)); if (d && modes[d.m] && d.p?.length === modes.length) S = { m: d.m, p: d.p.map((p, i) => tidy(modes[i], { ...fresh(modes[i]), ...p })) }; } catch {}
  saved = JSON.stringify(S);
  let mode, P, shown, M, scene, charts = [], big, t = 0, playing = !calm, rate = 1, hold = 0, dir = 1, over = null, dirty = true, held = false, box, grips = [], G = null, seen = true;
  const keep = () => { try { localStorage.setItem(key, saved); } catch {} };
  function commit() { const j = JSON.stringify(S); if (j !== saved) { past.push(saved); if (past.length > 100) past.shift(); next = []; saved = j; keep(); } sync(); }
  function travel(a, b) { if (!a.length) return; b.push(saved); saved = a.pop(); S = JSON.parse(saved); keep(); mount(); }
  const model = (m, p) => { const M = m.solve(p); M.p = p; return M; };

  function mount() { // switch to the chosen experiment
    mode = modes[S.m]; P = S.p[S.m]; shown = { ...P }; M = model(mode, shown); t = 0; hold = 0; dir = 1; box = null; dirty = true;
    $('ctl').innerHTML = mode.params.map(q => q.o ? `<label>${q.n}<select id="c_${q.k}">${q.o.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></label>`
      : `<label>${q.n} <output id="o_${q.k}"></output><input type="range" id="c_${q.k}" min="${q.a}" max="${q.b}" step="${q.s}"></label>`).join('');
    for (const q of mode.params) { const e = $('c_' + q.k); if (q.o) e.onchange = () => { P[q.k] = q.o[e.selectedIndex][0]; commit(); }; else { e.oninput = () => { P[q.k] = +e.value; sync(); }; e.onchange = commit; } }
    const api = { hover: x => over = x == null ? null : x, pin: x => { t = clamp(x, 0, M.T); setPlay(false); } };
    $('four').innerHTML = mode.charts.map((c, i) => card(c, 'ch' + i)).join('');
    charts = mode.charts.map((c, i) => new Chart($('ch' + i), c, api));
    const b = mode.budget, cols = b.cols || [tl('Start', 'Inizio'), tl('Now', 'Ora')];
    $('budget').innerHTML = `<div><h2>${b.h}</h2><p class="lead">${rich(b.lead)}</p><table class="eqs"><thead><tr><th>${b.u || ''}</th><th>${rich(cols[0])}</th><th>${rich(cols[1])}</th></tr></thead><tbody>${b.rows.map((r, i) => `<tr style="--c:${r.c}"><th>${r.tex ? tex(r.tex) : ''}${r.n}</th><td id="a${i}"></td><td id="b${i}"></td></tr>`).join('')}</tbody>${b.foot === false ? '' : `<tfoot><tr><th>${b.foot?.tex ? tex(b.foot.tex) : ''}${b.foot?.n || tl('Total', 'Totale')}</th><td id="aT"></td><td id="bT"></td></tr></tfoot>`}</table></div>` +
      card(b.big, 'cE', true);
    const bigU = b.big.u !== undefined ? b.big.u : b.u ? b.u.split(',')[0].replace(/\s+now$/, '').trim() : '';
    big = new Chart($('cE'), { ...b.big, u: bigU, big: true, stack: b.big.stack ? b.rows.filter(r => r.get) : undefined }, api); charts.push(big);
    if (G) { G.clear(); G.goalYaw = G.yaw = mode.yaw ?? -.3; G.goalPitch = G.pitch = mode.pitch ?? .15; G.spin = 0; G.intro = calm || window.LABTEST ? 0 : 1; scene = null; G.cv.animate?.([{ opacity: 0 }, { opacity: 1 }], calm ? 0 : 500); }
    grips.forEach(g => g.remove());
    grips = !G ? [] : (mode.grips || []).map(g => {
      const e = document.createElement('button'); e.className = 'g ' + (g.look || 'f'); e.setAttribute('aria-label', g.n + tl('. Drag, or use the arrow keys.', '. Trascina o usa le frecce.')); e.innerHTML = '<span></span>'; e.spec = g; if (g.free !== false) e.style.cursor = 'move';
      let off;
      e.onpointerdown = ev => { ev.preventDefault(); e.focus({ preventScroll: true }); e.setPointerCapture(ev.pointerId); e.classList.add('on'); held = true; const a = g.at(M, P), h = G.pick(ev, a, g.plane) || a; off = add(a, h, -1); };
      e.onpointermove = ev => { if (!held || !off) return; const h = G.pick(ev, g.at(M, P), g.plane); if (!h) return; g.drag(P, add(h, off)); tidy(mode, P); sync(); };
      e.onpointerup = e.onpointercancel = () => { if (!off) return; off = null; held = false; e.classList.remove('on'); commit(); };
      e.onkeydown = ev => { const k = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[ev.key]; if (!k) return; ev.preventDefault(); const was = JSON.stringify(P), o = g.at(M, P); for (let d = G.u * 1.5, i = 0; i < 6 && JSON.stringify(P) === was; i++, d *= 1.6) { g.drag(P, add(o, g.plane === 'xz' ? [k[0] * d, 0, -k[1] * d] : [k[0] * d, k[1] * d, 0])); tidy(mode, P); } commit(); }; // far enough to pass one slider step
      stage.append(e); return e;
    });
    sync();
  }
  function sync() {
    dirty = true;
    for (const q of mode.params) { const e = $('c_' + q.k), v = P[q.k]; if (q.o) { e.selectedIndex = q.o.findIndex(o => o[0] === v); continue; } e.value = v; e.style.setProperty('--f', (v - q.a) / (q.b - q.a) * 100 + '%'); $('o_' + q.k).textContent = (q.say ? q.say(v, P) : num(v, q.dp ?? places(q.s)) + (q.u ? (/[°%]/.test(q.u[0]) ? '' : ' ') + q.u : '')); }
    $('undo').disabled = !past.length; $('redo').disabled = !next.length; $('reset').disabled = JSON.stringify(P) === JSON.stringify(fresh(mode));
    [...$('pre').children].forEach((b, i) => b.setAttribute('aria-pressed', i === S.m));
    const n = mode.note(model(mode, P), P), w = n.warn; $('note').className = w ? 'bad' : '';
    $('note').innerHTML = (w ? ic('M12 4 2.5 20h19zM12 10v5M12 17.6v.1') : '') + rich(w || n);
  }
  function setPlay(v) { playing = v; if (v && t >= M?.T) t = 0; $('play').setAttribute('aria-label', v ? tl('Pause', 'Pausa') : tl('Play', 'Avvia')); $('play').innerHTML = ic(v ? 'M8 5v14M16 5v14' : 'M7 4.5v15l12-7.5z'); }
  function choose(i, p) { S.m = i; if (p) S.p[i] = tidy(modes[i], { ...fresh(modes[i]), ...p }); commit(); mount(); }
  $('pre').onclick = e => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); };
  $('undo').onclick = () => travel(past, next); $('redo').onclick = () => travel(next, past);
  $('reset').onclick = () => { S.p[S.m] = P = fresh(mode); commit(); };
  addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); k === 'y' || e.shiftKey ? travel(next, past) : travel(past, next); } });
  $('play').onclick = () => setPlay(!playing); $('rate').onchange = e => rate = +e.target.value;
  $('time').oninput = e => { t = +e.target.value * M.T; setPlay(false); };
  $('home').onclick = () => { if (G) { G.spin = G.intro = 0; G.yaw = mode.yaw ?? -.3; G.pitch = mode.pitch ?? .15; G.aim(); } };
  $('quiz').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.show) { const q = cfg.quiz[b.dataset.show]; choose(q.m, q.p || {}); setPlay(!calm); stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); return; }
    const q = cfg.quiz[b.dataset.q], el = b.closest('.q'), j = +b.dataset.j, a = el.querySelector('.a'), m = modes[q.m], p = tidy(m, { ...fresh(m), ...q.p });
    el.querySelectorAll('.o button').forEach((k, n) => k.className = n === q.a ? 'yes' : n === j ? 'no' : '');
    a.innerHTML = (j === q.a ? tl('Yes. ', 'Sì. ') : tl('Not quite. ', 'Non proprio. ')) + rich(q.say(model(m, p), p)); a.hidden = false; el.lastChild.hidden = false;
  };

  /* exercises: v holds [lowest, highest, step, first value] for each number in the text */
  if (cfg.ex) {
    const V = cfg.ex.map(e => Object.fromEntries(Object.entries(e.v).map(([k, r]) => [k, r[3]]))), read = s => { s = s.trim().replace(/\s/g, '').replace('−', '-'); if (LANG === 'en' && /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); return s ? Number(s.replace(',', '.')) : NaN; };
    const put = i => { const e = cfg.ex[i], v = V[i], f = document.querySelector(`[data-x="${i}"]`); f.innerHTML = `<h3>${e.t}</h3><p>${rich(e.q(v).replace(/\\ ([^$=]+)\$/g, (_, u) => `\\ \\mathrm{${u}}$`))}</p><div class="r"><label><span>${tl('Your answer', 'La tua risposta')}</span><input type="text" inputmode="decimal" autocomplete="off" aria-label="${tl('Your answer', 'La tua risposta')}: ${e.t}"></label><b>${e.u}</b><button>${tl('Check', 'Controlla')}</button></div><p class="a" aria-live="polite" hidden></p><details><summary>${tl('Show the solution', 'Mostra la soluzione')}</summary>${e.s(v).map(l => l.startsWith('=') ? `<div class="f">${tex(l.slice(1), 1)}</div>` : `<p>${rich(l)}</p>`).join('')}</details><div class="o"><button type="button" data-new>${tl('New numbers', 'Numeri nuovi')}</button>${e.m == null ? '' : `<button type="button" data-try>${tl('Try it above', 'Provalo sopra')}</button>`}</div>`; };
    cfg.ex.forEach((e, i) => put(i));
    $('ex').onsubmit = ev => {
      ev.preventDefault(); const f = ev.target, i = +f.dataset.x, x = read(f.querySelector('input').value), a = cfg.ex[i].a(V[i]), o = f.querySelector('.a'), near = k => abs(x - k * a) <= .02 * abs(k * a), ten = x && a ? Math.log10(abs(x / a)) : .5, ok = near(1); // say what kind of slip it was when that is clear
      o.innerHTML = Number.isNaN(x) ? tl('Type a number first.', 'Scrivi prima un numero.') : ok ? tl('Yes. ', 'Sì. ') + rich(cfg.ex[i].ok?.(V[i]) || '') : near(-1) ? tl('The size is right, but look at the sign.', 'Il valore è giusto, ma guarda il segno.') : abs(ten) > .5 && abs(ten - Math.round(ten)) < .009 ? tl('The digits are right, but not the power of ten. Check the units.', 'Le cifre sono giuste, ma non la potenza di dieci. Controlla le unità.') : near(2) || near(.5) ? tl('You are off by a factor of 2.', 'Sei fuori di un fattore 2.') : tl('Not yet. Try again, or open the solution.', 'Non ancora. Riprova, o apri la soluzione.');
      o.className = 'a' + (ok ? ' ok' : ''); o.hidden = false;
    };
    $('ex').onclick = ev => { const b = ev.target.closest('button[type=button]'); if (!b) return; const i = +b.closest('form').dataset.x, e = cfg.ex[i];
      if ('new' in b.dataset) { const was = JSON.stringify(V[i]); for (let n = 0; n < 9 && JSON.stringify(V[i]) === was; n++) for (const [k, [lo, hi, st]] of Object.entries(e.v)) V[i][k] = +(lo + st * Math.round(Math.random() * (hi - lo) / st)).toFixed(6); put(i); document.querySelector(`[data-x="${i}"] input`).focus({ preventScroll: true }); }
      else { choose(e.m, e.p ? e.p(V[i]) : {}); setPlay(!calm); stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); } };
  }

  function ease(dt) {
    const k = calm ? 1 : 1 - exp(-dt * 16); let far = false;
    for (const q of mode.params) { const d = P[q.k] - shown[q.k]; if (P[q.k] === shown[q.k]) continue; far = true; shown[q.k] = q.o || abs(d) < q.s * .3 ? P[q.k] : shown[q.k] + d * k; }
    return far;
  }
  function table(t) {
    const b = mode.budget; let A = 0, B = 0, top = 0; const c = b.rows.map(r => r.cells ? r.cells(M, t, shown) : [val(r.get(M, shown), 0, M), val(r.get(M, shown), t, M)]);
    c.forEach(v => { A += +v[0] || 0; B += +v[1] || 0; top = Math.max(top, abs(v[0]) || 0, abs(v[1]) || 0); });
    const dp = b.dp ?? (top >= 1000 ? 0 : top >= 100 ? 1 : top >= 1 ? 2 : 3), f = b.foot?.cells ? b.foot.cells(M, t, shown) : [A, B];
    c.forEach((v, i) => { $('a' + i).textContent = num(v[0], dp); $('b' + i).textContent = num(v[1], dp); });
    if (b.foot !== false) { $('aT').textContent = num(f[0], dp); $('bT').textContent = num(f[1], dp); }
  }
  let last = 0;
  function tick(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (ease(dt) || dirty) {
      dirty = false; const f = M ? t / M.T : 0; M = model(mode, shown); t = clamp(M && f <= 1 ? Math.min(t, M.T) : t, 0, M.T);
      if (G) { const v = mode.view(M, shown), first = !scene; if (first || !held) { box = v; G.goal = v; if (first || calm || !G.box) { G.frame(v); G.aim(); } } if (first) scene = mode.scene(G); scene.set?.(M, shown); }
      charts.forEach(c => c.draw(M, shown));
    }
    if (G && G.goal && G.box !== G.goal) { // glide the camera to a new framing
      const a = G.box, b = G.goal, k = calm ? 1 : 1 - exp(-dt * 9), size = hypot(...add(b.b, b.a, -1)); let far = 0; const m = (x, y) => x.map((v, i) => { far = Math.max(far, abs(y[i] - v)); return mix(v, y[i], k); });
      const n = { a: m(a.a, b.a), b: m(a.b, b.b) }; G.frame(far < size * .002 ? b : n); G.aim(); scene.set?.(M, shown);
    }
    if (over == null && playing) {
      if (hold > 0) { hold -= dt; if (hold <= 0) t = 0; }
      else { t += dt * rate * (M.speed || mode.speed || 1); if (t >= M.T) { t = M.T; hold = .7; } }
    }
    const at = over == null ? t : clamp(over, 0, M.T);
    charts.forEach(c => c.mark(M, at, shown)); table(at);
    const e = $('time'); e.value = at / M.T; e.style.setProperty('--f', at / M.T * 100 + '%'); $('now').textContent = num(at, auto(M.T)) + ' ' + (M.xu || 's');
    if (G && seen && G.W) {
      G.coast(dt);
      scene.at(at, M, shown);
      grips.forEach(b => { const g = b.spec, q = g.at(M, shown, G.u), [x, y] = G.proj(q); b.style.transform = `translate(${x}px,${y}px)`; b.classList.toggle('r', x > G.W * .7); b.firstChild.textContent = g.say(P, M); });
      const f = mode.flag(M, at, shown, G.u), [x, y] = G.proj(f.at), flag = $('flag'), ft = flag.lastElementChild, h = f.t; if (ft.dataset.h !== h) { ft.innerHTML = h; ft.dataset.h = h; }
      const w = ft.offsetWidth; flag.style.transform = `translateX(${x}px)`; ft.style.left = clamp(-w / 2, 8 - x, G.W - 8 - w - x) + 'px'; flag.firstElementChild.style.height = Math.max(0, y - 40) + 'px';
      G.render();
    }
    requestAnimationFrame(tick);
  }
  try { G = new Stage(stage); } catch (e) { console.error(e); $('flag').hidden = true; }
  setPlay(playing); mount();
  if (!G) $('note').textContent = tl('The 3D view needs WebGL and the Three.js library, and one of them did not load. The charts still work.', 'La vista 3D richiede WebGL e la libreria Three.js, e una delle due non si è caricata. I grafici funzionano comunque.');
  const sizeWatch = new ResizeObserver(() => { if (G?.box) G.aim(); dirty = true; }); sizeWatch.observe(stage); sizeWatch.observe($('four'));
  const viewWatch = new IntersectionObserver(e => seen = e.at(-1).isIntersecting); viewWatch.observe(stage);
  requestAnimationFrame(tick);
  window.LAB = { G, cfg, fresh, tidy, model, choose, seek: x => { t = x * M.T; setPlay(false); }, state: () => S };
}
const slider = (k, n, v, a, b, s, u, o) => ({ k, n, v, a, b, s, u, ...o });
const pickOne = (k, n, v, o) => ({ k, n, v, o });
