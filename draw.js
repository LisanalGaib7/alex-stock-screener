// 그리기 (2026-12-26): 메모, 펜, 등락률, 피보나치. 화면이 아니라 날짜와 가격에 붙는다.
// 로컬은 이 PC의 data/drawings.json(drawings.py), 공개 사이트는 그 기기의 브라우저에만 저장한다. init()이 dwInit()을, lvChart가 dwMount()를 부른다
const DWT = {fib: '피보나치', rng: '등락률', memo: '메모', pen: '펜'}, FIB = [0, .236, .382, .5, .618, .786, 1];
const DWI = {memo: '<path d="M2 1.5H16V9.5H8L5 12V9.5H2z"/>', pen: '<path d="M2 11L3 8L12 1L15 3.5L6 10.5z"/>', rng: '<path d="M9 1V11M6 4L9 1L12 4M6 8L9 11L12 8"/>', fib: '<path d="M1 1.5H17M1 5H17M1 7.5H17M1 11H17"/>'};
const DWH = {memo: '메모를 붙일 자리를 누르세요', pen: '누른 채 그리세요', rng: '시작점에서 끝점까지 끄세요', fib: '저점에서 고점으로, 또는 고점에서 저점으로 끄세요'};
let DT = null, DSEL = -1, DHIDE = false, DC = null, DDRAG = null, DTMP = null, DW = {}, dwQ = Promise.resolve(); const DUN = {}, DWKEY = 'drawings', DWMAX = 100;
const dwL = () => DW[DC.id] ??= [];
const dwSnap = () => { (DUN[DC.id] ??= []).push(JSON.stringify(dwL())); if (DUN[DC.id].length > 50) DUN[DC.id].shift(); };
function dwSave() {  // 한 종목을 통째로. 빨리 이어 그려도 순서대로 보낸다
  const id = DC.id, items = JSON.parse(JSON.stringify(DW[id] || []));  // 보내기 전에 또 고칠 수 있어 떠 둔다
  if (!DW[id]?.length) delete DW[id];
  if (!EDIT) { try { localStorage.setItem(DWKEY, JSON.stringify(DW)); } catch (e) { toast('이 브라우저에 저장하지 못했습니다'); } return; }
  dwQ = dwQ.then(() => post('drawings', BY[id], {items})).catch(e => toast(e.message));
}
function dwRef(d) {  // 마지막으로 끝난 봉의 종가. 분할이 있었는지 나중에 견준다
  const f = b => { const i = (b?.c.length || 0) - 2; return i >= 0 && b.c[i] > 0 ? [b.d[i], b.c[i]] : null; }, D = f(d.lv.day), W = f(d.lv.tf?.W);
  return {...D && {D}, ...W && {W}};
}
function dwFix(d) {  // 분할로 과거 주가가 다시 계산됐으면 그 비율만큼 옮기고, 기준이 오래되면 새로 잡는다
  let ch = false; const day = d.lv.day, at = (b, z) => { const i = b && z ? b.d.indexOf(z[0]) : -1; return i >= 0 && b.c[i] > 0 ? b.c[i] / z[1] : null; };
  for (const q of DW[DC.id] || []) {
    const k = at(day, q.r?.D) ?? at(d.lv.tf?.W, q.r?.W) ?? 1, old = !q.r?.D || day.d.indexOf(q.r.D[0]) < day.d.length - 60;
    if (k !== 1) q.p = q.p.map(([t, v]) => [t, +(v * k).toPrecision(7)]);
    if (k !== 1 || old) { q.r = dwRef(d); ch = true; }
  }
  if (ch) dwSave();
}
const dwRe = () => redraw(() => lvDraw?.());
const dwTime = s => Date.parse(s) / 864e5;
function dwT(i) {  // 봉 번호(소수 가능) → 날짜. 마지막 봉 뒤는 평균 간격으로 잇는다
  const t = DC.t, n = t.length, g = (t[n - 1] - t[Math.max(0, n - 21)]) / Math.min(20, n - 1);
  if (i >= n - 1) return t[n - 1] + (i - n + 1) * g; if (i <= 0) return t[0] + i * g;
  const k = Math.floor(i); return t[k] + (t[k + 1] - t[k]) * (i - k);
}
function dwIx(v, pen) {  // 주봉과 월봉에서는 그날이 든 봉에 붙인다 (펜은 모양이 깨지지 않게 그대로)
  const t = DC.t, n = t.length, g = (t[n - 1] - t[Math.max(0, n - 21)]) / Math.min(20, n - 1);
  if (v >= t[n - 1]) return n - 1 + (v - t[n - 1]) / g; if (v <= t[0]) return (v - t[0]) / g;
  if (DC.tf !== 'D' && !pen) { const k = t.findIndex(z => z >= v - .01); return k; }
  let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= v) a = m; else b = m; } return a + (v - t[a]) / (t[b] - t[a]);
}
const dwX = (p, pen) => DC.x(dwIx(p[0], pen)), dwY = p => DC.y(p[1]);
function dwP(X, Y, pen) {
  const i = X / (DC.PW - 4) * DC.nx + DC.o - .5;
  return [+dwT(DC.tf !== 'D' && !pen ? Math.round(i) : i).toFixed(2), +(DC.hi / Math.exp(Y / DC.PH * Math.log(DC.hi / DC.lo))).toPrecision(7)];
}
function dwThin(p) {  // 펜: 눈에 안 보이는 점을 뺀다 (Ramer-Douglas-Peucker). 서버는 300점까지 받는다
  const P = p.map(q => [dwX(q, true), dwY(q)]), run = e => { const keep = new Set([0, P.length - 1]), st = [[0, P.length - 1]]; while (st.length) { const [a, b] = st.pop(), dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1], L = Math.hypot(dx, dy); let m = e, k = -1; for (let i = a + 1; i < b; i++) { const z = L ? Math.abs(dy * (P[i][0] - P[a][0]) - dx * (P[i][1] - P[a][1])) / L : Math.hypot(P[i][0] - P[a][0], P[i][1] - P[a][1]); if (z > m) { m = z; k = i; } } if (k > 0) { keep.add(k); st.push([a, k], [k, b]); } } return [...keep].sort((a, b) => a - b); };
  let e = .6, k = run(e); while (k.length > 300) k = run(e *= 1.6); return k.map(i => p[i]);
}
function dwMag(X, Y) {  // 등락률과 피보나치는 가까운 봉의 고가나 저가에 붙는다
  const i = Math.max(DC.o, Math.min(DC.N - 1, Math.round(X / (DC.PW - 4) * DC.nx + DC.o - .5))), c = [DC.H[i], DC.L[i]].filter(v => v > 0).map(v => [Math.abs(DC.y(v) - Y), v]).sort((a, b) => a[0] - b[0])[0];
  return c && c[0] < 14 ? [+dwT(i).toFixed(2), c[1]] : dwP(X, Y);
}
const dwWrap = s => s.split('\n').flatMap(q => { const o = []; let c = '', w = 0; for (const h of q) { const k = h.charCodeAt(0) > 255 ? 12 : 6.8; if (w + k > 168) { o.push(c); c = ''; w = 0; } c += h; w += k; } o.push(c); return o; }).slice(0, 8);
function dwShape(q, i) {
  const K = q.drawn;
  const on = i === DSEL, f = v => v.toFixed(1), hit = d => `<path class="dh${on ? ' on' : ''}" data-dw="${i}" d="${d}"/>`, hd = (p, k) => on && !DT ? `<circle class="dk" data-dw="${i}" data-dk="${k}" cx="${f(dwX(p))}" cy="${f(dwY(p))}" r="5"/>` : '';
  if (K === 'pen') { const d = 'M' + q.p.map(p => `${f(dwX(p, true))} ${f(dwY(p))}`).join('L'); return `<path class="dl${on ? ' on' : ''}" d="${d}"/>` + hit(d); }
  if (K === 'memo') {
    const X = dwX(q.p[0]), Y = dwY(q.p[0]), ls = dwWrap(q.t), w = Math.max(...ls.map(s => [...s].reduce((a, h) => a + (h.charCodeAt(0) > 255 ? 12 : 6.8), 0))) + 16, h = ls.length * 17 + 10;
    if (X < -w || X > DC.PW + 10 || Y < -20 || Y > DC.PH + 20) return '';
    const bx = Math.max(2, Math.min(DC.PW - w - 2, X + 12)), by = Y - h - 12 < 2 ? Math.min(DC.PH - h - 2, Y + 12) : Math.min(DC.PH - h - 2, Y - h - 12);
    return `<path class="dl" d="M${f(X)} ${f(Y)}L${f(Math.max(bx, Math.min(bx + w, X)))} ${f(by > Y ? by : by + h)}"/><circle cx="${f(X)}" cy="${f(Y)}" r="3" fill="var(--dw)"/><rect class="db${on ? ' on' : ''}" data-dw="${i}" x="${f(bx)}" y="${f(by)}" width="${f(w)}" height="${h}"/>` + ls.map((s, j) => `<text class="dt" x="${f(bx + 8)}" y="${f(by + 18 + j * 17)}">${esc(s)}</text>`).join('');
  }
  const [a, b] = q.p, xa = dwX(a), xb = dwX(b), ya = dwY(a), yb = dwY(b), x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y0 = Math.min(ya, yb), y1 = Math.max(ya, yb);
  if (K === 'rng') {
    const up = b[1] >= a[1], xm = (xa + xb) / 2, s = up ? -1 : 1, n = Math.round(dwIx(b[0])) - Math.round(dwIx(a[0])), v = b[1] - a[1], t = `${pct(b[1] / a[1] - 1)}, ${v < 0 ? '−' : '+'}${fp(Math.abs(v), DC.mk)}, ${Math.abs(n)}봉`,
      wt = t.length * 7.2, tx = Math.max(wt / 2 + 2, Math.min(DC.PW - wt / 2 - 2, xm)), ty = up ? (y0 > 20 ? y0 - 8 : y0 + 18) : (y1 < DC.PH - 20 ? y1 + 18 : y1 - 8);
    return `<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}" fill="var(--dw)" opacity=".1"/><path class="dl${on ? ' on' : ''}" d="M${f(x0)} ${f(ya)}H${f(x1)}M${f(x0)} ${f(yb)}H${f(x1)}M${f(xm)} ${f(ya)}V${f(yb)}M${f(xm - 5)} ${f(yb - s * 7)}L${f(xm)} ${f(yb)}L${f(xm + 5)} ${f(yb - s * 7)}"/><rect class="dh a${on ? ' on' : ''}" data-dw="${i}" x="${f(x0)}" y="${f(y0 - 4)}" width="${f(Math.max(12, x1 - x0))}" height="${f(y1 - y0 + 8)}"/><text class="dt halo" x="${f(tx)}" y="${f(ty)}" text-anchor="middle" style="font-weight:600;fill:var(${up ? '--up' : '--bad'})">${t}</text>` + hd(a, 0) + hd(b, 1);
  }
  let s = `<path class="dl" stroke-dasharray="3 3" d="M${f(xa)} ${f(ya)}L${f(xb)} ${f(yb)}"/>`, last = [];
  for (const r of FIB) {
    const v = b[1] - (b[1] - a[1]) * r, Y = DC.y(v), t = `${+(r * 100).toFixed(1)}%  ${fp(v, DC.mk)}`, key = r === .5 || r === .618 || r === .382;
    s += `<path class="dl${on ? ' on' : ''}" style="opacity:${key || r === 0 || r === 1 ? 1 : .55}" d="M${f(x0)} ${f(Y)}H${DC.PW}"/>` + hit(`M${f(x0)} ${f(Y)}H${DC.PW}`);
    if (last.every(z => Math.abs(z - Y) > 13)) { const e = x0 > 104, X = e ? x0 - 6 : DC.PW - 4; s += `<text class="dt halo" x="${f(X)}" y="${f(e ? Y + 4 : Y - 4)}" text-anchor="end">${t}</text>`; last.push(Y); }
  }
  return s + hd(a, 0) + hd(b, 1);
}
function dwPaint() {
  const g = $('dw'); if (!g) return;
  g.innerHTML = DHIDE ? '' : (dwL().map(dwShape).join('') + (DTMP ? dwShape(DTMP, -2) : ''));
}
const dwBtns = () => Object.entries(DWT).map(([k, t]) => `<button type="button" class="dtb" data-dt="${k}" data-fk="dt:${k}" aria-pressed="${DT === k}"><svg viewBox="0 0 18 13" aria-hidden="true">${DWI[k]}</svg><span>${t}</span></button>`).join('');
function dwActs() {  // 그린 것이 있거나 되돌릴 것이 있을 때만
  const n = dwL().length, u = DUN[DC.id]?.length, a = (k, t, off) => `<button type="button" data-da="${k}" data-fk="da:${k}"${off ? ' disabled' : ''}><span>${t}</span></button>`;
  return n || u ? a('undo', '되돌리기', !u) + a('hide', DHIDE ? '보이기' : '숨기기', !n) + a('clear', '모두 지우기', !n) : '';
}
function dwBar() {
  const on = !!DT || DSEL >= 0; if (on && !$('lvTip').hidden) $('dwBar').style.minHeight = $('lvTip').offsetHeight + 'px';  // 차트가 밀리지 않게
  $('dwBar').hidden = !on; $('lvTip').hidden = on; if (!on) return;
  const q = DT ? null : dwL()[DSEL];
  $('dwBar').innerHTML = DT ? `<span><b>${DWT[DT]}</b> ${DWH[DT]}</span><button type="button" data-da="end">${DT === 'pen' ? '끝내기' : '취소'}</button>`
    : `<span><b>${DWT[q.drawn]}</b> 끌어서 옮기기</span>${q.drawn === 'memo' ? '<button type="button" data-da="edit">글 고치기</button>' : ''}<button type="button" data-da="del">지우기</button><button type="button" data-da="end">선택 해제</button>`;
}
function dwMount(d, r, l, c) {  // 차트를 새로 그릴 때마다 lvChart가 부른다
  if (DC && DC.id !== r.id) { DT = null; DSEL = -1; $('dwEd')?.remove(); }
  DC = {...c, id: r.id, mk: r.mk, d, tf: l.tf, t: l.d.map(dwTime), H: l.h, L: l.l, N: l.c.length};
  dwFix(d); if (DSEL >= dwL().length) DSEL = -1;
  const h = dwBtns(), ac = dwActs(); $('dwRow').innerHTML = ac; $('dwRow').hidden = !ac; $('pCh').classList.toggle('hasdw', !!ac);
  $('tlRow').lastElementChild.insertAdjacentHTML('beforeend', h);
  if (CTL) $('ctl').lastElementChild.lastElementChild.insertAdjacentHTML('beforeend', (h + ac).replace(/data-fk="/g, 'data-fk="p:'));
  $('lvCh').querySelector('svg').insertAdjacentHTML('beforeend', `<clipPath id="dwClip"><rect width="${c.PW}" height="${c.PH}"/></clipPath><g id="dw" clip-path="url(#dwClip)"></g>`);
  $('lvCh').classList.toggle('dwon', !!DT); dwPaint(); dwBar();
}
function dwEdit(p, i) {
  $('dwEd')?.remove(); const w = 210, X = Math.max(0, Math.min(DC.PW - w, dwX(p))), Y = Math.max(0, Math.min(DC.PH - 110, dwY(p))) + DC.TOP;
  $('lvCh').insertAdjacentHTML('beforeend', `<form id="dwEd" style="left:${X}px;top:${Y}px;width:${w}px"><textarea rows="3" maxlength="200" aria-label="메모" placeholder="메모"></textarea><div><button type="submit">저장</button><button type="button" data-da="end">취소</button></div></form>`);
  const f = $('dwEd'), t = f.querySelector('textarea'); t.value = i >= 0 ? dwL()[i].t : ''; t.focus();
  f.onsubmit = e => { e.preventDefault(); const v = t.value.trim(); f.remove(); DT = null; if (v) { dwSnap(); if (i >= 0) dwL()[i].t = v; else dwL().push({drawn: 'memo', p: [p], t: v, r: dwRef(DC.d)}); dwSave(); } DSEL = -1; dwRe(); };
  t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { f.remove(); DT = null; dwRe(); } if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && FINE) { e.preventDefault(); f.requestSubmit(); } };
}
function dwAct(k) {
  const L = dwL();
  if (k === 'undo') { const s = DUN[DC.id]?.pop(); if (s) { DW[DC.id] = JSON.parse(s); dwSave(); } DSEL = -1; }
  else if (k === 'hide') { DHIDE = !DHIDE; DSEL = -1; DT = null; }
  else if (k === 'clear') { dwSnap(); DW[DC.id] = []; dwSave(); DSEL = -1; toast('모두 지웠습니다. 되돌리기로 살릴 수 있습니다.'); }
  else if (k === 'del') { dwSnap(); L.splice(DSEL, 1); dwSave(); DSEL = -1; }
  else if (k === 'edit') { dwEdit(L[DSEL].p[0], DSEL); return; }
  else { $('dwEd')?.remove(); DT = null; DSEL = -1; }
  dwRe();
}
function dwTool(k) {
  if (dwL().length >= DWMAX) { toast(`그림은 종목마다 ${DWMAX}개까지입니다`); return; }
  $('dwEd')?.remove(); DT = DT === k ? null : k; DSEL = -1; DHIDE = false; const c = CTL; CTL = false; dwRe(); if (c) $('dwBar').scrollIntoView({block: 'start'}); }
function dwInit() {
  if (!EDIT) try { DW = JSON.parse(localStorage.getItem(DWKEY)) || {}; } catch (e) { DW = {}; }
  const el = $('lvCh'), at = e => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top - DC.TOP]; };
  el.addEventListener('pointerdown', e => {
    if (!DC || DDRAG || e.button || !e.isPrimary || e.target.closest('#dwEd')) return; const [X, Y] = at(e), h = e.target.closest('[data-dw]');
    if (DT) {
      if (X < 0 || X > DC.PW || Y < 0 || Y > DC.PH) return; e.preventDefault();
      if (DT === 'memo') { dwEdit(dwP(X, Y), -1); return; }
      const p = DT === 'pen' ? dwP(X, Y, true) : dwMag(X, Y); DTMP = {drawn: DT, p: DT === 'pen' ? [p] : [p, p]}; DDRAG = {new: true, X, Y, lx: X, ly: Y}; el.setPointerCapture(e.pointerId); return;
    }
    if (!h || +h.dataset.dw < 0) { if (DSEL >= 0) { DSEL = -1; dwPaint(); dwBar(); } return; }
    if (e.pointerType === 'touch' && +h.dataset.dw !== DSEL) { DDRAG = {tap: +h.dataset.dw, X, Y}; return; }  // 손가락은 먼저 눌러 고른 뒤에만 끈다. 화면을 밀다 옮기지 않게
    e.preventDefault(); DSEL = +h.dataset.dw; const q = dwL()[DSEL]; DDRAG = {i: DSEL, k: h.dataset.dk, X, Y, o: q.p.map(p => [dwX(p, q.drawn === 'pen'), dwY(p)])}; el.setPointerCapture(e.pointerId); dwPaint(); dwBar();
  });
  el.addEventListener('pointermove', e => {
    if (!DDRAG || DDRAG.tap != null) return; const [x, y] = at(e), X = Math.max(0, Math.min(DC.PW, x)), Y = Math.max(0, Math.min(DC.PH, y)), g = DDRAG;
    if (g.new) { if (DTMP.drawn === 'pen') { if (Math.hypot(X - g.lx, Y - g.ly) < 3) return; g.lx = X; g.ly = Y; DTMP.p.push(dwP(X, Y, true)); } else DTMP.p[1] = dwMag(X, Y); }
    else { if (!g.mv) { if (Math.hypot(x - g.X, y - g.Y) < 4) return; g.mv = true; dwSnap(); } const q = dwL()[g.i]; if (g.k != null) q.p[+g.k] = dwMag(X, Y); else q.p = g.o.map(([a, b]) => dwP(a + x - g.X, b + y - g.Y, q.drawn === 'pen')); }
    dwPaint();
  });
  const up = e => {
    if (!DDRAG) return; const g = DDRAG; DDRAG = null;
    if (g.tap != null) { const [x, y] = at(e); if (e.type === 'pointerup' && Math.hypot(x - g.X, y - g.Y) < 8) { DSEL = g.tap; dwPaint(); dwBar(); } return; }
    if (!g.new) { if (g.mv) { dwSave(); dwRe(); } return; }
    const q = DTMP; DTMP = null; if (e.type === 'pointercancel') { dwPaint(); return; } const big = q.drawn === 'pen' ? q.p.length > 2 : Math.hypot(dwX(q.p[0]) - dwX(q.p[1]), dwY(q.p[0]) - dwY(q.p[1])) > 8;
    if (!big) { dwPaint(); return; }
    if (q.drawn === 'pen') q.p = dwThin(q.p); q.r = dwRef(DC.d); dwSnap(); dwL().push(q); dwSave(); if (dwL().length >= DWMAX) DT = null; if (q.drawn !== 'pen') { DT = null; DSEL = dwL().length - 1; } dwRe();
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-dt]'), a = e.target.closest?.('[data-da]'); if (t) dwTool(t.dataset.dt); else if (a) dwAct(a.dataset.da); });
  document.addEventListener('keydown', e => {
    if (!DC || !detailShown() || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea')) return;
    if (e.key === 'Escape' && (DT || DSEL >= 0)) { e.stopImmediatePropagation(); dwAct('end'); }
    else if (e.key === 'Delete' && DSEL >= 0) dwAct('del');
    else if (e.key === 'z' && (e.ctrlKey || e.metaKey) && DUN[DC.id]?.length) { e.preventDefault(); dwAct('undo'); }
  }, true);
}
