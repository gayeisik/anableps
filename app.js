/* Anableps — user interface */
{
'use strict';
const O = self.Optics;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const K_CUR = 'od.cur', K_LIB = 'od.lib', K_UI = 'od.ui';
const ui = Object.assign({ e: 'lens', a: 'layout', sel: 1, m: 'edit', mtfMax: 0, mtfGrid: 32, rings: 6, nrays: 7, fanScale: 0, opdScale: 0, spotScale: 0, labels: true }, LS.get(K_UI, {}));
let sys, M = null, P = null, SD = null, curId = null, undo = [], redo = [], opRun = null, view = null;

/* ---------- formatting ---------- */
function fmt(v, p) {
  if (v == null || v === '') return '';
  v = +v; if (!isFinite(v)) return 'inf'; if (v === 0) return '0';
  const a = Math.abs(v); if (a >= 1e6 || a < 1e-4) return v.toExponential(5);
  return String(+v.toPrecision(p || 7));
}
const fx = (v, d) => isFinite(v) ? (+v).toFixed(d == null ? 2 : d) : '∞';
function parseNum(s, inf) {
  s = String(s).trim().replace(',', '.');
  if (/^(inf|infinity|∞|sonsuz)$/i.test(s)) return inf ? Infinity : 0;
  if (s === '') return null;
  const v = Number(s); return isFinite(v) ? v : NaN;
}
const AF = () => !!(M && M.afocal);
const uS = () => AF() ? 'µrad' : 'µm', uL = () => AF() ? 'mrad' : 'mm', uF = () => AF() ? 'cyc/mrad' : 'lp/mm';
const um = v => isFinite(v) ? (v * 1000 < 10 ? (v * 1000).toFixed(2) : (v * 1000).toFixed(1)) : '—';
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 2600); }

/* ---------- colors ---------- */
const probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe);
function cssColor(v) { probe.style.color = 'var(' + v + ')'; return getComputedStyle(probe).color; }
let C = {};
function readColors() { ['--ink', '--mute', '--line', '--blue', '--red', '--glass', '--glass2', '--bg', '--panel'].forEach(k => C[k.slice(2)] = cssColor(k)); C.dark = isDark(); }
function isDark() { const m = C.bg && C.bg.match(/\d+/g); return m ? (+m[0] + +m[1] + +m[2]) < 300 : false; }
const FIELD_COL = ['#0b4f8a', '#2a9d5c', '#c1121f', '#c07a00', '#6a4c93', '#1597a5', '#8a5a2b', '#d6336c'];
const FIELD_COL_D = ['#6aa8e0', '#5fd08f', '#ff6b72', '#f2b84b', '#b79bf0', '#58d0dc', '#d9a06b', '#f78fb3'];
const fcol = i => (C.dark ? FIELD_COL_D : FIELD_COL)[i % 8];
function wcol(w) {
  const ls = sys.waves.map(x => +x.l), sorted = [...ls].sort((a, b) => a - b), rank = sorted.indexOf(ls[w]);
  const n = ls.length, hue = n === 1 ? 210 : 230 - 230 * rank / (n - 1);
  return 'hsl(' + hue + ' 75% ' + (C.dark ? 62 : 42) + '%)';
}
function fieldLabel(v, M2) { const t = (M2 || M).ftype === 'height' ? ' mm' : '°'; return fmt(v, 5) + t; }

/* ---------- state and storage ---------- */
function persist() {
  LS.set(K_CUR, { sys, curId });
  try { window.claude?.hot?.snapshot?.(() => ({ sys, curId })); } catch (e) {}
}
function saveUI() { LS.set(K_UI, ui); }
function commit(mut, keepEdit) {
  if (opRun) return;
  undo.push(JSON.stringify(sys)); if (undo.length > 200) undo.shift(); redo.length = 0;
  mut(sys); O.normalize(sys); persist(); recompute(); if (!keepEdit) renderEditDeferred(); else renderTopOnly();
}
function setSys(s, pushUndo) {
  if (pushUndo !== false && sys) { undo.push(JSON.stringify(sys)); redo.length = 0; }
  sys = O.normalize(O.clone(s)); view = null;
  if (ui.sel >= sys.surfaces.length) ui.sel = 1;
  persist(); recompute(); renderEdit();
}
function doUndo() { if (opRun || !undo.length) return; redo.push(JSON.stringify(sys)); sys = JSON.parse(undo.pop()); persist(); recompute(); renderEdit(); }
function doRedo() { if (opRun || !redo.length) return; undo.push(JSON.stringify(sys)); sys = JSON.parse(redo.pop()); persist(); recompute(); renderEdit(); }

/* ---------- computation ---------- */
let rcT = 0;
function recompute() {
  try {
    M = O.build(sys); P = O.paraxial(M); SD = M.err.length ? null : O.autoSD(M);
  } catch (e) { console.error(e); M = null; P = null; SD = null; }
  renderStrip();
  clearTimeout(rcT); rcT = setTimeout(renderAna, opRun ? 0 : 30);
}

/* ---------- summary strip ---------- */
function renderStrip() {
  const el = $('strip');
  if (!M) { el.innerHTML = '<span class="err">Calculation error</span>'; return; }
  const k = (lab, v, u) => `<div class="k"><span>${lab}</span><b>${v}</b>${u ? `<span>${u}</span>` : ''}</div>`;
  let h = '';
  const nc = O.cfgCount(sys);
  if (nc > 1) h += `<div class="k"><span>Config</span><select id="cfgSel">${sys.mc.cfgs.map((c, i) => `<option value="${i}"${i === (sys.mc.active || 0) ? ' selected' : ''}>${i + 1}. ${esc(c.name || '')}</option>`).join('')}</select></div>`;
  if (M.err.length) { el.innerHTML = h + `<span class="err">${esc(M.err[0])}${M.err.length > 1 ? ' (+' + (M.err.length - 1) + ')' : ''}</span>`; bindCfgSel(); return; }
  if (M.afocal) {
    h += '<div class="k"><span>Image space</span><b>Afocal</b></div>';
    h += M.objInf ? k('Angular mag.', fx(P.amag, 3) + '×') : k('EFL', fx(P.efl), 'mm');
    h += k('Exit pupil Ø', fx(P.xpd), 'mm') + k('Eye relief', fx(P.eyeRel), 'mm') + k('Output half-angle', fx(P.outAng), '°') + k('Total track', fx(P.ttl), 'mm');
  } else {
    h += k('EFL', fx(P.efl), 'mm') + k('F/#', fx(P.fno)) + k('Working F/#', fx(P.wfno)) + k('BFL', fx(P.bfl), 'mm') + k('Total track', fx(P.ttl), 'mm') + k('Image height', fx(Math.abs(P.imgH)), 'mm');
    if (!M.objInf) h += k('Magnification', fx(P.mag, 4));
  }
  try { const s0 = O.spot(M, 0, 4); h += k('On-axis RMS', um(s0.rms), uS()); } catch (e) {}
  el.innerHTML = h; bindCfgSel();
}
function bindCfgSel() {
  const s = $('cfgSel'); if (!s) return;
  s.onchange = () => { sys.mc.active = +s.value; persist(); recompute(); renderEdit(); };
}

/* ====================== EDITOR PANE ====================== */
let reT = 0;
function renderEditDeferred() {
  clearTimeout(reT);
  reT = setTimeout(() => {
    const a = document.activeElement, key = a && a.dataset ? a.dataset.k : null, ss = a && a.selectionStart, se = a && a.selectionEnd;
    renderEdit();
    if (key) { const n = document.querySelector(`[data-k="${key}"]`); if (n) { n.focus(); try { if (ss != null) n.setSelectionRange(ss, se); } catch (e) {} } }
  }, 0);
}
function renderTopOnly() { $('dname').value = sys.name || ''; }
function renderEdit() {
  $('dname').value = sys.name || '';
  document.querySelectorAll('#etabs button').forEach(b => b.classList.toggle('on', b.dataset.t === ui.e));
  const b = $('ebody');
  if (ui.e === 'lens') b.innerHTML = lensHTML();
  else if (ui.e === 'sys') b.innerHTML = sysHTML();
  else if (ui.e === 'mc') b.innerHTML = mcHTML();
  else if (ui.e === 'ai') { b.innerHTML = aiHTML(); setTimeout(aiScroll, 0); }
  else b.innerHTML = optHTML();
  $('paneEdit').classList.toggle('busy', !!opRun);
}

/* ---- Lens data ---- */
const matNames = Object.keys(O.MAT);
function matDatalist() {
  const custom = (sys.mats || []).map(m => m.name).filter(Boolean);
  return `<datalist id="matlist">${['MIRROR', ...custom, ...matNames].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
}
function vbtn(key, on, title) { return `<button class="vb${on ? ' on' : ''}" data-v="${key}" title="${title || 'Variable'}" aria-pressed="${on ? 'true' : 'false'}">V</button>`; }
function lensHTML() {
  const S = sys.surfaces, N = S.length, mcS = sys.mc ? sys.mc.surfs || [] : [], act = sys.mc ? sys.mc.active || 0 : 0;
  let rows = '';
  S.forEach((s, i) => {
    const lab = i === 0 ? 'OBJ' : i === N - 1 ? 'IMA' : s.stop ? 'STO' : i;
    const sel = i === ui.sel ? ' class="sel"' : '';
    const mat = O.resolveMat(s.mat, sys.mats);
    let tcell = '';
    if (i < N - 1) {
      const isMc = mcS.includes(i);
      let tv = i === 0 && s.t >= 1e9 ? 'inf' : fmt(s.t);
      if (isMc) { const j = mcS.indexOf(i); tv = fmt(sys.mc.cfgs[act].t[j]); }
      if (s.ts === 'f' && M && M.s[i]) tv = fmt(M.s[i].t);
      tcell = `<div class="c"><input data-k="t:${i}" value="${tv}" inputmode="decimal" enterkeyhint="next" aria-label="Thickness ${i}">` +
        (i > 0 && !isMc && s.ts !== 'f' ? vbtn('t:' + i, s.vt) : '') +
        (isMc ? '<span class="tag" title="Set in the Zoom / configs table">Z</span>' : '') +
        (s.ts === 'f' ? '<span class="tag" title="Paraxial focus solve">F</span>' : '') + '</div>';
    }
    const autoSd = SD && SD[i] ? fmt(SD[i], 4) : '';
    rows += `<tr${sel}><td class="n"><button data-sel="${i}">${lab}</button></td>
      <td>${i === 0 ? '<span class="mute small">' + (M && M.objInf ? 'infinity' : 'object') + '</span>' : s.pf ? `<button class="tag pl" data-sel="${i}" title="Ideal (paraxial) lens">ideal f ${fmt(s.pf)}</button>` : `<div class="c"><input data-k="r:${i}" value="${s.r ? fmt(s.r) : 'inf'}" inputmode="decimal" enterkeyhint="next" aria-label="Radius ${i}">${vbtn('r:' + i, s.vr)}</div>`}</td>
      <td>${tcell}</td>
      <td>${i < N - 1 ? `<input class="mat${mat ? '' : ' bad'}" data-k="m:${i}" value="${esc(s.mat)}" list="matlist" autocapitalize="characters" spellcheck="false" aria-label="Material ${i}">` : ''}</td>
      <td>${i > 0 ? `<input class="sd${s.sd ? '' : ' auto'}" data-k="sd:${i}" value="${s.sd ? fmt(s.sd) : ''}" placeholder="${autoSd}" inputmode="decimal" enterkeyhint="next" aria-label="Semi-diameter ${i}">` : ''}</td>
      <td>${i > 0 && !s.pf ? `<div class="c"><input class="k" data-k="k:${i}" value="${s.k ? fmt(s.k) : '0'}" inputmode="decimal" enterkeyhint="next" aria-label="Conic ${i}">${vbtn('k:' + i, s.vk)}</div>` : ''}</td>
      <td>${s.a && s.a.some(v => v) ? '<span class="tag">asph</span>' : ''}${s.dif ? '<span class="tag dif">DOE</span>' : ''}${s.note ? `<span class="tag">${esc(s.note.slice(0, 14))}</span>` : ''}</td></tr>`;
  });
  return `<div class="ltools">
      <button data-do="insB">+ Above</button><button data-do="insA">+ Below</button><button data-do="del">Delete</button>
      <button data-do="stop">Make stop</button><button data-do="allR">All R variable</button><button data-do="noV">Clear V</button>
    </div>
    <div class="tw"><table class="lde"><thead><tr><th></th><th>Radius</th><th>Thickness</th><th>Material</th><th>Semi-dia</th><th>Conic</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    ${matDatalist()}
    <p class="small mute">Material: catalog name (N-BK7, GERMANIUM, ZNSE…), model glass <b>nd/vd</b> (e.g. 1.62/36.4), a constant index (e.g. 4.0) or MIRROR. Empty = air. An empty semi-diameter is computed automatically; a typed value is fixed and clips rays (vignetting). <b>V</b> = optimization variable.</p>
    ${detailHTML()}`;
}
function difHTML(i, s) {
  const d = s.dif;
  if (!d) return `<div class="row" style="margin-top:10px"><button data-do="difon">+ Make diffractive (Binary 2)</button></div>`;
  const vd = s.vd || [], P2 = M && M.s[i] && M.s[i].dif ? M.s[i].dif : null;
  const K = P2 ? -P2.dP[M.prim] : 0;
  const coef = ['A1 (ρ²)', 'A2 (ρ⁴)', 'A3 (ρ⁶)', 'A4 (ρ⁸)', 'A5 (ρ¹⁰)'].map((lab, j) =>
    `<label>${lab}<span class="c"><input data-k="dp:${i}:${j}" value="${d.p[j] ? fmt(d.p[j], 8) : '0'}" inputmode="decimal" enterkeyhint="next">${vbtn('d:' + i + ':' + j, vd[j])}</span></label>`).join('');
  return `<h3>Diffractive surface</h3>
    <div class="det">
      <label>Diffraction order<input data-k="dm:${i}" value="${fmt(d.m)}" inputmode="decimal" enterkeyhint="next"></label>
      <label>Norm. radius (mm)<input data-k="dR:${i}" value="${fmt(d.R)}" inputmode="decimal" enterkeyhint="next"></label>
      ${coef}
    </div>
    <p class="small mute">Phase φ = M·Σ Aᵢ ρ²ⁱ radians, ρ = r / norm. radius, same as Zemax Binary 2. Negative A1 = positive power.${K ? ` Diffractive power at the primary λ: ${K.toExponential(4)} mm⁻¹ (f = ${fx(1 / K, 2)} mm).` : ''} All light is assumed to go into the chosen order (no efficiency model).</p>
    <div class="row"><button data-do="difoff">Remove diffractive</button></div>`;
}
function plHTML(i, s) {
  if (!s.pf) return `<div class="row" style="margin-top:10px"><button data-do="plon">+ Make ideal lens</button></div>`;
  return `<h3>Ideal (paraxial) lens</h3>
    <div class="det"><label>Focal length (mm)<input data-k="pf:${i}" value="${fmt(s.pf)}" inputmode="decimal" enterkeyhint="next"></label></div>
    <p class="small mute">A flat, aberration-free, dispersion-free thin lens, like the Zemax paraxial surface (OPD mode 0): every ray leaves towards the point its direction focuses to, and the paraxial object point of the beam images without aberration. Use it for first-order layouts, or to focus an afocal beam.</p>
    <div class="row"><button data-do="ploff">Make a normal surface</button></div>`;
}
function detailHTML() {
  const i = ui.sel, S = sys.surfaces, N = S.length; if (i <= 0 || i >= N) return '';
  const s = S[i], a = s.a || [], va = s.va || [];
  const mat = M ? M.s[i].mat : null, gi = mat ? O.glassInfo(mat) : null;
  let et = '';
  if (M && SD && i < N - 1 && !M.err.length) { const e = O.edgeThick(M, SD, i); et = isFinite(e) ? fx(e, 3) + ' mm' : '—'; }
  const sag = M && SD ? O.sagAt(M.s[i], SD[i]) : NaN;
  const asf = ['A4 (r⁴)', 'A6 (r⁶)', 'A8 (r⁸)', 'A10', 'A12', 'A14'].map((lab, j) =>
    `<label>${lab}<span class="c"><input data-k="a:${i}:${j}" value="${a[j] ? fmt(a[j], 8) : '0'}" inputmode="decimal" enterkeyhint="next">${vbtn('a:' + i + ':' + j, va[j])}</span></label>`).join('');
  return `<div class="box"><h3 style="margin-top:0">Surface ${i === N - 1 ? 'IMA' : i} details</h3>
    <div class="det">
      <label>Note<input data-k="note:${i}" value="${esc(s.note || '')}"></label>
      ${i < N - 1 ? `<label>Thickness solve<select data-k="ts:${i}"><option value="">None</option><option value="f"${s.ts === 'f' ? ' selected' : ''}>Paraxial focus</option></select></label>` : ''}
      <label>Aperture stop<select data-k="stop:${i}"><option value="0">No</option><option value="1"${s.stop ? ' selected' : ''}>Yes</option></select></label>
      ${s.pf ? '' : asf}
    </div>
    ${i < N - 1 ? plHTML(i, s) : ''}
    ${i < N - 1 && !s.pf ? difHTML(i, s) : ''}
    <p class="small mute">${gi ? `Material: nd ${gi.nd.toFixed(5)}, vd ${gi.vd.toFixed(2)}` : 'Medium: air'}${M && M.s[i].mat && M.s[i].mat.range ? `, valid range ${M.s[i].mat.range[0]}–${M.s[i].mat.range[1]} µm` : ''}
    ${isFinite(sag) ? ` · Sag at edge ${fx(sag, 3)} mm` : ''}${et ? ` · Edge thickness to next surface ${et}` : ''}</p>
    ${s.pf ? '' : '<p class="small mute">Even asphere: z = c·r²/(1+√(1−(1+k)c²r²)) + A4·r⁴ + A6·r⁶ + …</p>'}</div>`;
}

/* ---- System ---- */
const WPRE = {
  'Visible F-d-C': [[0.4861, 1], [0.5876, 1], [0.6563, 1]],
  'Visible wide': [[0.45, 1], [0.5, 1], [0.55, 1], [0.6, 1], [0.65, 1]],
  'Day TV + NIR': [[0.45, 1], [0.55, 1], [0.65, 1], [0.8, 1]],
  'NIR 0.7–0.9': [[0.7, 1], [0.8, 1], [0.9, 1]],
  'SWIR 0.9–1.7': [[0.9, 1], [1.3, 1], [1.7, 1]],
  'MWIR 3–5': [[3.5, 1], [4.2, 1], [4.9, 1]],
  'LWIR 8–12': [[8, 1], [10, 1], [12, 1]],
  'Single: 0.55': [[0.55, 1]]
};
function sysHTML() {
  const ap = sys.ap, fl = sys.fields, inf = sys.surfaces[0].t >= 1e9;
  const fRows = fl.list.map((f, i) => `<span class="h">${i + 1}</span><input data-k="fv:${i}" value="${fmt(f.v)}" inputmode="decimal" enterkeyhint="next" aria-label="Field ${i + 1}"><input data-k="fw:${i}" value="${fmt(f.w ?? 1)}" inputmode="decimal" enterkeyhint="next" aria-label="Weight ${i + 1}"><button data-do="fdel:${i}" aria-label="Delete field">×</button>`).join('');
  const wRows = sys.waves.map((w, i) => `<label class="h"><input type="radio" name="prim" data-k="prim:${i}"${i === sys.prim ? ' checked' : ''} aria-label="Primary"> ${i + 1}</label><input data-k="wl:${i}" value="${fmt(w.l)}" inputmode="decimal" enterkeyhint="next" aria-label="Wavelength ${i + 1}"><input data-k="ww:${i}" value="${fmt(w.w ?? 1)}" inputmode="decimal" enterkeyhint="next" aria-label="Weight"><button data-do="wdel:${i}" aria-label="Delete wavelength">×</button>`).join('');
  const mats = (sys.mats || []).map((m, i) => `<tr><td><input data-k="cm:${i}:name" value="${esc(m.name)}" autocapitalize="characters"></td>
     <td><select data-k="cm:${i}:type"><option value="model"${m.type === 'model' ? ' selected' : ''}>nd / vd</option><option value="const"${m.type === 'const' ? ' selected' : ''}>Constant n</option><option value="sell"${m.type === 'sell' ? ' selected' : ''}>Sellmeier</option></select></td>
     <td>${m.type === 'model' ? `<input data-k="cm:${i}:nd" value="${fmt(m.nd)}" placeholder="nd" inputmode="decimal" enterkeyhint="next"> <input data-k="cm:${i}:vd" value="${fmt(m.vd)}" placeholder="vd" inputmode="decimal" enterkeyhint="next">` :
       m.type === 'const' ? `<input data-k="cm:${i}:n" value="${fmt(m.n)}" inputmode="decimal" enterkeyhint="next">` :
       `<input data-k="cm:${i}:B" value="${esc((m.B || []).join(' '))}" placeholder="B1 B2 B3"> <input data-k="cm:${i}:C" value="${esc((m.C || []).join(' '))}" placeholder="C1 C2 C3 (µm²)">`}</td>
     <td><button data-do="cmdel:${i}" aria-label="Delete">×</button></td></tr>`).join('');
  return `<div class="form">
    <h3 style="margin-top:4px">Aperture</h3>
    <div class="row"><select data-k="aptype">
      <option value="EPD"${ap.type === 'EPD' ? ' selected' : ''}>Entrance pupil diameter (EPD)</option>
      <option value="FNO"${ap.type === 'FNO' ? ' selected' : ''}>Image-space F/#</option>
      <option value="NA"${ap.type === 'NA' ? ' selected' : ''}>Object-space NA</option>
      <option value="STOP"${ap.type === 'STOP' ? ' selected' : ''}>Float by stop size</option>
    </select><input data-k="apv" value="${fmt(ap.v)}" inputmode="decimal" enterkeyhint="next" style="width:110px" aria-label="Aperture value"><span class="mute small">${ap.type === 'EPD' || ap.type === 'STOP' ? 'mm' : ''}</span></div>
    <h3>Object</h3>
    <div class="row"><label>Object distance</label><input data-k="t:0" value="${inf ? 'inf' : fmt(sys.surfaces[0].t)}" inputmode="decimal" enterkeyhint="next" style="width:120px"><span class="mute small">mm · “inf” for infinity</span></div>
    <h3>Fields</h3>
    <div class="row"><select data-k="ftype"><option value="angle"${fl.type !== 'height' ? ' selected' : ''}>Angle (°) — object at infinity</option><option value="height"${fl.type === 'height' ? ' selected' : ''}>Object height (mm)</option></select></div>
    <div class="fl"><span></span><span class="h">Value</span><span class="h">Weight</span><span></span>${fRows}</div>
    <div class="row"><button data-do="fadd">+ Add field</button><button data-do="fstd">Set 0 / 0.7 / 1</button></div>
    <h3>Wavelengths (µm)</h3>
    <div class="fl"><span class="h">Primary</span><span class="h">λ</span><span class="h">Weight</span><span></span>${wRows}</div>
    <div class="row"><button data-do="wadd">+ Wavelength</button></div>
    <div class="chips">${Object.keys(WPRE).map(k => `<button data-wp="${esc(k)}">${esc(k)}</button>`).join('')}</div>
    <h3>Ray aiming</h3>
    <div class="row"><select data-k="aim"><option value="0"${!sys.rayAim ? ' selected' : ''}>Paraxial (fast)</option><option value="1"${sys.rayAim ? ' selected' : ''}>Real (for wide angles)</option></select>
    <span class="small mute">Real aiming is recommended for wide-angle lenses and when the stop is buried inside the system.</span></div>
    <h3>Image space</h3>
    <div class="row"><select data-k="afoc"><option value="0"${!sys.afocal ? ' selected' : ''}>Focal (image at the image surface)</option><option value="1"${sys.afocal ? ' selected' : ''}>Afocal (collimated output)</option></select>
    <span class="small mute">Afocal: for telescopes, beam expanders, extenders and collimators. Analyses are in angle: spots and fans in µrad, MTF in cycles/mrad, field curvature in diopters; the OPD is relative to a plane wave. The last thickness is the distance to the eye / image surface plane.</span></div>
    <h3>Custom materials</h3>
    ${mats ? `<table class="t"><thead><tr><th>Name</th><th>Type</th><th>Coefficients</th><th></th></tr></thead><tbody>${mats}</tbody></table>` : '<p class="small mute">For a glass or chalcogenide that is not in the catalog, give it a name and coefficients, then use that name in the lens table.</p>'}
    <div class="row"><button data-do="cmadd">+ Add material</button></div>
    <h3>Notes</h3>
    <textarea data-k="notes" rows="4" style="width:100%" placeholder="Design notes">${esc(sys.notes || '')}</textarea>
  </div>`;
}

/* ---- Zoom / configs ---- */
function mcHTML() {
  if (!sys.mc) {
    return `<div class="box"><h3 style="margin-top:0">Multi-configuration</h3>
      <p>Define several positions of the same design for zooms, focusing (near/far object) or systems with swappable elements. The air gaps you choose take a different value in each configuration; the field angle and aperture of each position can change too.</p>
      <p class="mute small">Optimization evaluates all configurations together; you can enter a separate EFL target for each configuration.</p>
      <button class="pri" data-do="mcon">Start configurations</button></div>`;
  }
  const mc = sys.mc, S = sys.surfaces, N = S.length;
  const cand = []; for (let i = 1; i < N - 1; i++) cand.push(i);
  const efls = mc.cfgs.map((c, ci) => { try { const m = O.build(sys, ci); return m.err.length ? '—' : fx(O.paraxial(m).efl); } catch (e) { return '—'; } });
  const head = mc.surfs.map(si => `<th>T${si}</th>`).join('');
  const rows = mc.cfgs.map((c, ci) => `<tr><td><input type="radio" name="mcact" data-k="mcact:${ci}"${ci === (mc.active || 0) ? ' checked' : ''} aria-label="Active"></td>
     <td><input data-k="mcn:${ci}" value="${esc(c.name || '')}" style="min-width:100px"></td>
     ${mc.surfs.map((si, j) => `<td><span class="lde"><span class="c"><input data-k="mct:${ci}:${j}" value="${fmt(c.t[j])}" inputmode="decimal" enterkeyhint="next" style="width:80px">${vbtn('mct:' + ci + ':' + j, c.vt && c.vt[j])}</span></span></td>`).join('')}
     <td><input data-k="mcf:${ci}" value="${c.fmax == null ? '' : fmt(c.fmax)}" placeholder="—" inputmode="decimal" enterkeyhint="next" style="width:70px"></td>
     <td><input data-k="mca:${ci}" value="${c.ap == null ? '' : fmt(c.ap)}" placeholder="—" inputmode="decimal" enterkeyhint="next" style="width:70px"></td>
     <td class="r">${efls[ci]}</td><td><button data-do="mcdel:${ci}" aria-label="Delete">×</button></td></tr>`).join('');
  return `<p class="small mute">Changing thicknesses (the gap <b>after</b> surface no.):</p>
    <div class="chips">${cand.map(i => `<button data-mcs="${i}" class="${mc.surfs.includes(i) ? 'pri' : ''}">T${i}</button>`).join('')}</div>
    <div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>Active</th><th>Name</th>${head}<th>Max field</th><th>Aperture</th><th class="r">EFL</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row" style="margin-top:8px"><button data-do="mcadd">+ Configuration</button><button data-do="mcoff">Remove configurations</button></div>
    <p class="small mute">If Max field is empty the fields from the System tab are used; otherwise the fields are scaled to this value. If Aperture is empty the system value applies (with the F/# type the same F/# is kept in every position). Analyses show the configuration selected in the top strip.</p>`;
}

/* ---- Optimization ---- */
const MSYM = { '=': '=', '<': '≤', '>': '≥', 'a<': '|·| ≤' };
const PLAB = { s: 'Surf', s2: 'to', fi: 'Field', wl: 'λ', py: 'Py' };
function opDefaults(t) {
  const d = O.OPS[t] || {}, N = sys.surfaces.length, o = {};
  (d.p || []).forEach(k => { o[k] = k === 's' ? (/^(REAY|RAID)$/.test(t) ? N - 1 : SEI_T.test(t) ? 0 : 1) : k === 's2' ? N - 2 : k === 'fi' ? (t === 'RSCE' ? 0 : 1) : k === 'wl' ? 0 : k === 'py' ? 1 : 0; });
  return o;
}
const SEI_T = /^(SPHA|COMA|ASTI|FCUR|SDIS|AXCL|LACL)$/;
function opNow(c, ctx) {
  if (!M || M.err.length) return NaN;
  let m = M;
  if (c.cfg != null && c.cfg !== '' && c.cfg !== 'all' && sys.mc && +c.cfg !== (sys.mc.active || 0)) { try { m = O.build(sys, +c.cfg); ctx = {}; } catch (e) { return NaN; } }
  try { return O.opValue(m, ctx, c); } catch (e) { return NaN; }
}
const fv = (v, u) => !isFinite(v) ? '—' : u === 'µm' ? v.toFixed(2) : Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(5));
function optHTML() {
  const o = sys.opt || {}, cons = o.cons || [], B = o.bounds || {}, SP = o.spot || {};
  const vars = O.collectVars(sys), nc = O.cfgCount(sys);
  const vtxt = vars.map(v => v.k === 'c' ? 'R' + v.i : v.k === 't' ? 'T' + v.i : v.k === 'k' ? 'K' + v.i : v.k === 'a' ? 'A' + (4 + 2 * v.j) + '@' + v.i : v.k === 'd' ? 'DOE A' + (v.j + 1) + '@' + v.i : 'T' + sys.mc.surfs[v.j] + '/k' + (v.ci + 1)).join(', ');
  // merit breakdown of the current design
  let det = null, tot = 0;
  if (M && !M.err.length && !opRun) {
    try { det = O.meritResiduals(sys, { cons, bounds: B, spot: SP }, null, true); tot = det.res.reduce((a, v) => a + v * v, 0); } catch (e) { console.error(e); }
  }
  const pct = v => !det || !(tot > 0) ? '—' : !v ? '0' : v / tot < 1e-4 ? '<0.01' : (100 * v / tot).toFixed(v / tot < 0.01 ? 2 : 1);
  const groups = {}; Object.entries(O.OPS).forEach(([k, d]) => (groups[d.g] = groups[d.g] || []).push([k, d]));
  const opSel = (i, t) => `<select data-k="ct:${i}:t" class="opsel">${Object.entries(groups).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([k, d]) => `<option value="${k}"${t === k ? ' selected' : ''}>${d.zx} · ${esc(d.ad)}</option>`).join('')}</optgroup>`).join('')}</select>`;
  const cfgSel = (i, c) => `<select data-k="ct:${i}:cfg"><option value="all">All</option>${sys.mc.cfgs.map((x, j) => `<option value="${j}"${String(c.cfg) === String(j) ? ' selected' : ''}>${j + 1}</option>`).join('')}</select>`;
  const ctx = {};
  const rows = cons.map((c, i) => {
    const d = O.OPS[c.t] || { zx: c.t, ad: '?', m: '=', unit: '' };
    const prm = (d.p || []).map(k => `<label class="pp">${PLAB[k]}<input data-k="ct:${i}:${k}" value="${fmt(c[k] ?? opDefaults(c.t)[k])}" inputmode="decimal" enterkeyhint="next"></label>`).join('');
    const now = opNow(c, ctx);
    return `<div class="op${c.off ? ' off' : ''}">
      <div class="l1"><span class="no">${i + 1}</span><input type="checkbox" data-k="ct:${i}:on"${c.off ? '' : ' checked'} aria-label="Active">${opSel(i, c.t)}
        <span class="sp"></span><button data-do="cup:${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button data-do="cdel:${i}" aria-label="Delete">×</button></div>
      <div class="l2">${prm}${nc > 1 ? `<label class="pp">Config${cfgSel(i, c)}</label>` : ''}
        <label class="pp">Target <b class="ms">${MSYM[d.m]}</b><input data-k="ct:${i}:v" value="${fmt(c.v ?? 0)}" inputmode="decimal" enterkeyhint="next" class="tgi"></label>
        <label class="pp">Weight<input data-k="ct:${i}:w" value="${fmt(c.w ?? 1)}" inputmode="decimal" enterkeyhint="next"></label>
        <span class="vp"><span class="val">${fv(now, d.unit)} <span class="mute">${esc(AF() && d.unit === 'µm' ? 'µrad' : d.unit)}</span></span><span class="pc">${c.off ? '' : pct(det ? det.det.ops[i] : 0) + '%'}</span></span></div></div>`;
  }).join('');
  const spotRow = `<div class="op dflt${SP.on === false ? ' off' : ''}">
      <div class="l1"><span class="no">0</span><input type="checkbox" data-k="sp:on"${SP.on === false ? '' : ' checked'} aria-label="Active"><span class="dt"><b>Default</b> · RMS spot radius (centroid), all fields &amp; λ</span></div>
      <div class="l2"><label class="pp">Target <b class="ms">=</b> 0</label><label class="pp">Weight<input data-k="sp:w" value="${fmt(SP.w ?? 1)}" inputmode="decimal" enterkeyhint="next"></label>
        <span class="vp"><span class="val">${det ? um(det.rms) : '—'} <span class="mute">${uS()}</span></span><span class="pc">${SP.on === false ? '' : pct(det ? det.det.spot : 0) + '%'}</span></span></div></div>`;
  const bRow = B.on !== false && det && det.det.bounds > 0 ? `<div class="op dflt"><div class="l2"><span class="warn">Thickness limits below are violated</span><span class="pc">${pct(det.det.bounds)}%</span></div></div>` : '';
  const r = opRun, glob = r && r.mode === 'global';
  const merit = det ? Math.sqrt(tot / Math.max(1, det.res.length)) : NaN;
  return `<div class="optstat">
      <div><span>Variables</span><b class="big">${vars.length}</b></div>
      <div><span>Merit</span><b class="big" id="oMerit">${r ? (glob ? r.bestMerit : r.op.merit()).toExponential(3) : isFinite(merit) ? merit.toExponential(3) : '—'}</b></div>
      <div><span>RMS spot (all)</span><b class="big" id="oRms">${r ? um(glob ? r.bestRms : r.op.rms) : det ? um(det.rms) : '—'}</b> <span>${uS()}</span></div>
      <div><span>${glob ? 'Trials' : 'Iteration'}</span><b class="big" id="oIt">${r ? (glob ? r.trials : r.op.iter) : 0}</b></div>
    </div>
    <div class="row">${r ? '<button class="pri" data-do="ostop">Stop</button>' : '<button class="pri" data-do="orun">Optimize</button><button data-do="oglob">Global search</button><button data-do="ofocus">Quick focus</button>'}</div>
    ${glob ? '<p class="small">Global search keeps kicking the design to a random nearby start and re-optimizing; it keeps the best one found. It runs until you press Stop.</p>' : ''}
    <p class="small mute" style="margin-top:8px">${vars.length ? 'Variables: ' + esc(vtxt) : 'No variables yet. In the lens table, tap the <b>V</b> button next to a radius, thickness, conic or asphere coefficient.'}</p>
    <h3>Merit function</h3>
    <div class="mfe">${spotRow}${rows}${bRow}</div>
    <div class="row" style="margin-top:8px"><button data-do="cadd">+ Operand</button>${cons.length ? '<button data-do="ctgt">Targets ← current values</button>' : ''}</div>
    <p class="small mute">Merit = √(Σ (weight × (value − target))² / count), damped least squares. ≥ and ≤ operands only count when violated. Surface numbers are as in the lens table; Field and λ count from 1 (0 = all fields / all λ for RSCE); Py is the normalized pupil y. Seidel operands with Surf 0 use the sum. Residual units: mm for lengths and spots, 0.1 wave, 0.01°. Without an EFL operand the optimizer may change the focal length. <b>Undo</b> brings the old design back.</p>
    <h3>Thickness limits</h3>
    <div class="det">
      <label>Apply<select data-k="bon"><option value="1"${B.on !== false ? ' selected' : ''}>Yes</option><option value="0"${B.on === false ? ' selected' : ''}>No</option></select></label>
      <label>Glass min. center<input data-k="b:gct" value="${fmt(B.gct ?? 1)}" inputmode="decimal" enterkeyhint="next"></label>
      <label>Glass min. edge<input data-k="b:get" value="${fmt(B.get ?? 0.5)}" inputmode="decimal" enterkeyhint="next"></label>
      <label>Air min. center<input data-k="b:act" value="${fmt(B.act ?? 0)}" inputmode="decimal" enterkeyhint="next"></label>
      <label>Air min. edge<input data-k="b:aet" value="${fmt(B.aet ?? 0)}" inputmode="decimal" enterkeyhint="next"></label>
    </div>
    <p class="small mute">Gaps between mirrors are not limited.</p>`;
}

/* ---------- editor events ---------- */
function shiftMc(at, d) { if (!sys.mc) return; sys.mc.surfs = sys.mc.surfs.map(s => s >= at ? s + d : s); }
$('ebody').addEventListener('change', e => {
  const el = e.target, k = el.dataset.k; if (!k) return;
  const p = k.split(':'), val = el.value;
  const i = +p[1], p2 = p[2];
  const num = (inf) => { const v = parseNum(val, inf); if (v === null || Number.isNaN(v)) { toast('Invalid number: ' + val); renderEditDeferred(); return null; } return v; };
  switch (p[0]) {
    case 'r': { const v = num(true); if (v == null) return; commit(s => { s.surfaces[i].r = isFinite(v) ? v : 0; }); break; }
    case 't': {
      const v = num(i === 0); if (v == null) return;
      commit(s => {
        const mcS = s.mc ? s.mc.surfs : [];
        if (i === 0) s.surfaces[0].t = isFinite(v) ? v : 1e10;
        else if (mcS.includes(i)) s.mc.cfgs[s.mc.active || 0].t[mcS.indexOf(i)] = v;
        else { s.surfaces[i].t = v; if (s.surfaces[i].ts === 'f') s.surfaces[i].ts = ''; }
        if (i === 0 && s.fields.type === 'angle' && isFinite(v) && v < 1e9) s.fields.type = 'height';
        if (i === 0 && !(isFinite(v) && v < 1e9)) s.fields.type = 'angle';
      }); break;
    }
    case 'm': commit(s => { s.surfaces[i].mat = val.trim().toUpperCase(); }); break;
    case 'sd': { const v = parseNum(val); if (Number.isNaN(v)) return toast('Invalid number'); commit(s => { s.surfaces[i].sd = v > 0 ? v : 0; }); break; }
    case 'k': { const v = num(); if (v == null) return; commit(s => { s.surfaces[i].k = v; }); break; }
    case 'a': { const v = num(); if (v == null) return; commit(s => { const S = s.surfaces[i]; S.a = S.a || []; while (S.a.length <= +p[2]) S.a.push(0); S.a[+p[2]] = v; while (S.a.length && !S.a[S.a.length - 1]) S.a.pop(); }); break; }
    case 'note': commit(s => { s.surfaces[i].note = val; }); break;
    case 'dm': { const v = num(); if (v == null) return; commit(s => { s.surfaces[i].dif.m = v; }); break; }
    case 'dR': { const v = num(); if (v == null) return; if (v <= 0) return toast('Normalization radius must be positive'); commit(s => { s.surfaces[i].dif.R = v; }); break; }
    case 'dp': { const v = num(); if (v == null) return; commit(s => { const p = s.surfaces[i].dif.p; while (p.length <= +p2) p.push(0); p[+p2] = v; while (p.length > 1 && !p[p.length - 1]) p.pop(); }); break; }
    case 'ts': commit(s => { s.surfaces[i].ts = val; if (val === 'f') s.surfaces[i].vt = false; }); break;
    case 'stop': commit(s => { s.surfaces.forEach((x, j) => x.stop = val === '1' ? j === i : (j === i ? false : x.stop)); if (!s.surfaces.some(x => x.stop)) s.surfaces[1].stop = true; }); break;
    case 'aptype': commit(s => { s.ap.type = val; }); break;
    case 'apv': { const v = num(); if (v == null) return; if (v <= 0) return toast('Aperture must be positive'); commit(s => { s.ap.v = v; }); break; }
    case 'ftype': commit(s => { s.fields.type = val; if (val === 'height' && s.surfaces[0].t >= 1e9) { s.surfaces[0].t = 1000; toast('Object distance set to 1000 mm'); } if (val === 'angle') s.surfaces[0].t = 1e10; }); break;
    case 'fv': { const v = num(); if (v == null) return; commit(s => { s.fields.list[i].v = v; }); break; }
    case 'fw': { const v = num(); if (v == null) return; commit(s => { s.fields.list[i].w = v; }); break; }
    case 'wl': { const v = num(); if (v == null) return; if (v <= 0.1 || v > 30) return toast('Wavelength in µm (0.1–30)'); commit(s => { s.waves[i].l = v; }); break; }
    case 'ww': { const v = num(); if (v == null) return; commit(s => { s.waves[i].w = v; }); break; }
    case 'prim': commit(s => { s.prim = i; }); break;
    case 'aim': commit(s => { s.rayAim = val === '1'; }); break;
    case 'afoc': commit(s => { if (val === '1') { s.afocal = true; if (s.ap.type === 'FNO') { s.ap.type = 'EPD'; s.ap.v = P && isFinite(P.epd) ? +P.epd.toFixed(3) : s.ap.v; } } else delete s.afocal; }); break;
    case 'pf': { const v = num(); if (v == null) return; if (!v) return toast('Focal length cannot be 0'); commit(s => { s.surfaces[i].pf = v; }); break; }
    case 'notes': commit(s => { s.notes = val; }, true); break;
    case 'cm': commit(s => {
      const m = s.mats[i], f = p[2];
      if (f === 'name') m.name = val.trim().toUpperCase();
      else if (f === 'type') m.type = val;
      else if (f === 'B' || f === 'C') m[f] = val.trim().split(/[\s;]+/).map(Number).filter(x => isFinite(x));
      else m[f] = parseNum(val) ?? 0;
    }); break;
    case 'mcact': commit(s => { s.mc.active = i; }); break;
    case 'mcn': commit(s => { s.mc.cfgs[i].name = val; }); break;
    case 'mct': { const v = num(); if (v == null) return; commit(s => { s.mc.cfgs[i].t[+p[2]] = v; }); break; }
    case 'mcf': { const v = parseNum(val); commit(s => { s.mc.cfgs[i].fmax = v == null || Number.isNaN(v) ? null : v; }); break; }
    case 'mca': { const v = parseNum(val); commit(s => { s.mc.cfgs[i].ap = v == null || Number.isNaN(v) ? null : v; }); break; }
    case 'ct': commit(s => {
      const c = s.opt.cons[i], f = p[2];
      if (f === 't') {
        const old = O.OPS[c.t] || {}; c.t = val;
        ['s', 's2', 'fi', 'wl', 'py'].forEach(k => delete c[k]); Object.assign(c, opDefaults(val));
        if (/^(RSCE|RWCE)$/.test(val) || SEI_T.test(val)) c.v = 0;
        else if ((O.OPS[val] || {}).m === '=' && M && !M.err.length) { const v = opNow(c, {}); if (isFinite(v)) c.v = +v.toPrecision(6); }
        else if (old.m !== (O.OPS[val] || {}).m) c.v = 0;
      }
      else if (f === 'cfg') c.cfg = val === 'all' ? 'all' : +val;
      else if (f === 'on') { if (el.checked) delete c.off; else c.off = true; }
      else c[f] = parseNum(val) ?? 0;
    }); break;
    case 'sp': commit(s => { s.opt.spot = s.opt.spot || {}; if (p[1] === 'on') s.opt.spot.on = el.checked; else s.opt.spot.w = Math.max(0, parseNum(val) ?? 1); }); break;
    case 'bon': commit(s => { s.opt.bounds = s.opt.bounds || {}; s.opt.bounds.on = val === '1'; }); break;
    case 'b': commit(s => { s.opt.bounds = s.opt.bounds || {}; s.opt.bounds[p[1]] = parseNum(val) ?? 0; }); break;
  }
});
$('ebody').addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
    e.preventDefault();
    const k = e.target.dataset.k; if (!k) return;
    e.target.blur();
    const p = k.split(':');
    if (/^[rtmk]$|^sd$/.test(p[0]) && ui.e === 'lens') {   // Enter: move to the next row
      const nk = p[0] + ':' + (+p[1] + 1);
      setTimeout(() => { const n = document.querySelector(`[data-k="${nk}"]`); if (n) { n.focus(); n.select && n.select(); } }, 20);
    }
  }
});
$('ebody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sel != null) { ui.sel = +b.dataset.sel; renderEdit(); return; }
  if (b.dataset.v) { toggleVar(b.dataset.v); return; }
  if (b.dataset.wp) { const w = WPRE[b.dataset.wp]; commit(s => { s.waves = w.map(x => ({ l: x[0], w: x[1] })); s.prim = Math.floor((w.length - 1) / 2); }); return; }
  if (b.dataset.mcs) { const si = +b.dataset.mcs; commit(s => { const mc = s.mc, j = mc.surfs.indexOf(si); if (j >= 0) { mc.surfs.splice(j, 1); mc.cfgs.forEach(c => { c.t.splice(j, 1); (c.vt || []).splice(j, 1); }); } else { mc.surfs.push(si); mc.cfgs.forEach(c => { c.t.push(s.surfaces[si].t); c.vt = c.vt || []; c.vt.push(false); }); } }); return; }
  const d = b.dataset.do; if (!d) return;
  const [cmd, arg] = d.split(':'); const i = +arg;
  const N = sys.surfaces.length, sel = ui.sel;
  switch (cmd) {
    case 'insB': case 'insA': {
      let at = cmd === 'insB' ? sel : sel + 1;
      at = Math.max(1, Math.min(N - 1, at));
      commit(s => { s.surfaces.splice(at, 0, { r: 0, t: 5, mat: '' }); shiftMc(at, 1); });
      ui.sel = at; break;
    }
    case 'del':
      if (sel <= 0 || sel >= N - 1) return toast('Object and image surfaces cannot be deleted');
      if (N <= 3) return toast('At least one surface must remain');
      commit(s => {
        const wasStop = s.surfaces[sel].stop;
        s.surfaces.splice(sel, 1);
        if (s.mc) { const j = s.mc.surfs.indexOf(sel); if (j >= 0) { s.mc.surfs.splice(j, 1); s.mc.cfgs.forEach(c => { c.t.splice(j, 1); (c.vt || []).splice(j, 1); }); } shiftMc(sel + 1, -1); }
        if (wasStop) s.surfaces[Math.min(sel, s.surfaces.length - 2)].stop = true;
      });
      ui.sel = Math.min(sel, sys.surfaces.length - 2); renderEdit(); break;
    case 'stop': if (sel <= 0 || sel >= N - 1) return toast('Select a surface'); commit(s => s.surfaces.forEach((x, j) => x.stop = j === sel)); break;
    case 'allR': commit(s => s.surfaces.forEach((x, j) => { if (j > 0 && j < N - 1 && !(s.surfaces[j].mat === 'MIRROR' && false)) x.vr = true; })); break;
    case 'noV': commit(s => { s.surfaces.forEach(x => { delete x.vr; delete x.vt; delete x.vk; delete x.va; delete x.vd; }); if (s.mc) s.mc.cfgs.forEach(c => c.vt = c.t.map(() => false)); }); break;
    case 'fadd': if (sys.fields.list.length >= 8) return toast('At most 8 fields'); commit(s => { const l = s.fields.list; l.push({ v: l.length ? +l[l.length - 1].v : 0, w: 1 }); }); break;
    case 'fdel': if (sys.fields.list.length <= 1) return; commit(s => s.fields.list.splice(i, 1)); break;
    case 'fstd': { const mx = Math.max(...sys.fields.list.map(f => Math.abs(f.v))) || 10; commit(s => { s.fields.list = [0, 0.7, 1].map(k => ({ v: +(k * mx).toPrecision(6), w: 1 })); }); break; }
    case 'wadd': if (sys.waves.length >= 12) return; commit(s => s.waves.push({ l: +s.waves[s.waves.length - 1].l, w: 1 })); break;
    case 'wdel': if (sys.waves.length <= 1) return; commit(s => { s.waves.splice(i, 1); if (s.prim >= s.waves.length) s.prim = s.waves.length - 1; }); break;
    case 'cmadd': commit(s => { s.mats = s.mats || []; s.mats.push({ name: 'GLASS' + (s.mats.length + 1), type: 'model', nd: 1.6, vd: 40 }); }); break;
    case 'cmdel': commit(s => s.mats.splice(i, 1)); break;
    case 'mcon': commit(s => { s.mc = { surfs: [], active: 0, cfgs: [{ name: 'Position 1', t: [], vt: [] }, { name: 'Position 2', t: [], vt: [] }] }; }); break;
    case 'mcoff': commit(s => { if (s.mc) s.mc.surfs.forEach((si, j) => s.surfaces[si].t = +s.mc.cfgs[s.mc.active || 0].t[j]); delete s.mc; }); break;
    case 'mcadd': commit(s => { const c = s.mc.cfgs[s.mc.active || 0]; s.mc.cfgs.push({ name: 'Position ' + (s.mc.cfgs.length + 1), t: c.t.slice(), vt: (c.vt || []).slice(), fmax: c.fmax, ap: c.ap }); }); break;
    case 'mcdel': if (sys.mc.cfgs.length <= 1) return toast('At least one configuration must remain'); commit(s => { s.mc.cfgs.splice(i, 1); s.mc.active = Math.min(s.mc.active || 0, s.mc.cfgs.length - 1); }); break;
    case 'cadd': commit(s => { s.opt.cons = s.opt.cons || []; s.opt.cons.push({ t: 'EFL', v: P && isFinite(P.efl) ? +P.efl.toFixed(3) : 50, w: 1 }); }); break;
    case 'cdel': commit(s => s.opt.cons.splice(i, 1)); break;
    case 'cup': if (i > 0) commit(s => { const c = s.opt.cons; [c[i - 1], c[i]] = [c[i], c[i - 1]]; }); break;
    case 'ctgt': commit(s => { const ctx = {}; s.opt.cons.forEach(c => { if ((O.OPS[c.t] || {}).m !== '=') return; const v = opNow(c, ctx); if (isFinite(v)) c.v = +v.toPrecision(6); }); }); break;
    case 'oglob': startOpt('global'); break;
    case 'plon': {
      if (sel <= 0 || sel >= N - 1) return;
      commit(s => { const S = s.surfaces[sel]; S.pf = 100; S.r = 0; S.k = 0; ['a', 'va', 'vr', 'vk', 'dif', 'vd'].forEach(k => delete S[k]); }); break;
    }
    case 'ploff': commit(s => { delete s.surfaces[sel].pf; }); break;
    case 'difon': {
      if (sel <= 0 || sel >= N - 1) return;
      const sd = SD && SD[sel] ? +SD[sel].toPrecision(3) : 10;
      commit(s => { s.surfaces[sel].dif = { m: 1, R: sd, p: [0] }; }); break;
    }
    case 'difoff': commit(s => { delete s.surfaces[sel].dif; delete s.surfaces[sel].vd; }); break;
    case 'orun': startOpt('full'); break;
    case 'ofocus': startOpt('focus'); break;
    case 'ostop': if (opRun) opRun.stop = true; break;
  }
});
function toggleVar(key) {
  const p = key.split(':'), i = +p[1];
  commit(s => {
    if (p[0] === 'r') s.surfaces[i].vr = !s.surfaces[i].vr;
    else if (p[0] === 't') s.surfaces[i].vt = !s.surfaces[i].vt;
    else if (p[0] === 'k') s.surfaces[i].vk = !s.surfaces[i].vk;
    else if (p[0] === 'a') { const S = s.surfaces[i]; S.va = S.va || []; S.va[+p[2]] = !S.va[+p[2]]; S.a = S.a || []; while (S.a.length <= +p[2]) S.a.push(0); }
    else if (p[0] === 'd') { const S = s.surfaces[i]; S.vd = S.vd || []; S.vd[+p[2]] = !S.vd[+p[2]]; const q = S.dif.p; while (q.length <= +p[2]) q.push(0); }
    else if (p[0] === 'mct') { const c = s.mc.cfgs[i]; c.vt = c.vt || []; c.vt[+p[2]] = !c.vt[+p[2]]; }
  });
}

/* ---------- running the optimizer ---------- */
function startOpt(mode) {
  if (opRun || !M) return;
  if (M.err.length) return toast(M.err[0]);
  let work = O.clone(sys), vars, opts;
  const N = work.surfaces.length;
  if (mode === 'focus' && M.afocal) return toast('Afocal mode: mark the eyepiece spacing with V and press Optimize to collimate');
  if (mode === 'focus') {
    const mcS = work.mc ? work.mc.surfs : [];
    if (work.surfaces[N - 2].ts === 'f') work.surfaces[N - 2].ts = '';
    if (mcS.includes(N - 2)) vars = work.mc.cfgs.map((c, ci) => ({ k: 'm', ci, j: mcS.indexOf(N - 2) }));
    else vars = [{ k: 't', i: N - 2 }];
    opts = { cons: [], bounds: { on: false } };
  } else {
    vars = O.collectVars(work);
    if (!vars.length) return toast('No variables — mark them with the V buttons in the table');
    opts = { cons: (work.opt.cons || []), bounds: work.opt.bounds || {}, spot: work.opt.spot || {} };
  }
  let op;
  try { op = new O.Optimizer(work, opts, vars); } catch (e) { console.error(e); return toast('Optimization could not start'); }
  opRun = { op, before: JSON.stringify(sys), stop: false, best: op.f, noImp: 0, rms0: op.rms, mode, max: mode === 'focus' ? 30 : 400, last: 0, hist: [op.f] };
  if (mode === 'global') Object.assign(opRun, { max: Infinity, trials: 0, bestSys: O.clone(work), bestF: op.f, bestRms: op.rms, bestMerit: op.merit(), f0: op.f, opts, vars, tIt: 0 });
  ui.e = mode === 'focus' ? ui.e : 'opt'; renderEdit();
  setTimeout(optLoop, 10);
}
// global search: local DLS until it stalls, keep the best, kick the best to a random nearby start, repeat
function globLoop(r) {
  const t0 = performance.now();
  while (performance.now() - t0 < 60) {
    let stalled = false;
    try { r.op.step(); } catch (e) { console.error(e); stalled = true; }
    r.tIt++;
    if (r.op.f < r.best * (1 - 1e-7)) { r.best = r.op.f; r.noImp = 0; } else r.noImp++;
    r.hist.push(r.op.f);
    const H = r.hist; if (H.length > 10 && H[H.length - 11] - H[H.length - 1] < 1e-3 * H[H.length - 11]) stalled = true;
    if (stalled || r.noImp >= 6 || r.tIt >= 80) {
      if (r.op.f < r.bestF * (1 - 1e-6)) { r.bestF = r.op.f; r.bestSys = O.clone(r.op.sys); r.bestRms = r.op.rms; r.bestMerit = r.op.merit(); r.found = (r.found || 0) + 1; }
      r.trials++;
      const work = O.clone(r.bestSys), scale = [0.15, 0.4, 0.8, 1.5][r.trials % 4];
      O.perturbVars(work, r.vars, scale);
      try { r.op = new O.Optimizer(work, r.opts, r.vars); } catch (e) { r.op = new O.Optimizer(O.clone(r.bestSys), r.opts, r.vars); }
      r.best = r.op.f; r.noImp = 0; r.hist = [r.op.f]; r.tIt = 0;
      if (r.trials >= 500) { r.stop = true; break; }
    }
  }
  const now = performance.now();
  if (now - r.last > 400) {
    r.last = now;
    const keepAct = sys.mc ? sys.mc.active : 0;
    sys = O.clone(r.bestSys); if (sys.mc) sys.mc.active = keepAct;
    recompute();
    const m = $('oMerit'); if (m) { m.textContent = r.bestMerit.toExponential(3); $('oRms').textContent = um(r.bestRms); $('oIt').textContent = r.trials; }
  }
}
function optLoop() {
  const r = opRun; if (!r) return;
  if (r.mode === 'global') { if (r.stop) return optFinish(); globLoop(r); setTimeout(optLoop, 0); return; }
  if (r.stop || r.op.iter >= r.max || r.noImp >= (r.mode === 'focus' ? 3 : 10)) return optFinish();
  const t0 = performance.now();
  while (performance.now() - t0 < 60) {
    try { r.op.step(); } catch (e) { console.error(e); r.stop = true; break; }
    if (r.op.f < r.best * (1 - 1e-7)) { r.best = r.op.f; r.noImp = 0; } else r.noImp++;
    r.hist.push(r.op.f);
    // less than 0.05% improvement over the last 12 iterations → converged
    const H = r.hist; if (H.length > 12 && H[H.length - 13] - H[H.length - 1] < 5e-4 * H[H.length - 13]) r.noImp = 99;
    if (r.noImp >= 10 || r.op.iter >= r.max) break;
  }
  const now = performance.now();
  if (now - r.last > 250) {
    r.last = now;
    const keepAct = sys.mc ? sys.mc.active : 0;
    sys = O.clone(r.op.sys); if (sys.mc) sys.mc.active = keepAct;
    recompute();
    const m = $('oMerit'); if (m) { m.textContent = r.op.merit().toExponential(3); $('oRms').textContent = um(r.op.rms); $('oIt').textContent = r.op.iter; }
  }
  setTimeout(optLoop, 0);
}
function optFinish() {
  const r = opRun; opRun = null;
  const keepAct = sys.mc ? sys.mc.active : 0;
  undo.push(r.before); redo.length = 0;
  sys = O.normalize(O.clone(r.mode === 'global' ? r.bestSys : r.op.sys)); if (sys.mc) sys.mc.active = keepAct;
  persist(); recompute(); renderEdit();
  if (r.mode === 'global') return toast('Global search: ' + r.trials + ' trials, ' + (r.found || 0) + ' improvements · merit ' + (Math.sqrt(r.f0 / Math.max(1, r.op.r.length))).toExponential(2) + ' → ' + r.bestMerit.toExponential(2) + ' · RMS ' + um(r.rms0) + ' → ' + um(r.bestRms) + ' ' + uS());
  toast((r.mode === 'focus' ? 'Focus adjusted' : 'Optimization finished') + ': RMS ' + um(r.rms0) + ' → ' + um(r.op.rms) + ' ' + uS() + ' (' + r.op.iter + ' iterations)');
}

/* ====================== ANALYSES ====================== */
function prep(c) {
  const dpr = Math.min(3, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w, h };
}
function nice(min, max, n) {
  if (!(max > min)) { max = min + 1; }
  const span = max - min, raw = span / (n || 5), mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
  const st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const t = []; for (let v = Math.ceil(min / st - 1e-9) * st; v <= max + st * 1e-9; v += st) t.push(Math.abs(v) < st * 1e-9 ? 0 : v);
  return t;
}
const tf = v => { const a = Math.abs(v); return a === 0 ? '0' : a >= 1000 || a < 0.001 ? v.toExponential(1) : String(+v.toPrecision(4)); };
function plot(c, o) {
  const { g, w, h } = prep(c);
  const L = o.L ?? 50, R = 10, T = 12, B = o.xl ? 34 : 20;
  const pw = w - L - R, ph = h - T - B;
  const [x0, x1] = o.x, [y0, y1] = o.y;
  const X = v => L + (v - x0) / (x1 - x0) * pw, Y = v => T + (1 - (v - y0) / (y1 - y0)) * ph;
  g.font = '11px Inter,system-ui,sans-serif'; g.lineWidth = 1;
  g.strokeStyle = C.line; g.fillStyle = C.mute;
  g.textAlign = 'center'; g.textBaseline = 'top';
  nice(x0, x1, o.nx || 5).forEach(v => { const xx = X(v); g.globalAlpha = v === 0 ? 1 : 0.6; g.beginPath(); g.moveTo(xx, T); g.lineTo(xx, T + ph); g.stroke(); g.globalAlpha = 1; g.fillText(tf(v), xx, T + ph + 4); });
  g.textAlign = 'right'; g.textBaseline = 'middle';
  nice(y0, y1, o.ny || 5).forEach(v => { const yy = Y(v); g.globalAlpha = v === 0 ? 1 : 0.6; g.beginPath(); g.moveTo(L, yy); g.lineTo(L + pw, yy); g.stroke(); g.globalAlpha = 1; g.fillText(tf(v), L - 5, yy); });
  g.strokeStyle = C.mute; g.strokeRect(L, T, pw, ph);
  if (o.xl) { g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(o.xl, L + pw / 2, h - 2); }
  if (o.yl) { g.save(); g.translate(11, T + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.yl, 0, 0); g.restore(); }
  g.save(); g.beginPath(); g.rect(L, T, pw, ph); g.clip();
  (o.series || []).forEach(s => {
    g.strokeStyle = s.c; g.lineWidth = s.w || 1.6; g.setLineDash(s.d || []);
    g.beginPath(); let pen = false;
    for (let k = 0; k < s.x.length; k++) {
      const a = s.x[k], b = s.y[k]; if (a == null || b == null || !isFinite(a) || !isFinite(b)) { pen = false; continue; }
      if (!pen) { g.moveTo(X(a), Y(b)); pen = true; } else g.lineTo(X(a), Y(b));
    }
    g.stroke(); g.setLineDash([]);
  });
  (o.pts || []).forEach(s => { g.fillStyle = s.c; const r = s.r || 1.5; for (const p of s.p) g.fillRect(X(p[0]) - r / 2, Y(p[1]) - r / 2, r, r); });
  (o.circ || []).forEach(s => { g.strokeStyle = s.c; g.lineWidth = 1; g.beginPath(); g.ellipse(X(s.x), Y(s.y), Math.abs(X(s.x + s.r) - X(s.x)), Math.abs(Y(s.y + s.r) - Y(s.y)), 0, 0, 7); g.stroke(); });
  g.restore();
  return { X, Y, g };
}
const absMax = (arrs) => { let m = 0; arrs.forEach(a => a.forEach(v => { if (v != null && isFinite(v)) m = Math.max(m, Math.abs(v)); })); return m || 1e-3; };

function legendWaves() { return `<div class="legend">${sys.waves.map((w, i) => `<span><i style="background:${wcol(i)}"></i>${fmt(w.l, 5)} µm${i === sys.prim ? ' (primary)' : ''}</span>`).join('')}</div>`; }

function renderAna() {
  readColors();
  document.querySelectorAll('#atabs button').forEach(b => b.classList.toggle('on', b.dataset.a === ui.a));
  const bar = $('abar'), body = $('abody');
  if (!M || M.err.length) { bar.innerHTML = ''; bar.dataset.a = ''; body.innerHTML = `<div class="box" style="margin:12px">${M ? M.err.map(esc).join('<br>') : 'The system could not be computed.'}</div>`; return; }
  // keep the bar alive while one of its inputs is being edited (the iPad keyboard resizes the page)
  const keep = bar.dataset.a === ui.a && bar.contains(document.activeElement) && document.activeElement !== document.body;
  const tgt = keep ? document.createElement('div') : bar;
  bar.dataset.a = ui.a;
  try {
    ({ layout: anaLayout, spot: anaSpot, fan: anaFan, opd: anaOpd, mtf: anaMtf, field: anaField, seidel: anaSeidel, data: anaData })[ui.a](tgt, body);
  } catch (e) { console.error(e); body.innerHTML = `<div class="box" style="margin:12px">Analysis failed: ${esc(e.message)}</div>`; }
}
$('atabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui.a = b.dataset.a; saveUI(); renderAna(); });
$('abar').addEventListener('change', e => {
  const k = e.target.dataset.u; if (!k) return;
  const v = e.target.type === 'checkbox' ? e.target.checked : parseNum(e.target.value);
  ui[k] = Number.isNaN(v) || v == null ? 0 : v; saveUI(); renderAna();
});

/* ---- Layout ---- */
function anaLayout(bar, body) {
  bar.innerHTML = `<label>Rays/field <input type="number" min="1" max="21" enterkeyhint="done" data-u="nrays" value="${ui.nrays}"></label><label><input type="checkbox" data-u="labels"${ui.labels ? ' checked' : ''}> Surface no.</label><button id="lReset">Fit</button>`;
  body.innerHTML = `<div class="cv"><canvas id="lc" aria-label="Lens layout"></canvas></div><div class="hint">Drag: pan · pinch / wheel: zoom</div>`;
  $('lReset').onclick = () => { view = null; drawLayout(); };
  const c = $('lc'); bindPanZoom(c); drawLayout();
}
let layoutCache = null;
function layoutGeom() {
  const N = M.N, rays = O.layoutRays(M, Math.max(1, Math.min(21, ui.nrays | 0 || 7)));
  let zmin = Infinity, zmax = -Infinity, ymax = 0;
  for (let i = 1; i < N; i++) { const z = M.z[i]; zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); ymax = Math.max(ymax, SD[i] || 0); }
  for (let i = 1; i < N - 1; i++) { const sg = O.sagAt(M.s[i], SD[i] || 0); if (isFinite(sg)) { zmin = Math.min(zmin, M.z[i] + sg); zmax = Math.max(zmax, M.z[i] + sg); } }
  const span = Math.max(zmax - zmin, ymax * 2, 1);
  let zs = zmin - 0.18 * span;
  if (!M.objInf && M.z[0] > zmin - 2.5 * span) zs = M.z[0];
  return { rays, zmin, zmax, ymax, span, zs };
}
function drawLayout() {
  const c = $('lc'); if (!c || !M || !SD) return;
  const { g, w, h } = prep(c);
  const G = layoutGeom(), N = M.N;
  const z0 = Math.min(G.zs, G.zmin), z1 = G.zmax;
  if (!view) { const s = Math.min((w - 40) / (z1 - z0 || 1), (h - 40) / (2 * G.ymax * 1.15 || 1)); view = { s, ox: (w - (z1 - z0) * s) / 2 - z0 * s, oy: h / 2 }; }
  const X = z => view.ox + z * view.s, Y = y => view.oy - y * view.s;
  g.clearRect(0, 0, w, h);
  // axis
  g.strokeStyle = C.mute; g.setLineDash([6, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); g.setLineDash([]);
  const prof = (i, H, hcap) => { const pts = [], n = 40; for (let k = 0; k <= n; k++) { const y = -H + 2 * H * k / n, yy = Math.min(Math.abs(y), hcap) * Math.sign(y); let sg = O.sagAt(M.s[i], yy); if (!isFinite(sg)) sg = O.sagAt(M.s[i], hcap * 0.999) || 0; pts.push([M.z[i] + sg, y]); } return pts; };
  // glass elements
  for (let i = 1; i < N - 1; i++) {
    const s = M.s[i];
    if (s.mirror) {
      const H = SD[i] || 0, pts = prof(i, H, H);
      g.strokeStyle = C.blue; g.lineWidth = 3; g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke();
      g.lineWidth = 1; const dir = M.sgn[i - 1] > 0 ? 1 : -1;
      for (let k = 0; k < pts.length; k += 3) { const p = pts[k]; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); g.lineTo(X(p[0]) + dir * 6, Y(p[1]) - 4); g.stroke(); }
      continue;
    }
    if (!s.mat.air && i + 1 < N) {
      const h1 = SD[i] || 0, h2 = SD[i + 1] || 0, H = Math.max(h1, h2);
      const a = prof(i, H, h1), b = prof(i + 1, H, h2).reverse();
      g.fillStyle = C.glass; g.strokeStyle = C.blue; g.lineWidth = 1.3;
      g.beginPath(); a.concat(b).forEach((p, k) => k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); g.fill(); g.stroke();
    } else if (s.mat.air && (i === 1 || M.s[i - 1].mat.air || M.s[i - 1].mirror) && !s.stop) {
      const H = SD[i] || 0, pts = prof(i, H, H);
      g.strokeStyle = C.mute; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke(); g.setLineDash([]);
    }
  }
  // diffractive surfaces: red dotted overlay
  for (let i = 1; i < N - 1; i++) if (M.s[i].dif) {
    const H = SD[i] || 0, pts = prof(i, H, H);
    g.strokeStyle = C.red; g.lineWidth = 2; g.setLineDash([2, 3]); g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(X(p[0]) + 2, Y(p[1])) : g.moveTo(X(p[0]) + 2, Y(p[1]))); g.stroke(); g.setLineDash([]);
  }
  // ideal lenses: a line with arrow heads (outward = positive, inward = negative)
  for (let i = 1; i < N - 1; i++) if (M.s[i].pf) {
    const H = SD[i] || 1, z = X(M.z[i]), e = 7, d = M.s[i].pf > 0 ? 1 : -1;
    g.strokeStyle = C.ink; g.lineWidth = 1.6; g.beginPath(); g.moveTo(z, Y(H)); g.lineTo(z, Y(-H));
    [[Y(H), -1], [Y(-H), 1]].forEach(([yy, s]) => { g.moveTo(z - e, yy - s * d * e); g.lineTo(z, yy); g.lineTo(z + e, yy - s * d * e); });
    g.stroke();
  }
  // stop
  { const i = M.stop, z = M.z[i] + (O.sagAt(M.s[i], M.Rs) || 0), r = M.Rs, e = Math.min(Math.max(r * 0.12, 8 / view.s), 22 / view.s);
    g.strokeStyle = C.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(z), Y(r)); g.lineTo(X(z), Y(r + e)); g.moveTo(X(z), Y(-r)); g.lineTo(X(z), Y(-r - e)); g.stroke(); }
  // image
  { const i = N - 1, H = SD[i] || 1, pts = prof(i, H, H); g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke(); }
  // rays
  g.lineWidth = 1;
  G.rays.forEach(r => {
    if (!r.pts.length && !r.start) return;
    g.strokeStyle = fcol(r.fi); g.globalAlpha = 0.85; g.beginPath();
    const p = r.start;
    if (p) { let zS = G.zs; if (!M.objInf && zS === M.z[0]) { g.moveTo(X(p[2]), Y(p[1])); } else { const t = Math.abs(p[5]) > 1e-9 ? (zS - p[2]) / p[5] : 0; g.moveTo(X(p[2] + t * p[5]), Y(p[1] + t * p[4])); } }
    const n = r.ok ? r.pts.length / 3 : r.pts.length / 3, lim = r.vig > 0 ? Math.min(n, r.vig) : n;
    for (let k = 0; k < lim; k++) g.lineTo(X(r.pts[3 * k]), Y(r.pts[3 * k + 1]));
    g.stroke(); g.globalAlpha = 1;
  });
  // surface numbers
  if (ui.labels) {
    g.fillStyle = C.mute; g.font = '11px Inter,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (let i = 1; i < N - 1; i++) { const H = SD[i] || 0, z = M.z[i] + (O.sagAt(M.s[i], H) || 0); g.fillText(i === M.stop ? 'STO' : String(i), X(z), Y(Math.max(H, M.Rs)) - 10); }
  }
  // scale bar
  { const tgt = 120 / view.s, mag = Math.pow(10, Math.floor(Math.log10(tgt))), st = [1, 2, 5, 10].map(k => k * mag).filter(v => v <= tgt).pop() || mag;
    const x = 14, y = h - 16; g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + st * view.s, y); g.stroke();
    g.fillStyle = C.ink; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(tf(st) + ' mm', x, y - 4); }
  // field colors
  g.textAlign = 'left'; g.textBaseline = 'top';
  M.fields.forEach((f, i) => { g.fillStyle = fcol(i); g.fillRect(14, 12 + i * 16, 14, 3); g.fillStyle = C.mute; g.fillText(fieldLabel(f.v), 34, 6 + i * 16); });
}
function bindPanZoom(c) {
  const pts = new Map(); let last = null;
  const zoomAt = (cx, cy, k) => { if (!view) return; view.ox = cx - (cx - view.ox) * k; view.oy = cy - (cy - view.oy) * k; view.s *= k; drawLayout(); };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); last = null; });
  c.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !view) return;
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pts.size === 1) { view.ox += e.offsetX - prev[0]; view.oy += e.offsetY - prev[1]; drawLayout(); }
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (last) { view.ox += mx - last.mx; view.oy += my - last.my; zoomAt(mx, my, d / last.d); }
      last = { d, mx, my };
    }
  });
  const up = e => { pts.delete(e.pointerId); last = null; };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  c.addEventListener('dblclick', () => { view = null; drawLayout(); });
}

/* ---- Spot ---- */
function anaSpot(bar, body) {
  bar.innerHTML = `<label>Rings <input type="number" min="2" max="16" enterkeyhint="done" data-u="rings" value="${ui.rings}"></label><label>Scale (${uS()}, 0=auto) <input type="number" min="0" enterkeyhint="done" data-u="spotScale" value="${ui.spotScale}"></label>`;
  const rings = Math.max(2, Math.min(16, ui.rings | 0 || 6));
  const sp = M.fields.map((f, i) => O.spot(M, i, rings));
  const airy = 1.22 * M.waves[M.prim] * 1e-3 * (isFinite(P.wfno) ? P.wfno : 1);
  let sc = ui.spotScale > 0 ? ui.spotScale * 1e-3 : Math.max(airy * 1.2, ...sp.map(s => (s.geo || 0) + Math.hypot(s.cx || 0, s.cy || 0))) * 1.08;
  const k = 1000, scu = sc * k;
  body.innerHTML = legendWaves() + `<div class="grid">${sp.map((s, i) => `<div class="card"><h4>${fieldLabel(M.fields[i].v)}<span>RMS ${um(s.rms)} · GEO ${um(s.geo)} ${uS()}</span></h4><canvas id="sp${i}"></canvas><div class="small mute">${AF() ? 'Chief ray angle' : 'Chief ray y'} = ${s.chief ? fx(s.chief[1], 4) : '—'} ${uL()}${s.vig ? ` · vignetted ${Math.round(100 * s.vig / s.n)}%` : ''}</div></div>`).join('')}</div>
    <p class="small mute" style="padding:0 12px">Box ±${um(sc)} ${uS()}, relative to the primary chief ray. Circle: Airy disk (radius ${um(airy)} ${uS()}, primary λ, ${AF() ? '1.22 λ / exit beam diameter' : 'working F/#'}).${AF() ? ' Afocal: angles of the output rays (tan), relative to the chief ray.' : ''}</p>`;
  sp.forEach((s, i) => {
    plot($('sp' + i), { x: [-scu, scu], y: [-scu, scu], L: 44, xl: uS(), pts: s.waves.map((arr, w) => ({ c: wcol(w), p: arr.map(q => [q[0] * k, q[1] * k]), r: 1.8 })), circ: [{ x: s.cx * k, y: s.cy * k, r: airy * k, c: C.ink }] });
  });
}
/* ---- Ray fan ---- */
function fanCards(kind, data, scale, unit, conv) {
  const mx = scale > 0 ? scale : absMax(data.flatMap(d => [...d.T, ...d.S])) * conv * 1.1;
  return { mx, html: data.map((d, i) => `<div class="card wide"><h4>${fieldLabel(M.fields[i].v)}<span>left: tangential · right: sagittal</span></h4><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><canvas id="${kind}t${i}" style="aspect-ratio:1/1"></canvas><canvas id="${kind}s${i}" style="aspect-ratio:1/1"></canvas></div></div>`).join('') };
}
function anaFan(bar, body) {
  bar.innerHTML = `<label>Scale (${uS()}, 0=auto) <input type="number" min="0" enterkeyhint="done" data-u="fanScale" value="${ui.fanScale}"></label>`;
  const data = M.fields.map((f, i) => O.rayFan(M, i, 41));
  const { mx, html } = fanCards('rf', data, ui.fanScale, 'µm', 1000);
  body.innerHTML = legendWaves() + `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${html}</div><p class="small mute" style="padding:0 12px">Vertical axis: ${AF() ? 'angular ray error of the output beam (µrad)' : 'transverse ray error at the image (µm)'}, relative to the primary chief ray. Horizontal axis: normalized pupil coordinate.</p>`;
  data.forEach((d, i) => {
    plot($('rft' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Py', series: d.T.map((arr, w) => ({ x: d.p, y: arr.map(v => v == null ? null : v * 1000), c: wcol(w) })) });
    plot($('rfs' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Px', series: d.S.map((arr, w) => ({ x: d.p, y: arr.map(v => v == null ? null : v * 1000), c: wcol(w) })) });
  });
}
function anaOpd(bar, body) {
  bar.innerHTML = `<label>Scale (waves, 0=auto) <input type="number" min="0" step="0.1" enterkeyhint="done" data-u="opdScale" value="${ui.opdScale}"></label>`;
  const data = M.fields.map((f, i) => O.opdFan(M, i, 41));
  const ws = M.fields.map((f, i) => O.wavefrontStats(M, i, 20));
  const mx = ui.opdScale > 0 ? ui.opdScale : absMax(data.flatMap(d => [...d.T, ...d.S])) * 1.1;
  body.innerHTML = legendWaves() + `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${data.map((d, i) => `<div class="card wide"><h4>${fieldLabel(M.fields[i].v)}<span>${ws[i] ? `RMS ${ws[i].rms.toFixed(3)} λ · P-V ${ws[i].pv.toFixed(2)} λ · Strehl ≈ ${ws[i].strehl.toFixed(2)}` : ''}</span></h4><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><canvas id="opt${i}" style="aspect-ratio:1/1"></canvas><canvas id="ops${i}" style="aspect-ratio:1/1"></canvas></div></div>`).join('')}</div>
   <p class="small mute" style="padding:0 12px">Optical path difference (waves), relative to the ${AF() ? 'plane wave along the chief ray (afocal)' : 'chief-ray reference sphere'}. RMS / P-V / Strehl are for the primary wavelength (Strehl by the Maréchal approximation).</p>`;
  data.forEach((d, i) => {
    plot($('opt' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Py', series: d.T.map((arr, w) => ({ x: d.p, y: arr, c: wcol(w) })) });
    plot($('ops' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Px', series: d.S.map((arr, w) => ({ x: d.p, y: arr, c: wcol(w) })) });
  });
}
/* ---- MTF ---- */
function anaMtf(bar, body) {
  bar.innerHTML = `<label>Max frequency (${uF()}, 0=auto) <input type="number" min="0" enterkeyhint="done" data-u="mtfMax" value="${ui.mtfMax}"></label><label>Sampling <select data-u="mtfGrid"><option value="32"${ui.mtfGrid != 64 ? ' selected' : ''}>32×32</option><option value="64"${ui.mtfGrid == 64 ? ' selected' : ''}>64×64</option></select></label>`;
  const grid = ui.mtfGrid == 64 ? 64 : 32;
  const res = M.fields.map((f, i) => O.mtf(M, i, { grid, maxF: ui.mtfMax }));
  let fmax = ui.mtfMax;
  if (!(fmax > 0)) {   // auto: a little past where the curves die out, at most the cutoff
    const cut = Math.max(...res.map(r => r.cutoff || 0)), nu = res[0].nu;
    let kLast = 0;
    for (let k = 0; k < nu.length; k++) if (res.some(r => r.T[k] > 0.03 || r.S[k] > 0.03)) kLast = k;
    const raw = Math.min(cut, Math.max(nu[kLast] * 1.25, cut * 0.08));
    const mag = Math.pow(10, Math.floor(Math.log10(raw))); fmax = Math.ceil(raw / mag * 2) / 2 * mag;
    fmax = Math.min(fmax, Math.ceil(cut));
    res.forEach(r => { const n = r.nu.findIndex(v => v > fmax); if (n > 0) ['nu', 'T', 'S', 'DL'].forEach(k => r[k] = r[k].slice(0, n + 1)); });
  }
  const dW = Math.max(...res.map(r => r.dWmax || 0));
  const at = res.map(r => { const tgt = fmax / 2; let k = r.nu.findIndex(v => v >= tgt); if (k < 0) k = r.nu.length - 1; return [r.nu[k], r.T[k], r.S[k]]; });
  const warn = dW > 0.5 ? `<div class="box" style="margin:10px 12px 0;border-color:var(--red)"><b>Undersampled:</b> neighbouring pupil points differ by up to ${dW.toFixed(1)} waves of OPD${grid === 32 ? ' — switch sampling to 64×64' : ''}. When aberrations are far above the diffraction limit, the MTF is really set geometrically, as in the spot diagram; ignore the ripples at high frequencies.</div>` : '';
  body.innerHTML = `<div class="legend">${M.fields.map((f, i) => `<span><i style="background:${fcol(i)}"></i>${fieldLabel(f.v)}</span>`).join('')}<span><i style="background:${C.ink}"></i>Diffraction limit</span><span>solid: T · dashed: S</span></div>${warn}
    <div style="padding:10px"><canvas id="mtfc" style="aspect-ratio:16/10;max-height:70vh"></canvas></div>
    <table class="t" style="margin:0 12px 12px;width:auto"><thead><tr><th>Field</th><th class="r">Frequency</th><th class="r">MTF T</th><th class="r">MTF S</th></tr></thead><tbody>${at.map((a, i) => `<tr><td>${fieldLabel(M.fields[i].v)}</td><td class="r">${fx(a[0], AF() ? 2 : 1)} ${uF()}</td><td class="r">${fx(a[1], 3)}</td><td class="r">${fx(a[2], 3)}</td></tr>`).join('')}</tbody></table>
    <p class="small mute" style="padding:0 12px">FFT-based polychromatic (wavelength-weighted) MTF. Cutoff frequency ${fx(Math.max(...res.map(r => r.cutoff || 0)), AF() ? 2 : 0)} ${uF()}.${AF() ? ' Afocal: angular frequency of the output beam.' : ''} For off-axis fields the pupil scaling is taken from real rays.</p>`;
  const series = [];
  res.forEach((r, i) => { series.push({ x: r.nu, y: r.T, c: fcol(i) }); series.push({ x: r.nu, y: r.S, c: fcol(i), d: [6, 4] }); });
  series.push({ x: res[0].nu, y: res[0].DL, c: C.ink, w: 1.2, d: [2, 3] });
  plot($('mtfc'), { x: [0, fmax], y: [0, 1], xl: AF() ? 'Angular frequency (cycles/mrad)' : 'Spatial frequency (lp/mm)', yl: 'Modulation', series, ny: 5 });
}
/* ---- Field curvature / distortion ---- */
function anaField(bar, body) {
  bar.innerHTML = '';
  const fc = O.fieldCurves(M, 25), fm = O.maxField(M) || 1;
  if (M.afocal) [fc.T, fc.S].forEach(A => A.forEach(a => a.forEach((v, j) => { if (v != null) a[j] = 1e3 * (1 / (M.FA + v) - 1 / M.FA); })));   // focus shift of the virtual lens → vergence at the image surface (diopters)
  const mxT = absMax([...fc.T, ...fc.S]) * 1.15, mxD = Math.max(absMax([fc.dist]) * 1.15, 0.01), mxL = absMax([fc.lat.map(v => v == null ? null : v * 1000)]) * 1.15;
  const lab = M.ftype === 'height' ? 'Object height (mm)' : 'Field angle (°)';
  body.innerHTML = legendWaves() + `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">
    <div class="card"><h4>Field curvature<span>solid: T · dashed: S</span></h4><canvas id="fcc"></canvas></div>
    <div class="card"><h4>Distortion<span>max ${fx(fc.dist[fc.dist.length - 1], 3)}%</span></h4><canvas id="fcd"></canvas></div>
    <div class="card"><h4>Lateral color<span>λmin − λmax</span></h4><canvas id="fcl"></canvas></div></div>
    <p class="small mute" style="padding:0 12px">${AF() ? 'Afocal: field curvature as the vergence (diopters, + = converging) of the tangential (T) and sagittal (S) output beams; distortion of the output angle relative to the paraxial angular magnification (tan θ′ vs M·tan θ); lateral color in µrad.' : 'Field curvature: axial position (mm) of the tangential (T) and sagittal (S) foci relative to the image surface. Distortion relative to the paraxial chief-ray height (f·tanθ). Lateral color in µm.'}</p>`;
  const ser = []; fc.T.forEach((a, w) => { ser.push({ x: a, y: fc.f, c: wcol(w) }); ser.push({ x: fc.S[w], y: fc.f, c: wcol(w), d: [6, 4] }); });
  plot($('fcc'), { x: [-mxT, mxT], y: [0, fm], xl: AF() ? 'Vergence (D)' : 'Focus shift (mm)', yl: lab, series: ser, L: 46 });
  plot($('fcd'), { x: [-mxD, mxD], y: [0, fm], xl: 'Distortion (%)', yl: lab, series: [{ x: fc.dist, y: fc.f, c: C.blue }], L: 46 });
  plot($('fcl'), { x: [-mxL, mxL], y: [0, fm], xl: 'Lateral color (' + uS() + ')', yl: lab, series: [{ x: fc.lat.map(v => v == null ? null : v * 1000), y: fc.f, c: C.red }], L: 46 });
}
/* ---- Seidel ---- */
const SKEYS = [['SI', 'Spherical'], ['SII', 'Coma'], ['SIII', 'Astigmatism'], ['SIV', 'Petzval'], ['SV', 'Distortion'], ['CI', 'Axial color'], ['CII', 'Lateral color']];
const SCOL = ['#0b4f8a', '#c1121f', '#2a9d5c', '#c07a00', '#6a4c93', '#1597a5', '#d6336c'];
function anaSeidel(bar, body) {
  bar.innerHTML = '';
  const sd = O.seidel(M), rows = sd.rows.concat([Object.assign({ i: 'Σ' }, sd.sum)]);
  const mx = absMax(rows.map(r => SKEYS.map(k => r[k[0]]))) * 1.1;
  body.innerHTML = `<div class="legend">${SKEYS.map((k, j) => `<span><i style="background:${SCOL[j]}"></i>${k[1]} (${k[0]})</span>`).join('')}</div>
    <div style="padding:10px"><canvas id="sdc" style="aspect-ratio:16/9;max-height:60vh"></canvas></div>
    <div class="tw" style="margin:0 12px 12px"><table class="t"><thead><tr><th>Surface</th>${SKEYS.map(k => `<th class="r">${k[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td>${r.i}</td>${SKEYS.map(k => `<td class="r">${r[k[0]].toExponential(2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small mute" style="padding:0 12px">Third-order Seidel sums (mm, Welford sign convention) for the primary wavelength and maximum field. Conic and A4 contributions are included. Diffractive surfaces use the Sweatt model (their A2 term is included, higher terms are not). Color terms are between the shortest and longest wavelengths.</p>`;
  const c = $('sdc'), { g, w, h } = prep(c), L = 50, T = 10, B = 24, pw = w - L - 10, ph = h - T - B;
  const Y = v => T + ph / 2 - v / mx * ph / 2;
  g.font = '11px Inter,system-ui,sans-serif'; g.strokeStyle = C.line; g.fillStyle = C.mute; g.textAlign = 'right'; g.textBaseline = 'middle';
  nice(-mx, mx, 6).forEach(v => { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + pw, Y(v)); g.stroke(); g.fillText(tf(v), L - 4, Y(v)); });
  const gw = pw / rows.length, bw = Math.max(1, gw * 0.8 / SKEYS.length);
  rows.forEach((r, ri) => {
    SKEYS.forEach((k, j) => { const v = r[k[0]]; g.fillStyle = SCOL[j]; const x = L + ri * gw + gw * 0.1 + j * bw; g.fillRect(x, Math.min(Y(0), Y(v)), bw, Math.abs(Y(v) - Y(0))); });
    g.fillStyle = C.mute; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(String(r.i), L + ri * gw + gw / 2, T + ph + 6);
  });
  g.strokeStyle = C.mute; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(L + pw, Y(0)); g.stroke();
}
/* ---- Data ---- */
function difRows() {
  const r = M.s.map((s, i) => s.dif ? `<tr><td>${i}</td><td class="r">${fmt(s.dif.m)}</td><td class="r">${fmt(s.dif.R)}</td>${[0, 1, 2, 3].map(j => `<td class="r">${s.dif.p[j] ? fmt(s.dif.p[j], 7) : ''}</td>`).join('')}<td class="r">${fx(1 / -s.dif.dP[M.prim], 2)}</td></tr>` : '').join('');
  return r ? `<h3>Diffractive surfaces (Binary 2)</h3><div class="tw"><table class="t"><thead><tr><th>Surface</th><th class="r">Order</th><th class="r">Norm. radius</th><th class="r">A1</th><th class="r">A2</th><th class="r">A3</th><th class="r">A4</th><th class="r">f (diffr.)</th></tr></thead><tbody>${r}</tbody></table></div>` : '';
}
function anaData(bar, body) {
  bar.innerHTML = '';
  const sp = M.fields.map((f, i) => O.spot(M, i, 6)), ws = M.fields.map((f, i) => O.wavefrontStats(M, i, 16));
  const airy = 1.22 * M.waves[M.prim] * 1e-3 * P.wfno;
  const kv = [['Effective focal length (EFL)', fx(P.efl, 4) + ' mm'], ['Image-space F/#', fx(P.fno, 3)], ['Paraxial working F/#', fx(P.wfno, 3)], ['Image-space NA', fx(P.na, 4)],
    ['Paraxial image distance', fx(P.bfl, 4) + ' mm'], ['Entrance pupil diameter', fx(P.epd, 4) + ' mm'], ['Entrance pupil position (from surface 1)', fx(P.zEP, 3) + ' mm'],
    ['Exit pupil diameter', fx(P.xpd, 3) + ' mm'], ['Exit pupil position (from image)', fx(P.xpz, 3) + ' mm'], ['Stop semi-diameter', fx(P.stopR, 4) + ' mm'],
    ['Total track (surface 1 → image)', fx(P.ttl, 3) + ' mm'], ['Paraxial image height', fx(P.imgH, 4) + ' mm'], ['Lagrange invariant', fx(P.H, 5)], ['Airy radius (primary)', um(airy) + ' µm']];
  if (!M.objInf && !M.afocal) kv.push(['Paraxial magnification', fx(P.mag, 5)]);
  if (M.afocal) kv.splice(0, kv.length, ...[M.objInf ? ['Angular magnification', fx(P.amag, 5) + '×'] : ['Effective focal length (EFL)', fx(P.efl, 4) + ' mm'],
    ['Entrance pupil diameter', fx(P.epd, 4) + ' mm'], ['Entrance pupil position (from surface 1)', fx(P.zEP, 3) + ' mm'],
    ['Exit pupil diameter', fx(P.xpd, 3) + ' mm'], ['Eye relief (exit pupil from last surface)', fx(P.eyeRel, 3) + ' mm'], ['Output half-angle (max field, paraxial)', fx(P.outAng, 4) + '°'],
    ['Stop semi-diameter', fx(P.stopR, 4) + ' mm'], ['Total track (surface 1 → last surface)', fx(P.ttl - M.s[M.N - 2].t, 3) + ' mm'], ['Lagrange invariant', fx(P.H, 5)], ['Diffraction-limited Airy radius', um(airy) + ' µrad']]);
  const pres = M.s.map((s, i) => { const gi = O.glassInfo(s.mat); const et = i > 0 && i < M.N - 1 ? O.edgeThick(M, SD, i) : NaN;
    return `<tr><td>${i === 0 ? 'OBJ' : i === M.N - 1 ? 'IMA' : i === M.stop ? 'STO' : i}</td><td class="r">${s.pf ? 'ideal f ' + fmt(s.pf, 6) : s.c ? fmt(1 / s.c, 6) : 'inf'}</td><td class="r">${i < M.N - 1 ? (isFinite(s.t) ? fmt(s.t, 6) : 'inf') : ''}</td><td>${esc(s.mirror ? 'MIRROR' : s.mat.name)}</td><td class="r">${gi ? gi.nd.toFixed(5) : ''}</td><td class="r">${gi ? gi.vd.toFixed(2) : ''}</td><td class="r">${i > 0 ? fx(SD[i], 3) : ''}</td><td class="r">${s.k ? fmt(s.k, 5) : ''}</td><td class="r">${isFinite(et) && !M.s[i].mat.air ? fx(et, 3) : ''}</td></tr>`; }).join('');
  body.innerHTML = `<div style="padding:12px">
    <h3 style="margin-top:0">Paraxial data</h3>
    <table class="t"><tbody>${kv.map(r => `<tr><td>${r[0]}</td><td class="r">${r[1]}</td></tr>`).join('')}</tbody></table>
    <h3>Image quality by field</h3>
    <div class="tw"><table class="t"><thead><tr><th>Field</th><th class="r">${AF() ? 'Chief ray angle (mrad)' : 'Chief ray y (mm)'}</th><th class="r">RMS spot (${uS()})</th><th class="r">GEO (${uS()})</th><th class="r">Wavefront RMS (λ)</th><th class="r">Strehl</th></tr></thead><tbody>
    ${sp.map((s, i) => `<tr><td>${fieldLabel(M.fields[i].v)}</td><td class="r">${s.chief ? fx(s.chief[1], 4) : '—'}</td><td class="r">${um(s.rms)}</td><td class="r">${um(s.geo)}</td><td class="r">${ws[i] ? ws[i].rms.toFixed(4) : '—'}</td><td class="r">${ws[i] ? ws[i].strehl.toFixed(3) : '—'}</td></tr>`).join('')}</tbody></table></div>
    <h3>Prescription</h3>
    <div class="tw"><table class="t"><thead><tr><th>Surface</th><th class="r">Radius</th><th class="r">Thickness</th><th>Material</th><th class="r">nd</th><th class="r">vd</th><th class="r">Semi-dia</th><th class="r">Conic</th><th class="r">Edge th.</th></tr></thead><tbody>${pres}</tbody></table></div>
    ${difRows()}
    <p class="small mute">Wavelengths: ${sys.waves.map(w => fmt(w.l, 5)).join(', ')} µm · primary ${fmt(sys.waves[sys.prim].l, 5)} µm${O.cfgCount(sys) > 1 ? ' · configuration ' + ((sys.mc.active || 0) + 1) : ''}</p></div>`;
}

/* ====================== MODALS / MENU ====================== */
function modal(title, html) { $('mtitle').textContent = title; $('modal').classList.toggle('notitle', !title); $('mcont').innerHTML = html; $('modal').hidden = false; }
function closeModal() { $('modal').hidden = true; $('mcont').innerHTML = ''; }
$('mclose').onclick = closeModal;
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); $('menu').hidden = true; }
  const inInput = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if ((e.ctrlKey || e.metaKey) && !inInput) {
    if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
    else if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveToLib(false); }
});
$('bMenu').onclick = e => { e.stopPropagation(); const m = $('menu'); m.hidden = !m.hidden; $('bMenu').setAttribute('aria-expanded', String(!m.hidden)); };
document.addEventListener('click', e => { if (!e.target.closest('#menu') && e.target.id !== 'bMenu') $('menu').hidden = true; });
$('bBrand').onclick = showAbout;
$('bUndo').onclick = doUndo; $('bRedo').onclick = doRedo;
$('bSave').onclick = () => saveToLib(false);
$('dname').addEventListener('change', () => commit(s => { s.name = $('dname').value.trim() || 'Untitled design'; }, true));
$('menu').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; $('menu').hidden = true;
  const a = b.dataset.act;
  if (a === 'new') newDesign();
  else if (a === 'samples') showSamples();
  else if (a === 'lib') showLib();
  else if (a === 'saveas') saveToLib(true);
  else if (a === 'import') showImport();
  else if (a === 'exportzmx') showExport('zmx');
  else if (a === 'exportjson') showExport('json');
  else if (a === 'exportpng') exportPng();
  else if (a === 'reverse') reverseSystem();
  else if (a === 'about') showAbout();
  else if (a === 'claude') { ui.e = 'ai'; saveUI(); setMob('edit'); renderEdit(); }
});
function newDesign() {
  curId = null;
  setSys({ name: 'New design', ap: { type: 'EPD', v: 10 }, fields: { type: 'angle', list: [{ v: 0, w: 1 }, { v: 3.5, w: 1 }, { v: 5, w: 1 }] },
    waves: WPRE['Visible F-d-C'].map(x => ({ l: x[0], w: 1 })), prim: 1,
    surfaces: [{ r: 0, t: 1e10, mat: '' }, { r: 50, t: 5, mat: 'N-BK7', stop: true }, { r: -50, t: 48, mat: '', ts: 'f' }, { r: 0, t: 0, mat: '' }],
    opt: { cons: [], bounds: { gct: 2, get: 1, act: 0.5, aet: 0 } } });
  toast('New design: starting from a single BK7 lens');
}
function showSamples() {
  modal('Sample designs', `<div class="list">${self.OD_SAMPLES.map((s, i) => `<div class="item"><div><b>${esc(s.name)}</b><p>${esc(s.desc)}</p></div><button class="pri" data-smp="${i}">Open</button></div>`).join('')}</div>
    <p class="small mute">The samples were made with this app's own optimizer; treat them as starting points. <b>Undo</b> brings back your current design.</p>`);
  $('mcont').onclick = e => { const b = e.target.closest('[data-smp]'); if (!b) return; const s = self.OD_SAMPLES[+b.dataset.smp]; curId = null; ui.sel = 1; setSys(s.sys); closeModal(); toast('Opened ' + s.name); };
}
function libGet() { return LS.get(K_LIB, []); }
function saveToLib(asNew) {
  const lib = libGet();
  if (asNew || !curId) curId = 'd' + Date.now().toString(36);
  const now = new Date(), stamp = now.toLocaleString('en-GB');
  const k = lib.findIndex(d => d.id === curId), rec = { id: curId, name: sys.name || 'Untitled', date: stamp, sys: O.clone(sys) };
  if (k >= 0) lib[k] = rec; else lib.unshift(rec);
  if (LS.set(K_LIB, lib)) { persist(); toast('Saved: ' + rec.name); } else toast('Could not save: browser storage is unavailable. Back up with Export (.json).');
}
function showLib() {
  const lib = libGet();
  modal('My saved designs', lib.length ? `<div class="list">${lib.map((d, i) => `<div class="item"><div><b>${esc(d.name)}</b><p>${esc(d.date)}${d.id === curId ? ' · open' : ''}</p></div><button data-lo="${i}" class="pri">Open</button><button data-ld="${i}">Delete</button></div>`).join('')}</div>
     <p class="small mute">Designs are kept only in this browser on this device. To move one to another device, use File → Export (.json).</p>` : '<p>Nothing saved yet. Save the current design with <b>Save</b> at the top.</p>');
  $('mcont').onclick = e => {
    const o = e.target.closest('[data-lo]'), d = e.target.closest('[data-ld]');
    if (o) { const rec = libGet()[+o.dataset.lo]; curId = rec.id; ui.sel = 1; setSys(rec.sys); closeModal(); toast('Opened ' + rec.name); }
    if (d) {
      if (d.dataset.sure !== '1') { d.dataset.sure = '1'; d.textContent = 'Sure?'; return; }
      const l = libGet(); const rm = l.splice(+d.dataset.ld, 1)[0]; LS.set(K_LIB, l); if (rm && rm.id === curId) curId = null; showLib();
    }
  };
}
function download(name, text, mime) {
  try { const blob = new Blob([text], { type: mime }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true; } catch (e) { return false; }
}
const safeName = () => (sys.name || 'design').replace(/[^\wçğıöşüÇĞİÖŞÜ\- ]+/g, '').trim().replace(/\s+/g, '_') || 'design';
function showExport(kind) {
  let text, name, mime, note = '';
  if (kind === 'zmx') {
    text = O.zmxExport(sys); name = safeName() + '.zmx'; mime = 'text/plain';
    if (sys.afocal) setTimeout(() => toast('Afocal mode is not stored in the ZMX file: in OpticStudio turn on System Explorer → Aperture → Afocal Image Space'), 400);
    note = 'Writes standard, even-asphere and Binary 2 diffractive surfaces, catalog glasses (or an nd/vd model glass), fields, wavelengths and aperture. ' + (O.cfgCount(sys) > 1 ? '<b>Only the active configuration</b> is written (multi-configuration is not exported). ' : '') + 'After opening in OpticStudio, check the glasses and semi-diameters.';
  } else { text = JSON.stringify(sys, null, 1); name = safeName() + '.json'; mime = 'application/json'; note = 'This file holds the whole design (configurations, constraints and variables included); open it on another device with Import.'; }
  modal(kind === 'zmx' ? 'Export as Zemax .zmx' : 'Export as .json', `<p class="small mute">${note}</p>
    <div class="row" style="margin-bottom:8px"><button class="pri" id="exDl">Download (${esc(name)})</button><button id="exCp">Copy to clipboard</button></div>
    <textarea id="exTx" readonly spellcheck="false">${esc(text)}</textarea>`);
  $('exDl').onclick = () => { if (!download(name, text, mime)) toast('Download is blocked here; use Copy instead'); };
  $('exCp').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch (e) { const t = $('exTx'); t.focus(); t.select(); toast('Text selected — copy it'); } };
}
function showImport() {
  modal('Import', `<p>Choose a Zemax <b>.zmx</b> file (sequential mode) or this app's <b>.json</b> file, or paste its contents.</p>
    <div class="row" style="margin-bottom:10px"><input type="file" id="imF" accept=".zmx,.json,.txt,text/plain,application/json"></div>
    <textarea id="imT" placeholder="…or paste the file contents here" spellcheck="false"></textarea>
    <div class="row" style="margin-top:8px"><button class="pri" id="imGo">Load pasted text</button></div>
    <div id="imMsg" class="small"></div>`);
  $('imF').onchange = async e => { const f = e.target.files[0]; if (!f) return; const buf = await f.arrayBuffer(); importText(O.decodeZmx(buf), f.name); };
  $('imGo').onclick = () => importText($('imT').value, '');
}
function importText(text, fname) {
  text = (text || '').replace(/^\uFEFF/, '');
  { const fm = text.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/); if (fm) text = fm[1]; else if (!/^\s*\{/.test(text) && /"surfaces"\s*:/.test(text) && text.indexOf('{') >= 0) text = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1); }
  if (!text.trim()) return toast('Nothing to import');
  try {
    if (/^\s*\{/.test(text)) {
      const s = JSON.parse(text); if (!s.surfaces) throw new Error('This is not an Anableps design file');
      curId = null; ui.sel = 1; setSys(s); closeModal(); toast('Imported: ' + (s.name || fname)); return;
    }
    const r = O.zmxImport(text);
    if (!r.sys.surfaces || r.sys.surfaces.length < 3) throw new Error('No surfaces found in the ZMX file');
    if (fname && r.sys.name === 'ZMX import') r.sys.name = fname.replace(/\.\w+$/, '');
    curId = null; ui.sel = 1; setSys(r.sys); closeModal();
    if (r.warnings.length) modal('Import notes', `<p>The design was loaded. Things to check:</p><ul>${r.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p class="small mute">Semi-diameters marked fixed in Zemax were kept fixed; the rest are automatic.</p>`);
    else toast('ZMX imported');
  } catch (e) { const m = $('imMsg'); if (m) m.innerHTML = `<p style="color:var(--red)">${esc(e.message)}</p>`; else toast(e.message); }
}
function exportPng() {
  const prevA = ui.a; ui.a = 'layout'; renderAna();
  setTimeout(() => {
    const c = $('lc'); if (!c) return;
    const tmp = document.createElement('canvas'); tmp.width = c.width; tmp.height = c.height;
    const g = tmp.getContext('2d'); g.fillStyle = C.bg; g.fillRect(0, 0, tmp.width, tmp.height); g.drawImage(c, 0, 0);
    const url = tmp.toDataURL('image/png');
    modal('Lens layout image', `<p class="small mute">On iPad, press and hold the image and choose “Save to Photos”.</p><img src="${url}" alt="Lens layout" style="width:100%;border:1px solid var(--line);border-radius:8px"><div class="row" style="margin-top:8px"><button class="pri" id="pngDl">Download</button></div>`);
    $('pngDl').onclick = () => { try { const a = document.createElement('a'); a.href = url; a.download = safeName() + '.png'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast('Download blocked'); } };
    ui.a = prevA;
  }, 60);
}
function reverseSystem() {
  if (sys.surfaces.some(s => (s.mat || '').toUpperCase() === 'MIRROR')) return toast('Reversing is not supported for systems with mirrors');
  if (sys.mc) return toast('Remove the configurations first');
  commit(s => {
    const S = s.surfaces, N = S.length, m = N - 2;
    const objT = S[0].t, objMat = S[0].mat;
    const out = [{ r: 0, t: objT >= 1e9 ? 1e10 : S[m].t, mat: objMat }];
    for (let j = 1; j <= m; j++) {
      const src = S[m + 1 - j];
      const ns = { r: src.r ? -src.r : 0, k: src.k || 0, mat: j < m ? S[m - j].mat : objMat, t: j < m ? S[m - j].t : (objT >= 1e9 ? S[m].t : objT) };
      if (src.a) ns.a = src.a.map(v => -v);
      if (src.stop) ns.stop = true; if (src.sd) ns.sd = src.sd; if (src.note) ns.note = src.note;
      if (src.dif) ns.dif = JSON.parse(JSON.stringify(src.dif)); if (src.vr) ns.vr = true; if (src.vk) ns.vk = true; if (src.va) ns.va = src.va.slice();
      out.push(ns);
    }
    out[0].t = 1e10; s.fields.type = 'angle';
    out[m].ts = 'f';
    out.push({ r: S[N - 1].r ? -S[N - 1].r : 0, t: 0, mat: '' });
    s.surfaces = out;
  });
  toast('System reversed (object at infinity, last gap on paraxial focus). Check the field values.');
}
const K_WEL = 'od.welcome';
function welcomeHTML() {
  return `<div class="welcome">
    <div class="wl-head"><img src="icon.svg" alt="" width="72" height="72"><div><div class="wl-name">Anableps</div><div class="wl-tag">keep your eyes peeled</div></div></div>
    <p><b>Anableps</b>, the four-eyed fish, swims right at the water’s surface. Each eye is split in two: the upper half sees the air, the lower half the water, both at once, through a single egg-shaped lens with two focal lengths. A bifocal objective, designed by evolution.</p>
    <p class="mute">From Greek <i>ana</i>, “up”, and <i>blepein</i>, “to look”. A lens-design notebook for four-eyes.</p>
  </div>`;
}
function showWelcome() {
  const on = LS.get(K_WEL, true) !== false;
  modal('', welcomeHTML() + `<div class="row wl-foot"><label class="small"><input type="checkbox" id="wlShow"${on ? ' checked' : ''}> Show this when the app opens</label><button class="pri" id="wlGo">Start designing</button></div>`);
  $('wlShow').onchange = e => LS.set(K_WEL, e.target.checked);
  $('wlGo').onclick = closeModal;
}
function showAbout() {
  modal('', welcomeHTML() + `<h3>What it does</h3><p class="small">A sequential lens-design notebook that runs in the browser. All calculations happen on this device, and designs are stored only in this browser. Real ray tracing (spherical, conic, even-asphere and diffractive Binary 2 surfaces, mirrors) · paraxial data · spot, ray fan, OPD, FFT MTF, field curvature, distortion, lateral color, Seidel · multi-configuration (zoom) · damped least-squares optimization · Schott, infrared and crystal materials, nd/vd model glass, custom Sellmeier · .zmx read/write.</p>
   <h3>Limits</h3><p class="small">Rotationally symmetric, coaxial systems only (no tilts, decenters or coordinate breaks) · fields in y only · no GRIN, non-sequential tracing, polarization, coatings, thermal effects or tolerancing · diffractive surfaces send all light into one order (no efficiency or stray orders) · glasses use room-temperature Sellmeier data · MTF uses approximate pupil scaling for off-axis fields. Always verify an important design in OpticStudio, CODE V or similar.</p>
   <h3>Tips</h3><p class="small">Commas work as decimal separators (1,5). Enter moves to the next row. Ctrl/⌘+Z undoes, Ctrl/⌘+S saves. Double-tap the layout to fit it.</p>
   <div class="row wl-foot"><span></span><button class="pri" id="wlGo">Close</button></div>`);
  $('wlGo').onclick = closeModal;
}

/* ====================== ASK CLAUDE ====================== */
let aiFn = null, aiTools = false;
const ai = { msgs: [], draft: '', busy: false, live: '', status: '', ctl: null, deep: false, err: '' };
(async () => {
  try {
    if (!window.claude || typeof window.claude.use !== 'function') return;
    const f = await window.claude.use('sample'); if (!f) return;
    aiFn = f;
    try { const lim = await f.limits(); aiTools = !!(lim && lim.tools); } catch (e) { aiTools = false; }
    document.querySelector('#etabs [data-t="ai"]').hidden = false;
    if (ui.e === 'ai') renderEdit();
  } catch (e) {}
})();

function metricsOf(s) {
  let m, p;
  try { m = O.build(s); if (m.err.length) return { errors: m.err.slice(0, 5) }; p = O.paraxial(m); } catch (e) { return { errors: [String(e.message || e)] }; }
  const r = (v, d) => isFinite(v) ? +(+v).toFixed(d) : null;
  const out = { efl: r(p.efl, 4), fno: r(p.fno, 3), workingFno: r(p.wfno, 3), bfl: r(p.bfl, 4), totalTrack: r(p.ttl, 3), imageHeight: r(p.imgH, 4), epd: r(p.epd, 4) };
  if (!m.objInf && !m.afocal) out.magnification = r(p.mag, 5);
  if (m.afocal) { ['efl', 'fno', 'workingFno', 'bfl', 'imageHeight'].forEach(k => delete out[k]); Object.assign(out, { afocal: true, angularMagnification: r(p.amag, 5), exitPupilDiameter: r(p.xpd, 4), eyeRelief: r(p.eyeRel, 3), outputHalfAngleDeg: r(p.outAng, 4), note: 'spot values below are µrad, not µm' }); if (!m.objInf) out.efl = r(p.efl, 4); }
  out.fields = m.fields.map((f, i) => {
    const o = { field: fmt(f.v, 5) + (m.ftype === 'height' ? ' mm' : ' deg') };
    try { const sp = O.spot(m, i, 6); o.rmsSpot_um = r(sp.rms * 1000, 2); o.geoSpot_um = r(sp.geo * 1000, 2); if (sp.vig) o.vignettedPct = Math.round(100 * sp.vig / sp.n); } catch (e) { o.error = 'trace failed'; }
    try { const w = O.wavefrontStats(m, i, 12); if (w) { o.wavefrontRms_waves = r(w.rms, 3); o.strehl = r(w.strehl, 3); } } catch (e) {}
    return o;
  });
  try { const fc = O.fieldCurves(m, 9); out.maxDistortionPct = r(fc.dist[fc.dist.length - 1], 3); } catch (e) {}
  out.airyRadius_um = r(1.22 * m.waves[m.prim] * p.wfno, 2);
  try {
    const sd = O.autoSD(m), thin = [];
    for (let i = 1; i < m.N - 1; i++) { const e = O.edgeThick(m, sd, i); if (isFinite(e) && e < 0.3 && !(m.s[i].mat && m.s[i].mat.air && e >= 0)) thin.push('after surface ' + i + ': edge ' + e.toFixed(2) + ' mm'); }
    if (thin.length) out.edgeWarnings = thin;
  } catch (e) {}
  if (O.cfgCount(s) > 1) out.configs = s.mc.cfgs.map((c, ci) => { try { const mm = O.build(s, ci); return { name: c.name, efl: mm.err.length ? null : r(O.paraxial(mm).efl, 3) }; } catch (e) { return { name: c.name, efl: null }; } });
  return out;
}
function meritText(s) {
  const o = s.opt || {}, c = (o.cons || []).filter(x => !x.off && O.OPS[x.t]);
  if (!c.length && !(o.spot && o.spot.on === false)) return '';
  return '\nMerit function: ' + (o.spot && o.spot.on === false ? 'default RMS spot off' : 'default RMS spot (weight ' + (o.spot && o.spot.w != null ? o.spot.w : 1) + ')') +
    c.map(x => { const d = O.OPS[x.t]; return '; ' + d.zx + '(' + (d.p || []).map(k => k + '=' + (x[k] ?? '')).join(',') + ') ' + MSYM[d.m] + ' ' + x.v + ' w=' + (x.w ?? 1); }).join('');
}
function designText(s) {
  const S = s.surfaces, N = S.length;
  const lines = S.map((x, i) => {
    const lab = i === 0 ? 'OBJ' : i === N - 1 ? 'IMA' : (x.stop ? 'STO ' : '') + i;
    const parts = [lab, x.pf ? 'IDEAL LENS f=' + fmt(x.pf) : 'r=' + (x.r ? fmt(x.r) : 'flat')];
    if (i < N - 1) parts.push('t=' + (i === 0 && x.t >= 1e9 ? 'inf' : fmt(x.t)) + (x.ts === 'f' ? '(focus solve)' : ''), 'mat=' + (x.mat || 'air'));
    if (x.k) parts.push('k=' + fmt(x.k)); if (x.a && x.a.some(v => v)) parts.push('a=[' + x.a.map(v => fmt(v, 6)).join(',') + ']');
    if (x.dif) parts.push('DOE(m=' + x.dif.m + ',R=' + x.dif.R + ',A=[' + x.dif.p.map(v => fmt(v, 7)).join(',') + '])');
    if (x.sd) parts.push('sd=' + fmt(x.sd)); if (x.note) parts.push('note="' + x.note.slice(0, 40) + '"');
    return '  [' + i + '] ' + parts.join(' ');
  });
  return 'Name: ' + (s.name || '') + '\nAperture: ' + s.ap.type + ' ' + s.ap.v + '\nFields (' + s.fields.type + '): ' + s.fields.list.map(f => f.v).join(', ') +
    '\nWavelengths um: ' + s.waves.map((w, i) => w.l + (i === s.prim ? '*' : '')).join(', ') + '\nRay aiming: ' + (s.rayAim ? 'real' : 'paraxial') + (s.afocal ? '\nImage space: AFOCAL (spot/fan in µrad, MTF in cycles/mrad, OPD vs plane wave)' : '') +
    (s.mc ? '\nMulti-config: varying thickness of surfaces ' + s.mc.surfs.join(',') + ' — ' + s.mc.cfgs.map(c => c.name + ' [' + c.t.map(v => fmt(v)).join(', ') + ']').join('; ') + ' (active: ' + ((s.mc.active || 0) + 1) + ')' : '') +
    (s.notes ? '\nDesigner notes: ' + s.notes.slice(0, 400) : '') +
    '\nSurfaces (index, radius, thickness to next, material after surface):\n' + lines.join('\n') + meritText(s);
}
function applyChanges(base, ch) {
  ch = ch || {};
  const s = O.clone(base);
  if (Array.isArray(ch.surfaces)) {
    if (ch.surfaces.length < 3) throw new Error('surfaces must include OBJ, at least one surface and IMA');
    if (s.mc && ch.surfaces.length !== s.surfaces.length) throw new Error('This design has zoom configurations; keep the surface count, or edit thicknesses only');
    s.surfaces = ch.surfaces.map(x => {
      const o = { r: +x.r || 0, t: x.t === 'inf' || +x.t >= 1e9 ? 1e10 : +x.t || 0, mat: String(x.mat || '').toUpperCase() };
      if (o.mat === 'AIR') o.mat = '';
      ['k', 'sd'].forEach(k => { if (x[k] != null && isFinite(+x[k])) o[k] = +x[k]; });
      if (Array.isArray(x.a)) o.a = x.a.map(Number).filter(isFinite);
      if (x.stop) o.stop = true; if (x.ts === 'f') o.ts = 'f'; if (x.note) o.note = String(x.note);
      if (x.dif && +x.dif.R > 0 && Array.isArray(x.dif.p)) o.dif = { m: x.dif.m == null ? 1 : +x.dif.m, R: +x.dif.R, p: x.dif.p.map(Number).filter(isFinite) };
      if (+x.pf) o.pf = +x.pf;
      return o;
    });
    if (!s.surfaces.some(x => x.stop)) s.surfaces[1].stop = true;
  }
  (Array.isArray(ch.edits) ? ch.edits : []).forEach(e => {
    const i = Math.round(+e.s); const x = s.surfaces[i];
    if (!x) throw new Error('No surface ' + e.s);
    if (e.r != null) x.r = +e.r || 0;
    if (e.t != null) { const v = e.t === 'inf' ? 1e10 : +e.t; if (!isFinite(v)) throw new Error('Bad thickness on surface ' + i);
      if (s.mc && s.mc.surfs.includes(i)) s.mc.cfgs[s.mc.active || 0].t[s.mc.surfs.indexOf(i)] = v; else { x.t = v; if (x.ts === 'f') delete x.ts; } }
    if (e.mat != null) { x.mat = String(e.mat).toUpperCase(); if (x.mat === 'AIR') x.mat = ''; }
    if (e.k != null) x.k = +e.k || 0;
    if (e.sd != null) x.sd = +e.sd > 0 ? +e.sd : 0;
    if (Array.isArray(e.a)) x.a = e.a.map(Number).filter(isFinite);
    if (e.stop) s.surfaces.forEach((y, j) => y.stop = j === i);
    if (e.dif === null || e.dif === false) delete x.dif;
    else if (e.dif && typeof e.dif === 'object') { const d = x.dif || { m: 1, R: 10, p: [] }; if (e.dif.m != null) d.m = +e.dif.m; if (+e.dif.R > 0) d.R = +e.dif.R; if (Array.isArray(e.dif.p)) d.p = e.dif.p.map(Number).filter(isFinite); x.dif = d; }
    if (e.pf === null || e.pf === 0 || e.pf === false) delete x.pf; else if (+e.pf) { x.pf = +e.pf; x.r = 0; }
    if (e.focusSolve != null) { if (e.focusSolve) x.ts = 'f'; else delete x.ts; }
  });
  if (ch.afocal != null) { if (ch.afocal) s.afocal = true; else delete s.afocal; }
  if (ch.ap && ch.ap.type && +ch.ap.v > 0) s.ap = { type: String(ch.ap.type), v: +ch.ap.v };
  if (ch.fields && Array.isArray(ch.fields.list)) s.fields = { type: ch.fields.type === 'height' ? 'height' : 'angle', list: ch.fields.list.slice(0, 8).map(f => ({ v: +f.v || 0, w: f.w == null ? 1 : +f.w })) };
  if (Array.isArray(ch.waves) && ch.waves.length) { s.waves = ch.waves.slice(0, 12).map(w => ({ l: +w.l, w: w.w == null ? 1 : +w.w })); s.prim = Math.min(s.waves.length - 1, Math.max(0, +ch.prim || 0)); }
  return O.normalize(s);
}
const CHANGE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short label for the change, in the user\'s language (shown on the Apply button).' },
    edits: { type: 'array', description: 'Per-surface edits. Only the given keys change.', items: { type: 'object', properties: {
      s: { type: 'integer', description: 'Surface index as in the design listing.' }, r: { type: 'number', description: 'Radius mm, 0 = flat' }, t: { type: 'number', description: 'Thickness to next surface, mm' },
      mat: { type: 'string', description: 'Material after the surface: catalog name, nd/vd like "1.62/36.4", "MIRROR" or "" for air' }, k: { type: 'number' },
      a: { type: 'array', items: { type: 'number' }, description: 'Even asphere A4, A6, A8...' }, sd: { type: 'number', description: 'Fixed semi-diameter, 0 = auto' },
      dif: { type: 'object', description: 'Diffractive Binary 2 phase {m: order, R: norm radius mm, p: [A1, A2, ...] radians}; null removes it' },
      pf: { type: 'number', description: 'Make the surface an ideal (paraxial, aberration-free) lens of this focal length in mm; 0 or null makes it a normal surface again' },
      stop: { type: 'boolean' }, focusSolve: { type: 'boolean', description: 'Paraxial focus solve on this thickness' } }, required: ['s'] } },
    surfaces: { type: 'array', description: 'Instead of edits: the complete new surface list from OBJ to IMA (use to add or remove elements). Items {r,t,mat,k,a,sd,stop,ts}; OBJ t "inf" or 1e10 for infinity; set ts:"f" on the last gap for focus.', items: { type: 'object' } },
    ap: { type: 'object', description: '{type: EPD|FNO|NA|STOP, v}' },
    fields: { type: 'object', description: '{type: angle|height, list:[{v,w}]}' },
    waves: { type: 'array', items: { type: 'object' }, description: '[{l (µm), w}]' }, prim: { type: 'integer' },
    afocal: { type: 'boolean', description: 'Afocal image space (collimated output: telescopes, beam expanders, collimators)' }
  }
};
function aiRules() {
  return `You are the design assistant built into Anableps, a sequential lens-design notebook (a light OpticStudio/CODE V alternative) used by a professional optical designer who works on objectives: day TV, thermal IR, extenders, collimators, telescopes and zoom systems. The designer later re-checks ideas in Zemax.

How to answer:
- Reply in the language the user writes in. Be concise and concrete, like a senior lens designer talking to a colleague. No filler, no generic disclaimers.
- Ground every claim in the numbers. The latest user message carries the current design and its metrics. Explain which aberration limits the design and why (use the Seidel-style reasoning you know), then what to change.
- Units: mm, wavelengths in µm, angles in degrees. Radii: positive = center of curvature to the right; 0 = flat. Thickness t is the gap after a surface; material is the medium after the surface ("" = air, "MIRROR" reflects). Surface indices are as listed; OBJ is 0, IMA is last.
- Materials the app knows: Schott catalog names (N-BK7, N-SF5, F2, N-LAK9, N-SK16, N-SF11, N-FK51A, ...), GERMANIUM, SILICON, ZNSE, ZNS, ZNS_BROAD, F_SILICA, CAF2, BAF2, MGF2, SAPPHIRE, a model glass written as nd/vd (e.g. 1.62/36.4) or a constant index (e.g. 4.0). If unsure a catalog glass exists, use nd/vd.
- An ideal lens (pf = focal length) is a flat, aberration-free, dispersion-free paraxial surface. In an AFOCAL design the output is collimated: spot and fan values are angles in µrad, MTF in cycles/mrad, and the key numbers are angular magnification, exit pupil diameter and eye relief.
- Diffractive surfaces use the Zemax Binary 2 convention: phase = m·Σ A_i (r/R)^(2i) radians; negative A1 = positive power; power K = −λ·m·A1/(π R²) with λ in mm; Abbe number ≈ −3.45 in the visible, so a weak DOE corrects color of a refractive lens. Shown as DOE(m,R,A=[...]).
- The app has its own damped least-squares optimizer (RMS spot merit, constraints EFL, TTL, BFL, WFNO, DIST, MAG, IMH, thickness limits). When useful, tell the user which variables (V buttons) and constraints to set rather than hand-tuning every number.
${aiTools ? `- Tools: use evaluate_changes to test an idea on a copy of the design before you recommend it; never claim an improvement you did not evaluate. When you have a change worth trying, call propose_changes once per alternative (at most 3). Proposals appear under your answer as buttons; the user applies them (Undo works). You cannot change the design yourself.` :
`- To offer a change the user can apply with one tap, end your answer with a fenced code block marked anableps containing JSON like {"title":"...","edits":[{"s":2,"r":-120.5}]} (keys: edits [{s,r,t,mat,k,a,sd,stop,focusSolve}], or surfaces [full list OBJ..IMA], ap, fields, waves). Only one such block. Say that your numbers are estimates you could not verify.`}
- Keep answers short: a few sentences or a short list. Mention verifying in Zemax only for important final decisions.`;
}
function aiSnapshot() {
  return '[Current design]\n' + designText(sys) + '\n\n[Current metrics]\n' + JSON.stringify(metricsOf(sys));
}
function mdLite(t) {
  let h = esc(t);
  h = h.replace(/```[a-z]*\n?([\s\S]*?)```/g, (m, c) => '<pre>' + c.replace(/\n$/, '') + '</pre>');
  h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  h = h.replace(/^#{1,4} (.+)$/gm, '<b>$1</b>').replace(/^[-*] /gm, '• ');
  return h;
}
function aiMsgHTML(m, i) {
  if (m.role === 'user') return `<div class="ai-m u">${esc(m.content)}</div>`;
  const props = (m.props || []).map((p, j) => `<div class="ai-prop"><div><b>${esc(p.title || 'Suggested change')}</b><span class="small mute">${esc(p.summary || '')}</span></div><button class="pri" data-ai="apply:${i}:${j}"${p.applied ? ' disabled' : ''}>${p.applied ? 'Applied' : 'Apply'}</button></div>`).join('');
  return `<div class="ai-m a">${mdLite(m.content)}</div>${props}`;
}
function metricSummary(mt) {
  if (!mt || mt.errors) return mt && mt.errors ? 'Error: ' + mt.errors[0] : '';
  const f = mt.fields || [];
  return 'EFL ' + mt.efl + ' · RMS ' + f.map(x => x.rmsSpot_um).join(' / ') + ' µm';
}
function handoffText(q, withJson) {
  const parts = ['[Anableps design]', (q || '').trim() || 'Please review this lens design: what limits it, and what would you change?', '', designText(sys), '', 'Metrics: ' + JSON.stringify(metricsOf(sys))];
  if (withJson) parts.push('', 'If you suggest changes, also give the complete modified design as Anableps JSON in a ```json code block, same format as below, so I can import it (File → Import).', '', '```json', JSON.stringify(sys), '```');
  return parts.join('\n');
}
const HO = { q: '', json: true };
function handoffHTML() {
  const txt = handoffText(HO.q, HO.json);
  return `<div class="ai"><div class="ai-log"><div class="ai-hello">
    <p>Send this design to the Claude app with your question. Anableps writes the lens table, fields, wavelengths and results into the message, opens Claude and fills it in, so you only press send.</p>
    <p class="small mute">To bring Claude's answer back, copy the JSON it gives and use File → Import. Inside Claude itself (the artifact link), this tab becomes a live chat instead.</p></div>
    <label class="small mute" for="hoQ">Your question (any language)</label>
    <textarea id="hoQ" rows="4" placeholder="e.g. How can I improve the full-field spot without making it longer?">${esc(HO.q)}</textarea>
    <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:8px"><input type="checkbox" id="hoJson"${HO.json ? ' checked' : ''}> Include the design file, so Claude can send back an importable version</label>
    <p class="small mute" id="hoLen">${txt.length.toLocaleString('en')} characters</p>
  </div>
  <div class="ai-in"><div class="row"><span style="flex:1"></span>${navigator.share ? '<button data-ho="share">Share…</button>' : ''}<button data-ho="copy">Copy</button><button class="pri" data-ho="open">Open in Claude</button></div></div></div>`;
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }
$('ebody').addEventListener('input', e => {
  if (e.target.id === 'hoQ') { HO.q = e.target.value; const l = $('hoLen'); if (l) l.textContent = handoffText(HO.q, HO.json).length.toLocaleString('en') + ' characters'; }
});
$('ebody').addEventListener('change', e => { if (e.target.id === 'hoJson') { HO.json = e.target.checked; const l = $('hoLen'); if (l) l.textContent = handoffText(HO.q, HO.json).length.toLocaleString('en') + ' characters'; } });
$('ebody').addEventListener('click', async e => {
  const b = e.target.closest('[data-ho]'); if (!b) return;
  const txt = handoffText(HO.q, HO.json), act = b.dataset.ho;
  if (act === 'open') {
    const enc = encodeURIComponent(txt), fits = enc.length <= 12000;
    const url = 'https://claude.ai/new?q=' + (fits ? enc : encodeURIComponent((HO.q || 'Please review this lens design.') + '\n\n(The full Anableps design is on my clipboard; I will paste it below.)'));
    window.open(url, '_blank');
    const ok = await copyText(txt);
    toast(fits ? (ok ? 'Opening Claude. The message is also copied, in case the box is empty.' : 'Opening Claude…') : (ok ? 'The design is long: it is copied, paste it into Claude.' : 'The design is too long for a link; use Copy.'));
  } else if (act === 'copy') { toast(await copyText(txt) ? 'Copied. Paste it into Claude.' : 'Copy failed'); }
  else if (act === 'share') { try { await navigator.share({ title: 'Anableps design', text: txt }); } catch (err) {} }
});
function aiHTML() {
  if (!aiFn) return handoffHTML();
  const empty = !ai.msgs.length && !ai.busy;
  const sugg = ['Review this design: what limits it?', 'How can I improve the full-field spot?', 'Suggest a glass pair to fix the color', 'Make it shorter without losing quality'];
  return `<div class="ai">
    <div class="ai-log" id="aiLog">${empty ? `<div class="ai-hello"><p>Ask about the current design. Claude sees the lens table, fields, wavelengths and the computed results${aiTools ? ', can test changes on a copy,' : ''} and offers changes you can apply with one tap.</p><div class="chips">${sugg.map(s => `<button data-ai="sug" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ai.msgs.map(aiMsgHTML).join('')}
    ${ai.busy ? `<div class="ai-m a" id="aiLive">${ai.live ? mdLite(ai.live) : '<span class="mute">' + esc(ai.status || 'Thinking…') + '</span>'}</div>` : ''}
    ${ai.err ? `<div class="ai-err small">${esc(ai.err)}</div>` : ''}</div>
    <div class="ai-in"><textarea id="aiBox" rows="2" placeholder="Ask Claude about this design…">${esc(ai.draft)}</textarea>
      <div class="row"><label class="small"><input type="checkbox" id="aiDeep"${ai.deep ? ' checked' : ''}> Think harder (slower)</label><span style="flex:1"></span>${ai.msgs.length && !ai.busy ? '<button data-ai="clear">New chat</button>' : ''}${ai.busy ? '<button data-ai="stop">Stop</button>' : '<button class="pri" data-ai="send">Ask</button>'}</div></div>
  </div>`;
}
function aiScroll() { const l = $('ebody'); if (l && ui.e === 'ai') l.scrollTop = l.scrollHeight; }
function aiLiveUpdate() { const e = $('aiLive'); if (e) { e.innerHTML = ai.live ? mdLite(ai.live) : '<span class="mute">' + esc(ai.status || 'Thinking…') + '</span>'; aiScroll(); } }
async function aiSend(q) {
  q = (q || '').trim(); if (!q || ai.busy || !aiFn) return;
  ai.err = ''; ai.draft = ''; ai.msgs.push({ role: 'user', content: q }); ai.busy = true; ai.live = ''; ai.status = 'Thinking…';
  const props = [];
  renderEdit(); aiScroll();
  const hist = ai.msgs.slice(-12).map(m => ({ role: m.role, content: m.content }));
  hist[hist.length - 1] = { role: 'user', content: aiSnapshot() + '\n\n[Question]\n' + q };
  const input = [{ role: 'user', content: aiRules() }, ...hist];
  const ctl = ai.ctl = new AbortController();
  const tools = aiTools ? [
    { name: 'evaluate_changes', description: 'Apply changes to a COPY of the current design (not shown to the user) and return the resulting metrics (EFL, F/#, spot RMS per field in µm, Strehl, distortion, edge warnings). Use before recommending anything.',
      inputSchema: CHANGE_SCHEMA, execute: (inp) => { ai.status = 'Testing a change…'; aiLiveUpdate(); return metricsOf(applyChanges(sys, inp)); } },
    { name: 'propose_changes', description: 'Offer a change to the user as an Apply button under your answer. Returns the metrics the change gives. Call once per alternative, at most 3.',
      inputSchema: CHANGE_SCHEMA, execute: (inp) => { if (props.length >= 3) throw new Error('At most 3 proposals'); const s = applyChanges(sys, inp), mt = metricsOf(s);
        props.push({ title: String(inp.title || 'Suggested change').slice(0, 80), changes: inp, summary: metricSummary(mt) }); ai.status = 'Preparing a proposal…'; aiLiveUpdate(); return mt; } }
  ] : undefined;
  try {
    const opts = { signal: ctl.signal, cache: false, modelTier: ai.deep ? 'complex' : 'default', onText: ({ text }) => { ai.live = text; aiLiveUpdate(); } };
    if (tools) { opts.tools = tools; delete opts.cache; }
    const res = await aiFn(input, opts);
    let text = res.text;
    if (!aiTools) {
      const mm = text.match(/```anableps\s*([\s\S]*?)```/);
      if (mm) { try { const ch = JSON.parse(mm[1]); const s = applyChanges(sys, ch); props.push({ title: String(ch.title || 'Suggested change').slice(0, 80), changes: ch, summary: metricSummary(metricsOf(s)) }); text = text.replace(mm[0], '').trim(); } catch (e) {} }
    }
    if (res.truncated) text += '\n\n(cut short)';
    ai.msgs.push({ role: 'assistant', content: text || '…', props });
  } catch (e) {
    const code = e && e.code;
    if (e && e.text) ai.msgs.push({ role: 'assistant', content: e.text, props });
    else if (props.length) ai.msgs.push({ role: 'assistant', content: '…', props });
    if (code === 'cancelled') {}
    else if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared' || code === 'capability_disabled') { ai.err = ''; aiFn = null; toast('Claude is not available here; you can send the design to the Claude app instead.'); }
    else if (code === 'rate_limited') ai.err = e.reason === 'usage_limit' ? 'You have reached your Claude usage limit. Try again later.' : 'Too many requests right now. Try again in a moment.';
    else if (code === 'session_expired') ai.err = 'Please sign in to Claude again.';
    else if (code === 'refused') ai.err = 'Claude declined this request. Try rephrasing.';
    else if (code === 'prompt_too_large') ai.err = 'The conversation is too long. Start a new chat.';
    else if (code === 'tools_unavailable') { aiTools = false; ai.err = 'Testing changes is not available here; ask again.'; }
    else ai.err = 'Something went wrong. Try again.';
    if (ai.msgs.length && ai.msgs[ai.msgs.length - 1].role === 'user' && code !== 'cancelled') {}
  } finally {
    ai.busy = false; ai.live = ''; ai.ctl = null;
    if (ui.e === 'ai') { renderEdit(); aiScroll(); }
  }
}
$('ebody').addEventListener('click', e => {
  const b = e.target.closest('[data-ai]'); if (!b) return;
  const [cmd, a1, a2] = b.dataset.ai.split(':');
  if (cmd === 'send') aiSend($('aiBox') ? $('aiBox').value : '');
  else if (cmd === 'sug') aiSend(b.dataset.q);
  else if (cmd === 'stop') { if (ai.ctl) ai.ctl.abort(); }
  else if (cmd === 'clear') { ai.msgs = []; ai.err = ''; renderEdit(); }
  else if (cmd === 'apply') {
    const p = ai.msgs[+a1] && ai.msgs[+a1].props && ai.msgs[+a1].props[+a2]; if (!p || opRun) return;
    try { const s = applyChanges(sys, p.changes); setSys(s); p.applied = true; renderEdit(); aiScroll(); toast('Applied: ' + p.title + ' (Undo to revert)'); }
    catch (err) { toast('Could not apply: ' + err.message); }
  }
});
$('ebody').addEventListener('input', e => { if (e.target.id === 'aiBox') ai.draft = e.target.value; });
$('ebody').addEventListener('change', e => { if (e.target.id === 'aiDeep') ai.deep = e.target.checked; });
$('ebody').addEventListener('keydown', e => {
  if (e.target.id === 'aiBox' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); aiSend(e.target.value); }
});

/* ---------- tabs / mobile ---------- */
$('etabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui.e = b.dataset.t; saveUI(); renderEdit(); });
function setMob(m) { ui.m = m; document.body.dataset.m = m; document.querySelectorAll('#mob button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); saveUI(); if (m === 'ana') renderAna(); }
$('mob').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMob(b.dataset.m); });
let rsT = 0;
const ro = new ResizeObserver(() => { clearTimeout(rsT); rsT = setTimeout(() => { if (ui.a === 'layout') { view = null; drawLayout(); } else renderAna(); }, 120); });
ro.observe($('abody'));
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderAna()); } catch (e) {}
new MutationObserver(() => renderAna()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* ---------- startup ---------- */
function start(hot) {
  const saved = (hot && hot.sys) ? hot : LS.get(K_CUR, null);
  document.body.dataset.m = ui.m || 'edit';
  document.querySelectorAll('#mob button').forEach(b => b.classList.toggle('on', b.dataset.m === document.body.dataset.m));
  if (saved && saved.sys && saved.sys.surfaces) { curId = saved.curId || null; sys = O.normalize(saved.sys); }
  else sys = O.normalize(O.clone(self.OD_SAMPLES.find(s => s.id === 'triplet').sys));
  recompute(); renderEdit();
  if (LS.get(K_WEL, true) !== false) showWelcome();
}
const hot = window.claude?.hot;
if (hot && hot.ready) hot.ready(d => start(d || {})); else start(null);
if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
