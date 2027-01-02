// 관심 종목 목록 (2026-12-27): 자리별 묶음, 내 순서, 숫자 칸 정렬. 줄을 끌면 내 순서가 된다
// 내 순서는 로컬 서버에서는 분류와 함께 저장하고(다음 빌드 때 공개 화면에도), 공개 화면에서 바꾼 것은 그 기기에만 기억한다
const WOKEY = 'wlOrder', WMKEY = 'wlSort';
let WO = null, WS = null, WD = 1, WM = null;  // 이 기기의 순서, 정렬 중인 숫자 칸과 방향, 자리별(state)이나 내 순서(mine)
try { WO = JSON.parse(localStorage.getItem(WOKEY)); WM = localStorage.getItem(WMKEY); } catch (e) { /* 저장 불가 */ }
if (!Array.isArray(WO)) WO = null;
const wlSaved = () => (EDIT ? GRP?.rows : WO || S.watch.order) || [];
const wlMode = () => WM || (wlSaved().length ? 'mine' : 'state');
const wlKeep = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 이번 화면에서만 */ } };
// 지금 가격에 사면: 이탈까지, 위 저항까지, 손익비. 점검 화면의 첫 줄과 같은 값
const nowOf = r => { const l = r.lv, risk = l?.risk ?? null, up = l?.res ?? null; return {risk, up, rr: risk && up != null ? up / risk : null}; };
const m20Hit = r => { const m = r.lv?.m20, need = S.params.levels.sell.confirm[r.mk]; return !!m && (need ? m.run >= need : m.gap < 0); };

const WGRP = [['지지 근처', 0], ['저항 근처', 1], ['나머지', 2]], wlOrd = r => r.lv?.near ? 0 : r.lv?.st === '저항 근처' ? 1 : 2;
function wlSorted(rows) {  // 새로 추가해 순서가 없는 종목은 맨 위
  if (WS) return [...rows].sort((a, b) => { const x = nowOf(a)[WS], y = nowOf(b)[WS]; return x == null ? (y == null ? 0 : 1) : y == null ? -1 : (x - y) * WD; });
  if (wlMode() === 'mine' && wlSaved().length) { const at = new Map(wlSaved().map((id, i) => [id, i])); return [...rows].sort((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1)); }
  return [...rows].sort((a, b) => wlOrd(a) - wlOrd(b));
}
function wlList(all) {
  const rows = wlSorted(all.filter(r => !GF || grpOf(r) === GF)), md0 = WS ? '' : wlMode();
  const seg = [['state', '자리별'], ['mine', '내 순서']].map(([k, t]) => `<button type="button" data-wm="${k}" data-fk="wm${k}" aria-pressed="${md0 === k}">${t}</button>`).join('');
  const back = !EDIT && WO && S.watch.order?.length ? '<button type="button" class="lnk" data-wm="back" data-fk="wmback">PC에서 정한 순서로</button>' : '';
  const hd = [['risk', '이탈까지'], ['up', '위 저항', 'tp'], ['rr', '손익비']].map(([k, t, c]) => `<button type="button"${c ? ` class="${c}"` : ''} data-ws="${k}" data-fk="ws${k}"${WS === k ? ' data-on' : ''} aria-label="${t} 정렬${WS === k ? (WD > 0 ? ', 작은 순' : ', 큰 순') : ''}">${t}${WS === k ? (WD > 0 ? ' ↑' : ' ↓') : ''}</button>`).join('');
  return grpBar(all) + `<div class="wso" role="group" aria-label="목록 순서"><span class="mk">${seg}</span><span class="mut">${back || (NARROW.matches ? '길게 눌러 끌면 이동' : '줄을 끌면 이동')}</span></div>`
    + `<div class="hd w"><span>종목</span><span>위치</span>${hd}</div><div id="wlRows">${md0 === 'state' ? WGRP.map(([t, o]) => { const g = rows.filter(r => wlOrd(r) === o); return g.length ? `<h2 class="wg">${t} <span>${g.length}</span></h2>${g.map(wlRow).join('')}` : ''; }).join('') : rows.map(wlRow).join('')}</div>`;
}
function wlMark(id) { redraw(renderWatch); navState(); if (id) listEls('watch').find(e => e.dataset.k === id)?.focus({preventScroll: true}); }
function wlSort(k) {  // 한 번 더 누르면 반대로, 세 번째는 원래 순서로. 손익비만 큰 순부터
  const d = k === 'rr' ? -1 : 1;
  if (WS !== k) { WS = k; WD = d; } else if (WD === d) WD = -d; else WS = null;
  wlMark();
}
function wlSetMode(m) {
  WS = null;
  if (m === 'back') { WO = null; wlKeep(WOKEY, null); m = 'mine'; }
  WM = m; wlKeep(WMKEY, m); wlMark();
}
// 보이는 줄의 새 순서를 전체 순서에 끼운다. 분류로 걸러 놓고 옮기면 가려진 종목은 제자리에 남는다
function wlMerge(full, seen) { const s = new Set(seen); let i = 0; return full.map(id => s.has(id) ? seen[i++] : id); }
// 순서 상태를 화면에 반영하고 저장한다. 저장되면 참, 실패하면 전 상태로 되돌리고 거짓
const wlState = () => ({ws: WS, wm: WM, rows: (EDIT ? GRP.rows : WO) || null});
function wlApply(s, id) { WS = s.ws; WM = s.wm; if (EDIT) GRP.rows = s.rows || []; else WO = s.rows; wlMark(id); }
async function wlSave(s, id) {
  const was = wlState(); wlApply(s, id);
  if (EDIT) {
    try { GRP = await post('groups', {}, {op: 'rows', name: '', to: s.rows || []}); }
    catch (e) { const y = dgTops(); wlApply(was, id); dgGlide(y); toast(e.message); return false; }
  } else wlKeep(WOKEY, s.rows && JSON.stringify(s.rows));
  wlKeep(WMKEY, s.wm); return true;
}
function wlPlace(seen, id) {
  const was = wlState(), rows = wlMerge(wlSorted(watchRows()).map(r => r.id), seen);
  return {was, saved: wlSave({ws: null, wm: 'mine', rows}, id)};
}

// 끌기 (2026-12-27): 잡은 줄은 손을 따라가고, 옆 줄은 미끄러지며 비켜 주고, 놓으면 새 자리로 들어간다. 문서 순서는 놓은 뒤 한 번만 바꾼다
// 마우스는 위아래로 조금 움직이면, 손가락은 길게 누르면 시작. 휠을 굴리거나 화면 끝에 가까이 대면 목록이 따라 움직인다
const DG_MS = 180, DG_EASE = 'cubic-bezier(.2,.7,.2,1)', DG_CALM = matchMedia('(prefers-reduced-motion:reduce)');
let DG = null, dgEat = false, dgBusy = false;
const dgRows = () => [...document.querySelectorAll('#wlRows .rw')], dgIds = () => dgRows().map(e => e.dataset.k);
const dgTops = () => new Map(dgRows().map(e => [e.dataset.k, e.getBoundingClientRect().top]));
const dgStill = e => { e.getAnimations().forEach(a => a.cancel()); e.style.transform = ''; };
const dgAt = e => { const m = getComputedStyle(e).transform; return m === 'none' ? 0 : new DOMMatrix(m).m42; };
function dgSlide(e, from, to, ms = DG_MS, ez = DG_EASE) {
  dgStill(e); if (to) e.style.transform = `translateY(${to}px)`;
  if (!DG_CALM.matches && from !== to) e.animate([{transform: `translateY(${from}px)`}, {transform: `translateY(${to}px)`}], {duration: ms, easing: ez});
}
// 목록을 다시 그린 뒤, 줄마다 전에 보이던 곳에서 새 자리로
function dgGlide(was, skip, ms, ez) { for (const e of dgRows()) { const y = was.get(e.dataset.k); if (e !== skip && y != null) dgSlide(e, y - e.getBoundingClientRect().top, 0, ms, ez); } }
function dgStart() {
  const g = DG, box = $('wlRows'), top = g.el.getBoundingClientRect().top, hs = box.querySelectorAll('.wg');
  g.on = true; g.box = box; g.grab = g.y0 - top;
  if (hs.length) {  // 자리별 제목은 접는다. 잡은 줄은 있던 자리에 두고 위아래가 모인다
    const was = dgTops(); hs.forEach(h => h.remove());
    box.style.paddingTop = `${top - g.el.getBoundingClientRect().top}px`;
    dgGlide(was, g.el, 280, 'ease-in-out');
  }
  box.classList.add('sorting'); g.el.classList.remove('hold'); g.el.classList.add('drag'); document.body.classList.add('dragging');
  g.L = dgRows(); g.i = g.to = g.L.indexOf(g.el); g.top = g.L.map(e => e.offsetTop); g.h = g.L.map(e => e.offsetHeight); g.sh = g.L.map(() => 0);
  g.bar = EDIT && document.querySelector('#watchList .wgf');  // 분류는 로컬 서버에서만 바꾼다
  if (g.bar) {
    const mine = grpOf(BY[g.el.dataset.k]), tip = document.querySelector('.wso .mut');
    g.bar.classList.add('drop'); for (const b of g.bar.children) b.classList.toggle('no', !b.dataset.gf || b.dataset.gf === mine);
    if (tip) tip.textContent = '분류에 놓으면 옮기기';
  }
  dgTick();
}
// 목록 위로 끌고 나가면 줄은 제자리로 돌아가 흐려지고 이름표가 손을 따라간다. 분류 위에서 놓으면 그 분류로 옮긴다
function dgOver() {
  const g = DG; if (!g.bar) return false;
  const b = document.elementFromPoint(g.x, g.y)?.closest('.wgf button'), hit = b && !b.classList.contains('no') ? b : null, out = g.y < g.box.getBoundingClientRect().top - 24;
  if (hit !== g.hit) { g.hit?.classList.remove('hit'); hit?.classList.add('hit'); g.hit = hit; }
  if (out && !g.chip) {
    g.chip = document.createElement('div'); g.chip.className = 'chip'; document.body.append(g.chip); g.el.classList.add('away');
    g.L.forEach((e, j) => { if (j !== g.i && g.sh[j]) { g.sh[j] = 0; dgSlide(e, dgAt(e), 0); } }); dgSlide(g.el, g.d || 0, 0); g.d = 0; g.to = g.i;
  } else if (!out && g.chip) { g.chip.remove(); g.chip = null; g.el.classList.remove('away'); dgStill(g.el); }
  if (out) {
    const n = names(BY[g.el.dataset.k])[0]; g.chip.textContent = hit ? `${n} → ${hit.dataset.gf}` : n;
    g.chip.style.transform = `translate(${Math.max(8, Math.min(g.x + 12, innerWidth - g.chip.offsetWidth - 8))}px,${Math.max(4, g.y - 46)}px)`;
  }
  return out;
}
function dgPlace() {
  if (dgOver()) return;
  const g = DG, {L, i, top, h} = g, n = L.length - 1;
  const p = Math.max(top[0] - 6, Math.min(top[n] + h[n] - h[i] + 6, g.y - g.grab - g.box.getBoundingClientRect().top));
  g.d = p - top[i]; g.el.style.transform = `translateY(${g.d}px)`;
  let to = i;  // 잡은 줄의 앞쪽 끝이 옆 줄의 가운데를 지나면 자리를 바꾼다
  for (let j = i + 1; j <= n; j++) if (p + h[i] > top[j] + h[j] / 2) to = j;
  for (let j = i - 1; j >= 0; j--) if (p < top[j] + h[j] / 2) to = j;
  if (to === g.to) return;
  g.to = to;
  L.forEach((e, j) => { const s = j > i && j <= to ? -h[i] : j < i && j >= to ? h[i] : 0; if (j !== i && s !== g.sh[j]) { g.sh[j] = s; dgSlide(e, dgAt(e), s); } });
}
function dgTick() {  // 화면 끝에 가까울수록 빨리 넘어간다
  if (!DG?.on) return;
  if (!DG.el.isConnected) { DG.chip?.remove(); DG = null; document.body.classList.remove('dragging'); return; }  // 끄는 사이 목록이 다시 그려졌다
  const u = 70 - DG.y, w = DG.y - (innerHeight - 70), v = u > 0 ? -Math.min(16, u / 5) : w > 0 ? Math.min(16, w / 5) : 0;
  if (v && !DG.hit) scrollBy(0, v);
  dgPlace(); requestAnimationFrame(dgTick);
}
function dgEnd(ok) {
  if (!DG) return;
  const g = DG; clearTimeout(g.t); DG = null; g.el.classList.remove('hold');
  if (!g.on) return;
  dgEat = true; setTimeout(() => { dgEat = false; }, 60);  // 놓을 때 생기는 누르기는 종목을 열지 않는다
  document.body.classList.remove('dragging'); g.chip?.remove(); g.el.classList.remove('away');
  const {i, L, top, h} = g, grp = ok && g.hit?.dataset.gf, to = ok ? g.to : i, at = to > i ? top[to] + h[to] - h[i] : top[to];
  if (!ok) L.forEach((e, j) => { if (j !== i && g.sh[j]) dgSlide(e, dgAt(e), 0); });
  const done = () => {
    dgBusy = false; if (!g.el.isConnected) return;
    const was = dgTops(), old = L.map(e => e.dataset.k), ids = [...old]; ids.splice(to, 0, ids.splice(i, 1)[0]);
    L.forEach(dgStill);
    if (to !== i) { const w = wlPlace(ids, old[i]); dgUndo('순서를 바꿨습니다', w.saved, () => wlSave(w.was)); }
    else redraw(renderWatch);
    if (grp) { const r = BY[old[i]], g0 = grpOf(r); dgUndo(`${names(r)[0]}: ${g0} → ${grp}`, grpSave(r, {group: grp}), () => grpSave(r, {group: g0})); }
    dgGlide(was);
  };
  g.el.classList.add('drop');
  if (DG_CALM.matches) { done(); return; }
  dgBusy = true;
  g.el.animate([{transform: `translateY(${g.d || 0}px)`}, {transform: `translateY(${at - top[i]}px)`}], {duration: 160, easing: DG_EASE, fill: 'forwards'}).finished.then(done, done);
}
function dgUndo(text, saved, back) {  // 놓은 뒤 5초 동안 되돌릴 수 있다
  document.querySelector('.toast.undo')?.remove();
  const t = document.createElement('div'), x = setTimeout(() => t.remove(), 5000);
  t.className = 'toast undo'; t.setAttribute('role', 'status'); t.innerHTML = '<span></span><button type="button">되돌리기</button>'; t.firstChild.textContent = text; document.body.append(t);
  saved.then(ok => { if (!ok) { clearTimeout(x); t.remove(); } });
  t.lastChild.onclick = async () => { clearTimeout(x); t.remove(); if (await saved) { const y = dgTops(), p = back(); dgGlide(y); await p; } };
}
function wlDragInit() {
  const box = $('watchList');
  box.addEventListener('pointerdown', e => {
    const el = e.target.closest('#wlRows .rw'); if (!el || e.button || !e.isPrimary || dgBusy) return;
    DG = {el, x: e.clientX, y: e.clientY, y0: e.clientY, x0: e.clientX, id: e.pointerId, touch: e.pointerType !== 'mouse', on: false};
    if (DG.touch) { el.classList.add('hold'); DG.t = setTimeout(() => { if (DG && !DG.on) { navigator.vibrate?.(10); dgStart(); } }, 280); }
  });
  document.addEventListener('pointermove', e => {
    if (!DG || e.pointerId !== DG.id) return;
    DG.x = e.clientX; DG.y = e.clientY;
    if (DG.on) return;  // 자리는 화면을 그릴 때마다 dgTick이 옮긴다
    if (DG.touch) { if (Math.hypot(e.clientX - DG.x0, e.clientY - DG.y0) > 8) dgEnd(false); return; }  // 길게 누르기 전에 움직이면 스크롤
    if (!e.buttons) { dgEnd(false); return; }
    if (Math.abs(e.clientY - DG.y0) >= 5) dgStart();
  });
  document.addEventListener('pointerup', e => { if (e.pointerId === DG?.id) dgEnd(true); });
  document.addEventListener('pointercancel', e => { if (e.pointerId === DG?.id) dgEnd(false); });
  box.addEventListener('touchmove', e => { if (DG?.on) e.preventDefault(); }, {passive: false});
  box.addEventListener('contextmenu', e => { if (DG?.touch) e.preventDefault(); });
  document.addEventListener('click', e => { if (dgEat) { dgEat = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && DG?.on) { e.stopImmediatePropagation(); dgEnd(false); return; }
    const d = {ArrowUp: -1, ArrowDown: 1}[e.key], el = d && e.altKey && e.target.closest?.('#wlRows .rw'); if (!el) return;  // Alt+위아래: 키보드로 옮기기
    const ids = dgIds(), i = ids.indexOf(el.dataset.k); e.preventDefault();
    if (ids[i + d] == null) return;
    ids.splice(i + d, 0, ids.splice(i, 1)[0]); wlPlace(ids, el.dataset.k);
  });
}

// 종목 이름 아래 8칸: 어느 화면에서나 보이는 판단 요약. 윗줄은 가격의 자리, 아랫줄은 배경. 누르면 자세한 화면으로
const sumTo = g => typeof g === 'number' ? `data-sec="${g}"` : g.startsWith('IX:') ? `data-mix="${g}"` : `data-vw="${g}"`;  // 점검의 상자, 지수 차트, 다른 화면
function sumH(r, d) {
  const l = r.lv, n = nowOf(r), f = v => fp(v, r.mk), m = l.m20, need = S.params.levels.sell.confirm[r.mk], k = d && mktOf(d, r), q = d?.lv?.q ?? r.cl, dash = d ? '—' : '';
  const Q = d?.q?.rev?.length ? d.q : null, i = Q ? Q.rev.length - 1 : 0, yo = Q && Q.rev[i] != null && Q.rev[i - 4] > 0 ? Q.rev[i] / Q.rev[i - 4] - 1 : null;
  const z = r.va && d?.val, mm = z && vaDef(z), md1 = z && vaCmp(z, mm).md, v = z && z.me[mm];
  const C = [
    ['자리', l.st === '중간' ? '지지와 저항 사이' : l.st === '저항 근처' && l.lost ? '이탈한 지지 근처' : l.st, l.new && l.st.startsWith('지지') ? '지지 확인 전' : l.broke ? `${f(l.broke)} ${l.lost ? '이탈' : '아래로 내려옴'}` : l.line?.st === 'brk' ? `추세선 돌파 ${md(l.line.day)}` : '', 'lv'],
    ['이탈까지', n.risk == null ? '없음' : pct(-n.risk), n.risk == null ? '아래 지지 없음' : f(q * (1 - n.risk)), 1],
    ['위 저항까지', n.up == null ? '없음' : pct(n.up), n.up == null ? '최근 1년 기준' : f(q * (1 + n.up)), 1],
    ['손익비', n.rr == null ? '—' : n.rr.toFixed(1), n.rr != null ? '지금 가격 기준' : n.risk == null ? '아래 지지 없음' : '위 저항 없음', 1],
    [`${S.params.levels.sell.months}개월선`, m ? pct(m.gap, 0) : '—', !m ? '상장 기간 부족' : m20Hit(r) ? (!need ? '매도 기준 아래' : m.gap < 0 ? `${m.run}달째 아래` : `${m.run}달 연속 아래였음`) : m.gap < 0 ? (m.run ? `월말 ${m.run}번 아래` : '이번 달 아래') : '위', 2, m20Hit(r)],
    ['시장', k ? pct(k.a2) : dash, k ? `${k.n} 200일선 대비` : '', k ? k.id : 1],
    ...(r.fs ? [['매출 성장', yo == null ? dash : gpct(yo), Q ? `${Q.labels[i]} 전년 대비` : '', 'fs']] : []),
    ...(r.va ? [['밸류', v ? mult(v) : dash, v && md1 ? `피어보다 ${Math.abs(Math.round((v / md1 - 1) * 100))}% ${v < md1 ? '낮음' : '높음'}` : d ? '비교할 값 없음' : '', 'val']] : [])];
  return `<div class="dsum">${C.map(([t, b, s, g, bad]) => `<button type="button" ${sumTo(g)} data-fk="sum${t}"><span>${t}</span><b${bad ? ' class="bad"' : ''}>${b}</b><small>${s || '&nbsp;'}</small></button>`).join('')}</div>`;
}
