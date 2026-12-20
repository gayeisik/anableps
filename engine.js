/* Anableps — optics engine
   Sequential ray tracing, paraxial optics, analyses, DLS optimization, ZMX read/write.
   Units: length mm, wavelength µm, angle degrees. */
(function (root) {
'use strict';

const D2R = Math.PI / 180;

/* ============================ Malzemeler ============================ */
const sq = a => a.map(v => v * v);
function sellmeier(B, C, A) {
  A = A == null ? 1 : A;
  return l => { const l2 = l * l; let s = A; for (let i = 0; i < B.length; i++) s += B[i] * l2 / (l2 - C[i]); return Math.sqrt(s); };
}
const LF = 0.4861327, LD = 0.5875618, LC = 0.6562725;
function modelFn(nd, vd) {
  if (!vd || vd <= 0) return () => nd;
  const B = (nd - 1) / vd / (1 / (LF * LF) - 1 / (LC * LC));
  const A = nd - B / (LD * LD);
  return l => A + B / (l * l);
}

const MAT = {};
function def(name, group, range, fn, zmx) { MAT[name] = { name, group, range, n: fn, zmx: zmx || name }; }
const SCH = (name, B, C) => def(name, 'Schott', [0.32, 2.4], sellmeier(B, C));
SCH('N-BK7', [1.03961212, 0.231792344, 1.01046945], [0.00600069867, 0.0200179144, 103.560653]);
SCH('N-K5', [1.08511833, 0.199562005, 0.930511663], [0.00661099503, 0.024110866, 111.982777]);
SCH('N-BAK1', [1.12365662, 0.309276848, 0.881511957], [0.00644742752, 0.0222284402, 107.297751]);
SCH('N-BAK4', [1.28834642, 0.132817724, 0.945395373], [0.00779980626, 0.0315631177, 105.965875]);
SCH('N-BAF10', [1.5851495, 0.143559385, 1.08521269], [0.00926681282, 0.0424489805, 105.613573]);
SCH('N-SK4', [1.32993741, 0.228542996, 0.988465211], [0.00716874107, 0.0246455892, 100.886364]);
SCH('N-SK14', [0.936155374, 0.594052018, 1.04374583], [0.00461716525, 0.016885927, 103.736265]);
SCH('N-SK16', [1.34317774, 0.241144399, 0.994317969], [0.00704687339, 0.0229005, 92.7508526]);
SCH('N-PK52A', [1.029607, 0.1880506, 0.736488165], [0.00516800155, 0.0166658798, 138.964129]);
SCH('N-FK51A', [0.971247817, 0.216901417, 0.904651666], [0.00472301995, 0.0153575612, 168.68133]);
SCH('N-LAK9', [1.46231905, 0.344399589, 1.15508372], [0.00724270156, 0.0243353131, 85.4686868]);
SCH('N-LAK22', [1.14229781, 0.535138441, 1.04088385], [0.00585778594, 0.0198546147, 100.834017]);
SCH('N-LAK34', [1.26661442, 0.665919318, 1.1249612], [0.00589278062, 0.0197509041, 78.8894174]);
SCH('N-LASF9', [2.00029547, 0.298926886, 1.80691843], [0.0121426017, 0.0538736236, 156.530829]);
SCH('N-LASF44', [1.78897105, 0.38675867, 1.30506243], [0.00872506277, 0.0308085023, 92.7743824]);
SCH('F2', [1.34533359, 0.209073176, 0.937357162], [0.00997743871, 0.0470450767, 111.886764]);
SCH('N-F2', [1.39757037, 0.159201403, 1.2686543], [0.00995906143, 0.0546931752, 119.248346]);
SCH('N-SF2', [1.47343127, 0.163681849, 1.36920899], [0.0109019098, 0.0585683687, 127.404933]);
SCH('N-SF4', [1.67780282, 0.282849893, 1.63539276], [0.012679345, 0.0602038419, 145.760496]);
SCH('N-SF5', [1.52481889, 0.187085527, 1.42729015], [0.011254756, 0.0588995392, 129.141675]);
SCH('N-SF6', [1.77931763, 0.338149866, 2.08734474], [0.0133714182, 0.0617533621, 174.01759]);
SCH('SF6', [1.72448482, 0.390104889, 1.04572858], [0.0134871947, 0.0569318095, 118.557185]);
SCH('N-SF10', [1.62153902, 0.256287842, 1.64447552], [0.0122241457, 0.0595736775, 147.468793]);
SCH('N-SF11', [1.73759695, 0.313747346, 1.89878101], [0.013188707, 0.0623068142, 155.23629]);
SCH('N-SF57', [1.87543831, 0.37375749, 2.30001797], [0.0141749518, 0.0640509927, 177.389795]);
def('F_SILICA', 'Crystal / UV', [0.21, 3.71], sellmeier([0.6961663, 0.4079426, 0.8974794], sq([0.0684043, 0.1162414, 9.896161])));
def('CAF2', 'Crystal / UV', [0.23, 9.7], sellmeier([0.5675888, 0.4710914, 3.8484723], sq([0.050263605, 0.1003909, 34.649040])));
def('BAF2', 'Crystal / UV', [0.15, 15], sellmeier([0.643356, 0.506762, 3.8261], sq([0.057789, 0.10968, 46.3864])));
def('MGF2', 'Crystal / UV', [0.2, 7], sellmeier([0.48755108, 0.39875031, 2.3120353], sq([0.04338408, 0.09461442, 23.793604])));
def('SAPPHIRE', 'Crystal / UV', [0.2, 5.5], sellmeier([1.4313493, 0.65054713, 5.3414021], sq([0.0726631, 0.1193242, 18.028251])));
def('GERMANIUM', 'Infrared', [2, 14], l => { const l2 = l * l; return Math.sqrt(9.28156 + 6.72880 * l2 / (l2 - 0.44105) + 0.21307 * l2 / (l2 - 3870.1)); });
def('SILICON', 'Infrared', [1.36, 11], l => { const l2 = l * l; return Math.sqrt(11.6858 + 0.939816 / l2 + 0.00810461 * 1.22567 / (l2 - 1.22567)); });
def('ZNSE', 'Infrared', [0.55, 18], sellmeier([4.45813734, 0.467216334, 2.89566290], sq([0.200859853, 0.391371166, 47.1362108])));
def('ZNS', 'Infrared', [0.4, 13], l => { const l2 = l * l; return Math.sqrt(8.393 + 0.14383 / (l2 - 0.2421 * 0.2421) + 4430.99 / (l2 - 36.71 * 36.71)); }, 'ZNS_BROAD');
def('PMMA', 'Plastik (model)', [0.4, 1.0], modelFn(1.4917, 57.44));
def('POLYCARB', 'Plastik (model)', [0.4, 1.0], modelFn(1.5855, 29.91));
def('E48R', 'Plastik (model)', [0.4, 1.0], modelFn(1.5310, 56.04));

const ZMX_ALIAS = { ZNS_BROAD: 'ZNS', CLEARTRAN: 'ZNS', ZNS_IR: 'ZNS', GE: 'GERMANIUM', SI: 'SILICON', SILICA: 'F_SILICA', FUSEDSILICA: 'F_SILICA', 'N-PK52': 'N-PK52A', 'N-FK51': 'N-FK51A', CAF2_IR: 'CAF2' };
const AIR = { name: '', air: true, n: () => 1 };
const MIRROR = { name: 'MIRROR', mirror: true, n: () => 1 };

const matCache = new Map();
function resolveMat(str, custom) {
  const s = (str == null ? '' : String(str)).trim();
  const u = s.toUpperCase();
  if (!s || u === 'AIR' || u === 'HAVA') return AIR;
  if (u === 'MIRROR' || u === 'AYNA') return MIRROR;
  if (custom) {
    const c = custom.find(m => m.name && m.name.toUpperCase() === u);
    if (c) {
      let fn = null;
      if (c.type === 'sell' && c.B && c.C) fn = sellmeier(c.B.map(Number), c.C.map(Number));
      else if (c.type === 'model') fn = modelFn(+c.nd, +c.vd);
      else if (c.type === 'const') fn = () => +c.n;
      if (fn) return { name: c.name, n: fn, range: c.range || [0.1, 30], custom: true };
    }
  }
  if (matCache.has(u)) return matCache.get(u);
  let r = null;
  let m = s.match(/^(\d*\.?\d+)\s*[\/,; ]\s*(\d*\.?\d+)$/);
  if (m) r = { name: s, n: modelFn(+m[1], +m[2]), model: true, nd: +m[1], vd: +m[2], range: [0.36, 1.0] };
  else if ((m = s.match(/^n?\s*=?\s*(\d*\.\d+|\d+)$/i)) && +m[1] >= 1) r = { name: s, n: () => +m[1], model: true, nd: +m[1], vd: 0, range: [0.1, 30] };
  else {
    const key = MAT[u] ? u : (ZMX_ALIAS[u] || null);
    if (key && MAT[key]) r = MAT[key];
  }
  if (r) matCache.set(u, r);
  return r;
}
function glassInfo(mat) {
  if (!mat || mat.air || mat.mirror) return null;
  const nd = mat.n(LD), nF = mat.n(LF), nC = mat.n(LC);
  return { nd, vd: nF === nC ? 0 : (nd - 1) / (nF - nC) };
}

/* ============================ Sistem ============================ */
function clone(o) { return JSON.parse(JSON.stringify(o)); }

function normalize(sys) {
  sys.name = sys.name || 'Untitled design';
  sys.ap = sys.ap || { type: 'EPD', v: 10 };
  sys.fields = sys.fields || { type: 'angle', list: [{ v: 0, w: 1 }] };
  if (!sys.fields.list || !sys.fields.list.length) sys.fields.list = [{ v: 0, w: 1 }];
  sys.waves = sys.waves && sys.waves.length ? sys.waves : [{ l: 0.5876, w: 1 }];
  if (sys.prim == null || sys.prim >= sys.waves.length) sys.prim = Math.min(1, sys.waves.length - 1);
  sys.surfaces = sys.surfaces || [];
  if (sys.surfaces.length < 3) sys.surfaces = [{ r: 0, t: 1e10, mat: '' }, { r: 0, t: 10, mat: '', stop: true }, { r: 0, t: 0, mat: '' }];
  sys.surfaces.forEach(s => {
    s.r = +s.r || 0; s.t = s.t == null || s.t === '' ? 0 : +s.t; s.k = +s.k || 0; s.mat = s.mat || '';
    if (s.a) s.a = s.a.map(v => +v || 0);
    if (s.pf != null) { s.pf = +s.pf || 0; if (!s.pf) delete s.pf; else { s.r = 0; s.k = 0; delete s.a; delete s.va; delete s.vk; delete s.vr; delete s.dif; delete s.vd; } }
    if (s.dif) { const d = s.dif; d.m = d.m == null ? 1 : +d.m || 0; d.R = +d.R > 0 ? +d.R : 10; d.p = (d.p || []).map(v => +v || 0); }
  });
  if (!sys.surfaces.some(s => s.stop)) sys.surfaces[1].stop = true;
  sys.mats = sys.mats || [];
  sys.opt = sys.opt || {};
  if (sys.afocal) sys.afocal = true; else delete sys.afocal;
  if (sys.mc && (!sys.mc.cfgs || !sys.mc.cfgs.length)) delete sys.mc;
  return sys;
}

function cfgCount(sys) { return sys.mc && sys.mc.cfgs && sys.mc.cfgs.length ? sys.mc.cfgs.length : 1; }

function build(sys, ci) {
  const src = sys.surfaces, N = src.length;
  const mc = sys.mc && sys.mc.cfgs && sys.mc.cfgs.length ? sys.mc : null;
  if (ci == null) ci = mc ? (mc.active || 0) : 0;
  const cfg = mc ? mc.cfgs[Math.min(ci, mc.cfgs.length - 1)] : null;
  const waves = sys.waves.map(w => +w.l), ww = sys.waves.map(w => (w.w == null ? 1 : +w.w));
  const W = waves.length, err = [];
  const s = [];
  for (let i = 0; i < N; i++) {
    const o = src[i];
    const pf = i > 0 && i < N - 1 ? +o.pf || 0 : 0;      // paraxial (ideal) lens: focal length, flat surface
    const r = pf ? 0 : +o.r || 0, c = r === 0 ? 0 : 1 / r;
    let t = +o.t || 0;
    if (i === 0 && (t >= 1e9 || !isFinite(t))) t = Infinity;
    const mat = resolveMat(o.mat, sys.mats);
    if (!mat) err.push((i === 0 ? 'Object' : 'Surface ' + i) + ': unknown material "' + o.mat + '"');
    const a = pf ? [] : (o.a || []).map(v => +v || 0);
    if (pf && mat && mat.mirror) err.push('Surface ' + i + ': an ideal lens cannot be a mirror');
    s.push({ pf, c, k: pf ? 0 : +o.k || 0, a, hasA: a.some(v => v !== 0), t, sd: +o.sd > 0 ? +o.sd : 0, sdFix: +o.sd > 0,
      mirror: !!(mat && mat.mirror), stop: !!o.stop, mat: mat || AIR, ts: o.ts || '', dif: pf ? null : mkDif(o.dif, waves) });
  }
  if (cfg && mc.surfs) mc.surfs.forEach((si, j) => { if (s[si] && cfg.t && cfg.t[j] != null && cfg.t[j] !== '') s[si].t = +cfg.t[j]; });
  // ortamlar (yüzeyden sonraki ortam, işaretli kırılma indisi)
  const n = [], sgn = [];
  let med = s[0].mirror ? AIR : s[0].mat, g = 1;
  for (let i = 0; i < N; i++) {
    if (i > 0) { if (s[i].mirror) g = -g; else med = s[i].mat; }
    sgn.push(g);
    n.push(waves.map(l => g * med.n(l)));
  }
  for (let i = 0; i < N; i++) for (let w = 0; w < W; w++) if (!isFinite(n[i][w]) || Math.abs(n[i][w]) < 0.5) {
    err.push('Surface ' + i + ': refractive index could not be computed at ' + waves[w] + ' µm'); n[i][w] = g;
  }
  let stop = s.findIndex((x, i) => i > 0 && x.stop); if (stop < 1) stop = 1; if (stop > N - 2) stop = Math.max(1, N - 2);
  const fl = sys.fields.list.map(f => ({ v: +f.v || 0, w: f.w == null ? 1 : +f.w }));
  if (cfg && cfg.fmax != null && cfg.fmax !== '') {
    const mx = Math.max(...fl.map(f => Math.abs(f.v)));
    if (mx > 0) fl.forEach(f => f.v = f.v * (+cfg.fmax) / mx);
  }
  const ap = { type: sys.ap.type, v: +sys.ap.v };
  if (cfg && cfg.ap != null && cfg.ap !== '') ap.v = +cfg.ap;
  const M = { s, n, sgn, N, waves, ww, W, stop, objInf: !isFinite(s[0].t), fields: fl, ftype: sys.fields.type || 'angle',
    ap, prim: Math.min(sys.prim || 0, W - 1), aim: !!sys.rayAim, err, ci, z: [], afocal: !!sys.afocal, FA: AFOCAL_F };
  M.imgS = M.afocal ? N : N - 1;   // afocal: N = image surface followed by the virtual ideal lens and its focal plane
  if (!M.objInf && M.ftype === 'angle') M.ftype = 'height';
  if (M.objInf && M.ftype === 'height') M.ftype = 'angle';
  positions(M);
  pupil(M);
  if (M.afocal && M.ap.type === 'FNO' && !isFinite(M.efl)) err.push('An F/# aperture is not defined for an afocal system; use entrance pupil diameter');
  for (let i = 1; i < N - 1; i++) if (s[i].ts === 'f' && !(M.afocal && i === N - 2)) {
    const m = marginalStart(M), r = pTrace(M, M.prim, m.y, m.nu, 1, i);
    if (Math.abs(r.nu) > 1e-15) { s[i].t = -r.y * M.n[i][M.prim] / r.nu; positions(M); pupil(M); }
  }
  setLensObj(M);
  return M;
}
function setLensObj(M) {
  const N = M.N, w = M.prim;
  if (!M.afocal && !M.s.some(x => x.pf)) return;
  const m = marginalStart(M), rec = [];
  const r = pTrace(M, w, m.y, m.nu, 1, N - 2, rec);
  rec.forEach(e => { const S = M.s[e.i]; if (S.pf) S.zQ = lensObjDist(M, e.i, e.y, e.nu); });
  if (M.afocal) { const y = r.y + M.s[N - 2].t * r.nu / M.n[N - 2][w]; M.zQA = lensObjDist(M, N - 1, y, r.nu); }
}
// Diffractive phase (Zemax Binary 2 convention): phi(r) = m * sum_i p_i (r/R)^(2i), radians.
function mkDif(d, waves) {
  if (!d || !(+d.R > 0) || !d.p || !d.p.some(v => +v)) return null;
  const m = d.m == null ? 1 : +d.m, R = +d.R, p = d.p.map(v => +v || 0), R2 = R * R;
  return { m, R, R2, p, lam: waves.map(l => l * 1e-3), dP: waves.map(l => l * 1e-3 * m * (p[0] || 0) / (Math.PI * R2)) };
}
function difPhase(d, rho) { const u = rho / d.R2; let s = 0, uu = u; for (let i = 0; i < d.p.length; i++) { s += d.p[i] * uu; uu *= u; } return d.m * s; }
function difG(d, rho) { const u = rho / d.R2; let s = 0, uu = 1; for (let i = 0; i < d.p.length; i++) { s += (i + 1) * d.p[i] * uu; uu *= u; } return 2 * d.m * s / d.R2; }  // (dphi/dr)/r
// Afocal image space: the beam leaving the last surface is focused by a perfect lens of focal length AFOCAL_F
// placed at the image surface. At its focal plane 1 mm = 1 mrad, 1 µm = 1 µrad and 1 lp/mm = 1 cycle/mrad.
const AFOCAL_F = 1000;
// Ideal (paraxial) lens of focal length f in a medium of index n. Directions follow the linear map
// tan' = tan − h/f (every conjugate images perfectly). The OPL change makes the paraxial object point Q of the
// beam (zQ = its distance along the beam, negative = real object; ±Infinity = collimated) image without
// aberration; Q is found on each ray's own line, so field and aberrated input are handled ray by ray.
const BIG = 1e12;
function idealLens(n, f, zQ, x, y, L, Mm, Nn) {
  const aN = Math.abs(Nn) || 1e-300, sgn = Nn < 0 ? -1 : 1, tx = L / aN, ty = Mm / aN;
  if (!isFinite(zQ) || Math.abs(zQ) > BIG) zQ = zQ < 0 ? -BIG : BIG;
  let iz = 1 / f + 1 / zQ; if (Math.abs(iz) < 1 / BIG) iz = iz < 0 ? -1 / BIG : 1 / BIG;
  const zI = 1 / iz;
  const qx = x + tx * zQ, qy = y + ty * zQ, px = qx * zI / zQ, py = qy * zI / zQ;
  // |X−Q| − |Q| and |X−Q'| − |Q'|, written so that far points lose no precision
  const r2 = x * x + y * y;
  const dQ = (r2 - 2 * (x * qx + y * qy)) / (Math.sqrt((x - qx) ** 2 + (y - qy) ** 2 + zQ * zQ) + Math.sqrt(qx * qx + qy * qy + zQ * zQ));
  const dI = (r2 - 2 * (x * px + y * py)) / (Math.sqrt((x - px) ** 2 + (y - py) ** 2 + zI * zI) + Math.sqrt(px * px + py * py + zI * zI));
  const dopl = n * (Math.sign(zQ) * dQ - Math.sign(zI) * dI);
  const ux = tx - x / f, uy = ty - y / f, q = 1 / Math.sqrt(1 + ux * ux + uy * uy);
  return { L: ux * q, M: uy * q, N: sgn * q, dopl };
}
// paraxial object distance (along the beam) of the marginal ray at surface i, after any flat-surface refraction
function lensObjDist(M, i, y, nu) {
  const n = Math.abs(M.n[i][M.prim]);
  return Math.abs(nu) < 1e-15 * Math.max(1, Math.abs(y)) ? -Infinity : -y * n / nu;
}
function positions(M) {
  const z = M.z; z.length = M.N;
  z[0] = M.objInf ? -Infinity : -M.s[0].t; z[1] = 0;
  for (let i = 1; i < M.N - 1; i++) z[i + 1] = z[i] + M.s[i].t;
}

/* ============================ Paraksiyal ============================ */
// (y, nu) — nu = n·u (indirgenmiş açı). i0..i1 yüzeylerinde kırılır, aralarda iletir.
function pTrace(M, w, y, nu, i0, i1, rec) {
  for (let i = i0; i <= i1; i++) {
    const s = M.s[i], nb = M.n[i - 1][w], na = M.n[i][w];
    if (rec) rec.push({ i, y, nu });
    nu = nu - y * s.c * (na - nb);
    if (s.dif) nu += y * s.dif.dP[w] * M.sgn[i];
    if (s.pf) nu -= y * Math.abs(na) / s.pf;
    if (i < i1) y = y + s.t * nu / na;
  }
  return { y, nu };
}
// paraxial ray (at surface N-2, after refraction) carried to the image plane: the image surface, or in afocal
// mode the focal plane of the virtual lens
function pOut(M, w, r) {
  const N = M.N, nI = M.n[N - 2][w], tI = M.s[N - 2].t;
  let y = r.y + tI * r.nu / nI, nu = r.nu;
  if (M.afocal) { const aN = Math.abs(M.n[N - 1][w]); nu = nu - y * aN / M.FA; y = y + M.FA * nu / aN; }
  return { y, nu };
}
function heightAt(M, w, y, nu, si) {
  if (si <= 1) return y;
  const r = pTrace(M, w, y, nu, 1, si - 1);
  return r.y + M.s[si - 1].t * r.nu / M.n[si - 1][w];
}
function pupil(M) {
  const w = M.prim, st = M.stop, n0 = Math.abs(M.n[0][w]);
  const A = heightAt(M, w, 1, 0, st), B = heightAt(M, w, 0, n0, st);
  const e = pTrace(M, w, 1, 0, 1, M.N - 2);
  M.efl = Math.abs(e.nu) < 1e-14 ? Infinity : -1 / e.nu;
  M.zEP = st === 1 ? 0 : (Math.abs(A) < 1e-14 ? 1e12 : B / A);
  const t0 = M.s[0].t;
  const k = M.objInf ? A : (A * t0 + B) / (M.zEP + t0);   // Rstop = k·Rep
  let Rep = 1;
  const a = M.ap;
  if (a.type === 'EPD') Rep = a.v / 2;
  else if (a.type === 'FNO') Rep = isFinite(M.efl) ? Math.abs(M.efl) / (2 * a.v) : 1;
  else if (a.type === 'NA') {
    const u = Math.tan(Math.asin(Math.min(0.999, a.v / n0)));
    Rep = M.objInf ? 1 : u * Math.abs(M.zEP + t0);
  } else if (a.type === 'STOP') Rep = Math.abs(k) > 1e-14 ? a.v / Math.abs(k) : 1;
  if (!(Rep > 0) || !isFinite(Rep)) { Rep = 1; M.err.push('Aperture could not be computed'); }
  M.Rep = Rep; M.Rs = Math.abs(k * Rep); M.kStop = k;
}
function marginalStart(M, w) {
  w = w == null ? M.prim : w;
  const n0 = M.n[0][w];
  if (M.objInf) return { y: M.Rep, nu: 0 };
  const t0 = M.s[0].t, u = M.Rep / (M.zEP + t0);
  return { y: u * t0, nu: n0 * u };
}
function chiefStart(M, fv, w) {
  w = w == null ? M.prim : w;
  const n0 = M.n[0][w];
  if (M.objInf) { const u = Math.tan(fv * D2R); return { y: -u * M.zEP, nu: n0 * u }; }
  const t0 = M.s[0].t, u = -fv / (M.zEP + t0);
  return { y: fv + u * t0, nu: n0 * u };
}
function maxField(M) { return Math.max(0, ...M.fields.map(f => Math.abs(f.v))); }

function paraxial(M) {
  const w = M.prim, N = M.N, nI = M.n[N - 2][w];
  const m0 = marginalStart(M), mk = pTrace(M, w, m0.y, m0.nu, 1, N - 2);
  const fmax = maxField(M);
  const c0 = chiefStart(M, fmax), ck = pTrace(M, w, c0.y, c0.nu, 1, N - 2);
  const tI = M.s[N - 2].t;
  const pid = Math.abs(mk.nu) < 1e-15 ? Infinity : -mk.y * nI / mk.nu;
  const uc = ck.nu / nI;
  const zXPrel = Math.abs(uc) < 1e-15 ? Infinity : -ck.y / uc;
  const yXP = mk.y + (mk.nu / nI) * zXPrel;
  const mO = pOut(M, w, mk), cO = pOut(M, w, ck);
  const imgH = cO.y;
  // afocal: angular magnification (tan out / tan in, paraxial) and output half-angle at the max field
  let amag = NaN, outAng = NaN;
  if (M.objInf) { const c1 = chiefStart(M, 1), k1 = pTrace(M, w, c1.y, c1.nu, 1, N - 2); amag = (k1.nu / Math.abs(nI)) / (c1.nu / Math.abs(M.n[0][w])); }
  outAng = Math.atan(Math.abs(ck.nu / nI)) / D2R;
  const naI = Math.abs(mO.nu);
  const n0 = M.n[0][w];
  const H = n0 * ((c0.nu / n0) * m0.y - (m0.nu / n0) * c0.y);
  let ttl = 0; for (let i = 1; i < N - 1; i++) ttl += M.s[i].t;
  return {
    efl: M.efl, bfl: pid, epd: 2 * M.Rep, zEP: M.zEP, ttl,
    fno: isFinite(M.efl) ? Math.abs(M.efl) / (2 * M.Rep) : Infinity,
    wfno: naI < 1e-15 ? Infinity : 1 / (2 * naI),
    na: naI,
    xpd: isFinite(zXPrel) ? 2 * Math.abs(yXP) : Math.abs(2 * mk.y),   // afocal-like output with a parallel chief ray: beam size
    xpz: isFinite(zXPrel) ? zXPrel - tI : Infinity,  // exit pupil, relative to image plane
    eyeRel: zXPrel,                                  // exit pupil, relative to the last surface
    zXPg: M.afocal ? M.z[N - 1] : M.z[N - 2] + zXPrel,
    imgH, mag: M.objInf || M.afocal ? 0 : m0.nu / mO.nu, H, fmax, stopR: M.Rs, afocal: M.afocal, amag, outAng,
    collim: Math.abs(mk.nu) < 1e-12 * Math.max(1, Math.abs(mk.y))
  };
}

/* ============================ Real ray tracing ============================ */
// Yüzeyde ışın kesişimi (yerel koordinat). t döndürür ya da NaN.
function sagD(s, rho) {   // {sag, dsag/drho}
  const c = s.c, K = (1 + s.k) * c * c;
  const q = 1 - K * rho;
  if (q < 0) return null;
  const sqv = Math.sqrt(q);
  let sag = c * rho / (1 + sqv), d = sqv > 1e-12 ? c / (2 * sqv) : 1e12;
  if (s.hasA) {
    const a = s.a; let p = rho * rho, pd = rho;   // r^4, r^2
    for (let j = 0; j < a.length; j++) { if (a[j]) { sag += a[j] * p; d += (j + 2) * a[j] * pd; } pd *= rho; p *= rho; }
  }
  return { sag, d };
}
function sagAt(s, h) { const r = sagD(s, h * h); return r ? r.sag : NaN; }
function intersect(s, x, y, z, L, Mm, Nn) {
  let t;
  const c = s.c;
  if (c === 0) { if (Math.abs(Nn) < 1e-14) return NaN; t = -z / Nn; }
  else {
    const k1 = 1 + s.k;
    const A = c * (L * L + Mm * Mm + k1 * Nn * Nn);
    const q = c * (x * L + y * Mm + k1 * z * Nn) - Nn;
    const C = c * (x * x + y * y + k1 * z * z) - 2 * z;
    const disc = q * q - A * C;
    if (disc < 0) return NaN;
    const den = -q - (q >= 0 ? 1 : -1) * Math.sqrt(disc);
    if (Math.abs(den) < 1e-300) return NaN;
    t = C / den;
  }
  if (s.hasA || s.k !== 0) {
    for (let it = 0; it < 40; it++) {
      const X = x + t * L, Y = y + t * Mm, Z = z + t * Nn, rho = X * X + Y * Y;
      const r = sagD(s, rho); if (!r) return NaN;
      const gp = Nn - 2 * r.d * (X * L + Y * Mm);
      if (Math.abs(gp) < 1e-14) return NaN;
      const dt = (Z - r.sag) / gp; t -= dt;
      if (Math.abs(dt) < 1e-12) break;
      if (it === 39) return NaN;
    }
  }
  return t;
}
// Işını p0'dan (global) yüzey 1..toSurf boyunca izler.
function trace(M, w, x, y, z, L, Mm, Nn, opl, toSurf, rec) {
  let vig = 0;
  const s = M.s, n = M.n, toF = toSurf >= M.N;
  if (toF) toSurf = M.N - 1;
  for (let i = 1; i <= toSurf; i++) {
    const S = s[i], zl = z - M.z[i];
    const t = intersect(S, x, y, zl, L, Mm, Nn);
    if (!(t === t)) return { ok: false, fail: i, why: 'miss' };
    x += t * L; y += t * Mm; const zz = zl + t * Nn; z = zz + M.z[i];
    opl += Math.abs(n[i - 1][w]) * t;
    const rho = x * x + y * y;
    if (S.sdFix && !vig && rho > S.sd * S.sd * 1.000001) vig = i;
    if (rec) rec.push(z, y, x);
    const sd = sagD(S, rho); if (!sd) return { ok: false, fail: i, why: 'miss' };
    let nx = -2 * x * sd.d, ny = -2 * y * sd.d, nz = 1;
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1); nx *= inv; ny *= inv; nz *= inv;
    let cI = L * nx + Mm * ny + Nn * nz;
    if (cI < 0) { nx = -nx; ny = -ny; nz = -nz; cI = -cI; }
    if (S.dif) {
      const d = S.dif, lam = d.lam[w], G = lam / (2 * Math.PI) * difG(d, rho);
      opl += lam / (2 * Math.PI) * difPhase(d, rho);
      let gx = G * x, gy = G * y; const gn = gx * nx + gy * ny; gx -= gn * nx; gy -= gn * ny; const gz = -gn * nz;
      const n1 = Math.abs(n[i - 1][w]), n2 = S.mirror ? n1 : Math.abs(n[i][w]);
      const Tx = n1 * (L - cI * nx) + gx, Ty = n1 * (Mm - cI * ny) + gy, Tz = n1 * (Nn - cI * nz) + gz;
      const q = n2 * n2 - (Tx * Tx + Ty * Ty + Tz * Tz); if (q < 0) return { ok: false, fail: i, why: 'tir' };
      const sq = (S.mirror ? -1 : 1) * Math.sqrt(q);
      L = (Tx + sq * nx) / n2; Mm = (Ty + sq * ny) / n2; Nn = (Tz + sq * nz) / n2;
    }
    else if (S.mirror) { L -= 2 * cI * nx; Mm -= 2 * cI * ny; Nn -= 2 * cI * nz; }
    else {
      const n1 = Math.abs(n[i - 1][w]), n2 = Math.abs(n[i][w]);
      if (n1 !== n2) {
        const mu = n1 / n2, k = 1 - mu * mu * (1 - cI * cI);
        if (k < 0) return { ok: false, fail: i, why: 'tir' };
        const g = Math.sqrt(k) - mu * cI;
        L = mu * L + g * nx; Mm = mu * Mm + g * ny; Nn = mu * Nn + g * nz;
      }
    }
    if (S.pf) { const q = idealLens(Math.abs(n[i][w]), S.pf, S.zQ, x, y, L, Mm, Nn); L = q.L; Mm = q.M; Nn = q.N; opl += q.dopl; }
  }
  if (toF && M.afocal) {   // virtual perfect lens at the image surface, then on to its focal plane
    const nI = Math.abs(n[M.N - 1][w]), q = idealLens(nI, M.FA, M.zQA, x, y, L, Mm, Nn);
    L = q.L; Mm = q.M; Nn = q.N; opl += q.dopl;
    const t = M.FA / Math.abs(Nn);
    x += t * L; y += t * Mm; z += t * Nn; opl += nI * t;
  }
  return { ok: true, x, y, z, L, M: Mm, N: Nn, opl, vig };
}

/* Ray aiming: normalized pupil (px,py) → starting ray */
function makeAimer(M, w, fv) {
  const n0 = Math.abs(M.n[0][w]), zE = M.zEP, Rep = M.Rep, Rs = M.Rs, st = M.stop;
  const inf = M.objInf;
  let dx = 0, dy = 0, dz = 1, oy = 0, oz = 0;
  if (inf) { const th = fv * D2R; dy = Math.sin(th); dz = Math.cos(th); }
  else { oy = fv; oz = M.z[0]; }
  function launch(X, Y) {
    if (inf) return [X, Y, zE, 0, dy, dz, n0 * (Y * dy + zE * dz)];
    let a = X, b = Y - oy, c = zE - oz; const l = Math.sqrt(a * a + b * b + c * c);
    if (c < 0) { a = -a; b = -b; c = -c; }
    return [0, oy, oz, a / l, b / l, c / l, 0];
  }
  function go(X, Y, to, rec) { const p = launch(X, Y); return trace(M, w, p[0], p[1], p[2], p[3], p[4], p[5], p[6], to, rec); }
  const aim = { launch, go, fv, w, real: M.aim, ok: true };
  if (!M.aim || st === 1 && inf) {
    aim.solve = (px, py) => [px * Rep, py * Rep];
    return aim;
  }
  const h = 1e-6 * Math.max(Rep, 1e-3);
  function stopXY(X, Y) { const r = go(X, Y, st); return r.ok ? [r.x, r.y] : null; }
  function newton(X, Y, tx, ty, J) {
    for (let it = 0; it < 25; it++) {
      const f = stopXY(X, Y); if (!f) return null;
      const ex = f[0] - tx, ey = f[1] - ty;
      if (J && Math.abs(ex) + Math.abs(ey) < 1e-10 * Math.max(1, Rs)) return [X, Y, J];
      const fx = stopXY(X + h, Y), fy = stopXY(X, Y + h); if (!fx || !fy) return null;
      const a = (fx[0] - f[0]) / h, b = (fy[0] - f[0]) / h, c = (fx[1] - f[1]) / h, d = (fy[1] - f[1]) / h;
      const det = a * d - b * c; if (Math.abs(det) < 1e-30) return null;
      J = [a, b, c, d];
      let sx = (d * ex - b * ey) / det, sy = (-c * ex + a * ey) / det;
      let lam = 1, done = false;
      for (let bt = 0; bt < 12; bt++) {
        const g = stopXY(X - lam * sx, Y - lam * sy);
        if (g && Math.hypot(g[0] - tx, g[1] - ty) < Math.hypot(ex, ey) * (1 - 1e-4 * lam) + 1e-14) { X -= lam * sx; Y -= lam * sy; done = true; break; }
        lam *= 0.5;
      }
      if (!done) { X -= sx; Y -= sy; }
    }
    return null;
  }
  // baş ışın
  const c0 = newton(0, 0, 0, 0, null);
  if (!c0 || !c0[2]) { aim.ok = false; aim.solve = (px, py) => [px * Rep, py * Rep]; return aim; }
  const X0 = c0[0], Y0 = c0[1], J = c0[2], det = J[0] * J[3] - J[1] * J[2];
  aim.solve = (px, py) => {
    if (px === 0 && py === 0) return [X0, Y0];
    const tx = px * Rs, ty = py * Rs;
    const gx = X0 + (J[3] * tx - J[1] * ty) / det, gy = Y0 + (-J[2] * tx + J[0] * ty) / det;
    const r = newton(gx, gy, tx, ty, J);
    return r ? [r[0], r[1]] : null;
  };
  return aim;
}

const AIMFAIL = { ok: false, fail: 0, why: 'aim' };
function rayTo(M, aim, px, py, to, rec) {
  const XY = aim.solve(px, py);
  if (!XY) return AIMFAIL;
  return aim.go(XY[0], XY[1], to == null ? M.imgS : to, rec);
}

/* ============================ Sampling ============================ */
function hexPupil(rings) {
  const p = [[0, 0]];
  for (let r = 1; r <= rings; r++) { const n = 6 * r, rr = r / rings; for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n; p.push([rr * Math.sin(a), rr * Math.cos(a)]); } }
  return p;
}
const GQ = (() => { // Gaussian quadrature: 3 rings × 6 arms
  const rr = [0.3357106870197288, 0.7071067811865476, 0.9419651451198934], wr = [0.2777777777777778, 0.4444444444444444, 0.2777777777777778];
  const p = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) { const a = Math.PI / 6 + j * Math.PI / 3; p.push([rr[i] * Math.cos(a), rr[i] * Math.sin(a), wr[i] / 6]); }
  return p;
})();

/* ============================ Semi-diameter (auto) ============================ */
function autoSD(M) {
  const N = M.N, sd = new Array(N).fill(0);
  const pts = [[0, 1], [0, -1], [1, 0], [0, 0], [0.7071, 0.7071]];
  const ws = M.W > 2 ? [0, M.prim, M.W - 1] : [...Array(M.W).keys()];
  M.fields.forEach(f => ws.forEach(w => {
    const aim = makeAimer(M, w, f.v);
    pts.forEach(p => {
      const rec = [];
      const r = rayTo(M, aim, p[0], p[1], N - 1, rec);
      for (let i = 1, j = 0; j < rec.length; i++, j += 3) { const h = Math.hypot(rec[j + 1], rec[j + 2]); if (h > sd[i]) sd[i] = h; }
    });
  }));
  for (let i = 1; i < N; i++) { if (M.s[i].sdFix) sd[i] = M.s[i].sd; else if (i === M.stop) sd[i] = Math.max(sd[i], M.Rs); }
  return sd;
}

/* ============================ Analizler ============================ */
function spot(M, fi, rings) {
  rings = rings || 6;
  const f = M.fields[fi], pts = hexPupil(rings), N = M.N;
  const aimP = makeAimer(M, M.prim, f.v), ch = rayTo(M, aimP, 0, 0);
  const refx = ch.ok ? ch.x : 0, refy = ch.ok ? ch.y : 0;
  const out = { waves: [], chief: ch.ok ? [ch.x, ch.y] : null, n: 0, vig: 0, aimOk: aimP.ok };
  let sx = 0, sy = 0, sw = 0;
  for (let w = 0; w < M.W; w++) {
    const aim = w === M.prim ? aimP : makeAimer(M, w, f.v), arr = [];
    for (const p of pts) {
      const r = rayTo(M, aim, p[0], p[1]);
      out.n++;
      if (!r.ok || r.vig) { out.vig++; continue; }
      arr.push([r.x - refx, r.y - refy]);
      sx += M.ww[w] * (r.x - refx); sy += M.ww[w] * (r.y - refy); sw += M.ww[w];
    }
    out.waves.push(arr);
  }
  const cx = sw ? sx / sw : 0, cy = sw ? sy / sw : 0;
  let s2 = 0, geo = 0;
  out.waves.forEach((arr, w) => arr.forEach(p => { const d2 = (p[0] - cx) ** 2 + (p[1] - cy) ** 2; s2 += M.ww[w] * d2; if (d2 > geo) geo = d2; }));
  out.cx = cx; out.cy = cy; out.rms = sw ? Math.sqrt(s2 / sw) : NaN; out.geo = Math.sqrt(geo);
  return out;
}

function rayFan(M, fi, n) {
  n = n || 41;
  const f = M.fields[fi];
  const aimP = makeAimer(M, M.prim, f.v), ch = rayTo(M, aimP, 0, 0);
  const res = { p: [], T: [], S: [] };
  for (let k = 0; k < n; k++) res.p.push(-1 + 2 * k / (n - 1));
  if (!ch.ok) return res;
  for (let w = 0; w < M.W; w++) {
    const aim = w === M.prim ? aimP : makeAimer(M, w, f.v), T = [], S = [];
    for (const p of res.p) {
      const a = rayTo(M, aim, 0, p); T.push(a.ok && !a.vig ? a.y - ch.y : null);
      const b = rayTo(M, aim, p, 0); S.push(b.ok && !b.vig ? b.x - ch.x : null);
    }
    res.T.push(T); res.S.push(S);
  }
  return res;
}

function fieldCurves(M, npts) {
  npts = npts || 21;
  const fmax = maxField(M), N = M.N, d = 0.02;
  const res = { f: [], T: [], S: [], dist: [], lat: [] };
  // paraksiyal referans (birim alan başına görüntü yüksekliği)
  const w0 = M.prim, nI = M.n[N - 2][w0], tI = M.s[N - 2].t;
  let hp;
  if (M.objInf) { const n0 = M.n[0][w0]; const r = pTrace(M, w0, -M.zEP, n0, 1, N - 2); hp = pOut(M, w0, r).y; }
  else { const t0 = M.s[0].t, u = -1 / (M.zEP + t0), n0 = M.n[0][w0]; const r = pTrace(M, w0, 1 + u * t0, n0 * u, 1, N - 2); hp = pOut(M, w0, r).y; }
  for (let w = 0; w < M.W; w++) { res.T.push([]); res.S.push([]); }
  const wl = M.waves.indexOf(Math.min(...M.waves)), wh = M.waves.indexOf(Math.max(...M.waves));
  for (let k = 0; k < npts; k++) {
    const fv = fmax * k / (npts - 1); res.f.push(fv);
    let yc = {};
    for (let w = 0; w < M.W; w++) {
      const aim = makeAimer(M, w, fv);
      const c = rayTo(M, aim, 0, 0), t1 = rayTo(M, aim, 0, d), t2 = rayTo(M, aim, 0, -d), s1 = rayTo(M, aim, d, 0);
      if (!c.ok || !t1.ok || !t2.ok || !s1.ok) { res.T[w].push(null); res.S[w].push(null); continue; }
      yc[w] = c.y;
      const sg = c.N >= 0 ? 1 : -1;
      const a1 = t1.M / t1.N, a2 = t2.M / t2.N;
      const zT = Math.abs(a1 - a2) < 1e-15 ? NaN : (t2.y - t1.y + t1.z * a1 - t2.z * a2) / (a1 - a2);
      const zS = Math.abs(s1.L) < 1e-15 ? NaN : s1.z - s1.x * s1.N / s1.L;
      res.T[w].push(sg * (zT - c.z)); res.S[w].push(sg * (zS - c.z));
    }
    const yref = hp * (M.objInf ? Math.tan(fv * D2R) : fv);
    res.dist.push(k === 0 || yc[w0] == null || Math.abs(yref) < 1e-12 ? 0 : 100 * (yc[w0] - yref) / yref);
    res.lat.push(yc[wl] != null && yc[wh] != null ? (yc[wl] - yc[wh]) : null);
  }
  return res;
}

// OPD referansı (baş ışını görüntü noktası merkezli küre, çıkış göz bebeğinden geçer)
function opdRef(M, aim, zXPg) {
  const c = rayTo(M, aim, 0, 0); if (!c.ok) return null;
  const nI = Math.abs(M.n[M.N - 1][aim.w]);
  let E = null, R = Infinity;
  if (isFinite(zXPg) && Math.abs(c.N) > 1e-9) {
    const s = (zXPg - c.z) / c.N; E = [c.x + s * c.L, c.y + s * c.M, zXPg]; R = Math.abs(s);
  }
  const ref = { I: [c.x, c.y, c.z], E, R, d: [c.L, c.M, c.N], nI, lam: M.waves[aim.w] * 1e-3 };
  ref.opl0 = 0; ref.opl0 = opdOPL(ref, c);
  return ref;
}
function opdOPL(ref, r) {
  const I = ref.I;
  if (ref.R > 1e6 || !ref.E) {   // plane reference
    const d = ref.d, t = ((I[0] - r.x) * d[0] + (I[1] - r.y) * d[1] + (I[2] - r.z) * d[2]) / (r.L * d[0] + r.M * d[1] + r.N * d[2]);
    return r.opl + ref.nI * t;
  }
  const px = r.x - I[0], py = r.y - I[1], pz = r.z - I[2];
  const b = px * r.L + py * r.M + pz * r.N, cc = px * px + py * py + pz * pz - ref.R * ref.R;
  const disc = b * b - cc; if (disc < 0) return NaN;
  const sq = Math.sqrt(disc), t1 = -b - sq, t2 = -b + sq;
  const E = ref.E;
  const d1 = (r.x + t1 * r.L - E[0]) ** 2 + (r.y + t1 * r.M - E[1]) ** 2 + (r.z + t1 * r.N - E[2]) ** 2;
  const d2 = (r.x + t2 * r.L - E[0]) ** 2 + (r.y + t2 * r.M - E[1]) ** 2 + (r.z + t2 * r.N - E[2]) ** 2;
  return r.opl + ref.nI * (d1 < d2 ? t1 : t2);
}
function opdWaves(ref, r) { return (ref.opl0 - opdOPL(ref, r)) / ref.lam; }

function opdFan(M, fi, n, px0) {
  n = n || 41;
  const P = paraxial(M), f = M.fields[fi];
  const res = { p: [], T: [], S: [] };
  for (let k = 0; k < n; k++) res.p.push(-1 + 2 * k / (n - 1));
  for (let w = 0; w < M.W; w++) {
    const aim = makeAimer(M, w, f.v), ref = opdRef(M, aim, P.zXPg), T = [], S = [];
    for (const p of res.p) {
      if (!ref) { T.push(null); S.push(null); continue; }
      const a = rayTo(M, aim, 0, p); T.push(a.ok && !a.vig ? opdWaves(ref, a) : null);
      const b = rayTo(M, aim, p, 0); S.push(b.ok && !b.vig ? opdWaves(ref, b) : null);
    }
    res.T.push(T); res.S.push(S);
  }
  return res;
}

function wavefrontStats(M, fi, n) {
  n = n || 16;
  const P = paraxial(M), f = M.fields[fi], aim = makeAimer(M, M.prim, f.v), ref = opdRef(M, aim, P.zXPg);
  if (!ref) return null;
  const v = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const px = 2 * (i + 0.5) / n - 1, py = 2 * (j + 0.5) / n - 1; if (px * px + py * py > 1) continue;
    const r = rayTo(M, aim, px, py); if (r.ok && !r.vig) v.push(opdWaves(ref, r));
  }
  if (!v.length) return null;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  const rms = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
  return { rms, pv: Math.max(...v) - Math.min(...v), strehl: Math.exp(-((2 * Math.PI * rms) ** 2)) };
}

/* ---- FFT ---- */
function fft1(re, im, n, inv) {
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function fft2(re, im, n, inv) {
  const rr = new Float64Array(n), ri = new Float64Array(n);
  for (let y = 0; y < n; y++) { const o = y * n; for (let x = 0; x < n; x++) { rr[x] = re[o + x]; ri[x] = im[o + x]; } fft1(rr, ri, n, inv); for (let x = 0; x < n; x++) { re[o + x] = rr[x]; im[o + x] = ri[x]; } }
  for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) { rr[y] = re[y * n + x]; ri[y] = im[y * n + x]; } fft1(rr, ri, n, inv); for (let y = 0; y < n; y++) { re[y * n + x] = rr[y]; im[y * n + x] = ri[y]; } }
}

function mtf(M, fi, opt) {
  opt = opt || {};
  const G = opt.grid || 32, F = 2 * G, P = paraxial(M), f = M.fields[fi];
  const per = [];
  let fcMax = 0, dWmax = 0;
  for (let w = 0; w < M.W; w++) {
    const aim = makeAimer(M, w, f.v), ref = opdRef(M, aim, P.zXPg);
    if (!ref) { per.push(null); continue; }
    const lam = ref.lam, nI = ref.nI;
    const up = rayTo(M, aim, 0, 1), dn = rayTo(M, aim, 0, -1), sg = rayTo(M, aim, 1, 0);
    let NAt = P.na, NAs = P.na;
    if (up.ok && dn.ok) NAt = nI * Math.abs(up.M - dn.M) / 2;
    if (sg.ok) NAs = nI * Math.abs(sg.L);
    const re = new Float64Array(F * F), im = new Float64Array(F * F);
    let cnt = 0;
    const Wg = new Float64Array(G * G).fill(NaN);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const px = 2 * (i + 0.5) / G - 1, py = 2 * (j + 0.5) / G - 1; if (px * px + py * py > 1) continue;
      const r = rayTo(M, aim, px, py); if (!r.ok || r.vig) continue;
      const W = opdWaves(ref, r); if (!(W === W)) continue;
      Wg[j * G + i] = W;
      re[j * F + i] = Math.cos(2 * Math.PI * W); im[j * F + i] = Math.sin(2 * Math.PI * W); cnt++;
    }
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const a = Wg[j * G + i]; if (!(a === a)) continue;
      if (i + 1 < G) { const b = Wg[j * G + i + 1]; if (b === b) dWmax = Math.max(dWmax, Math.abs(b - a)); }
      if (j + 1 < G) { const b = Wg[(j + 1) * G + i]; if (b === b) dWmax = Math.max(dWmax, Math.abs(b - a)); }
    }
    if (!cnt) { per.push(null); continue; }
    fft2(re, im, F, false);
    for (let k = 0; k < F * F; k++) { re[k] = re[k] * re[k] + im[k] * im[k]; im[k] = 0; }
    fft2(re, im, F, true);
    const o0 = Math.hypot(re[0], im[0]);
    const T = [], S = [];
    for (let k = 0; k <= G; k++) { T.push(Math.hypot(re[k * F], im[k * F]) / o0); S.push(Math.hypot(re[k], im[k]) / o0); }
    const ct = 2 * NAt / lam, cs = 2 * NAs / lam;
    fcMax = Math.max(fcMax, ct, cs);
    per.push({ T, S, ct, cs, w: M.ww[w], lam, na: P.na * 1 });
  }
  const fmaxNu = opt.maxF > 0 ? opt.maxF : fcMax;
  const nPts = opt.maxF > 0 ? 60 : 160, nu = [], T = [], S = [], DL = [];
  const interp = (arr, x) => { // x: 0..1 cutoff kesri, arr indeksi G'ye kadar
    const u = x * G; if (u >= G) return 0; const i = Math.floor(u), fr = u - i; return arr[i] * (1 - fr) + arr[i + 1] * fr;
  };
  for (let k = 0; k <= nPts; k++) {
    const v = fmaxNu * k / nPts; nu.push(v);
    let st = 0, ss = 0, sd = 0, sw = 0;
    per.forEach(p => {
      if (!p) return;
      st += p.w * interp(p.T, v / p.ct); ss += p.w * interp(p.S, v / p.cs);
      const fc = 2 * P.na / p.lam, x = v / fc;
      sd += p.w * (x >= 1 ? 0 : (2 / Math.PI) * (Math.acos(x) - x * Math.sqrt(1 - x * x)));
      sw += p.w;
    });
    T.push(sw ? st / sw : 0); S.push(sw ? ss / sw : 0); DL.push(sw ? sd / sw : 0);
  }
  return { nu, T, S, DL, cutoff: fcMax, dWmax };
}

/* ---- Seidel ---- */
// Diffractive surfaces use the Sweatt model: a thin lens of very high index with
// index − 1 proportional to wavelength, sitting on the substrate surface.
function seidel(M) {
  const w = M.prim, N = M.N;
  const m0 = marginalStart(M), c0 = chiefStart(M, maxField(M));
  const wl = M.waves.indexOf(Math.min(...M.waves)), wh = M.waves.indexOf(Math.max(...M.waves));
  const n0 = M.n[0][w];
  const H = n0 * ((c0.nu / n0) * m0.y - (m0.nu / n0) * c0.y);
  let y = m0.y, nu = m0.nu, yb = c0.y, nub = c0.nu;
  // one refracting surface: indices n1→n2 (primary, signed), dispersions d1, d2 (λl − λh, signed), b4·Δn
  function surf(c, n1, n2, d1, d2, b4dn) {
    const u = nu / n1, ub = nub / n1;
    const A = n1 * (u + y * c), Ab = n1 * (ub + yb * c);
    const nu2 = nu - y * c * (n2 - n1), nub2 = nub - yb * c * (n2 - n1);
    const u2 = nu2 / n2;
    const dUN = u2 / n2 - u / n1, dIN = 1 / n2 - 1 / n1;
    const r = { SI: -A * A * y * dUN, SII: -A * Ab * y * dUN, SIII: -Ab * Ab * y * dUN, SIV: -H * H * c * dIN };
    r.SV = Math.abs(A) > 1e-14 ? (Ab / A) * (r.SIII + r.SIV) : 0;
    if (b4dn) { const e = 8 * b4dn; r.SI += e * y ** 4; r.SII += e * y ** 3 * yb; r.SIII += e * y * y * yb * yb; r.SV += e * y * yb ** 3; }
    const dd = d2 / n2 - d1 / n1;
    r.CI = A * y * dd; r.CII = Ab * y * dd;
    nu = nu2; nub = nub2;
    return r;
  }
  const K7 = ['SI', 'SII', 'SIII', 'SIV', 'SV', 'CI', 'CII'];
  const add = (row, r) => K7.forEach(k => row[k] = (row[k] || 0) + r[k]);
  const rows = [];
  for (let i = 1; i <= N - 2; i++) {
    const s = M.s[i], n1 = M.n[i - 1][w], n2 = M.n[i][w], c = s.c;
    const d1 = M.sgn[i - 1] * (Math.abs(M.n[i - 1][wl]) - Math.abs(M.n[i - 1][wh])), d2 = M.sgn[i] * (Math.abs(M.n[i][wl]) - Math.abs(M.n[i][wh]));
    const row = { i };
    add(row, surf(c, n1, n2, d1, d2, (s.k * c * c * c / 8 + (s.a[0] || 0)) * (n2 - n1)));
    if (s.dif && !s.mirror) {
      const d = s.dif, K = -d.dP[w] * M.sgn[i], NS = 1e4 * Math.sign(n2), ns = n2 + NS;
      const lr = M.waves[wl] / M.waves[w], hr = M.waves[wh] / M.waves[w];
      const dS = d2 + NS * (lr - hr);                       // dispersion of the Sweatt medium
      const half = K / (2 * NS);
      const b4dn = -(d.lam[w] / (2 * Math.PI)) * d.m * (d.p[1] || 0) / (d.R2 * d.R2) * M.sgn[i];
      add(row, surf(c + half, n2, ns, d2, dS, b4dn));
      add(row, surf(c - half, ns, n2, dS, d2, 0));
      row.dif = true;
    }
    if (s.pf) { const k = Math.abs(n2) / s.pf; nu -= y * k; nub -= yb * k; row.pf = true; }   // ideal lens: no aberration
    rows.push(row);
    y = y + s.t * nu / n2; yb = yb + s.t * nub / n2;
  }
  const sum = {}; K7.forEach(k => sum[k] = rows.reduce((a, r) => a + r[k], 0));
  return { rows, sum, H };
}

/* Rays for the layout drawing */
function layoutRays(M, nrays) {
  nrays = nrays || 7;
  const out = [];
  M.fields.forEach((f, fi) => {
    const aim = makeAimer(M, M.prim, f.v);
    for (let k = 0; k < nrays; k++) {
      const py = nrays === 1 ? 0 : -1 + 2 * k / (nrays - 1);
      const XY = aim.solve(0, py); if (!XY) { out.push({ fi, py, ok: false, pts: [], vig: -1 }); continue; }
      const p = aim.launch(XY[0], XY[1]), rec = [];
      const r = trace(M, M.prim, p[0], p[1], p[2], p[3], p[4], p[5], p[6], M.N - 1, rec);
      out.push({ fi, py, start: p, pts: rec, ok: r.ok, vig: r.ok ? r.vig : r.fail });
    }
  });
  return out;
}

/* Edge thicknesses */
function edgeThick(M, sd, i) {
  const h = Math.max(sd[i] || 0, sd[i + 1] || 0);
  const a = sagAt(M.s[i], h), b = sagAt(M.s[i + 1], h);
  return M.s[i].t + b - a;
}

/* ============================ Optimizasyon (DLS) ============================ */
function collectVars(sys) {
  const v = [], mcS = sys.mc && sys.mc.cfgs && sys.mc.cfgs.length ? sys.mc.surfs || [] : [];
  sys.surfaces.forEach((s, i) => {
    if (i === 0) return;
    if (s.vr) v.push({ k: 'c', i });
    if (s.vt && s.ts !== 'f' && !mcS.includes(i) && i < sys.surfaces.length - 1) v.push({ k: 't', i });
    if (s.vk) v.push({ k: 'k', i });
    if (s.va) s.va.forEach((on, j) => { if (on) v.push({ k: 'a', i, j }); });
    if (s.dif && s.vd) s.vd.forEach((on, j) => { if (on) v.push({ k: 'd', i, j }); });
  });
  if (mcS.length) sys.mc.cfgs.forEach((c, ci) => (c.vt || []).forEach((on, j) => { if (on && j < mcS.length) v.push({ k: 'm', ci, j }); }));
  return v;
}
function getVar(sys, v) {
  const s = sys.surfaces[v.i];
  if (v.k === 'c') return s.r ? 1 / s.r : 0;
  if (v.k === 't') return +s.t;
  if (v.k === 'k') return +s.k || 0;
  if (v.k === 'a') return (s.a && s.a[v.j]) || 0;
  if (v.k === 'd') return (s.dif && s.dif.p && s.dif.p[v.j]) || 0;
  if (v.k === 'm') { const c = sys.mc.cfgs[v.ci]; return +c.t[v.j]; }
}
function setVar(sys, v, x) {
  const s = sys.surfaces[v.i];
  if (v.k === 'c') s.r = Math.abs(x) < 1e-12 ? 0 : 1 / x;
  else if (v.k === 't') s.t = x;
  else if (v.k === 'k') s.k = x;
  else if (v.k === 'a') { s.a = s.a || []; while (s.a.length <= v.j) s.a.push(0); s.a[v.j] = x; }
  else if (v.k === 'm') sys.mc.cfgs[v.ci].t[v.j] = x;
  else if (v.k === 'd') { const p = s.dif.p; while (p.length <= v.j) p.push(0); p[v.j] = x; }
}
function varStep(sys, v) {
  if (v.k === 'c') return 1e-7;
  if (v.k === 't' || v.k === 'm') return 1e-5;
  if (v.k === 'k') return 1e-5;
  if (v.k === 'd') return 1e-3;
  const s = sys.surfaces[v.i], R = Math.max(+s.sd || 0, 10);
  return 1e-7 / Math.pow(R, 2 * v.j + 4) * 10;
}

/* Merit operands. Keys of the first seven are kept from the old constraint list (saved designs use them).
   p: parameters (s, s2 surface; fi field 1-based, 0 = all; wl wave 1-based, 0 = all; py pupil y)
   m: '=' target, '<' at most, '>' at least, 'a<' |value| at most.  rs: scale from shown unit to residual unit */
const OPS = {
  EFL:  { zx: 'EFFL', ad: 'Effective focal length', m: '=', unit: 'mm', g: 'First order' },
  WFNO: { zx: 'WFNO', ad: 'Working F/#', m: '=', unit: '', g: 'First order' },
  ISFN: { zx: 'ISFN', ad: 'Paraxial image-space F/#', m: '=', unit: '', g: 'First order' },
  MAG:  { zx: 'PMAG', ad: 'Paraxial magnification', m: '=', unit: '', g: 'First order' },
  IMH:  { zx: 'PIMH', ad: 'Paraxial image height (max field)', m: '=', unit: 'mm', g: 'First order' },
  AMAG: { zx: 'AMAG', ad: 'Angular magnification (paraxial)', m: '=', unit: '', g: 'First order' },
  EXPD: { zx: 'EXPD', ad: 'Exit pupil diameter', m: '=', unit: 'mm', g: 'First order' },
  EXPP: { zx: 'EXPP', ad: 'Exit pupil position (from image surface)', m: '=', unit: 'mm', g: 'First order' },
  ERLF: { zx: 'ERLF', ad: 'Eye relief (exit pupil from last surface) ≥', m: '>', unit: 'mm', g: 'First order' },
  POWR: { zx: 'POWR', ad: 'Surface power', m: '=', unit: '1/mm', p: ['s'], g: 'First order' },
  TTL:  { zx: 'TOTR', ad: 'Total track (S1 → image) ≤', m: '<', unit: 'mm', g: 'Lengths' },
  BFL:  { zx: 'BACK', ad: 'Back distance (last thickness) ≥', m: '>', unit: 'mm', g: 'Lengths' },
  PBFL: { zx: 'PIMD', ad: 'Paraxial back focal distance', m: '=', unit: 'mm', g: 'Lengths' },
  TTHI: { zx: 'TTHI', ad: 'Sum of thicknesses s1…s2', m: '=', unit: 'mm', p: ['s', 's2'], g: 'Lengths' },
  CTGT: { zx: 'CTGT', ad: 'Center thickness ≥', m: '>', unit: 'mm', p: ['s'], g: 'Lengths' },
  CTLT: { zx: 'CTLT', ad: 'Center thickness ≤', m: '<', unit: 'mm', p: ['s'], g: 'Lengths' },
  CTVA: { zx: 'CTVA', ad: 'Center thickness =', m: '=', unit: 'mm', p: ['s'], g: 'Lengths' },
  ETGT: { zx: 'ETGT', ad: 'Edge thickness ≥', m: '>', unit: 'mm', p: ['s'], g: 'Lengths' },
  ETLT: { zx: 'ETLT', ad: 'Edge thickness ≤', m: '<', unit: 'mm', p: ['s'], g: 'Lengths' },
  RSCE: { zx: 'RSCE', ad: 'RMS spot radius (centroid)', m: '=', unit: 'µm', rs: 1e-3, p: ['fi', 'wl'], g: 'Image quality' },
  RWCE: { zx: 'RWCE', ad: 'RMS wavefront error (primary λ)', m: '=', unit: 'waves', rs: 0.1, p: ['fi'], g: 'Image quality' },
  DIST: { zx: 'DIMX', ad: '|Distortion| at max field ≤', m: 'a<', unit: '%', g: 'Image quality' },
  REAY: { zx: 'REAY', ad: 'Real ray y at surface', m: '=', unit: 'mm', p: ['s', 'fi', 'py'], g: 'Rays' },
  RAID: { zx: 'RAID', ad: 'Real ray angle after surface', m: '=', unit: '°', rs: 1e-2, p: ['s', 'fi', 'py'], g: 'Rays' },
  SPHA: { zx: 'SPHA', ad: 'Seidel spherical SI', m: '=', unit: 'mm', p: ['s'], g: 'Seidel (s = 0: sum)' },
  COMA: { zx: 'COMA', ad: 'Seidel coma SII', m: '=', unit: 'mm', p: ['s'], g: 'Seidel (s = 0: sum)' },
  ASTI: { zx: 'ASTI', ad: 'Seidel astigmatism SIII', m: '=', unit: 'mm', p: ['s'], g: 'Seidel (s = 0: sum)' },
  FCUR: { zx: 'FCUR', ad: 'Petzval SIV', m: '=', unit: 'mm', p: ['s'], g: 'Seidel (s = 0: sum)' },
  SDIS: { zx: 'DIST', ad: 'Seidel distortion SV', m: '=', unit: 'mm', p: ['s'], g: 'Seidel (s = 0: sum)' },
  AXCL: { zx: 'AXCL', ad: 'Axial colour CI', m: '=', unit: 'mm', p: ['s'], g: 'Seidel (s = 0: sum)' },
  LACL: { zx: 'LACL', ad: 'Lateral colour CII', m: '=', unit: 'mm', p: ['s'], g: 'Seidel (s = 0: sum)' }
};
const CON_TYPES = OPS;   // old name
const SEI_KEY = { SPHA: 'SI', COMA: 'SII', ASTI: 'SIII', FCUR: 'SIV', SDIS: 'SV', AXCL: 'CI', LACL: 'CII' };

// value of one operand in configuration model M; ctx caches what several operands share
function opValue(M, ctx, c) {
  const N = M.N, cl = (v, lo, hi, d) => { v = v == null || v === '' ? d : Math.round(+v); return Math.max(lo, Math.min(hi, isFinite(v) ? v : d)); };
  const P = ctx.P || (ctx.P = paraxial(M));
  const surf = (d) => cl(c.s, 0, N - 1, d);
  const fld = () => cl(c.fi, 1, M.fields.length, 1) - 1;
  switch (c.t) {
    case 'EFL': return P.efl;
    case 'WFNO': return P.wfno;
    case 'ISFN': return P.fno;
    case 'MAG': return P.mag;
    case 'IMH': return P.imgH;
    case 'AMAG': return P.amag;
    case 'EXPD': return P.xpd;
    case 'EXPP': return P.xpz;
    case 'ERLF': return P.eyeRel;
    case 'POWR': { const i = surf(1); if (i < 1 || i > N - 2) return NaN; const w = M.prim; return M.s[i].c * (M.n[i][w] - M.n[i - 1][w]); }
    case 'TTL': return P.ttl;
    case 'BFL': return M.s[N - 2].t;
    case 'PBFL': return P.bfl;
    case 'TTHI': { const a = surf(1), b = cl(c.s2, 0, N - 2, N - 2); let t = 0; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i > 0) t += M.s[i].t; return t; }
    case 'CTGT': case 'CTLT': case 'CTVA': { const i = surf(1); return i > 0 && i < N - 1 ? M.s[i].t : NaN; }
    case 'ETGT': case 'ETLT': { const i = surf(1); if (i < 1 || i > N - 2) return NaN; const sd = ctx.sd || (ctx.sd = autoSD(M)); return edgeThick(M, sd, i); }
    case 'DIST': { const fc = ctx.fc || (ctx.fc = fieldCurves(M, 2)); return fc.dist[1]; }
    case 'RSCE': {
      const fAll = !(+c.fi >= 1), wAll = !(+c.wl >= 1);
      const f0 = fAll ? 0 : fld(), f1 = fAll ? M.fields.length - 1 : f0;
      const w0 = wAll ? 0 : cl(c.wl, 1, M.W, 1) - 1, w1 = wAll ? M.W - 1 : w0;
      let ss = 0, sw = 0;
      for (let fi = f0; fi <= f1; fi++) {
        const f = M.fields[fi], fw = fAll ? (f.w > 0 ? f.w : 0) : 1; if (!fw) continue;
        const pts = []; let sx = 0, sy = 0, s0 = 0;
        for (let w = w0; w <= w1; w++) {
          const ww = wAll ? M.ww[w] : 1; if (!(ww > 0)) continue;
          const aim = makeAimer(M, w, f.v);
          for (const g of GQ) { const r = rayTo(M, aim, g[0], g[1]); if (!r.ok) return NaN; const k = ww * g[2]; pts.push([r.x, r.y, k]); sx += k * r.x; sy += k * r.y; s0 += k; }
        }
        if (!s0) continue;
        const cx = sx / s0, cy = sy / s0;
        for (const p of pts) ss += fw * p[2] * ((p[0] - cx) ** 2 + (p[1] - cy) ** 2);
        sw += fw * s0;
      }
      return sw ? 1e3 * Math.sqrt(ss / sw) : NaN;
    }
    case 'RWCE': { const st = wavefrontStats(M, fld(), 12); return st ? st.rms : NaN; }
    case 'REAY': case 'RAID': {
      const i = surf(N - 1), f = M.fields[fld()], aim = makeAimer(M, M.prim, f.v);
      const r = rayTo(M, aim, 0, Math.max(-1, Math.min(1, +c.py || 0)), Math.max(1, i));
      if (!r.ok) return NaN;
      return c.t === 'REAY' ? r.y : Math.atan2(r.M, Math.abs(r.N)) / D2R;
    }
  }
  if (SEI_KEY[c.t]) {
    const S = ctx.sei || (ctx.sei = seidel(M)), i = surf(0);
    if (!i) return S.sum[SEI_KEY[c.t]];
    const row = S.rows.find(r => r.i === i); return row ? row[SEI_KEY[c.t]] : NaN;
  }
  return NaN;
}
function opResidual(c, v) {
  const d = OPS[c.t]; if (!d) return 0;
  const tg = +c.v || 0, rs = d.rs || 1;
  if (!isFinite(v)) return 1e3;
  let e;
  switch (d.m) {
    case '<': e = Math.max(0, v - tg); break;
    case '>': e = Math.max(0, tg - v); break;
    case 'a<': e = Math.max(0, Math.abs(v) - tg); break;
    default: e = v - tg;
  }
  return e * rs;
}
const opOn = (c, ci) => !c.off && OPS[c.t] && (c.cfg == null || c.cfg === '' || c.cfg === 'all' || +c.cfg === ci);

function meritResiduals(sys, opts, sdCache, wantDetail) {
  const res = [];
  let spotW = 0, spotSS = 0, failed = 0;
  const nc = cfgCount(sys);
  const B = opts.bounds || {};
  const FAIL = opts.failPen || 1;
  const SP = opts.spot || {}, spotOn = SP.on !== false, spotK = Math.sqrt(SP.w == null ? 1 : Math.max(0, +SP.w));
  const cons = opts.cons || [];
  const det = wantDetail ? { spot: 0, bounds: 0, ops: cons.map(() => 0), vals: cons.map(() => null) } : null;
  const push = (v, where, k) => { res.push(v); if (det) { if (where === 'o') det.ops[k] += v * v; else det[where] += v * v; } };
  for (let ci = 0; ci < nc; ci++) {
    const M = build(sys, ci);
    if (M.err.length) { push(1e3, 'spot'); failed++; continue; }
    if (spotOn || wantDetail) M.fields.forEach((f, fi) => {
      if (!(f.w > 0)) return;
      const pts = []; let sx = 0, sy = 0, sw = 0;
      for (let w = 0; w < M.W; w++) {
        if (!(M.ww[w] > 0)) continue;
        const aim = makeAimer(M, w, f.v);
        for (const g of GQ) {
          const r = rayTo(M, aim, g[0], g[1]);
          const wt = f.w * M.ww[w] * g[2];
          if (!r.ok) { pts.push(null); failed++; continue; }
          pts.push([r.x, r.y, wt]); sx += wt * r.x; sy += wt * r.y; sw += wt;
        }
      }
      const cx = sw ? sx / sw : 0, cy = sw ? sy / sw : 0;
      pts.forEach(p => {
        if (!p) { if (spotOn) { push(FAIL * spotK, 'spot'); push(FAIL * spotK, 'spot'); } spotW += 1; return; }
        const k = Math.sqrt(p[2]) * spotK;
        if (spotOn) { push(k * (p[0] - cx), 'spot'); push(k * (p[1] - cy), 'spot'); }
        spotW += p[2]; spotSS += p[2] * ((p[0] - cx) ** 2 + (p[1] - cy) ** 2);
      });
    });
    // operands
    const ctx = { sd: sdCache && sdCache[ci] ? sdCache[ci] : null };
    cons.forEach((c, k) => {
      if (!opOn(c, ci)) return;
      let v; try { v = opValue(M, ctx, c); } catch (e) { v = NaN; }
      if (det && det.vals[k] == null) det.vals[k] = v;
      const wt = c.w == null ? 1 : Math.max(0, +c.w);
      push(wt * opResidual(c, v), 'o', k);
    });
    if (B.on !== false) {
      const sd = ctx.sd || (ctx.sd = autoSD(M));
      const bw = B.w == null ? 10 : B.w;
      for (let i = 1; i < M.N - 1; i++) {
        if (M.s[i].mirror || M.s[i + 1].mirror) continue;
        const glass = !M.s[i].mat.air;
        const ct = M.s[i].t;
        const ctMin = glass ? (B.gct ?? 1) : (B.act ?? 0);
        const etMin = glass ? (B.get ?? 0.5) : (B.aet ?? 0);
        push(bw * Math.max(0, ctMin - ct), 'bounds');
        if (i < M.N - 2 || glass) {
          const et = edgeThick(M, sd, i);
          push(et === et ? bw * Math.max(0, etMin - et) : bw * 10, 'bounds');
        }
      }
    }
  }
  if (!res.length) res.push(0);
  if (wantDetail) return { res, rms: spotW ? Math.sqrt(spotSS / spotW) : NaN, failed, det };
  return res;
}
function ss(r) { let s = 0; for (const v of r) s += v * v; return s; }

function solveLin(A, b) {
  const n = b.length;
  for (let k = 0; k < n; k++) {
    let p = k; for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    if (Math.abs(A[p][k]) < 1e-300) return null;
    [A[k], A[p]] = [A[p], A[k]]; [b[k], b[p]] = [b[p], b[k]];
    for (let i = k + 1; i < n; i++) { const f = A[i][k] / A[k][k]; if (!f) continue; for (let j = k; j < n; j++) A[i][j] -= f * A[k][j]; b[i] -= f * b[k]; }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return x;
}

// random kick for the global search: size ~ scale × a typical change of each variable
function perturbVars(sys, vars, scale, rnd) {
  rnd = rnd || Math.random;
  const g = () => { let u = 0; for (let i = 0; i < 4; i++) u += rnd(); return (u - 2) * 1.732; };  // ~N(0,1)
  vars.forEach(v => {
    const x = getVar(sys, v);
    let d;
    if (v.k === 'c') d = (Math.abs(x) * 0.3 + 0.003) * scale;
    else if (v.k === 't' || v.k === 'm') d = (Math.abs(x) * 0.25 + 0.3) * scale;
    else if (v.k === 'k') d = 0.5 * scale;
    else d = (Math.abs(x) * 0.5 + (v.k === 'd' ? 5 : 1e-9)) * scale;
    let y = x + d * g();
    if ((v.k === 't' || v.k === 'm') && x >= 0 && y < 0) y = Math.abs(y) * 0.2;
    setVar(sys, v, y);
  });
}

class Optimizer {
  constructor(sys, opts, vars) {
    this.sys = normalize(clone(sys));
    this.opts = opts || {};
    this.vars = vars || collectVars(this.sys);
    this.lambda = 1e-3;
    this.iter = 0;
    this.refreshSD();
    const d = meritResiduals(this.sys, this.opts, this.sd, true);
    this.r = d.res; this.f = ss(d.res); this.rms = d.rms; this.f0 = this.f;
  }
  refreshSD() {
    this.sd = [];
    for (let ci = 0; ci < cfgCount(this.sys); ci++) { const M = build(this.sys, ci); this.sd.push(M.err.length ? null : autoSD(M)); }
  }
  merit() { return Math.sqrt(this.f / Math.max(1, this.r.length)); }
  step() {
    const sys = this.sys, V = this.vars, nv = V.length;
    if (!nv) return false;
    const x = V.map(v => getVar(sys, v)), r0 = this.r, m = r0.length;
    const J = [];
    for (let j = 0; j < nv; j++) {
      const h = varStep(sys, V[j]);
      setVar(sys, V[j], x[j] + h);
      const r = meritResiduals(sys, this.opts, this.sd);
      setVar(sys, V[j], x[j]);
      const col = new Float64Array(m);
      for (let i = 0; i < m; i++) col[i] = ((r[i] ?? 0) - r0[i]) / h;
      J.push(col);
    }
    const JTJ = [], g = [];
    for (let a = 0; a < nv; a++) {
      JTJ.push(new Array(nv));
      let s = 0; for (let i = 0; i < m; i++) s += J[a][i] * r0[i]; g.push(-s);
      for (let b = 0; b <= a; b++) { let t = 0; for (let i = 0; i < m; i++) t += J[a][i] * J[b][i]; JTJ[a][b] = t; }
    }
    for (let a = 0; a < nv; a++) for (let b = a + 1; b < nv; b++) JTJ[a][b] = JTJ[b][a];
    let accepted = false;
    for (let tries = 0; tries < 8; tries++) {
      const A = JTJ.map((row, a) => row.map((v, b) => a === b ? v * (1 + this.lambda) + 1e-30 : v));
      const dx = solveLin(A, g.slice());
      if (!dx || dx.some(v => !isFinite(v))) { this.lambda *= 10; continue; }
      V.forEach((v, j) => setVar(sys, v, x[j] + dx[j]));
      const d = meritResiduals(sys, this.opts, this.sd, true);
      const f1 = d.res.length === m ? ss(d.res) : Infinity;
      if (f1 < this.f) { this.r = d.res; this.f = f1; this.rms = d.rms; this.lambda = Math.max(1e-9, this.lambda * 0.3); accepted = true; break; }
      V.forEach((v, j) => setVar(sys, v, x[j]));
      this.lambda = Math.min(1e10, this.lambda * 6);   // capped, so a later SD refresh can still move on
    }
    this.iter++;
    if (this.iter % 3 === 0) { this.refreshSD(); const d = meritResiduals(sys, this.opts, this.sd, true); this.r = d.res; this.f = ss(d.res); this.rms = d.rms; }
    return accepted;
  }
}

/* ============================ ZMX ============================ */
function decodeZmx(buf) {
  if (typeof buf === 'string') return buf;
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b.subarray(2));
  if (b.length > 3 && b[1] === 0 && b[3] === 0) return new TextDecoder('utf-16le').decode(b);
  return new TextDecoder('utf-8').decode(b);
}
function zmxImport(text) {
  const warn = new Set();
  const lines = text.split(/\r?\n/);
  const sys = { name: 'ZMX import', ap: { type: 'EPD', v: 10 }, fields: { type: 'angle', list: [] }, waves: [], prim: 0, surfaces: [] };
  let cur = null, scale = 1, ftype = 0, yf = [], fw = [], wl = [], wwt = [], wavm = [], pwav = 1;
  const num = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; };
  for (const raw of lines) {
    const ln = raw.trim(); if (!ln) continue;
    const tk = ln.split(/\s+/), cmd = tk[0];
    switch (cmd) {
      case 'NAME': sys.name = ln.slice(5).trim() || sys.name; break;
      case 'UNIT': { const u = (tk[1] || 'MM').toUpperCase(); scale = u === 'CM' ? 10 : u === 'IN' ? 25.4 : u === 'METER' || u === 'M' ? 1000 : 1; if (scale !== 1) warn.add('Units converted to mm (' + u + ')'); break; }
      case 'ENPD': sys.ap = { type: 'EPD', v: num(tk[1]) * scale }; break;
      case 'FNUM': sys.ap = { type: 'FNO', v: num(tk[1]) }; break;
      case 'OBNA': sys.ap = { type: 'NA', v: num(tk[1]) }; break;
      case 'FLOA': sys.ap = { type: 'STOP', v: 0 }; break;
      case 'RAIM': sys.rayAim = num(tk[2]) > 0 || num(tk[1]) > 0; break;
      case 'FTYP': ftype = num(tk[1]); break;
      case 'YFLN': yf = tk.slice(1).map(num); break;
      case 'XFLN': if (tk.slice(1).some(v => num(v) !== 0)) warn.add('X-direction fields were ignored'); break;
      case 'FWGN': fw = tk.slice(1).map(num); break;
      case 'WAVL': wl = tk.slice(1).map(num); break;
      case 'WWGT': wwt = tk.slice(1).map(num); break;
      case 'WAVM': wavm.push({ i: num(tk[1]), l: num(tk[2]), w: num(tk[3]) }); break;
      case 'PWAV': pwav = num(tk[1]); break;
      case 'MNUM': if (num(tk[1]) > 1) warn.add('Multi-configuration (MNUM) was not imported'); break;
      case 'SURF': cur = { r: 0, t: 0, mat: '', k: 0 }; sys.surfaces[num(tk[1])] = cur; break;
      case 'TYPE': if (cur) { const ty = tk[1]; if (ty === 'PARAXIAL') cur._pl = true; else if (ty === 'EVENASPH') cur._ea = true; else if (ty === 'BINARY_2') { cur._ea = true; cur._b2 = true; } else if (ty !== 'STANDARD') { warn.add('Unsupported surface type ' + ty + ' imported as standard'); } } break;
      case 'CURV': if (cur) { const c = num(tk[1]) / scale; cur.r = c === 0 ? 0 : 1 / c; } break;
      case 'DISZ': if (cur) cur.t = /INF/i.test(tk[1]) ? 1e10 : num(tk[1]) * scale; break;
      case 'CONI': if (cur) cur.k = num(tk[1]); break;
      case 'STOP': if (cur) cur.stop = true; break;
      case 'COMM': if (cur) cur.note = ln.slice(5).trim(); break;
      case 'DIAM': if (cur) { cur._sd = num(tk[1]) * scale; cur._sdfix = tk[2] === '1'; } break;
      case 'XDAT': if (cur) { (cur._x = cur._x || {})[num(tk[1])] = num(tk[2]); } break;
      case 'PARM': if (cur) { const j = num(tk[1]); (cur._p = cur._p || {})[j] = num(tk[2]); } break;
      case 'GLAS': if (cur) {
        const g = (tk[1] || '').toUpperCase();
        if (g === 'MIRROR') cur.mat = 'MIRROR';
        else if (g === '___BLANK' || !resolveMat(g)) {
          const nd = num(tk[4]), vd = num(tk[5]);
          if (nd > 1) { cur.mat = vd > 0 ? nd.toFixed(5) + '/' + vd.toFixed(2) : nd.toFixed(5); if (g !== '___BLANK') warn.add(g + ' is not in the catalog; imported as an nd/vd model glass'); }
          else { cur.mat = g; warn.add(g + ' bilinmeyen malzeme'); }
        } else { const m = resolveMat(g); cur.mat = m.name; }
      } break;
    }
  }
  sys.surfaces = sys.surfaces.filter(Boolean);
  sys.surfaces.forEach(s => {
    if (s._ea && s._p) { s.a = []; for (let j = 2; j <= 8; j++) s.a.push((s._p[j] || 0) / Math.pow(scale, 2 * j - 1)); if (s._p[1]) warn.add('r² aspheric term was ignored'); while (s.a.length && !s.a[s.a.length - 1]) s.a.pop(); }
    if (s._b2) {
      const x = s._x || {}, nt = Math.round(x[1] || 0), R = (x[2] || 0) * scale;
      const p = []; for (let j = 0; j < nt; j++) p.push(x[j + 3] || 0);
      while (p.length && !p[p.length - 1]) p.pop();
      if (R > 0 && p.length) s.dif = { m: s._p && s._p[0] != null ? s._p[0] : 1, R, p };
      warn.add('Binary 2 diffractive surface imported; check order, normalization radius and coefficients');
    }
    if (s._pl) { const f = (s._p && s._p[1] || 0) * scale; if (f) { s.pf = f; s.r = 0; } if (s._p && s._p[2]) warn.add('Paraxial surface OPD mode ' + s._p[2] + ' imported as mode 0 (perfect)'); }
    if (s._sdfix && s._sd > 0) s.sd = s._sd;
    delete s._pl; delete s._ea; delete s._p; delete s._sd; delete s._sdfix; delete s._b2; delete s._x;
  });
  if (ftype === 1) sys.fields.type = 'height';
  else if (ftype > 1) { warn.add('Image-height field type is not supported; values imported as angles'); }
  sys.fields.list = (yf.length ? yf : [0]).map((v, i) => ({ v: v * (ftype === 1 ? scale : 1), w: fw[i] == null ? 1 : fw[i] }));
  if (wavm.length) {
    const nw = wl.length ? wl.length : wavm.length;
    sys.waves = wavm.filter(w => w.l > 0).slice(0, Math.max(nw, 1)).map(w => ({ l: w.l, w: w.w }));
  } else sys.waves = wl.filter(v => v > 0).map((l, i) => ({ l, w: wwt[i] == null ? 1 : wwt[i] }));
  if (!sys.waves.length) sys.waves = [{ l: 0.5876, w: 1 }];
  sys.prim = Math.min(Math.max(0, pwav - 1), sys.waves.length - 1);
  return { sys: normalize(sys), warnings: [...warn] };
}
function zmxNum(v) { return Number(v).toExponential(12).toUpperCase().replace(/E([+-])(\d)$/, 'E$10$2'); }
function zmxExport(sys, ci) {
  const M = build(sys, ci);
  const L = [];
  L.push('VERS 190513 80 123457 L123457', 'MODE SEQ', 'NAME ' + (sys.name || ''), 'PFIL 0 0 0', 'UNIT MM X W X CM MR CPMM');
  const a = M.ap;
  if (a.type === 'EPD') L.push('ENPD ' + zmxNum(a.v)); else if (a.type === 'FNO') L.push('FNUM ' + zmxNum(a.v) + ' 0'); else if (a.type === 'NA') L.push('OBNA ' + zmxNum(a.v)); else L.push('FLOA');
  L.push('ENVD 2.0E+1 1 0', 'GFAC 0 0', 'GCAT SCHOTT INFRARED MISC');
  L.push('RAIM 0 ' + (M.aim ? 2 : 0) + ' 1 1 0 0 0 0 0');
  const F = M.fields, W = sys.waves;
  L.push('FTYP ' + (M.ftype === 'height' ? 1 : 0) + ' 0 ' + F.length + ' ' + W.length + ' 0 0 0');
  L.push('XFLN ' + F.map(() => '0').join(' '));
  L.push('YFLN ' + F.map(f => zmxNum(f.v)).join(' '));
  L.push('FWGN ' + F.map(f => zmxNum(f.w)).join(' '));
  W.forEach((w, i) => L.push('WAVM ' + (i + 1) + ' ' + zmxNum(w.l) + ' ' + zmxNum(w.w == null ? 1 : w.w)));
  L.push('PWAV ' + (M.prim + 1));
  M.s.forEach((s, i) => {
    const o = sys.surfaces[i];
    L.push('SURF ' + i);
    if (s.stop && i === M.stop) L.push('  STOP');
    L.push('  TYPE ' + (s.pf ? 'PARAXIAL' : s.dif ? 'BINARY_2' : s.hasA ? 'EVENASPH' : 'STANDARD'));
    if (o.note) L.push('  COMM ' + o.note);
    L.push('  CURV ' + zmxNum(s.c) + ' 0 0 0 0 ""');
    if (s.pf) L.push('  PARM 1 ' + zmxNum(s.pf), '  PARM 2 0');
    if (s.hasA || s.dif) { L.push('  PARM 1 0'); s.a.forEach((v, j) => L.push('  PARM ' + (j + 2) + ' ' + zmxNum(v))); }
    if (s.dif) {
      L.push('  PARM 0 ' + zmxNum(s.dif.m));
      L.push('  XDAT 1 ' + zmxNum(s.dif.p.length) + ' 0 0 0 0 ""', '  XDAT 2 ' + zmxNum(s.dif.R) + ' 0 0 0 0 ""');
      s.dif.p.forEach((v, j) => L.push('  XDAT ' + (j + 3) + ' ' + zmxNum(v) + ' 0 0 0 0 ""'));
    }
    L.push('  DISZ ' + (isFinite(s.t) ? zmxNum(s.t) : 'INFINITY'));
    if (s.mirror) L.push('  GLAS MIRROR 0 0 1.5 4.0E+1 0 0 0 0 0 0');
    else if (!s.mat.air) {
      const gi = glassInfo(s.mat);
      if (s.mat.model || s.mat.custom) L.push('  GLAS ___BLANK 1 0 ' + zmxNum(gi.nd) + ' ' + zmxNum(gi.vd) + ' 0 0 0 0 0 0');
      else L.push('  GLAS ' + s.mat.zmx + ' 0 0 ' + zmxNum(gi.nd) + ' ' + zmxNum(gi.vd) + ' 0 0 0 0 0 0');
    }
    if (s.k) L.push('  CONI ' + zmxNum(s.k));
    if (s.sdFix) L.push('  DIAM ' + zmxNum(s.sd) + ' 1 0 0 1 ""');
  });
  return L.join('\r\n') + '\r\n';
}

/* ============================ Public API ============================ */
const API = {
  D2R, MAT, resolveMat, glassInfo, modelFn, clone, normalize, build, cfgCount, paraxial, pTrace, marginalStart, chiefStart, maxField,
  trace, makeAimer, rayTo, hexPupil, autoSD, spot, rayFan, fieldCurves, opdFan, wavefrontStats, mtf, seidel, layoutRays,
  sagAt, edgeThick, opdRef, opdWaves, collectVars, getVar, setVar, Optimizer, meritResiduals, CON_TYPES, OPS, opValue, perturbVars, zmxImport, zmxExport, decodeZmx
};
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Optics = API;
})(typeof self !== 'undefined' ? self : this);
