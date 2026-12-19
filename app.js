/* Optik Defter — arayüz */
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

/* ---------- biçimlendirme ---------- */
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
const um = v => isFinite(v) ? (v * 1000 < 10 ? (v * 1000).toFixed(2) : (v * 1000).toFixed(1)) : '—';
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 2600); }

/* ---------- renkler ---------- */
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

/* ---------- durum ve kayıt ---------- */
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

/* ---------- hesap ---------- */
let rcT = 0;
function recompute() {
  try {
    M = O.build(sys); P = O.paraxial(M); SD = M.err.length ? null : O.autoSD(M);
  } catch (e) { console.error(e); M = null; P = null; SD = null; }
  renderStrip();
  clearTimeout(rcT); rcT = setTimeout(renderAna, opRun ? 0 : 30);
}

/* ---------- özet şeridi ---------- */
function renderStrip() {
  const el = $('strip');
  if (!M) { el.innerHTML = '<span class="err">Hesaplama hatası</span>'; return; }
  const k = (lab, v, u) => `<div class="k"><span>${lab}</span><b>${v}</b>${u ? `<span>${u}</span>` : ''}</div>`;
  let h = '';
  const nc = O.cfgCount(sys);
  if (nc > 1) h += `<div class="k"><span>Konfig</span><select id="cfgSel">${sys.mc.cfgs.map((c, i) => `<option value="${i}"${i === (sys.mc.active || 0) ? ' selected' : ''}>${i + 1}. ${esc(c.name || '')}</option>`).join('')}</select></div>`;
  if (M.err.length) { el.innerHTML = h + `<span class="err">${esc(M.err[0])}${M.err.length > 1 ? ' (+' + (M.err.length - 1) + ')' : ''}</span>`; bindCfgSel(); return; }
  h += k('EFL', fx(P.efl), 'mm') + k('F/#', fx(P.fno)) + k('Çalışma F/#', fx(P.wfno)) + k('Arka odak', fx(P.bfl), 'mm') + k('Toplam boy', fx(P.ttl), 'mm') + k('Görüntü yük.', fx(Math.abs(P.imgH)), 'mm');
  if (!M.objInf) h += k('Büyütme', fx(P.mag, 4));
  try { const s0 = O.spot(M, 0, 4); h += k('Eksende RMS', um(s0.rms), 'µm'); } catch (e) {}
  el.innerHTML = h; bindCfgSel();
}
function bindCfgSel() {
  const s = $('cfgSel'); if (!s) return;
  s.onchange = () => { sys.mc.active = +s.value; persist(); recompute(); renderEdit(); };
}

/* ====================== DÜZENLEME PANELİ ====================== */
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
  else b.innerHTML = optHTML();
  $('paneEdit').classList.toggle('busy', !!opRun);
}

/* ---- Lens verisi ---- */
const matNames = Object.keys(O.MAT);
function matDatalist() {
  const custom = (sys.mats || []).map(m => m.name).filter(Boolean);
  return `<datalist id="matlist">${['MIRROR', ...custom, ...matNames].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
}
function vbtn(key, on, title) { return `<button class="vb${on ? ' on' : ''}" data-v="${key}" title="${title || 'Değişken'}" aria-pressed="${on ? 'true' : 'false'}">V</button>`; }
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
      tcell = `<div class="c"><input data-k="t:${i}" value="${tv}" inputmode="decimal" aria-label="Kalınlık ${i}">` +
        (i > 0 && !isMc && s.ts !== 'f' ? vbtn('t:' + i, s.vt) : '') +
        (isMc ? '<span class="tag" title="Zoom/konfig tablosundan değişir">Z</span>' : '') +
        (s.ts === 'f' ? '<span class="tag" title="Paraksiyal odak çözümü">F</span>' : '') + '</div>';
    }
    const autoSd = SD && SD[i] ? fmt(SD[i], 4) : '';
    rows += `<tr${sel}><td class="n"><button data-sel="${i}">${lab}</button></td>
      <td>${i === 0 ? '<span class="mute small">' + (M && M.objInf ? 'sonsuz' : 'nesne') + '</span>' : `<div class="c"><input data-k="r:${i}" value="${s.r ? fmt(s.r) : 'inf'}" inputmode="decimal" aria-label="Yarıçap ${i}">${vbtn('r:' + i, s.vr)}</div>`}</td>
      <td>${tcell}</td>
      <td>${i < N - 1 ? `<input class="mat${mat ? '' : ' bad'}" data-k="m:${i}" value="${esc(s.mat)}" list="matlist" autocapitalize="characters" spellcheck="false" aria-label="Malzeme ${i}">` : ''}</td>
      <td>${i > 0 ? `<input class="sd${s.sd ? '' : ' auto'}" data-k="sd:${i}" value="${s.sd ? fmt(s.sd) : ''}" placeholder="${autoSd}" inputmode="decimal" aria-label="Yarı çap ${i}">` : ''}</td>
      <td>${i > 0 ? `<div class="c"><input class="k" data-k="k:${i}" value="${s.k ? fmt(s.k) : '0'}" inputmode="decimal" aria-label="Konik ${i}">${vbtn('k:' + i, s.vk)}</div>` : ''}</td>
      <td>${s.a && s.a.some(v => v) ? '<span class="tag">asfer</span>' : ''}${s.note ? `<span class="tag">${esc(s.note.slice(0, 14))}</span>` : ''}</td></tr>`;
  });
  return `<div class="ltools">
      <button data-do="insB">+ Üste</button><button data-do="insA">+ Alta</button><button data-do="del">Sil</button>
      <button data-do="stop">Stop yap</button><button data-do="allR">Tüm R değişken</button><button data-do="noV">V temizle</button>
    </div>
    <div class="tw"><table class="lde"><thead><tr><th></th><th>Yarıçap</th><th>Kalınlık</th><th>Malzeme</th><th>Yarı çap</th><th>Konik</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    ${matDatalist()}
    <p class="small mute">Malzeme: katalog adı (N-BK7, GERMANIUM, ZNSE…), model cam <b>nd/vd</b> (ör. 1.62/36.4), sabit indis (ör. 4.0) ya da MIRROR. Boş = hava. Yarı çap boşsa otomatik hesaplanır; değer girilirse sabitlenir ve vinyetlemeye girer. <b>V</b> = optimizasyon değişkeni.</p>
    ${detailHTML()}`;
}
function detailHTML() {
  const i = ui.sel, S = sys.surfaces, N = S.length; if (i <= 0 || i >= N) return '';
  const s = S[i], a = s.a || [], va = s.va || [];
  const mat = M ? M.s[i].mat : null, gi = mat ? O.glassInfo(mat) : null;
  let et = '';
  if (M && SD && i < N - 1 && !M.err.length) { const e = O.edgeThick(M, SD, i); et = isFinite(e) ? fx(e, 3) + ' mm' : '—'; }
  const sag = M && SD ? O.sagAt(M.s[i], SD[i]) : NaN;
  const asf = ['A4 (r⁴)', 'A6 (r⁶)', 'A8 (r⁸)', 'A10', 'A12', 'A14'].map((lab, j) =>
    `<label>${lab}<span class="c"><input data-k="a:${i}:${j}" value="${a[j] ? fmt(a[j], 8) : '0'}" inputmode="decimal">${vbtn('a:' + i + ':' + j, va[j])}</span></label>`).join('');
  return `<div class="box"><h3 style="margin-top:0">Yüzey ${i === N - 1 ? 'IMA' : i} ayrıntısı</h3>
    <div class="det">
      <label>Not<input data-k="note:${i}" value="${esc(s.note || '')}"></label>
      ${i < N - 1 ? `<label>Kalınlık çözümü<select data-k="ts:${i}"><option value="">Yok</option><option value="f"${s.ts === 'f' ? ' selected' : ''}>Paraksiyal odak</option></select></label>` : ''}
      <label>Durdurucu (stop)<select data-k="stop:${i}"><option value="0">Hayır</option><option value="1"${s.stop ? ' selected' : ''}>Evet</option></select></label>
      ${asf}
    </div>
    <p class="small mute">${gi ? `Malzeme: nd ${gi.nd.toFixed(5)}, vd ${gi.vd.toFixed(2)}` : 'Ortam: hava'}${M && M.s[i].mat && M.s[i].mat.range ? `, geçerli aralık ${M.s[i].mat.range[0]}–${M.s[i].mat.range[1]} µm` : ''}
    ${isFinite(sag) ? ` · Kenarda sag ${fx(sag, 3)} mm` : ''}${et ? ` · Sonraki yüzeye kenar kalınlığı ${et}` : ''}</p>
    <p class="small mute">Çift asfer: z = c·r²/(1+√(1−(1+k)c²r²)) + A4·r⁴ + A6·r⁶ + …</p></div>`;
}

/* ---- Sistem ---- */
const WPRE = {
  'Görünür F-d-C': [[0.4861, 1], [0.5876, 1], [0.6563, 1]],
  'Görünür geniş': [[0.45, 1], [0.5, 1], [0.55, 1], [0.6, 1], [0.65, 1]],
  'Gündüz TV + NIR': [[0.45, 1], [0.55, 1], [0.65, 1], [0.8, 1]],
  'NIR 0.7–0.9': [[0.7, 1], [0.8, 1], [0.9, 1]],
  'SWIR 0.9–1.7': [[0.9, 1], [1.3, 1], [1.7, 1]],
  'MWIR 3–5': [[3.5, 1], [4.2, 1], [4.9, 1]],
  'LWIR 8–12': [[8, 1], [10, 1], [12, 1]],
  'Tek: 0.55': [[0.55, 1]]
};
function sysHTML() {
  const ap = sys.ap, fl = sys.fields, inf = sys.surfaces[0].t >= 1e9;
  const fRows = fl.list.map((f, i) => `<span class="h">${i + 1}</span><input data-k="fv:${i}" value="${fmt(f.v)}" inputmode="decimal" aria-label="Alan ${i + 1}"><input data-k="fw:${i}" value="${fmt(f.w ?? 1)}" inputmode="decimal" aria-label="Ağırlık ${i + 1}"><button data-do="fdel:${i}" aria-label="Alanı sil">×</button>`).join('');
  const wRows = sys.waves.map((w, i) => `<label class="h"><input type="radio" name="prim" data-k="prim:${i}"${i === sys.prim ? ' checked' : ''} aria-label="Birincil"> ${i + 1}</label><input data-k="wl:${i}" value="${fmt(w.l)}" inputmode="decimal" aria-label="Dalga boyu ${i + 1}"><input data-k="ww:${i}" value="${fmt(w.w ?? 1)}" inputmode="decimal" aria-label="Ağırlık"><button data-do="wdel:${i}" aria-label="Dalga boyunu sil">×</button>`).join('');
  const mats = (sys.mats || []).map((m, i) => `<tr><td><input data-k="cm:${i}:name" value="${esc(m.name)}" autocapitalize="characters"></td>
     <td><select data-k="cm:${i}:type"><option value="model"${m.type === 'model' ? ' selected' : ''}>nd / vd</option><option value="const"${m.type === 'const' ? ' selected' : ''}>Sabit n</option><option value="sell"${m.type === 'sell' ? ' selected' : ''}>Sellmeier</option></select></td>
     <td>${m.type === 'model' ? `<input data-k="cm:${i}:nd" value="${fmt(m.nd)}" placeholder="nd" inputmode="decimal"> <input data-k="cm:${i}:vd" value="${fmt(m.vd)}" placeholder="vd" inputmode="decimal">` :
       m.type === 'const' ? `<input data-k="cm:${i}:n" value="${fmt(m.n)}" inputmode="decimal">` :
       `<input data-k="cm:${i}:B" value="${esc((m.B || []).join(' '))}" placeholder="B1 B2 B3"> <input data-k="cm:${i}:C" value="${esc((m.C || []).join(' '))}" placeholder="C1 C2 C3 (µm²)">`}</td>
     <td><button data-do="cmdel:${i}" aria-label="Sil">×</button></td></tr>`).join('');
  return `<div class="form">
    <h3 style="margin-top:4px">Açıklık</h3>
    <div class="row"><select data-k="aptype">
      <option value="EPD"${ap.type === 'EPD' ? ' selected' : ''}>Giriş göz bebeği çapı (EPD)</option>
      <option value="FNO"${ap.type === 'FNO' ? ' selected' : ''}>Görüntü uzayı F/#</option>
      <option value="NA"${ap.type === 'NA' ? ' selected' : ''}>Nesne uzayı NA</option>
      <option value="STOP"${ap.type === 'STOP' ? ' selected' : ''}>Stop yarı çapına göre</option>
    </select><input data-k="apv" value="${fmt(ap.v)}" inputmode="decimal" style="width:110px" aria-label="Açıklık değeri"><span class="mute small">${ap.type === 'EPD' || ap.type === 'STOP' ? 'mm' : ''}</span></div>
    <h3>Nesne</h3>
    <div class="row"><label>Nesne mesafesi</label><input data-k="t:0" value="${inf ? 'inf' : fmt(sys.surfaces[0].t)}" inputmode="decimal" style="width:120px"><span class="mute small">mm · sonsuz için “inf”</span></div>
    <h3>Alanlar</h3>
    <div class="row"><select data-k="ftype"><option value="angle"${fl.type !== 'height' ? ' selected' : ''}>Açı (°) — sonsuz nesne</option><option value="height"${fl.type === 'height' ? ' selected' : ''}>Nesne yüksekliği (mm)</option></select></div>
    <div class="fl"><span></span><span class="h">Değer</span><span class="h">Ağırlık</span><span></span>${fRows}</div>
    <div class="row"><button data-do="fadd">+ Alan ekle</button><button data-do="fstd">0 / 0.7 / 1 yap</button></div>
    <h3>Dalga boyları (µm)</h3>
    <div class="fl"><span class="h">Birincil</span><span class="h">λ</span><span class="h">Ağırlık</span><span></span>${wRows}</div>
    <div class="row"><button data-do="wadd">+ Dalga boyu</button></div>
    <div class="chips">${Object.keys(WPRE).map(k => `<button data-wp="${esc(k)}">${esc(k)}</button>`).join('')}</div>
    <h3>Işın nişanlama</h3>
    <div class="row"><select data-k="aim"><option value="0"${!sys.rayAim ? ' selected' : ''}>Paraksiyal (hızlı)</option><option value="1"${sys.rayAim ? ' selected' : ''}>Gerçek (geniş açılar için)</option></select>
    <span class="small mute">Geniş açılı objektiflerde ve stop sistem içindeyse gerçek nişanlama önerilir.</span></div>
    <h3>Özel malzemeler</h3>
    ${mats ? `<table class="t"><thead><tr><th>Ad</th><th>Tip</th><th>Katsayılar</th><th></th></tr></thead><tbody>${mats}</tbody></table>` : '<p class="small mute">Katalogda olmayan bir cam veya kalkojenit için ad verip katsayı girin, sonra lens tablosunda bu adı kullanın.</p>'}
    <div class="row"><button data-do="cmadd">+ Malzeme ekle</button></div>
    <h3>Notlar</h3>
    <textarea data-k="notes" rows="4" style="width:100%" placeholder="Tasarım notları">${esc(sys.notes || '')}</textarea>
  </div>`;
}

/* ---- Zoom / konfig ---- */
function mcHTML() {
  if (!sys.mc) {
    return `<div class="box"><h3 style="margin-top:0">Çoklu konfigürasyon</h3>
      <p>Zoom, odaklama (yakın/uzak nesne) veya değiştirilebilir elemanlı sistemler için aynı tasarımın birkaç konumunu tanımlayın. Seçtiğiniz hava aralıkları her konfigürasyonda farklı değer alır; isterseniz her konumun alan açısı ve açıklığı da değişebilir.</p>
      <p class="mute small">Optimizasyon tüm konfigürasyonları birlikte değerlendirir; EFL hedeflerini her konfigürasyon için ayrı girebilirsiniz.</p>
      <button class="pri" data-do="mcon">Konfigürasyonları başlat</button></div>`;
  }
  const mc = sys.mc, S = sys.surfaces, N = S.length;
  const cand = []; for (let i = 1; i < N - 1; i++) cand.push(i);
  const efls = mc.cfgs.map((c, ci) => { try { const m = O.build(sys, ci); return m.err.length ? '—' : fx(O.paraxial(m).efl); } catch (e) { return '—'; } });
  const head = mc.surfs.map(si => `<th>T${si}</th>`).join('');
  const rows = mc.cfgs.map((c, ci) => `<tr><td><input type="radio" name="mcact" data-k="mcact:${ci}"${ci === (mc.active || 0) ? ' checked' : ''} aria-label="Etkin"></td>
     <td><input data-k="mcn:${ci}" value="${esc(c.name || '')}" style="min-width:100px"></td>
     ${mc.surfs.map((si, j) => `<td><span class="lde"><span class="c"><input data-k="mct:${ci}:${j}" value="${fmt(c.t[j])}" inputmode="decimal" style="width:80px">${vbtn('mct:' + ci + ':' + j, c.vt && c.vt[j])}</span></span></td>`).join('')}
     <td><input data-k="mcf:${ci}" value="${c.fmax == null ? '' : fmt(c.fmax)}" placeholder="—" inputmode="decimal" style="width:70px"></td>
     <td><input data-k="mca:${ci}" value="${c.ap == null ? '' : fmt(c.ap)}" placeholder="—" inputmode="decimal" style="width:70px"></td>
     <td class="r">${efls[ci]}</td><td><button data-do="mcdel:${ci}" aria-label="Sil">×</button></td></tr>`).join('');
  return `<p class="small mute">Değişen kalınlıklar (aralığın <b>sonrasındaki</b> kalınlık, yüzey no):</p>
    <div class="chips">${cand.map(i => `<button data-mcs="${i}" class="${mc.surfs.includes(i) ? 'pri' : ''}">T${i}</button>`).join('')}</div>
    <div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>Etkin</th><th>Ad</th>${head}<th>Maks alan</th><th>Açıklık</th><th class="r">EFL</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row" style="margin-top:8px"><button data-do="mcadd">+ Konfigürasyon</button><button data-do="mcoff">Konfigürasyonları kaldır</button></div>
    <p class="small mute">Maks alan boşsa Sistem sekmesindeki alanlar kullanılır; doluysa alanlar bu değere orantılanır. Açıklık boşsa sistem değeri geçerlidir (F/# tipinde her konumda aynı F/# korunur). Analizler üst şeritte seçili konfigürasyonu gösterir.</p>`;
}

/* ---- Optimizasyon ---- */
function optHTML() {
  const o = sys.opt || {}, cons = o.cons || [], B = o.bounds || {};
  const vars = O.collectVars(sys), nc = O.cfgCount(sys);
  const vtxt = vars.map(v => v.k === 'c' ? 'R' + v.i : v.k === 't' ? 'T' + v.i : v.k === 'k' ? 'K' + v.i : v.k === 'a' ? 'A' + (4 + 2 * v.j) + '@' + v.i : 'T' + sys.mc.surfs[v.j] + '/k' + (v.ci + 1)).join(', ');
  const cfgOpt = (c) => nc > 1 ? `<select data-k="${c}"><option value="all">Tümü</option>${sys.mc.cfgs.map((x, i) => `<option value="${i}">${i + 1}</option>`).join('')}</select>` : '';
  const crow = cons.map((c, i) => `<tr><td><select data-k="ct:${i}:t">${Object.entries(O.CON_TYPES).map(([k, d]) => `<option value="${k}"${c.t === k ? ' selected' : ''}>${d.ad}</option>`).join('')}</select></td>
     ${nc > 1 ? `<td>${cfgOpt('ct:' + i + ':cfg').replace(`value="${c.cfg ?? 'all'}"`, `value="${c.cfg ?? 'all'}" selected`)}</td>` : ''}
     <td><input data-k="ct:${i}:v" value="${fmt(c.v)}" inputmode="decimal" style="width:90px"></td>
     <td><input data-k="ct:${i}:w" value="${fmt(c.w ?? 1)}" inputmode="decimal" style="width:70px"></td>
     <td class="r">${conNow(c)}</td>
     <td><button data-do="cdel:${i}" aria-label="Sil">×</button></td></tr>`).join('');
  const r = opRun;
  return `<div class="optstat">
      <div><span>Değişken</span><b class="big">${vars.length}</b></div>
      <div><span>Merit</span><b class="big" id="oMerit">${r ? r.op.merit().toExponential(3) : '—'}</b></div>
      <div><span>RMS spot (tümü)</span><b class="big" id="oRms">${r ? um(r.op.rms) : '—'}</b> <span>µm</span></div>
      <div><span>İterasyon</span><b class="big" id="oIt">${r ? r.op.iter : 0}</b></div>
    </div>
    <div class="row">${r ? '<button class="pri" data-do="ostop">Durdur</button>' : '<button class="pri" data-do="orun">Optimize et</button><button data-do="ofocus">Hızlı odak</button>'}</div>
    <p class="small mute" style="margin-top:8px">${vars.length ? 'Değişkenler: ' + esc(vtxt) : 'Henüz değişken yok. Lens tablosunda yarıçap, kalınlık, konik ya da asfer katsayılarının yanındaki <b>V</b> düğmesine dokunun.'}</p>
    <p class="small mute">Merit: tüm alan ve dalga boylarında Gauss kuadratürüyle (3 halka × 6 kol) hesaplanan RMS spot yarıçapı (centroid referanslı), artı kısıtlar. Yöntem: sönümlü en küçük kareler. Sonuç beğenilmezse <b>Geri al</b> ile eski hale dönülür.</p>
    <h3>Kısıtlar</h3>
    ${cons.length ? `<div class="tw"><table class="t"><thead><tr><th>Tip</th>${nc > 1 ? '<th>Konfig</th>' : ''}<th>Hedef</th><th>Ağırlık</th><th class="r">Şu an</th><th></th></tr></thead><tbody>${crow}</tbody></table></div>` : '<p class="small mute">Kısıt yok. EFL hedefi eklemeniz önerilir; yoksa optimizasyon odak uzaklığını değiştirebilir.</p>'}
    <div class="row" style="margin-top:8px"><button data-do="cadd">+ Kısıt ekle</button></div>
    <h3>Kalınlık sınırları</h3>
    <div class="det">
      <label>Uygula<select data-k="bon"><option value="1"${B.on !== false ? ' selected' : ''}>Evet</option><option value="0"${B.on === false ? ' selected' : ''}>Hayır</option></select></label>
      <label>Cam min. merkez<input data-k="b:gct" value="${fmt(B.gct ?? 1)}" inputmode="decimal"></label>
      <label>Cam min. kenar<input data-k="b:get" value="${fmt(B.get ?? 0.5)}" inputmode="decimal"></label>
      <label>Hava min. merkez<input data-k="b:act" value="${fmt(B.act ?? 0)}" inputmode="decimal"></label>
      <label>Hava min. kenar<input data-k="b:aet" value="${fmt(B.aet ?? 0)}" inputmode="decimal"></label>
    </div>
    <p class="small mute">Aynalar arasındaki aralıklara sınır uygulanmaz.</p>`;
}
function conNow(c) {
  if (!M || M.err.length) return '—';
  let m = M, p = P;
  if (c.cfg != null && c.cfg !== 'all' && sys.mc && +c.cfg !== (sys.mc.active || 0)) { try { m = O.build(sys, +c.cfg); p = O.paraxial(m); } catch (e) { return '—'; } }
  switch (c.t) {
    case 'EFL': return fx(p.efl); case 'TTL': return fx(p.ttl); case 'BFL': return fx(m.s[m.N - 2].t);
    case 'WFNO': return fx(p.wfno); case 'MAG': return fx(p.mag, 4); case 'IMH': return fx(p.imgH, 3);
    case 'DIST': try { return fx(O.fieldCurves(m, 2).dist[1]) + '%'; } catch (e) { return '—'; }
  }
  return '';
}

/* ---------- düzenleme olayları ---------- */
function shiftMc(at, d) { if (!sys.mc) return; sys.mc.surfs = sys.mc.surfs.map(s => s >= at ? s + d : s); }
$('ebody').addEventListener('change', e => {
  const el = e.target, k = el.dataset.k; if (!k) return;
  const p = k.split(':'), val = el.value;
  const i = +p[1];
  const num = (inf) => { const v = parseNum(val, inf); if (v === null || Number.isNaN(v)) { toast('Geçersiz sayı: ' + val); renderEditDeferred(); return null; } return v; };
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
    case 'sd': { const v = parseNum(val); if (Number.isNaN(v)) return toast('Geçersiz sayı'); commit(s => { s.surfaces[i].sd = v > 0 ? v : 0; }); break; }
    case 'k': { const v = num(); if (v == null) return; commit(s => { s.surfaces[i].k = v; }); break; }
    case 'a': { const v = num(); if (v == null) return; commit(s => { const S = s.surfaces[i]; S.a = S.a || []; while (S.a.length <= +p[2]) S.a.push(0); S.a[+p[2]] = v; while (S.a.length && !S.a[S.a.length - 1]) S.a.pop(); }); break; }
    case 'note': commit(s => { s.surfaces[i].note = val; }); break;
    case 'ts': commit(s => { s.surfaces[i].ts = val; if (val === 'f') s.surfaces[i].vt = false; }); break;
    case 'stop': commit(s => { s.surfaces.forEach((x, j) => x.stop = val === '1' ? j === i : (j === i ? false : x.stop)); if (!s.surfaces.some(x => x.stop)) s.surfaces[1].stop = true; }); break;
    case 'aptype': commit(s => { s.ap.type = val; }); break;
    case 'apv': { const v = num(); if (v == null) return; if (v <= 0) return toast('Açıklık pozitif olmalı'); commit(s => { s.ap.v = v; }); break; }
    case 'ftype': commit(s => { s.fields.type = val; if (val === 'height' && s.surfaces[0].t >= 1e9) { s.surfaces[0].t = 1000; toast('Nesne mesafesi 1000 mm yapıldı'); } if (val === 'angle') s.surfaces[0].t = 1e10; }); break;
    case 'fv': { const v = num(); if (v == null) return; commit(s => { s.fields.list[i].v = v; }); break; }
    case 'fw': { const v = num(); if (v == null) return; commit(s => { s.fields.list[i].w = v; }); break; }
    case 'wl': { const v = num(); if (v == null) return; if (v <= 0.1 || v > 30) return toast('Dalga boyu µm cinsinden (0.1–30)'); commit(s => { s.waves[i].l = v; }); break; }
    case 'ww': { const v = num(); if (v == null) return; commit(s => { s.waves[i].w = v; }); break; }
    case 'prim': commit(s => { s.prim = i; }); break;
    case 'aim': commit(s => { s.rayAim = val === '1'; }); break;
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
    case 'ct': commit(s => { const c = s.opt.cons[i], f = p[2]; if (f === 't') c.t = val; else if (f === 'cfg') c.cfg = val === 'all' ? 'all' : +val; else c[f] = parseNum(val) ?? 0; }); break;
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
    if (/^[rtmk]$|^sd$/.test(p[0]) && ui.e === 'lens') {   // Enter: alt satıra geç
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
      if (sel <= 0 || sel >= N - 1) return toast('Nesne ve görüntü yüzeyi silinemez');
      if (N <= 3) return toast('En az bir yüzey kalmalı');
      commit(s => {
        const wasStop = s.surfaces[sel].stop;
        s.surfaces.splice(sel, 1);
        if (s.mc) { const j = s.mc.surfs.indexOf(sel); if (j >= 0) { s.mc.surfs.splice(j, 1); s.mc.cfgs.forEach(c => { c.t.splice(j, 1); (c.vt || []).splice(j, 1); }); } shiftMc(sel + 1, -1); }
        if (wasStop) s.surfaces[Math.min(sel, s.surfaces.length - 2)].stop = true;
      });
      ui.sel = Math.min(sel, sys.surfaces.length - 2); renderEdit(); break;
    case 'stop': if (sel <= 0 || sel >= N - 1) return toast('Bir yüzey seçin'); commit(s => s.surfaces.forEach((x, j) => x.stop = j === sel)); break;
    case 'allR': commit(s => s.surfaces.forEach((x, j) => { if (j > 0 && j < N - 1 && !(s.surfaces[j].mat === 'MIRROR' && false)) x.vr = true; })); break;
    case 'noV': commit(s => { s.surfaces.forEach(x => { delete x.vr; delete x.vt; delete x.vk; delete x.va; }); if (s.mc) s.mc.cfgs.forEach(c => c.vt = c.t.map(() => false)); }); break;
    case 'fadd': if (sys.fields.list.length >= 8) return toast('En fazla 8 alan'); commit(s => { const l = s.fields.list; l.push({ v: l.length ? +l[l.length - 1].v : 0, w: 1 }); }); break;
    case 'fdel': if (sys.fields.list.length <= 1) return; commit(s => s.fields.list.splice(i, 1)); break;
    case 'fstd': { const mx = Math.max(...sys.fields.list.map(f => Math.abs(f.v))) || 10; commit(s => { s.fields.list = [0, 0.7, 1].map(k => ({ v: +(k * mx).toPrecision(6), w: 1 })); }); break; }
    case 'wadd': if (sys.waves.length >= 12) return; commit(s => s.waves.push({ l: +s.waves[s.waves.length - 1].l, w: 1 })); break;
    case 'wdel': if (sys.waves.length <= 1) return; commit(s => { s.waves.splice(i, 1); if (s.prim >= s.waves.length) s.prim = s.waves.length - 1; }); break;
    case 'cmadd': commit(s => { s.mats = s.mats || []; s.mats.push({ name: 'CAM' + (s.mats.length + 1), type: 'model', nd: 1.6, vd: 40 }); }); break;
    case 'cmdel': commit(s => s.mats.splice(i, 1)); break;
    case 'mcon': commit(s => { s.mc = { surfs: [], active: 0, cfgs: [{ name: 'Konum 1', t: [], vt: [] }, { name: 'Konum 2', t: [], vt: [] }] }; }); break;
    case 'mcoff': commit(s => { if (s.mc) s.mc.surfs.forEach((si, j) => s.surfaces[si].t = +s.mc.cfgs[s.mc.active || 0].t[j]); delete s.mc; }); break;
    case 'mcadd': commit(s => { const c = s.mc.cfgs[s.mc.active || 0]; s.mc.cfgs.push({ name: 'Konum ' + (s.mc.cfgs.length + 1), t: c.t.slice(), vt: (c.vt || []).slice(), fmax: c.fmax, ap: c.ap }); }); break;
    case 'mcdel': if (sys.mc.cfgs.length <= 1) return toast('En az bir konfigürasyon kalmalı'); commit(s => { s.mc.cfgs.splice(i, 1); s.mc.active = Math.min(s.mc.active || 0, s.mc.cfgs.length - 1); }); break;
    case 'cadd': commit(s => { s.opt.cons = s.opt.cons || []; s.opt.cons.push({ t: 'EFL', v: P && isFinite(P.efl) ? +P.efl.toFixed(3) : 50, w: 1 }); }); break;
    case 'cdel': commit(s => s.opt.cons.splice(i, 1)); break;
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
    else if (p[0] === 'mct') { const c = s.mc.cfgs[i]; c.vt = c.vt || []; c.vt[+p[2]] = !c.vt[+p[2]]; }
  });
}

/* ---------- optimizasyon çalıştırma ---------- */
function startOpt(mode) {
  if (opRun || !M) return;
  if (M.err.length) return toast(M.err[0]);
  let work = O.clone(sys), vars, opts;
  const N = work.surfaces.length;
  if (mode === 'focus') {
    const mcS = work.mc ? work.mc.surfs : [];
    if (work.surfaces[N - 2].ts === 'f') work.surfaces[N - 2].ts = '';
    if (mcS.includes(N - 2)) vars = work.mc.cfgs.map((c, ci) => ({ k: 'm', ci, j: mcS.indexOf(N - 2) }));
    else vars = [{ k: 't', i: N - 2 }];
    opts = { cons: [], bounds: { on: false } };
  } else {
    vars = O.collectVars(work);
    if (!vars.length) return toast('Değişken yok — tabloda V düğmeleriyle işaretleyin');
    opts = { cons: (work.opt.cons || []), bounds: work.opt.bounds || {} };
  }
  let op;
  try { op = new O.Optimizer(work, opts, vars); } catch (e) { console.error(e); return toast('Optimizasyon başlatılamadı'); }
  opRun = { op, before: JSON.stringify(sys), stop: false, best: op.f, noImp: 0, rms0: op.rms, mode, max: mode === 'focus' ? 30 : 400, last: 0, hist: [op.f] };
  ui.e = mode === 'focus' ? ui.e : 'opt'; renderEdit();
  setTimeout(optLoop, 10);
}
function optLoop() {
  const r = opRun; if (!r) return;
  if (r.stop || r.op.iter >= r.max || r.noImp >= (r.mode === 'focus' ? 3 : 10)) return optFinish();
  const t0 = performance.now();
  while (performance.now() - t0 < 60) {
    try { r.op.step(); } catch (e) { console.error(e); r.stop = true; break; }
    if (r.op.f < r.best * (1 - 1e-7)) { r.best = r.op.f; r.noImp = 0; } else r.noImp++;
    r.hist.push(r.op.f);
    // son 12 iterasyonda %0.05'ten az iyileşme → yakınsadı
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
  sys = O.normalize(O.clone(r.op.sys)); if (sys.mc) sys.mc.active = keepAct;
  persist(); recompute(); renderEdit();
  toast((r.mode === 'focus' ? 'Odak ayarlandı' : 'Optimizasyon bitti') + ': RMS ' + um(r.rms0) + ' → ' + um(r.op.rms) + ' µm (' + r.op.iter + ' iterasyon)');
}

/* ====================== ANALİZLER ====================== */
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

function legendWaves() { return `<div class="legend">${sys.waves.map((w, i) => `<span><i style="background:${wcol(i)}"></i>${fmt(w.l, 5)} µm${i === sys.prim ? ' (birincil)' : ''}</span>`).join('')}</div>`; }

function renderAna() {
  readColors();
  document.querySelectorAll('#atabs button').forEach(b => b.classList.toggle('on', b.dataset.a === ui.a));
  const bar = $('abar'), body = $('abody');
  if (!M || M.err.length) { bar.innerHTML = ''; body.innerHTML = `<div class="box" style="margin:12px">${M ? M.err.map(esc).join('<br>') : 'Sistem hesaplanamadı.'}</div>`; return; }
  try {
    ({ layout: anaLayout, spot: anaSpot, fan: anaFan, opd: anaOpd, mtf: anaMtf, field: anaField, seidel: anaSeidel, data: anaData })[ui.a](bar, body);
  } catch (e) { console.error(e); body.innerHTML = `<div class="box" style="margin:12px">Analiz hesaplanamadı: ${esc(e.message)}</div>`; }
}
$('atabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui.a = b.dataset.a; saveUI(); renderAna(); });
$('abar').addEventListener('change', e => {
  const k = e.target.dataset.u; if (!k) return;
  const v = e.target.type === 'checkbox' ? e.target.checked : parseNum(e.target.value);
  ui[k] = Number.isNaN(v) || v == null ? 0 : v; saveUI(); renderAna();
});

/* ---- Kesit ---- */
function anaLayout(bar, body) {
  bar.innerHTML = `<label>Işın/alan <input type="number" min="1" max="21" data-u="nrays" value="${ui.nrays}"></label><label><input type="checkbox" data-u="labels"${ui.labels ? ' checked' : ''}> Yüzey no</label><button id="lReset">Sığdır</button>`;
  body.innerHTML = `<div class="cv"><canvas id="lc" aria-label="Lens kesiti"></canvas></div><div class="hint">Sürükle: kaydır · çimdikle / tekerlek: yakınlaştır</div>`;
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
  // eksen
  g.strokeStyle = C.mute; g.setLineDash([6, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); g.setLineDash([]);
  const prof = (i, H, hcap) => { const pts = [], n = 40; for (let k = 0; k <= n; k++) { const y = -H + 2 * H * k / n, yy = Math.min(Math.abs(y), hcap) * Math.sign(y); let sg = O.sagAt(M.s[i], yy); if (!isFinite(sg)) sg = O.sagAt(M.s[i], hcap * 0.999) || 0; pts.push([M.z[i] + sg, y]); } return pts; };
  // camlar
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
  // stop
  { const i = M.stop, z = M.z[i] + (O.sagAt(M.s[i], M.Rs) || 0), r = M.Rs, e = Math.min(Math.max(r * 0.12, 8 / view.s), 22 / view.s);
    g.strokeStyle = C.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(z), Y(r)); g.lineTo(X(z), Y(r + e)); g.moveTo(X(z), Y(-r)); g.lineTo(X(z), Y(-r - e)); g.stroke(); }
  // görüntü
  { const i = N - 1, H = SD[i] || 1, pts = prof(i, H, H); g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke(); }
  // ışınlar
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
  // yüzey numaraları
  if (ui.labels) {
    g.fillStyle = C.mute; g.font = '11px Inter,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (let i = 1; i < N - 1; i++) { const H = SD[i] || 0, z = M.z[i] + (O.sagAt(M.s[i], H) || 0); g.fillText(i === M.stop ? 'STO' : String(i), X(z), Y(Math.max(H, M.Rs)) - 10); }
  }
  // ölçek çubuğu
  { const tgt = 120 / view.s, mag = Math.pow(10, Math.floor(Math.log10(tgt))), st = [1, 2, 5, 10].map(k => k * mag).filter(v => v <= tgt).pop() || mag;
    const x = 14, y = h - 16; g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + st * view.s, y); g.stroke();
    g.fillStyle = C.ink; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(tf(st) + ' mm', x, y - 4); }
  // alan renkleri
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
  bar.innerHTML = `<label>Halka <input type="number" min="2" max="16" data-u="rings" value="${ui.rings}"></label><label>Ölçek (µm, 0=oto) <input type="number" min="0" data-u="spotScale" value="${ui.spotScale}"></label>`;
  const rings = Math.max(2, Math.min(16, ui.rings | 0 || 6));
  const sp = M.fields.map((f, i) => O.spot(M, i, rings));
  const airy = 1.22 * M.waves[M.prim] * 1e-3 * (isFinite(P.wfno) ? P.wfno : 1);
  let sc = ui.spotScale > 0 ? ui.spotScale * 1e-3 : Math.max(airy * 1.2, ...sp.map(s => (s.geo || 0) + Math.hypot(s.cx || 0, s.cy || 0))) * 1.08;
  const k = 1000, scu = sc * k;
  body.innerHTML = legendWaves() + `<div class="grid">${sp.map((s, i) => `<div class="card"><h4>${fieldLabel(M.fields[i].v)}<span>RMS ${um(s.rms)} · GEO ${um(s.geo)} µm</span></h4><canvas id="sp${i}"></canvas><div class="small mute">Baş ışını y = ${s.chief ? fx(s.chief[1], 4) : '—'} mm${s.vig ? ` · vinyet ${Math.round(100 * s.vig / s.n)}%` : ''}</div></div>`).join('')}</div>
    <p class="small mute" style="padding:0 12px">Kutu ±${um(sc)} µm, birincil baş ışınına göre. Daire: Airy diski (yarıçap ${um(airy)} µm, birincil λ, çalışma F/#).</p>`;
  sp.forEach((s, i) => {
    plot($('sp' + i), { x: [-scu, scu], y: [-scu, scu], L: 44, xl: 'µm', pts: s.waves.map((arr, w) => ({ c: wcol(w), p: arr.map(q => [q[0] * k, q[1] * k]), r: 1.8 })), circ: [{ x: s.cx * k, y: s.cy * k, r: airy * k, c: C.ink }] });
  });
}
/* ---- Ray fan ---- */
function fanCards(kind, data, scale, unit, conv) {
  const mx = scale > 0 ? scale : absMax(data.flatMap(d => [...d.T, ...d.S])) * conv * 1.1;
  return { mx, html: data.map((d, i) => `<div class="card wide"><h4>${fieldLabel(M.fields[i].v)}<span>sol: teğetsel · sağ: sagital</span></h4><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><canvas id="${kind}t${i}" style="aspect-ratio:1/1"></canvas><canvas id="${kind}s${i}" style="aspect-ratio:1/1"></canvas></div></div>`).join('') };
}
function anaFan(bar, body) {
  bar.innerHTML = `<label>Ölçek (µm, 0=oto) <input type="number" min="0" data-u="fanScale" value="${ui.fanScale}"></label>`;
  const data = M.fields.map((f, i) => O.rayFan(M, i, 41));
  const { mx, html } = fanCards('rf', data, ui.fanScale, 'µm', 1000);
  body.innerHTML = legendWaves() + `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${html}</div><p class="small mute" style="padding:0 12px">Dikey eksen: görüntüdeki ışın hatası (µm), birincil baş ışınına göre. Yatay eksen: normalize göz bebeği koordinatı.</p>`;
  data.forEach((d, i) => {
    plot($('rft' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Py', series: d.T.map((arr, w) => ({ x: d.p, y: arr.map(v => v == null ? null : v * 1000), c: wcol(w) })) });
    plot($('rfs' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Px', series: d.S.map((arr, w) => ({ x: d.p, y: arr.map(v => v == null ? null : v * 1000), c: wcol(w) })) });
  });
}
function anaOpd(bar, body) {
  bar.innerHTML = `<label>Ölçek (dalga, 0=oto) <input type="number" min="0" step="0.1" data-u="opdScale" value="${ui.opdScale}"></label>`;
  const data = M.fields.map((f, i) => O.opdFan(M, i, 41));
  const ws = M.fields.map((f, i) => O.wavefrontStats(M, i, 20));
  const mx = ui.opdScale > 0 ? ui.opdScale : absMax(data.flatMap(d => [...d.T, ...d.S])) * 1.1;
  body.innerHTML = legendWaves() + `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${data.map((d, i) => `<div class="card wide"><h4>${fieldLabel(M.fields[i].v)}<span>${ws[i] ? `RMS ${ws[i].rms.toFixed(3)} λ · P-V ${ws[i].pv.toFixed(2)} λ · Strehl ≈ ${ws[i].strehl.toFixed(2)}` : ''}</span></h4><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><canvas id="opt${i}" style="aspect-ratio:1/1"></canvas><canvas id="ops${i}" style="aspect-ratio:1/1"></canvas></div></div>`).join('')}</div>
   <p class="small mute" style="padding:0 12px">Optik yol farkı (dalga sayısı), baş ışını referans küresine göre. RMS / P-V / Strehl birincil dalga boyu içindir (Strehl Maréchal yaklaşımı).</p>`;
  data.forEach((d, i) => {
    plot($('opt' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Py', series: d.T.map((arr, w) => ({ x: d.p, y: arr, c: wcol(w) })) });
    plot($('ops' + i), { x: [-1, 1], y: [-mx, mx], L: 46, xl: 'Px', series: d.S.map((arr, w) => ({ x: d.p, y: arr, c: wcol(w) })) });
  });
}
/* ---- MTF ---- */
function anaMtf(bar, body) {
  bar.innerHTML = `<label>Maks frekans (lp/mm, 0=oto) <input type="number" min="0" data-u="mtfMax" value="${ui.mtfMax}"></label><label>Örnekleme <select data-u="mtfGrid"><option value="32"${ui.mtfGrid != 64 ? ' selected' : ''}>32×32</option><option value="64"${ui.mtfGrid == 64 ? ' selected' : ''}>64×64</option></select></label>`;
  const grid = ui.mtfGrid == 64 ? 64 : 32;
  const res = M.fields.map((f, i) => O.mtf(M, i, { grid, maxF: ui.mtfMax }));
  let fmax = ui.mtfMax;
  if (!(fmax > 0)) {   // otomatik: eğrilerin söndüğü frekansın biraz ötesi, en fazla kesim frekansı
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
  const warn = dW > 0.5 ? `<div class="box" style="margin:10px 12px 0;border-color:var(--red)"><b>Örnekleme yetersiz:</b> komşu göz bebeği noktaları arasında ${dW.toFixed(1)} dalgaya varan OPD farkı var${grid === 32 ? ' — örneklemeyi 64×64 yapın' : ''}. Sapmalar kırınım sınırının çok üstündeyse MTF gerçekte spot diyagramındaki gibi geometrik olarak belirlenir; yüksek frekanslardaki dalgalanmaları dikkate almayın.</div>` : '';
  body.innerHTML = `<div class="legend">${M.fields.map((f, i) => `<span><i style="background:${fcol(i)}"></i>${fieldLabel(f.v)}</span>`).join('')}<span><i style="background:${C.ink}"></i>Kırınım sınırı</span><span>düz: T · kesikli: S</span></div>${warn}
    <div style="padding:10px"><canvas id="mtfc" style="aspect-ratio:16/10;max-height:70vh"></canvas></div>
    <table class="t" style="margin:0 12px 12px;width:auto"><thead><tr><th>Alan</th><th class="r">Frekans</th><th class="r">MTF T</th><th class="r">MTF S</th></tr></thead><tbody>${at.map((a, i) => `<tr><td>${fieldLabel(M.fields[i].v)}</td><td class="r">${fx(a[0], 1)} lp/mm</td><td class="r">${fx(a[1], 3)}</td><td class="r">${fx(a[2], 3)}</td></tr>`).join('')}</tbody></table>
    <p class="small mute" style="padding:0 12px">FFT tabanlı, polikromatik (dalga boyu ağırlıklı) MTF. Kesim frekansı ${fx(Math.max(...res.map(r => r.cutoff || 0)), 0)} lp/mm. Eksen dışı alanlar için göz bebeği ölçekleri gerçek ışınlardan alınır.</p>`;
  const series = [];
  res.forEach((r, i) => { series.push({ x: r.nu, y: r.T, c: fcol(i) }); series.push({ x: r.nu, y: r.S, c: fcol(i), d: [6, 4] }); });
  series.push({ x: res[0].nu, y: res[0].DL, c: C.ink, w: 1.2, d: [2, 3] });
  plot($('mtfc'), { x: [0, fmax], y: [0, 1], xl: 'Uzaysal frekans (lp/mm)', yl: 'Modülasyon', series, ny: 5 });
}
/* ---- Alan eğriliği / distorsiyon ---- */
function anaField(bar, body) {
  bar.innerHTML = '';
  const fc = O.fieldCurves(M, 25), fm = O.maxField(M) || 1;
  const mxT = absMax([...fc.T, ...fc.S]) * 1.15, mxD = Math.max(absMax([fc.dist]) * 1.15, 0.01), mxL = absMax([fc.lat.map(v => v == null ? null : v * 1000)]) * 1.15;
  const lab = M.ftype === 'height' ? 'Nesne yüksekliği (mm)' : 'Alan açısı (°)';
  body.innerHTML = legendWaves() + `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">
    <div class="card"><h4>Alan eğriliği<span>düz: T · kesikli: S</span></h4><canvas id="fcc"></canvas></div>
    <div class="card"><h4>Distorsiyon<span>maks ${fx(fc.dist[fc.dist.length - 1], 3)}%</span></h4><canvas id="fcd"></canvas></div>
    <div class="card"><h4>Yanal renk<span>λmin − λmaks</span></h4><canvas id="fcl"></canvas></div></div>
    <p class="small mute" style="padding:0 12px">Alan eğriliği: teğetsel (T) ve sagital (S) odakların görüntü yüzeyine göre eksenel konumu (mm). Distorsiyon paraksiyal baş ışını yüksekliğine (f·tanθ) göre. Yanal renk µm cinsinden.</p>`;
  const ser = []; fc.T.forEach((a, w) => { ser.push({ x: a, y: fc.f, c: wcol(w) }); ser.push({ x: fc.S[w], y: fc.f, c: wcol(w), d: [6, 4] }); });
  plot($('fcc'), { x: [-mxT, mxT], y: [0, fm], xl: 'Odak kayması (mm)', yl: lab, series: ser, L: 46 });
  plot($('fcd'), { x: [-mxD, mxD], y: [0, fm], xl: 'Distorsiyon (%)', yl: lab, series: [{ x: fc.dist, y: fc.f, c: C.blue }], L: 46 });
  plot($('fcl'), { x: [-mxL, mxL], y: [0, fm], xl: 'Yanal renk (µm)', yl: lab, series: [{ x: fc.lat.map(v => v == null ? null : v * 1000), y: fc.f, c: C.red }], L: 46 });
}
/* ---- Seidel ---- */
const SKEYS = [['SI', 'Küresel'], ['SII', 'Koma'], ['SIII', 'Astigmatizma'], ['SIV', 'Petzval'], ['SV', 'Distorsiyon'], ['CI', 'Eksenel renk'], ['CII', 'Yanal renk']];
const SCOL = ['#0b4f8a', '#c1121f', '#2a9d5c', '#c07a00', '#6a4c93', '#1597a5', '#d6336c'];
function anaSeidel(bar, body) {
  bar.innerHTML = '';
  const sd = O.seidel(M), rows = sd.rows.concat([Object.assign({ i: 'Σ' }, sd.sum)]);
  const mx = absMax(rows.map(r => SKEYS.map(k => r[k[0]]))) * 1.1;
  body.innerHTML = `<div class="legend">${SKEYS.map((k, j) => `<span><i style="background:${SCOL[j]}"></i>${k[1]} (${k[0]})</span>`).join('')}</div>
    <div style="padding:10px"><canvas id="sdc" style="aspect-ratio:16/9;max-height:60vh"></canvas></div>
    <div class="tw" style="margin:0 12px 12px"><table class="t"><thead><tr><th>Yüzey</th>${SKEYS.map(k => `<th class="r">${k[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td>${r.i}</td>${SKEYS.map(k => `<td class="r">${r[k[0]].toExponential(2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small mute" style="padding:0 12px">Üçüncü derece Seidel toplamları (mm, Welford işaret kuralı), birincil dalga boyu ve maksimum alan için. Konik ve A4 katkıları dahildir. Renk terimleri en kısa ve en uzun dalga boyu arasındadır.</p>`;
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
/* ---- Veri ---- */
function anaData(bar, body) {
  bar.innerHTML = '';
  const sp = M.fields.map((f, i) => O.spot(M, i, 6)), ws = M.fields.map((f, i) => O.wavefrontStats(M, i, 16));
  const airy = 1.22 * M.waves[M.prim] * 1e-3 * P.wfno;
  const kv = [['Etkin odak uzaklığı (EFL)', fx(P.efl, 4) + ' mm'], ['Görüntü uzayı F/#', fx(P.fno, 3)], ['Paraksiyal çalışma F/#', fx(P.wfno, 3)], ['Görüntü uzayı NA', fx(P.na, 4)],
    ['Paraksiyal görüntü mesafesi', fx(P.bfl, 4) + ' mm'], ['Giriş göz bebeği çapı', fx(P.epd, 4) + ' mm'], ['Giriş göz bebeği konumu (yüzey 1\'e göre)', fx(P.zEP, 3) + ' mm'],
    ['Çıkış göz bebeği çapı', fx(P.xpd, 3) + ' mm'], ['Çıkış göz bebeği (görüntüye göre)', fx(P.xpz, 3) + ' mm'], ['Stop yarı çapı', fx(P.stopR, 4) + ' mm'],
    ['Toplam boy (yüzey 1 → görüntü)', fx(P.ttl, 3) + ' mm'], ['Paraksiyal görüntü yüksekliği', fx(P.imgH, 4) + ' mm'], ['Lagrange değişmezi', fx(P.H, 5)], ['Airy yarıçapı (birincil)', um(airy) + ' µm']];
  if (!M.objInf) kv.push(['Paraksiyal büyütme', fx(P.mag, 5)]);
  const pres = M.s.map((s, i) => { const gi = O.glassInfo(s.mat); const et = i > 0 && i < M.N - 1 ? O.edgeThick(M, SD, i) : NaN;
    return `<tr><td>${i === 0 ? 'OBJ' : i === M.N - 1 ? 'IMA' : i === M.stop ? 'STO' : i}</td><td class="r">${s.c ? fmt(1 / s.c, 6) : 'inf'}</td><td class="r">${i < M.N - 1 ? (isFinite(s.t) ? fmt(s.t, 6) : 'inf') : ''}</td><td>${esc(s.mirror ? 'MIRROR' : s.mat.name)}</td><td class="r">${gi ? gi.nd.toFixed(5) : ''}</td><td class="r">${gi ? gi.vd.toFixed(2) : ''}</td><td class="r">${i > 0 ? fx(SD[i], 3) : ''}</td><td class="r">${s.k ? fmt(s.k, 5) : ''}</td><td class="r">${isFinite(et) && !M.s[i].mat.air ? fx(et, 3) : ''}</td></tr>`; }).join('');
  body.innerHTML = `<div style="padding:12px">
    <h3 style="margin-top:0">Paraksiyal veriler</h3>
    <table class="t"><tbody>${kv.map(r => `<tr><td>${r[0]}</td><td class="r">${r[1]}</td></tr>`).join('')}</tbody></table>
    <h3>Alanlara göre görüntü kalitesi</h3>
    <div class="tw"><table class="t"><thead><tr><th>Alan</th><th class="r">Baş ışını y (mm)</th><th class="r">RMS spot (µm)</th><th class="r">GEO (µm)</th><th class="r">Dalga cephesi RMS (λ)</th><th class="r">Strehl</th></tr></thead><tbody>
    ${sp.map((s, i) => `<tr><td>${fieldLabel(M.fields[i].v)}</td><td class="r">${s.chief ? fx(s.chief[1], 4) : '—'}</td><td class="r">${um(s.rms)}</td><td class="r">${um(s.geo)}</td><td class="r">${ws[i] ? ws[i].rms.toFixed(4) : '—'}</td><td class="r">${ws[i] ? ws[i].strehl.toFixed(3) : '—'}</td></tr>`).join('')}</tbody></table></div>
    <h3>Reçete</h3>
    <div class="tw"><table class="t"><thead><tr><th>Yüzey</th><th class="r">Yarıçap</th><th class="r">Kalınlık</th><th>Malzeme</th><th class="r">nd</th><th class="r">vd</th><th class="r">Yarı çap</th><th class="r">Konik</th><th class="r">Kenar kal.</th></tr></thead><tbody>${pres}</tbody></table></div>
    <p class="small mute">Dalga boyları: ${sys.waves.map(w => fmt(w.l, 5)).join(', ')} µm · birincil ${fmt(sys.waves[sys.prim].l, 5)} µm${O.cfgCount(sys) > 1 ? ' · konfigürasyon ' + ((sys.mc.active || 0) + 1) : ''}</p></div>`;
}

/* ====================== MODALLAR / MENÜ ====================== */
function modal(title, html) { $('mtitle').textContent = title; $('mcont').innerHTML = html; $('modal').hidden = false; }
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
$('bUndo').onclick = doUndo; $('bRedo').onclick = doRedo;
$('bSave').onclick = () => saveToLib(false);
$('dname').addEventListener('change', () => commit(s => { s.name = $('dname').value.trim() || 'Adsız tasarım'; }, true));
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
});
function newDesign() {
  curId = null;
  setSys({ name: 'Yeni tasarım', ap: { type: 'EPD', v: 10 }, fields: { type: 'angle', list: [{ v: 0, w: 1 }, { v: 3.5, w: 1 }, { v: 5, w: 1 }] },
    waves: WPRE['Görünür F-d-C'].map(x => ({ l: x[0], w: 1 })), prim: 1,
    surfaces: [{ r: 0, t: 1e10, mat: '' }, { r: 50, t: 5, mat: 'N-BK7', stop: true }, { r: -50, t: 48, mat: '', ts: 'f' }, { r: 0, t: 0, mat: '' }],
    opt: { cons: [], bounds: { gct: 2, get: 1, act: 0.5, aet: 0 } } });
  toast('Yeni tasarım: tek bir BK7 lensle başladı');
}
function showSamples() {
  modal('Örnek tasarımlar', `<div class="list">${self.OD_SAMPLES.map((s, i) => `<div class="item"><div><b>${esc(s.name)}</b><p>${esc(s.desc)}</p></div><button class="pri" data-smp="${i}">Aç</button></div>`).join('')}</div>
    <p class="small mute">Örnekler bu uygulamanın kendi optimizasyonuyla hazırlandı; başlangıç noktası olarak düşünün. Mevcut tasarımınız <b>Geri al</b> ile geri gelir.</p>`);
  $('mcont').onclick = e => { const b = e.target.closest('[data-smp]'); if (!b) return; const s = self.OD_SAMPLES[+b.dataset.smp]; curId = null; ui.sel = 1; setSys(s.sys); closeModal(); toast(s.name + ' açıldı'); };
}
function libGet() { return LS.get(K_LIB, []); }
function saveToLib(asNew) {
  const lib = libGet();
  if (asNew || !curId) curId = 'd' + Date.now().toString(36);
  const now = new Date(), stamp = now.toLocaleString('tr-TR');
  const k = lib.findIndex(d => d.id === curId), rec = { id: curId, name: sys.name || 'Adsız', date: stamp, sys: O.clone(sys) };
  if (k >= 0) lib[k] = rec; else lib.unshift(rec);
  if (LS.set(K_LIB, lib)) { persist(); toast('Kaydedildi: ' + rec.name); } else toast('Kaydedilemedi: tarayıcı depolaması kullanılamıyor. Dışa aktar (.json) ile yedekleyin.');
}
function showLib() {
  const lib = libGet();
  modal('Kayıtlı tasarımlarım', lib.length ? `<div class="list">${lib.map((d, i) => `<div class="item"><div><b>${esc(d.name)}</b><p>${esc(d.date)}${d.id === curId ? ' · açık' : ''}</p></div><button data-lo="${i}" class="pri">Aç</button><button data-ld="${i}">Sil</button></div>`).join('')}</div>
     <p class="small mute">Kayıtlar yalnızca bu cihazdaki tarayıcıda tutulur. Başka cihaza taşımak için Dosya → Dışa aktar (.json) kullanın.</p>` : '<p>Henüz kayıt yok. Üstteki <b>Kaydet</b> ile mevcut tasarımı kaydedin.</p>');
  $('mcont').onclick = e => {
    const o = e.target.closest('[data-lo]'), d = e.target.closest('[data-ld]');
    if (o) { const rec = libGet()[+o.dataset.lo]; curId = rec.id; ui.sel = 1; setSys(rec.sys); closeModal(); toast(rec.name + ' açıldı'); }
    if (d) {
      if (d.dataset.sure !== '1') { d.dataset.sure = '1'; d.textContent = 'Emin misiniz?'; return; }
      const l = libGet(); const rm = l.splice(+d.dataset.ld, 1)[0]; LS.set(K_LIB, l); if (rm && rm.id === curId) curId = null; showLib();
    }
  };
}
function download(name, text, mime) {
  try { const blob = new Blob([text], { type: mime }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true; } catch (e) { return false; }
}
const safeName = () => (sys.name || 'tasarim').replace(/[^\wçğıöşüÇĞİÖŞÜ\- ]+/g, '').trim().replace(/\s+/g, '_') || 'tasarim';
function showExport(kind) {
  let text, name, mime, note = '';
  if (kind === 'zmx') {
    text = O.zmxExport(sys); name = safeName() + '.zmx'; mime = 'text/plain';
    note = 'Standart ve çift asferik yüzeyler, katalog camları (yoksa nd/vd model camı), alanlar, dalga boyları ve açıklık yazılır. ' + (O.cfgCount(sys) > 1 ? '<b>Yalnızca etkin konfigürasyon</b> yazılır (çoklu konfigürasyon aktarılmaz). ' : '') + 'OpticStudio\'da açtıktan sonra camları ve yarı çapları kontrol edin.';
  } else { text = JSON.stringify(sys, null, 1); name = safeName() + '.json'; mime = 'application/json'; note = 'Bu dosya tasarımın tamamını (konfigürasyonlar, kısıtlar, değişkenler dahil) içerir; başka bir cihazda İçe aktar ile açılır.'; }
  modal(kind === 'zmx' ? 'Zemax .zmx olarak dışa aktar' : '.json olarak dışa aktar', `<p class="small mute">${note}</p>
    <div class="row" style="margin-bottom:8px"><button class="pri" id="exDl">İndir (${esc(name)})</button><button id="exCp">Panoya kopyala</button></div>
    <textarea id="exTx" readonly spellcheck="false">${esc(text)}</textarea>`);
  $('exDl').onclick = () => { if (!download(name, text, mime)) toast('İndirme bu ortamda engellendi; Kopyala\'yı kullanın'); };
  $('exCp').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Kopyalandı'); } catch (e) { const t = $('exTx'); t.focus(); t.select(); toast('Metin seçildi — kopyalayın'); } };
}
function showImport() {
  modal('İçe aktar', `<p>Zemax <b>.zmx</b> (sıralı mod) ya da bu uygulamanın <b>.json</b> dosyasını seçin veya içeriğini yapıştırın.</p>
    <div class="row" style="margin-bottom:10px"><input type="file" id="imF" accept=".zmx,.json,.txt,text/plain,application/json"></div>
    <textarea id="imT" placeholder="…veya dosya içeriğini buraya yapıştırın" spellcheck="false"></textarea>
    <div class="row" style="margin-top:8px"><button class="pri" id="imGo">Yapıştırılanı yükle</button></div>
    <div id="imMsg" class="small"></div>`);
  $('imF').onchange = async e => { const f = e.target.files[0]; if (!f) return; const buf = await f.arrayBuffer(); importText(O.decodeZmx(buf), f.name); };
  $('imGo').onclick = () => importText($('imT').value, '');
}
function importText(text, fname) {
  text = (text || '').replace(/^\uFEFF/, '');
  if (!text.trim()) return toast('İçerik boş');
  try {
    if (/^\s*\{/.test(text)) {
      const s = JSON.parse(text); if (!s.surfaces) throw new Error('Bu bir Optik Defter dosyası değil');
      curId = null; ui.sel = 1; setSys(s); closeModal(); toast('İçe aktarıldı: ' + (s.name || fname)); return;
    }
    const r = O.zmxImport(text);
    if (!r.sys.surfaces || r.sys.surfaces.length < 3) throw new Error('ZMX içinde yüzey bulunamadı');
    if (fname && r.sys.name === 'ZMX içe aktarım') r.sys.name = fname.replace(/\.\w+$/, '');
    curId = null; ui.sel = 1; setSys(r.sys); closeModal();
    if (r.warnings.length) modal('İçe aktarma notları', `<p>Tasarım yüklendi. Dikkat edilmesi gerekenler:</p><ul>${r.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p class="small mute">Yarı çaplar Zemax'ta sabit işaretliyse sabit, değilse otomatik alındı.</p>`);
    else toast('ZMX içe aktarıldı');
  } catch (e) { const m = $('imMsg'); if (m) m.innerHTML = `<p style="color:var(--red)">${esc(e.message)}</p>`; else toast(e.message); }
}
function exportPng() {
  const prevA = ui.a; ui.a = 'layout'; renderAna();
  setTimeout(() => {
    const c = $('lc'); if (!c) return;
    const tmp = document.createElement('canvas'); tmp.width = c.width; tmp.height = c.height;
    const g = tmp.getContext('2d'); g.fillStyle = C.bg; g.fillRect(0, 0, tmp.width, tmp.height); g.drawImage(c, 0, 0);
    const url = tmp.toDataURL('image/png');
    modal('Lens kesiti resmi', `<p class="small mute">iPad'de resme basılı tutup “Fotoğraflara kaydet” diyebilirsiniz.</p><img src="${url}" alt="Lens kesiti" style="width:100%;border:1px solid var(--line);border-radius:8px"><div class="row" style="margin-top:8px"><button class="pri" id="pngDl">İndir</button></div>`);
    $('pngDl').onclick = () => { try { const a = document.createElement('a'); a.href = url; a.download = safeName() + '.png'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast('İndirme engellendi'); } };
    ui.a = prevA;
  }, 60);
}
function reverseSystem() {
  if (sys.surfaces.some(s => (s.mat || '').toUpperCase() === 'MIRROR')) return toast('Aynalı sistemlerde ters çevirme desteklenmiyor');
  if (sys.mc) return toast('Önce konfigürasyonları kaldırın');
  commit(s => {
    const S = s.surfaces, N = S.length, m = N - 2;
    const objT = S[0].t, objMat = S[0].mat;
    const out = [{ r: 0, t: objT >= 1e9 ? 1e10 : S[m].t, mat: objMat }];
    for (let j = 1; j <= m; j++) {
      const src = S[m + 1 - j];
      const ns = { r: src.r ? -src.r : 0, k: src.k || 0, mat: j < m ? S[m - j].mat : objMat, t: j < m ? S[m - j].t : (objT >= 1e9 ? S[m].t : objT) };
      if (src.a) ns.a = src.a.map(v => -v);
      if (src.stop) ns.stop = true; if (src.sd) ns.sd = src.sd; if (src.note) ns.note = src.note;
      if (src.vr) ns.vr = true; if (src.vk) ns.vk = true; if (src.va) ns.va = src.va.slice();
      out.push(ns);
    }
    out[0].t = 1e10; s.fields.type = 'angle';
    out[m].ts = 'f';
    out.push({ r: S[N - 1].r ? -S[N - 1].r : 0, t: 0, mat: '' });
    s.surfaces = out;
  });
  toast('Sistem ters çevrildi (nesne sonsuza alındı, son aralık paraksiyal odakta). Alan değerlerini kontrol edin.');
}
function showAbout() {
  modal('Optik Defter hakkında', `<p>Tarayıcıda çalışan, sıralı (sequential) bir optik tasarım defteri. Bütün hesaplar bu cihazda yapılır; tasarımlar yalnızca bu tarayıcıda saklanır.</p>
   <h3>Neler var</h3><p class="small">Gerçek ışın izleme (küresel, konik, çift asferik yüzeyler, aynalar) · paraksiyal veriler · spot, ray fan, OPD, FFT MTF, alan eğriliği, distorsiyon, yanal renk, Seidel · çoklu konfigürasyon (zoom) · sönümlü en küçük kareler optimizasyonu · Schott, kızılötesi ve kristal malzemeler, nd/vd model camı, özel Sellmeier · .zmx okuma/yazma.</p>
   <h3>Sınırlar</h3><p class="small">Yalnızca dönel simetrik, eş eksenli sistemler (eğim, kaydırma, koordinat kırılması yok) · y yönünde alanlar · kırınımlı yüzey, GRIN, sırasız izleme, polarizasyon, kaplama, sıcaklık etkisi ve tolerans analizi yok · camlar oda sıcaklığı Sellmeier verileriyle hesaplanır · MTF eksen dışı alanlarda yaklaşık göz bebeği ölçeklemesi kullanır. Önemli bir tasarımı mutlaka OpticStudio / CODE V gibi bir yazılımda doğrulayın.</p>
   <h3>İpuçları</h3><p class="small">Sayı girerken virgül de olur (1,5). Enter alt satıra geçer. Ctrl/⌘+Z geri alır, Ctrl/⌘+S kaydeder. Kesit görünümünde çift tık sığdırır.</p>`);
}

/* ---------- sekmeler / mobil ---------- */
$('etabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui.e = b.dataset.t; saveUI(); renderEdit(); });
function setMob(m) { ui.m = m; document.body.dataset.m = m; document.querySelectorAll('#mob button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); saveUI(); if (m === 'ana') renderAna(); }
$('mob').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMob(b.dataset.m); });
let rsT = 0;
const ro = new ResizeObserver(() => { clearTimeout(rsT); rsT = setTimeout(() => { if (ui.a === 'layout') { view = null; drawLayout(); } else renderAna(); }, 120); });
ro.observe($('abody'));
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderAna()); } catch (e) {}
new MutationObserver(() => renderAna()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* ---------- başlangıç ---------- */
function start(hot) {
  const saved = (hot && hot.sys) ? hot : LS.get(K_CUR, null);
  document.body.dataset.m = ui.m || 'edit';
  document.querySelectorAll('#mob button').forEach(b => b.classList.toggle('on', b.dataset.m === document.body.dataset.m));
  if (saved && saved.sys && saved.sys.surfaces) { curId = saved.curId || null; sys = O.normalize(saved.sys); }
  else sys = O.normalize(O.clone(self.OD_SAMPLES.find(s => s.id === 'triplet').sys));
  recompute(); renderEdit();
}
const hot = window.claude?.hot;
if (hot && hot.ready) hot.ready(d => start(d || {})); else start(null);
if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
