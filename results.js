// 실적 화면: 분기 실적 카드, 사건 표시, 기업별 지표 (2026-12-26 app.js에서 나눔). 공용 함수와 상태는 app.js에 있다
// 분기 실적 카드 (2026-10-11 목업 v2). 단위: US 매출 억/만 달러, KR 매출 조/억 원, EPS 달러/원
const sgn = v => v < 0 ? '−' : '';
const QK = {rev: {t: '매출', d: '분기 매출'}, eps: {t: 'EPS', d: '주당순이익'}, margin: {t: '순이익률', d: '순이익 ÷ 매출', pp: true}};
// 카드 제목 (2026-12-25, 목업 2안): 왼쪽에 이름과 뜻, 오른쪽에 값과 전년 대비. 전년 값이 없으면 분기
const cardHead = (name, def, val, unit, y, q) => `<span class="ct"><span><b>${esc(name)}</b><span class="mut">${esc(def || '')}</span></span><span><b>${val}<small>${unit}</small></b><span class="mut">${y ? `전년 대비 <span class="${y.up ? 'up' : 'dn'}">${y.t}</span>` : q}</span></span></span>`;
// 뜻이 두 줄이 되는 카드가 있어도 같은 줄의 그래프 높이를 맞춘다
function evenHeads(box) {
  const rows = {};
  box.querySelectorAll('.ct').forEach(e => { (rows[Math.round(e.getBoundingClientRect().top)] ||= []).push(e); });
  Object.values(rows).forEach(a => { const h = Math.max(...a.map(e => e.offsetHeight)); a.forEach(e => { e.style.minHeight = h + 'px'; }); });
}
// 사건 표시 (2026-12-25): 고른 사건을 그 분기 막대와 가격 차트에 점선으로. 로컬은 저장된 값, 공개 화면은 빌드에 든 값
let EV = null, CAND = {}, evNow = [];
const evOf = d => EV ? (EV[d.id]?.shown || []).map(e => ({key: e.key, d: e.date, t: e.name, url: e.url, src: e.src, ma: e.ma})) : d.ev || [];
function evSet(d) {  // 사건이 든 분기: 분기 끝날이 그날 이후인 첫 분기 (회계 분기가 달력과 달라도 맞는다)
  const q = d.q, D0 = q && new Date(Date.parse(q.ends[0]) - 92 * 864e5).toISOString().slice(0, 10);
  evNow = evOf(d).map(e => ({...e, q: q && e.d > D0 ? q.labels[q.ends.findIndex(x => x >= e.d)] : null}));
}
// 최근 12분기에 사건이 있으면 카드도 12분기. 좁으면 분기 이름과 숫자를 한 칸씩 건너 적는다
const evCount = (labels, W) => W >= 290 && evNow.some(e => labels.slice(-12).includes(e.q)) ? 12 : 8;
// labels: 보이는 분기, X(i): 막대 가운데, Y(i): 막대 숫자 위. 반환: 위에 비울 높이와 그림. 이름이 겹치면 줄을 바꾼다
function evTop(labels, W, X, Y) {
  const by = {}; evNow.forEach(e => { const i = labels.indexOf(e.q); if (i >= 0) by[i] = by[i] ? `${by[i]}, ${e.t}` : e.t; });
  const rows = [], L = Object.entries(by).map(([i, t]) => { const w = Math.min(W, t.length * 12 + 4), x = X(+i), l = Math.max(0, Math.min(W - w, x - w / 2)); let r = 0; while (rows[r] > l) r++; rows[r] = l + w + 6; return {i: +i, t, x, c: l + w / 2, r}; });
  const E = rows.length ? 8 + rows.length * 15 : 0;
  return {E, s: L.map(e => `<g class="evm"><line x1="${e.x}" x2="${e.x}" y1="${e.r * 15 + 17}" y2="${E + Y(e.i)}"/><text x="${e.c}" y="${e.r * 15 + 12}" text-anchor="middle">${esc(e.t)}</text></g>`).join('')};
}
const qPlus = (l, n) => { const v = +l.slice(0, 2) * 4 + +l[3] - 1 + n; return `${String(Math.floor(v / 4)).padStart(2, '0')}.${v % 4 + 1}Q`; };
// 인수와 합병은 그 뒤 1년의 전년 대비를 부풀린다. 분기 끝 잔액은 네 분기, 매출은 분기 중간부터 들어와 다섯 분기
const evYoy = (labels, n, what) => evNow.filter(e => e.ma && labels.includes(e.q)).map(e => { const z = qPlus(e.q, n), l = labels[labels.length - 1]; return `${e.q}${e.q === l ? '' : `~${z < l ? z : l}`} ${what}전년 대비에 ${e.t} 영향 포함`; });
const evLink = e => e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${e.d} ${esc(e.t)}, ${esc(e.src)}</a>` : `${e.d} ${esc(e.t)}`;
function evRender(d, r) {
  const L = evOf(d), y = d.q ? evYoy(d.q.labels, 4, '매출 ') : [];
  $('qev').innerHTML = L.length ? `<p>${L.map(evLink).join('<br>')}</p>${notesH(y)}` : '';
  $('evBox').hidden = !EDIT || !!r.etf || !!r.ix; if (!EDIT) return;
  const v = EV?.[r.id] || {shown: [], hidden: []}, on = new Set(v.shown.map(e => e.key)), C = (CAND[r.id] || []).filter(c => !on.has(c.key) && !v.hidden.includes(c.key));
  $('evSum').textContent = `차트에 사건 표시${C.length ? ` (공시 후보 ${C.length})` : ''}`;
  const row = (c, h) => `<div class="cand" data-key="${esc(c.key || '')}">${h}</div>`;
  $('evList').innerHTML = v.shown.map(e => row(e, `<span class="cd">${e.date}</span><b>${esc(e.name)}</b><span class="cb"><button type="button" data-ev="remove">빼기</button></span>`)).join('')
    + C.map(c => row(c, `<input class="cd" data-f="date" value="${esc(c.date)}" aria-label="날짜"><input data-f="name" value="${esc(c.name)}" maxlength="20" placeholder="차트에 쓸 이름" aria-label="이름"><span class="cb"><button type="button" data-ev="show">표시</button><button type="button" data-ev="hide">숨기기</button></span><p>${esc(c.text)}${c.text.length > 200 ? '…' : ''} <a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.src)}</a></p>`)).join('')
    + row({}, `<input class="cd" data-f="date" placeholder="2026-01-15" aria-label="날짜"><input data-f="name" maxlength="20" placeholder="이름, 예: 신제품 출시" aria-label="이름"><span class="cb"><button type="button" data-ev="show">직접 추가</button></span>`)
    + (v.hidden.length ? `<div class="cand"><span class="cb"><button type="button" data-ev="unhide">숨긴 후보 ${v.hidden.length}건 다시 보기</button></span></div>` : '');
}
async function evSave(b) {
  const id = cur, box = b.closest('.cand'), f = n => box.querySelector(`[data-f=${n}]`)?.value.trim() || '';
  try { EV = (await post('events', BY[id], {op: b.dataset.ev, key: box.dataset.key || '', date: f('date'), name: f('name')})).items; } catch (e) { toast(e.message); return; }
  if (cur === id) draw(id);
}
function qyoy(q, k, i) {
  // 전년 동기 대비. 전년이 적자면 흑전/적자 (§8.2), 순이익률은 %p 차이
  const a = q[k], p = q.ago[i] == null ? null : a[q.ago[i]], v = a[i];  // 빠진 분기가 있으면 4칸 앞이 1년 전이 아니다 (2026-12-26)
  if (p == null || v == null) return null;
  if (QK[k].pp) { const d = v - p; return {t: (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + '%p', up: d >= 0}; }
  if (p > 0 && v >= 0) return {t: (v >= p ? '+' : '−') + Math.abs(Math.round((v - p) / p * 100)) + '%', up: v >= p};
  return {t: v > 0 ? '흑전' : '적자', up: v > 0};
}
function qunit(k, q, mk) {
  // 분기마다 조와 억이 섞이지 않게 가장 큰 값으로 단위를 정한다
  if (k === 'margin') return {u: '%', f: v => sgn(v) + Math.abs(v).toFixed(1)};
  if (k === 'eps') return mk === 'KR' ? {u: '원', f: v => sgn(v) + Math.round(Math.abs(v)).toLocaleString()} : {u: '달러', f: v => sgn(v) + Math.abs(v).toFixed(2)};
  const m = Math.max(0, ...q.rev.map(v => Math.abs(v || 0)));
  const [s, u, d] = mk === 'KR' ? (m >= 1e12 ? [1e12, '조 원', 1] : [1e8, '억 원', 0]) : m >= 1e8 ? [1e8, '억 달러', 1] : [1e4, '만 달러', 0];
  return {u, f: v => sgn(v) + (Math.abs(v) / s).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d})};
}
function qhead(k, q, mk) {
  const a = q[k], v = a[a.length - 1], U = qunit(k, q, mk), y = qyoy(q, k, a.length - 1);
  return cardHead(QK[k].t, QK[k].d, v == null ? '—' : U.f(v), v == null ? '' : U.u, y, q.labels[a.length - 1]);
}
function qchart(k, q, mk, W, H = 178, n = 8) {
  // 세 지표 모두 막대. 위에는 값, 축 아래에는 분기와 전년 대비 (2026-12-25 목업 2안). 실제 폭으로 그려 글자가 줄지 않는다
  const a = q[k], N = a.length, o = Math.max(0, N - n), lab = q.labels.slice(o), nums = a.slice(o).filter(v => v != null), U = qunit(k, q, mk); n = N - o;
  if (!nums.length) return '<span class="mut">—</span>';
  const mx = Math.max(...nums, 0), mn = Math.min(...nums, 0), R = mx - mn || 1, bw = W / n, big = H > 178, B = Math.min(big ? 88 : 44, bw * (big ? .72 : .66)), fs = big ? 14 : W < 330 ? 11 : 12;
  const y = v => (big ? 24 : 18) + (mx - v) / R * (H - (big ? 74 : 64) - (mn < 0 ? 15 : 0)), tight = Math.max(...nums.map(v => U.f(v).length)) * fs * .56 > bw;  // 값이 칸보다 넓으면 한 분기씩 건너 적는다
  let s = `<line x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)"/>`;
  a.slice(o).forEach((v, i) => {
    const cx = i * bw + bw / 2, yy = qyoy(q, k, i + o), T = (y, t, c, b) => `<text x="${cx}" y="${y}" text-anchor="middle" font-size="${fs}" fill="var(${c})"${b ? ' font-weight="600"' : ''}>${t}</text>`;
    const nm = bw >= 38 || (n - 1 - i) % 2 === 0;  // 분기 이름과 전년 대비 자리
    if (nm) s += T(H - (big ? 27 : 24), lab[i], '--tx2');
    if (yy && nm) s += T(H - 7, yy.t.replace('%p', ''), '--tx2');
    if (v == null) return;
    s += `<rect x="${cx - B / 2}" y="${Math.min(y(v), y(0))}" width="${B}" height="${Math.max(1, Math.abs(y(v) - y(0)))}" fill="var(${i === n - 1 ? '--cr' : '--gb'})"/>`;
    if (!tight || (n - 1 - i) % 2 === 0) s += T(v < 0 ? y(v) + (big ? 16 : 13) : y(v) - (big ? 7 : 5), U.f(v), '--tx', i === n - 1);
  });
  const ev = evTop(lab, W, i => i * bw + bw / 2, i => y(Math.max(a[i + o] || 0, 0)) - 17);
  return `<svg viewBox="0 0 ${W} ${H + ev.E}" width="100%" height="${H + ev.E}" role="img" aria-label="${QK[k].t} ${n}분기 차트"><g transform="translate(0 ${ev.E})">${s}</g>${ev.s}</svg>`;
}
function qtable(q, mk, yoy) {
  const ks = Object.keys(QK), U = ks.map(k => qunit(k, q, mk));
  return `<table class="qt"><thead><tr><th>분기</th>${ks.map((k, j) => `<th>${QK[k].t}${k === 'margin' ? '' : ` (${U[j].u})`}</th>${yoy && !j ? '<th>전년 대비</th>' : ''}`).join('')}</tr></thead><tbody>`
    + q.labels.map((l, i) => i < q.labels.length - 8 ? '' : `<tr><td>${l}</td>${ks.map((k, j) => {
      const v = q[k][i], y = yoy && !j && qyoy(q, k, i);
      return `<td class="${v < 0 ? 'dn' : ''}">${v == null ? '—' : U[j].f(v) + (k === 'margin' ? '%' : '')}</td>${yoy && !j ? `<td class="${y ? y.up ? 'up' : 'dn' : ''}">${y ? y.t : '—'}</td>` : ''}`;
    }).join('')}</tr>`).reverse().join('') + '</tbody></table>';
}
let qNow = null;  // 폭이 바뀌면 다시 그린다 (크게 보기, 창 크기)
function qcards(q, mk) {
  qNow = [q, mk];
  const w = $('fq').clientWidth, n = w >= 1000 ? 3 : w >= 520 ? 2 : 1, W = Math.floor((w - (n - 1) * 32) / n);
  if (!w) return;
  const m = evCount(q.labels, W);
  $('qtag').textContent = `${q.labels[q.labels.length - 1]}까지 ${Math.min(m, q.labels.length)}분기`;
  $('fq').className = 'c' + n;
  $('fq').innerHTML = Object.keys(QK).map(k => `<button type="button" class="q" data-q="${k}" aria-label="${QK[k].t} 크게 보기">${qhead(k, q, mk)}${qchart(k, q, mk, W, 178, m)}</button>`).join('') + (n === 2 ? qtable(q, mk, W >= 310) : '');
  evenHeads($('fq'));
  $('fq').querySelectorAll('.q').forEach(b => b.onclick = () => qopen(b.dataset.q, q, mk));
}
// 기업별 지표 (실적 화면, 2026-12-25). 값과 단위, 전년 대비는 kpi.py가 만든다
let kNow = null, kW = 0;
const kf = (v, n) => v.toLocaleString('en-US', {minimumFractionDigits: n, maximumFractionDigits: n}).replace('-', '−');
const lastOf = a => a.findLastIndex(v => v != null);
const ytx = (m, y) => y == null ? '' : `${y < 0 ? '−' : '+'}${m.pp ? Math.abs(y).toFixed(m.dec) + '%p' : Math.abs(y * 100).toFixed(0) + '%'}`;
// 값이 하나인 차트는 최근 분기만 진홍, 여러 값을 비교하는 차트는 범례 색 (2026-12-27, Alex 엑셀 차트의 색)
const PC = m => m.parts.length === 2 ? ['--s1', '--cr'] : ['--s1', '--s2', '--cr'];
// 막대(왼쪽 눈금, 금액) 위에 꺾은선(오른쪽 눈금, %). 두 눈금의 칸 수를 맞춰 가로줄을 함께 쓴다
const STEP = [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 400, 500, 1000, 2000, 3000, 4000, 5000, 10000, 15000, 20000, 50000];
function combo(m, W, H) {  // H를 주면 확대 창이라 글자와 막대도 키운다
  const tot = j => m.stacked ? m.bars.reduce((a, b) => a + (b[3][j] || 0), 0) : Math.max(...m.bars.map(b => b[3][j] ?? 0)), wide5 = m.k.some((_, j) => tot(j) > 1000), LG = (H ? 38 : 30) + (wide5 ? 14 : 0), RG = H ? 52 : 42, P = W - LG - RG, n = Math.min(m.k.length, H ? 99 : Math.floor(P / 36)), s = m.k.length - n, BH = H ? H - 48 : W < 420 ? 210 : 240, T = 22, TH = T + BH + (H ? 26 : 22), bw = P / n, X = j => LG + bw * j + bw / 2, y0 = T + BH;
  const B = m.bars.map(([a, c, d, v]) => [c, v.slice(s)]), L = m.lines.map(([a, c, v]) => [c, v.slice(s)]), N = 5;
  const mx = Math.max(...m.k.map((_, j) => tot(j)).slice(s)), mn = Math.min(0, ...B.flatMap(b => b[1]).filter(v => v != null)), kn = mn < 0 ? 1 : 0, ls = STEP.find(x => x * (N - kn) >= mx && x * kn >= -mn), all = L.flatMap(l => l[1]).filter(v => v != null), hi = Math.max(...all), lo = Math.min(...all, 0);
  const rs = STEP.find(x => kn ? x >= -lo && (N - 1) * x >= hi : Math.floor(lo / x) * x + N * x >= hi), r0 = kn ? -rs : Math.floor(lo / rs) * rs, yb = v => y0 - (v / ls + kn) / N * BH, sb = m.stacked ? 1 : B.length, est = j => m.est != null && j + s >= m.est, yl = v => y0 - (v - r0) / (rs * N) * BH, g = Math.min(bw * .82, (sb === 1 ? 36 : 60) * (H ? 1.6 : 1)) / sb;
  let o = `<text x="0" y="10" class="lt">${m.unit}</text><text x="${W}" y="10" class="rt">${m.ru || '%'}</text>`;
  for (let i = 0; i <= N; i++) { const y = y0 - BH / N * i, r = r0 + rs * i; o += `<line x1="${LG}" x2="${LG + P}" y1="${y}" y2="${y}" class="${i !== kn ? 'gl' : 'ax0'}"/><text x="${LG - 6}" y="${y + 4}" class="rt">${kf(ls * (i - kn), ls % 1 ? 1 : 0)}</text><text x="${LG + P + 6}" y="${y + 4}" class="lt">${kf(r, rs % 1 ? 1 : 0)}${m.ru ? '' : '%'}</text>`; }
  B.forEach(([c, v], i) => v.forEach((x, j) => { if (x == null) return; const u = m.stacked ? B.slice(0, i).reduce((a, b) => a + (b[1][j] || 0), 0) : 0, t = yb(u + Math.max(x, 0)), h = Math.abs(yb(u + x) - yb(u)); o += `<rect x="${X(j) - g * sb / 2 + g * (m.stacked ? 0 : i) + .5}" y="${t}" width="${g - 1}" height="${Math.max(h, 1)}" style="fill:var(${c})"${est(j) ? ' class="est"' : ''}/>`; }));
  L.forEach(([c, v]) => { if (lastOf(v) < 0) return; const e = lastOf(v), pt = v.map((x, j) => x == null ? '' : X(j).toFixed(1) + ',' + yl(x).toFixed(1)), cut = m.est == null ? n : m.est - s, q = pt.slice(0, cut).filter(Boolean).join(' '), qe = pt.slice(Math.max(cut - 1, 0)).filter(Boolean).join(' '); if (cut < n) o += `<polyline class="hl" points="${qe}"/><polyline fill="none" stroke="var(${c})" stroke-width="2.4" stroke-dasharray="5 4" points="${qe}"/>`; o += `<polyline class="hl" points="${q}"/><polyline fill="none" stroke="var(${c})" stroke-width="${H ? 3.2 : 2.6}" stroke-linejoin="round" stroke-linecap="round" points="${q}"/><circle cx="${X(m.at != null ? m.at - s : e)}" cy="${yl(v[m.at != null ? m.at - s : e])}" r="4.5" style="fill:var(${c})" class="dot"/>`; });
  for (let j = 0; j < n; j++) if (bw >= 38 || (n - 1 - j) % 2 === 0) o += `<text x="${X(j)}" y="${TH - 5}" class="${j === (m.at != null ? m.at - s : n - 1) ? 'l' : ''}">${m.k[j + s]}${est(j) ? '(E)' : ''}</text>`;
  return `<svg viewBox="0 0 ${W} ${TH}" width="100%" height="${TH}" class="kb" role="img" aria-label="${esc(m.name)}, 막대는 왼쪽 눈금, 선은 오른쪽 눈금">${o}</svg>`;
}
function kbars(m, W, H) {  // H를 주면 확대 창: 받아 둔 분기를 모두
  if (m.kind === 'combo') return combo(m, W, H);
  const n = Math.max(1, Math.min(m.k.length, H ? 99 : W >= 470 ? 12 : evCount(m.k, W))), s = m.k.length - n, V = m.v.slice(s), big = !!H; H = H || 176;
  const T = big ? 26 : 20, B = big ? 46 : 36, line = m.kind === 'line', hi = Math.max(...V, 0), l0 = Math.min(...V), lo = line ? l0 - (hi - l0) * .18 : Math.min(l0, 0), pad = !line && lo < 0 ? 16 : 0;
  const y = v => T + (hi - v) / ((hi - lo) || 1) * (H - T - B - pad), bw = W / n, w = Math.min(bw * .72, big ? 88 : 56), tight = Math.max(...V.map(v => kf(v, m.dec).length)) * (big ? 8 : 6.6) > bw, base = line ? H - B : y(0);
  const ev = evTop(m.k.slice(s), W, i => bw * i + bw / 2, i => y(Math.max(V[i], 0)) - 17), X = j => bw * j + bw / 2;
  const mark = V.map((v, j) => { const x = X(j), L = j === n - 1, c = L ? '--cr' : '--gb';
    if (line) return `<circle cx="${x}" cy="${y(v)}" r="${L ? 5 : 3}" style="fill:var(${c})"/>`;
    if (m.parts) { let a = 0; return m.parts.map(([, p], i) => { const v = p[j + s], t = y(a + v), h = y(a) - t; a += v; return `<rect x="${x - w / 2}" y="${t}" width="${w}" height="${Math.max(h - (i < m.parts.length - 1 ? 1 : 0), .5)}" style="fill:var(${PC(m)[i]})"/>`; }).join(''); }
    return `<rect x="${x - w / 2}" y="${Math.min(y(v), y(0))}" width="${w}" height="${Math.max(Math.abs(y(v) - y(0)), 1)}" style="fill:var(${c})"/>`; }).join('');
  return `<svg viewBox="0 0 ${W} ${H + ev.E}" width="100%" height="${H + ev.E}" class="kb" role="img" aria-label="${esc(m.name)} ${m.k[s]}부터 ${m.k[m.k.length - 1]}까지">${ev.s}<g transform="translate(0 ${ev.E})"><line x1="0" x2="${W}" y1="${base}" y2="${base}" class="ax0"/>${line ? `<polyline points="${V.map((v, j) => X(j) + ',' + y(v)).join(' ')}" fill="none" stroke="var(--gb)" stroke-width="2"/>` : ''}${mark}` + V.map((v, j) => {
    const x = X(j), L = j === n - 1, alt = (n - 1 - j) % 2 === 0;
    return `<text x="${x}" y="${!line && v < 0 ? y(v) + (big ? 16 : 13) : y(v) - (line ? big ? 12 : 9 : big ? 7 : 5)}" class="v${L ? ' l' : ''}">${!tight || alt ? kf(v, m.dec) : ''}</text>${bw >= 38 || alt ? `<text x="${x}" y="${H - (big ? 24 : 18)}" class="${L ? 'l' : ''}">${m.k[j + s]}</text><text x="${x}" y="${H - (big ? 6 : 4)}">${ytx(m, m.y[j + s]).replace('%p', '')}</text>` : ''}`; }).join('') + '</g></svg>';
}
const notesH = a => a?.length ? `<ul class="nts">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
function legend(m) {
  const it = (c, p, v, d, u, ln) => { const e = m.at ?? lastOf(v); return e < 0 || v[e] == null ? '' : `<span><i class="${ln ? 'ln' : ''}" style="background:var(${c})"></i>${esc(p)} ${kf(v[e], d)}${u}</span>`; };
  const a = m.parts ? m.parts.map(([p, v], i) => it(PC(m)[i], p, v, 0, '')) : m.kind === 'combo' ? [...m.lines.map(([p, c, v]) => it(c, p, v, m.ru ? 0 : 1, m.ru ? '억' : '%', 1)), ...m.bars.map(([p, c, d, v]) => it(c, p, v, d, m.lu ?? '억'))] : [];
  return a.length ? `<span class="lg">${a.join('')}</span>` : '';
}
const kNotes = m => [...m.notes, ...m.stock ? evYoy(m.k, 3, '') : []];
function kcard(m, i, wide) {
  const e = m.at ?? lastOf(m.v), y = m.y[e], two = m.kind === 'combo';
  return `<div class="k${wide ? ' w' : ''}"><button type="button" class="q" data-kq="${i}" aria-label="${esc(m.name)} 크게 보기">${cardHead(m.name, m.def, kf(m.v[e], m.dec), m.hu || m.unit, y == null ? null : {up: y >= 0, t: ytx(m, y)}, m.k[e])}${two ? legend(m) : ''}<span data-c="${i}"></span>${two ? '' : legend(m)}</button>`
    + `${notesH(kNotes(m).filter(x => !m.def || !x.endsWith(' = ' + m.def)))}<p>${m.k[e]}, ${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.src)}</a>` : esc(m.src)}</p></div>`;
}
// 어닝콜에서만 나오는 값은 로컬 화면에서 넣는다 (pltr.py)
const kInput = m => `<section class="pn"><h2 class="ph">새 분기 직접 입력 <span>노트북의 로컬 화면에만 보임</span></h2><form class="ins" id="kIn"><label>분기<input name="q" value="${m.man.next}" autocomplete="off"></label><label>전체 RDV (억 달러)<input name="v" inputmode="decimal" placeholder="${m.man.last}" autocomplete="off"></label><button class="lnk">저장</button></form>${notesH(['전체 RDV = 어닝콜에서만 분기마다 언급, 나머지 지표는 자동', '흐린 숫자 = 지난 분기 값', '값을 비우고 저장하면 직접 넣은 값 삭제'])}</section>`;
async function kSave(e) {
  e.preventDefault(); const id = cur, f = e.target;
  try { await post('kpi', BY[id], {q: f.q.value, value: f.v.value}); } catch (x) { toast(x.message); return; }
  toast('저장했습니다. 차트를 다시 만드는 중입니다.'); watchBuild(id);
}
// 증권사 추정치(로컬 화면에만): 실적 뒤에 흐린 막대와 점선으로 잇는다
function withEst(m) {
  const e = EST[cur]?.broker_estimate, n = m.k.length; if (!e || e.name !== m.name) return m;
  const ix = e.k.map((k, i) => i).filter(i => e.k[i] > m.k[n - 1]); if (!ix.length) return m;
  const add = (a, b) => [...a, ...ix.map(i => b[i])], v = add(m.v, e.lines[0]);
  return {...m, at: n - 1, est: n, k: add(m.k, e.k), v, y: v.map((x, i) => i < n ? m.y[i] : x / v[i - 1] - 1), bars: m.bars.map((b, i) => [...b.slice(0, 3), add(b[3], e.bars[i])]),
    lines: m.lines.map((l, i) => [l[0], l[1], add(l[2], e.lines[i])]), notes: [...m.notes, `흐린 막대와 점선 = ${e.src} 추정치, 이 화면에만 표시`]};
}
function kcards(k) {
  kNow = k; const w = $('fsg').clientWidth, M = (k?.ms || []).map(withEst);
  $('fsg').hidden = !M.length; if (!w || !M.length) return;
  const two = w >= 520, G = [...new Set(M.map(m => m.g || ''))], man = EDIT && M.find(m => m.man);
  // 두 칸일 때 홀수면 첫 카드를, 두 눈금 차트가 있으면 그 카드를 한 줄로
  const cells = g => { const L = M.filter(m => (m.g || '') === g); if (L.some(m => m.w != null)) return L.map(m => kcard(m, M.indexOf(m), m.w)).join(''); const one = L.length % 2 === 1 || L[0].kind === 'combo'; return L.map((m, j) => kcard(m, M.indexOf(m), one && (!j || j === L.length - 1 && L.length % 2 === 0))).join(''); };
  $('fsg').innerHTML = G.map(g => `<section class="pn">${g ? `<h2 class="ph">${g}</h2>` : ''}<div class="gg${two ? ' f' : ''}">${cells(g)}</div></section>`).join('') + (man ? kInput(man) : '');
  $('fsg').querySelectorAll('.gg').forEach(evenHeads);
  $('fsg').querySelectorAll('[data-c]').forEach(e => { e.innerHTML = kbars(M[e.dataset.c], e.clientWidth); });
  $('fsg').querySelectorAll('[data-kq]').forEach(b => { b.onclick = () => kopen(M[b.dataset.kq]); });
  if (man) $('kIn').onsubmit = kSave;
}
function qdDraw(n, f) {
  const b = $('qdChart'), w = Math.max(b.clientWidth, n * 50), h = Math.round(Math.max(300, Math.min(580, innerHeight * .5)));
  b.innerHTML = `<div style="width:${w}px">${f(w, h)}</div>`; b.scrollLeft = w; $('qdTable').className = n > 19 ? 'many' : '';
}
function kopen(m) {
  $('qdTitle').textContent = `${m.name} (${m.hu || m.unit})`;
  $('qdHead').textContent = `${m.k[0]}~${m.k[m.k.length - 1]}`;
  $('qdlg').showModal();
  qdDraw(m.k.length, (w, h) => kbars(m, w, h));
  const row = (n, v, d) => `<tr><th>${esc(n)}</th>${v.map(x => `<td>${x == null ? '—' : kf(x, d)}</td>`).join('')}</tr>`, two = m.kind === 'combo';
  $('qdTable').innerHTML = `<thead><tr><th></th>${m.k.map((l, j) => `<th>${l}${m.est != null && j >= m.est ? '(E)' : ''}</th>`).join('')}</tr></thead><tbody>${row(m.vn || (two ? m.bars[0][0] : m.name), m.v, m.dec)}<tr><th>전년 대비</th>${m.y.map(y => `<td>${ytx(m, y) || '—'}</td>`).join('')}</tr>`
    + (m.parts || []).map(([p, v]) => row(p, v, 0)).join('') + (two ? m.bars.slice(m.stacked ? 0 : 1).map(([p, , d, v]) => row(p, v, d)).join('') + m.lines.filter(l => !l[0].endsWith('전년 대비')).map(([p, , v]) => row(m.ru ? p : p + ' (%)', v, m.ru ? 0 : 1)).join('') : '') + '</tbody>';
  $('qdLeg').innerHTML = legend(m) || '강조된 막대: 가장 최근 분기';
  $('qdNote').innerHTML = notesH(kNotes(m));
  const s = $('qdTable').parentElement; s.scrollLeft = s.scrollWidth;  // 좁은 화면에서도 최근 분기부터 보이게
}
new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== kW) { kW = w; kcards(kNow); } }).observe($('fsv'));
let qW = 0;
new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== qW) { qW = w; if (qNow) qcards(...qNow); } }).observe($('fq'));
function qopen(k, q, mk) {
  const a = q[k], U = qunit(k, q, mk);
  $('qdTitle').textContent = `${QK[k].t} (${U.u})`;
  $('qdHead').textContent = `${q.labels[0]}~${q.labels[a.length - 1]}`;
  $('qdNote').innerHTML = k === 'rev' ? notesH(evYoy(q.labels, 4, '')) : ''; $('qdLeg').textContent = '강조된 막대: 가장 최근 분기, 0선 아래: 적자';
  $('qdlg').showModal();
  qdDraw(a.length, (w, h) => qchart(k, q, mk, w, h, 99));
  const row = (name, f) => `<tr><th>${name}</th>${a.map((v, i) => `<td>${f(v, i)}</td>`).join('')}</tr>`;
  $('qdTable').innerHTML = `<thead><tr><th></th>${q.labels.map(l => `<th>${l}</th>`).join('')}</tr></thead><tbody>`
    + row(QK[k].t, v => `<span class="${v != null && v < 0 ? 'dn' : ''}">${v == null ? '—' : U.f(v)}</span>`)
    + row('전년 대비', (v, i) => { const y = qyoy(q, k, i); return y ? `<span class="${y.up ? 'up' : 'dn'}">${y.t}</span>` : '—'; }) + '</tbody>';
  const s = $('qdTable').parentElement; s.scrollLeft = s.scrollWidth;
}
