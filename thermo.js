// Pieces shared by the thermodynamics pages
const Rg = 8.314, kB = 1.380649e-23, K0 = 273.15;
const real = M => M.speed || 1; // model time units per second on screen
// distance flown by the molecules along each axis, in box lengths, when temperature and box both change
const flown = (M, T, size, v = .55) => size.map(f => sum(M, Array.from(T, (k, i) => v * sqrt(Math.max(0, k) / 300) / f(i) / real(M))));
const at3 = (a, t, M) => a.map(x => val(x, t, M));
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const SOLID = { cu: [tl('Copper', 'Rame'), 385], al: [tl('Aluminium', 'Alluminio'), 900], fe: [tl('Iron', 'Ferro'), 450], pb: [tl('Lead', 'Piombo'), 129], gl: [tl('Glass', 'Vetro'), 840], w: [tl('Water', 'Acqua'), 4186] };
const solids = Object.entries(SOLID).map(([k, m]) => [k, m[0]]);
// two bodies left alone together: exact solution
function pair(C1, C2, T1, T2, G, end = 5) {
  const tau = C1 * C2 / (C1 + C2) / G, Tf = (C1 * T1 + C2 * T2) / (C1 + C2);
  return { tau, Tf, T: end * tau, f: t => { const D = (T1 - T2) * exp(-t / tau); return { A: Tf + C2 / (C1 + C2) * D, B: Tf - C1 / (C1 + C2) * D, P: G * D }; } };
}
// a crystal block with a faint shell and a label
function block(G, name, n = [5, 5, 4]) {
  const m = G.atoms(...n), sh = G.box3('#9fb8d0', { transparent: true, opacity: .07, depthWrite: false }), l = G.label('', true);
  return { l, set: (c, s, t, k, text) => { const h = mul(s, .5); m.shake(add(c, h, -1), add(c, h), t, k); sh.set(c, s); l.text(`${name} ${text}`); l.at = [c[0], c[1] - h[1] - 2.6 * G.u, c[2] + h[2]]; }, show: v => { m.visible = sh.visible = v; if (!v) l.at = null; } };
}
// n molecules that can be solid, liquid or gas. ice and liq are shares; the lowest numbers freeze first
function matter(G, n, nx = 6, nz = 5) {
  const m = G.gas(n), pool = G.box3('#2f86ee', { transparent: true, opacity: .2, roughness: .08, depthWrite: false });
  m.phase = (a, b, o) => { const e = o.e, d = 2.12 * e, hl = o.hl, W = nx * d, D = nz * d, cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2;
    for (let i = 0; i < n; i++) { const u = i + .5, wi = clamp(o.ice * n - u + .5, 0, 1), wl = clamp((o.ice + o.liq) * n - u + .5, 0, 1) - wi, wg = 1 - wi - wl, q = m.q[i]; let p = [0, 0, 0];
      if (wi) { const j = .1 * e * sqrt(o.k + .1), x = i % nx, z = Math.floor(i / nx) % nz, y = Math.floor(i / nx / nz); p = add(p, [cx - W / 2 + (x + .5) * d + j * sin(o.t * 19 + i), a[1] + (y + .5) * d + j * sin(o.t * 23 + 2 * i), cz - D / 2 + (z + .5) * d], wi); }
      if (wl) p = add(p, m.at3(i, a, [b[0], Math.max(a[1] + 2.1 * e, hl), b[2]], [o.t * .2, o.t * .45, o.t * .2], e), wl);
      if (wg) p = add(p, m.at3(i, [a[0], Math.min(hl, b[1] - 2.1 * e), a[2]], b, o.s, e), wg);
      m.put(i, p, e, o.k); } m.done();
    pool.visible = hl - a[1] > .01 && o.liq > .002; pool.set([cx, (a[1] + hl) / 2, cz], [b[0] - a[0], Math.max(1e-4, hl - a[1]), b[2] - a[2]]); };
  return m;
}
const tone = T => clamp((T - 150) / 750, 0, 1); // colour of a gas from its temperature in kelvin
const curve = (f, a, b, c, n, o) => { const x = range(0, 1, 160, k => a * (b / a) ** k); return { x, y: x.map(f), c, n, ...o }; };
