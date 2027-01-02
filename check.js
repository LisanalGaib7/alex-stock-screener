// 사기 전 점검 (2026-12-27): 차트, 실적, 밸류에 흩어진 값을 한곳에 모으기만 한다. 점수나 매수 판정은 내지 않고, 없는 값은 이유와 함께 비운다
const ckHas = r => !r.ix && !!(r.fs || r.va || r.etf), ckOn = r => ckHas(r) && VW[tab] === 'ck';
const ckGo = (v, t) => `<button type="button" class="lnk" ${sumTo(v)} aria-label="${t} 화면 보기">${t}</button>`;

// 사는 자리 비교 (2026-12-27): 사는 방법마다 같은 가격 눈금 위에 손절 폭과 위쪽 여유를 그린다
const SPOT = {now: ['지금 사면', ''], sup: ['지지까지 내려오면', ''], res: ['저항을 넘으면', '종가 기준'], back: ['이탈한 지지를 되찾으면', '종가 기준'], line: ['주봉 하락 추세선을 넘으면', '주 마지막 종가 기준']};
function ckPlans(b) {  // 지금 가격이 곧 지지 매수 가격이면 한 줄만. 위에 저항이 없으면 피보나치 확장(b.fib)을 참고로 쓴다(ref)
  const q = b.q, t = b.r == null ? null : b.zones[b.r].lo, out = [];
  if (b.stop != null && b.stop < q) out.push({k: 'now', e: q, s: b.stop, t, risk: 1 - b.stop / q, rr: t == null ? null : (t - q) / (q - b.stop)});
  for (const p of b.plans) if (!out.length || Math.abs(p.e / q - 1) > .001) out.push({...p, k: p.k === 'res' && b.zones[b.r].role === 'sup' ? 'back' : p.k});
  return out.map(p => {
    const [n, c] = SPOT[p.k], x = p.t == null && b.fib?.v.find(v => v[1] > p.e);
    return {...p, n, sub: [p.k !== 'now' && `지금보다 ${pct(p.e / q - 1)}`, c].filter(Boolean), ...(x ? {ref: x[0], t: x[1], rr: (x[1] - p.e) / (p.e - p.s)} : {})};
  });
}
function spotAxis(b, rows, W) {  // 모든 줄이 함께 쓰는 눈금. 위쪽 자리가 너무 멀면 끝에서 자르고 화살표로 표시
  const Z = [b.s, b.r].filter(i => i != null).map(i => b.zones[i]), top = Math.max(b.q, ...rows.map(p => p.e), ...Z.map(z => z.hi)), cap = top + 3 * Math.max(...rows.map(p => p.e - p.s));
  const lo = Math.min(b.q, ...rows.map(p => p.s), ...Z.map(z => z.lo)), hi = Math.max(top, ...rows.map(p => Math.min(cap, p.t ?? p.e)));
  return {hi, x: v => +(8 + (Math.min(v, hi) - lo) / (hi - lo) * (W - 16)).toFixed(1)};
}
function spotBar(b, p, A, W, H) {
  const X = A.x, y = H / 2, e = X(p.e), s = X(p.s), t = p.t == null ? null : X(p.t), band = (i, c) => i == null ? '' : `<rect x="${X(b.zones[i].lo)}" width="${Math.max(3, X(b.zones[i].hi) - X(b.zones[i].lo)).toFixed(1)}" height="${H}" fill="var(${c})" opacity=".2"/>`;
  const end = (x, c) => `<path d="M${x} ${y - 7}V${y + 7}" stroke="var(${c})" stroke-width="2"/>`;
  return `<svg width="${W}" height="${H}" aria-hidden="true">${band(b.s, '--up')}${band(b.r, '--dn')}<path d="M${X(b.q)} 0V${H}" stroke="var(--tx)" stroke-width="1.5"/><path d="M${s} ${y}H${e}" stroke="var(--dn)" stroke-width="5"/>${end(s, '--dn')}`
    + (t == null ? '' : `<path d="M${e} ${y}H${t}" stroke="var(--up)" stroke-width="${p.ref ? 2 : 5}"${p.ref ? ' stroke-dasharray="5 3"' : ''}/>` + (p.t > A.hi ? `<path d="M${t - 6} ${y - 5}L${t} ${y}L${t - 6} ${y + 5}" fill="none" stroke="var(--up)" stroke-width="2"/>` : end(t, '--up')))
    + `<circle cx="${e}" cy="${y}" r="5" fill="var(--tx)" stroke="var(--bg)" stroke-width="2"/></svg>`;
}
function spotHead(b, A, f, W, wide) {  // 눈금 이름. 겹치면 한 줄 위로
  const tw = s => [...s].reduce((n, c) => n + (c > '\u1100' ? 12 : 7.2), 0), mid = z => A.x((z.lo + z.hi) / 2), sup = b.zones[b.s], res = b.zones[b.r], L = [[A.x(b.q), `지금 ${f(b.q)}`, '--tx']], rows = [[], [], []];
  if (sup) L.push([mid(sup), (sup.low ? '지지' : '지지 확인 전') + (wide ? ` ${b.q <= sup.hi ? '밴드 안' : pct(sup.hi / b.q - 1)}` : ''), '--up']);
  if (res) L.push([mid(res), (res.role === 'sup' ? '이탈한 지지' : '저항') + (wide ? ` ${pct(res.lo / b.q - 1)}` : ''), '--dn']);
  for (const l of L) {
    const h = tw(l[1]) / 2 + 2, x = l[0] = Math.max(h, Math.min(W - h, l[0]));
    let i = 0; while (i < 2 && rows[i].some(([a, z]) => x - h < z + 6 && x + h > a - 6)) i++;
    rows[i].push([x - h, x + h]); l[3] = i;
  }
  const m = Math.max(...L.map(l => l[3]));
  return `<svg width="${W}" height="${18 + m * 15}" aria-hidden="true">${L.map(([x, s, c, i], k) => `<text x="${x.toFixed(1)}" y="${12 + (m - i) * 15}" text-anchor="middle" font-size="12" fill="var(${c})"${k ? '' : ' font-weight="600"'}>${s}</text>`).join('')}</svg>`;
}
function spotTable(b, rows, f, W, Q, mk) {
  if (!rows.length) return '';
  const phone = W < (Q ? 640 : 560), G = phone ? W : Math.max(110, Math.min(W > 900 ? Math.round(W * .42) : 190, W - (Q ? 530 : 494))), A = spotAxis(b, rows, G), head = spotHead(b, A, f, G, phone || G > 300);
  const up = p => p.t == null ? '없음' : `${f(p.t)}<small>${p.ref ? `피보 ${p.ref}` : '저항'}</small>`, rr = p => `<b class="rr${p.ref ? ' ref' : ''}">${p.rr == null ? '—' : p.rr.toFixed(1)}</b>${p.ref ? '<small>참고</small>' : ''}`, stop = p => `${pct(-p.risk)}<small>이탈 ${f(p.s)}</small>`;
  const n = i => !Q[i] ? '—' : `<b>${Q[i].n.toLocaleString('en-US')}주</b>${Q[i].cap ? '*' : ''}<small>${ckAmt(Q[i].n * rows[i].e, mk)}</small>`, C = ['매수가', '손절 폭', '위쪽 자리', '손익비'], th = a => a.map(t => `<th scope="col">${t}</th>`).join('');
  if (phone) return `<table class="sp nar"><thead><tr><td colspan="4">${head}</td></tr><tr>${th(C)}</tr></thead>${rows.map((p, i) => `<tbody><tr><th colspan="4" scope="rowgroup"><b>${p.n}</b> <span>${p.sub.join(', ')}</span>${spotBar(b, p, A, G, 26)}</th></tr><tr><td>${f(p.e)}</td><td>${stop(p)}</td><td>${up(p)}</td><td>${rr(p)}</td></tr>${Q ? `<tr><td colspan="4" class="qty">수량 ${n(i).replace('<small>', ' <span>').replace('</small>', '</span>')}</td></tr>` : ''}</tbody>`).join('')}</table>`;
  return `<table class="sp"><thead><tr><th scope="col">언제 사나</th><td>${head}</td>${th(Q ? [...C, '수량'] : C)}</tr></thead><tbody>${rows.map((p, i) => `<tr><th scope="row"><b>${p.n}</b>${p.sub.map(s => `<small>${s}</small>`).join('')}</th><td>${spotBar(b, p, A, G, 62)}</td><td>${f(p.e)}</td><td>${stop(p)}</td><td>${up(p)}</td><td>${rr(p)}</td>${Q ? `<td>${n(i)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}
function spotNote(b, rows, f, W) {
  const F = b.fib, M = b.tf?.M, i = M ? M.h.indexOf(Math.max(...M.h)) : -1, refs = [...new Set(rows.map(p => p.ref).filter(Boolean))], nar = S.params.levels.sell.narrow;
  return [rows.some(p => p.t != null) && '손익비 = 위쪽 자리까지 오를 폭 ÷ 손절 폭. 파는 가격이 아니라 첫 점검 자리까지의 여유',
    refs.length && `피보 ${refs.join(', ')} = 위에 저항이 없을 때만 쓰는 참고값. ${md(F.a[0])} ${f(F.a[1])}에서 ${md(F.b[0])} ${f(F.b[1])}까지 내린 폭을 저점에서 ${refs.join(', ')}배 올린 자리`,
    refs.length && i >= 0 && M.h[i] > b.q && `전고점 = ${f(M.h[i])} (${dt(M.d[i], 'M')}), 지금보다 ${pct(M.h[i] / b.q - 1)}`,
    rows.some(p => p.k === 'line') && '주봉 하락 추세선 = 낮아진 주봉 고점 두 개를 이은 선. 매주 내려가므로 매수가도 달라짐',
    rows.length && rows.some(p => p.t > spotAxis(b, rows, W).hi) && '화살표 = 그림 밖까지 이어지는 거리',
    b.s == null && '아래에 지지 밴드가 없어 지금 살 때의 이탈 가격 없음', rows.some(p => p.risk <= nar) && `손절 폭 ${nar * 100}% 이하 = 과거 지지 근처 매수에서 이탈 때 실제 손실이 계획의 평균 약 2배였던 구간`];
}
const ckNote = a => (a = a.filter(Boolean)).length ? `<ul class="vn">${a.map(t => `<li>${t}</li>`).join('')}</ul>` : '';
const ckPn = (t, s, go, h) => `<div class="pn"><h2 class="ph">${t} <span>${s}</span>${go}</h2>${h}</div>`;

// 배경 (2026-12-27): 시장, 밸류, 실적을 한 줄씩. 제목을 누르면 자세한 화면
const ckRow = (t, s, go, kv, li) => `<tr><th scope="row">${go ? ckGo(go, t) : t}<small>${s}</small></th><td>${kv.length ? `<dl>${kv.map(([k, v, c]) => `<div><dt>${k}</dt><dd${c ? ` class="${c}"` : ''}>${v}</dd></div>`).join('')}</dl>` : ''}${(li = li.filter(Boolean)).length ? `<small>${li.join('. ')}</small>` : ''}</td></tr>`;
function ckMkt(d, r) {
  const m = mktOf(d, r); if (!m) return ckRow('시장', '', '', [], ['지수 값 없음']);
  return ckRow('시장', m.n, m.id, [['50일선 대비', pct(m.a5), m.a5 < 0 ? 'dn' : 'up'], ['200일선 대비', pct(m.a2), m.a2 < 0 ? 'dn' : 'up'], m.F && ['20일 안에 5% 이상 하락한 비율', `${m.fr}%`]].filter(Boolean),
    [m.F && `하락 비율은 과거 같은 위치 기준. 두 선 위일 때 ${m.F[0]}%`, d.mkt.beta != null && `${m.n} 1% 움직일 때 평균 ${d.mkt.beta}% (최근 1년)`]);
}
function ckVal(d, r) {
  const z = d.val; if (!r.va || !z) return ckRow('밸류', '', '', [], ['비교 자료 없음']);
  const m = vaDef(z), {P, md, ok, g, gm} = vaCmp(z, m), v = z.me[m], gn = P ? 'EPS 성장' : '매출 성장', few = z.me.n < S.params.minAnalysts;
  return ckRow('밸류', P ? 'NTM PER' : 'NTM EV/매출', 'val', [['이 종목', mult(v)], [`피어${ok.length ? ` ${ok.length}곳` : ''} 중간값`, mult(md)], [gn, gpct(g(z.me))], [`피어 ${gn}`, gpct(gm)]],
    [md && v ? `피어 중간값보다 ${Math.abs(Math.round((v / md - 1) * 100))}% ${v < md ? '낮음' : '높음'}` : v ? '비교할 피어 부족' : '예상치가 없어 배수 계산 불가', few && (z.me.n ? `분석가 ${z.me.n}명, 참고만` : '분석가 예상치 없음')]);
}
function ckFs(d, r) {
  const Q = d.q; if (!r.fs || !Q?.rev?.length) return ckRow('실적', '', '', [], ['분기 실적 없음']);
  const i = Q.rev.length - 1, yo = k => Q.rev[k] != null && Q.rev[k - 4] > 0 ? Q.rev[k] / Q.rev[k - 4] - 1 : null, mg = k => Q.margin[k] == null ? '' : `${Q.margin[k].toFixed(1)}%`.replace('-', '−');
  return ckRow('실적', Q.labels[i], 'fs', [['매출 전년 대비', gpct(yo(i))], ['직전 분기의 전년 대비', gpct(yo(i - 1))], ['순이익률', mg(i) ? mg(i) + (mg(i - 4) ? ` <span class="mut">1년 전 ${mg(i - 4)}</span>` : '') : '—'],
    ['다음 실적', r.earn ? `${md(r.earn)}${r.earnDays == null ? '' : ` <span class="mut">${r.earnDays}일 뒤</span>`}` : '—']], [!r.earn && (r.mk === 'KR' ? '국장은 실적 발표일을 받을 곳이 없어 비움' : '다음 실적일 자료 없음')]);
}
// 매도 기준 (2026-12-27): 틀리면 이탈 가격, 추세가 끝나면 20개월선, 크게 오른 뒤에는 10주선. 위쪽 자리는 점검할 가격으로만 보인다
// 20개월선은 미국만 월말 2달 연속으로 확인한다 (levels.sell.confirm). 아래 숫자는 과거 시험의 결과라 다시 재면 함께 고친다 (m4_findings §4-66)
const sellAt = z => z.run >= z.need ? `<span class="bad">${z.q < z.m ? `${z.run}달째 아래` : `${z.run}달 연속 아래였음, 지금은 위`}</span>` : z.run ? (z.q < z.m ? `월말 ${z.run}번 아래` : '지난 월말만 아래') : z.q < z.m ? '이번 달 아래' : '위';
const SELL_WHY = `<details class="help"><summary>미국과 한국의 20개월선 기준이 다른 이유</summary><table class="cky"><thead><tr><th></th><th>미국</th><th>한국</th></tr></thead><tbody>${[
  ['지금 쓰는 기준', '월말 2달 연속', '주봉 1번'], ['주봉 1번일 때 평균 수익', '+3.4%', '+1.8%'], ['월말 2달 연속일 때 평균 수익', '+5.7%', '+2.6%'], ['새 종목으로 다시 잰 차이', '+2.5%p', '0.0%p'],
  ['20개월선 이탈 1년 뒤 오른 비율', '58%', '47%'], ['그 1년 수익의 중앙값', '+5.8%', '-2.5%']].map(a => `<tr><td>${a[0]}</td><td>${a[1]}</td><td>${a[2]}</td></tr>`).join('')}</tbody></table>${ckNote([
  '미국 = 선 아래로 내려간 뒤에도 절반 넘게 다시 오른 시장. 월말까지 기다리는 편이 나음', '한국 = 일부만 급등하고 절반 넘게 내린 시장. 기다린 효과가 새 종목에서 사라짐',
  '대가 = 미국에서 50% 넘게 올랐다가 손실로 끝난 비율이 6%에서 14%로 증가', '강세장과 약세장에 따라 기준을 바꾸는 방법은 효과 없음',
  '근거 = 2007~2026년 지지 근처 매수, 미국 66,101번과 한국 62,024번. 최대 5년 보유, 지금 상장된 종목만, 비용과 배당 제외'])}</details>`;
function sellOf(d, r) {  // 오르면 점검할 자리(up)와 내리면 파는 기준(dn). 산 종목은 매수가, 아니면 지금 가격에서 잰다(e)
  const R = S.params.levels.sell, b = d.lv, q = b.q, M = b.tf?.M, W = b.tf?.W, p = OWN[r.id] || null, hi = Math.max(...b.day.c.slice(-250)), need = R.confirm[r.mk], run = d.lvr?.m20?.run || 0;
  let x = null; const k = 2 / (R.months + 1), E = (M?.c || []).map((c, i) => { x = i ? c * k + x * (1 - k) : c; return i < R.months - 1 ? null : x; }), m = E.length ? E[E.length - 1] : null;
  const wk = (W?.c || []).map((_, i, a) => i < R.weeks - 1 ? null : a.slice(i - R.weeks + 1, i + 1).reduce((s, c) => s + c, 0) / R.weeks), w = wk.length ? wk[wk.length - 1] : null;
  const big = !!p && q >= R.gain * p, was = !!p && !big && hi >= R.gain * p, e = p || q, s = stopOf(r, b), rr = v => s == null || s >= e ? null : (v - e) / (e - s);
  const up = b.zones.map(z => z.lo).filter(v => v > q).sort((a, z) => a - z).slice(0, 2).map(v => ({n: '저항', s: '', v})), top = () => Math.max(q, ...up.map(u => u.v));
  for (const [f, v] of b.fib?.v || []) if (up.length < 2 && v > top()) up.push({n: `피보 ${f}`, s: '참고', v, ref: 1});
  const fix = p ? OWNS[r.id] : null, bought = p ? OWND[r.id] : null, since = bought || fix?.asof, day = s => `${s.slice(0, 4) === b.day.d.at(-1).slice(0, 4) ? '' : s.slice(0, 4) + '/'}${md(s)}`;
  const bi = fix && since ? b.day.d.findIndex((x, i) => x > since && b.day.c[i] < fix.v) : -1, brk = bi < 0 ? null : {d: day(b.day.d[bi]), c: b.day.c[bi]};  // 산 뒤 처음으로 이탈 가격 아래로 마감한 날
  const near = up.length ? up[0] : null, ip = M ? M.h.indexOf(Math.max(...M.h)) : -1;
  if (ip >= 0 && M.h[ip] > q && M.h[ip] <= top()) up.push({n: '전고점', s: `${dt(M.d[ip], 'M')} 고가`, v: M.h[ip], ref: 1});
  const mine = (DW[r.id] || []).filter(o => o.drawn === 'fib').pop();  // 마지막에 그린 피보나치의 폭을 위로 늘린 가격
  if (mine) { const [a, z] = mine.p.map(o => o[1]).sort((i, j) => i - j); up.push(...R.fib.map(f => ({n: `내 피보 ${f}`, s: '직접 그린 값', v: a + f * (z - a), ref: 1})).filter(u => u.v > q).slice(0, 2)); }
  const bad = t => `<span class="bad">${t}</span>`, dn = [];
  if (!big && s != null) dn.push({n: p && (bought || !fix.asof) ? '산 날의 이탈 가격' : '이탈 가격', l: '이탈', s: p && !bought && fix.asof ? `${day(fix.asof)} 종가 기준. 산 날짜를 넣으면 그날 값으로 변경` : '하루 종가가 아래면',
    st: brk ? bad(`${brk.d} 종가 ${fp(brk.c, r.mk)}에 이탈${s > q ? '' : ', 지금은 다시 위'}`) : s > q && bad('이미 아래'), v: s, c: '--dn'});
  if (!big && m != null) dn.push({n: `${R.months}개월선`, s: !p && q < m ? '지금은 선 아래. 위로 올라선 뒤부터 사용' : need ? `월말 종가가 ${need}달 연속 아래면` : '주 마지막 종가가 아래면', v: m, c: '--m150', off: !p && q < m,
    st: !p && q < m ? '' : need ? (run || q < m) && sellAt({need, m, run, q}) : q < m && bad('이미 아래')});
  if ((big || was) && w != null) dn.push({n: `${R.weeks}주선`, s: '주 마지막 종가가 아래면', st: w > q && bad('이미 아래'), v: w, c: '--tx2'});
  for (const a of [up, dn]) a.sort((i, j) => !!i.off - !!j.off || j.v - i.v);  // 아직 쓰지 않는 기준은 맨 아래
  return {R, q, p, e, s, m, E, M, W, wk, big, was, near, up, dn, rr, mine, fix, bought, brk, day};
}
function sellPlot(z, f, W) {  // 주봉 종가와 기준선, 오른쪽에 오를 폭과 내릴 폭. 이름표는 겹치면 아래로, 바닥에 닿으면 위로 민다
  const phone = W < 560, H = phone ? 250 : 290, n = Math.min(z.W.c.length, z.R.bars), C = z.W.c.slice(-n), D = z.W.d.slice(-n), tw = s => [...s].reduce((a, c) => a + (c > '\u1100' ? 12 : 7.2), 0);
  const L = [...z.up.map(u => ({n: u.n, v: u.v, c: '--up', a: u.ref})), {n: '지금', v: z.q, c: '--tx', w: 1}, z.p && {n: '매수가', v: z.p, c: '--tx', w: 1}, ...z.dn.map(u => ({n: u.l || u.n, v: u.v, c: u.c}))].filter(Boolean).sort((a, b) => b.v - a.v);
  const RW = Math.max(...L.map(l => tw(`${l.n} ${f(l.v)}`))) + 14, BX = phone ? 40 : 84, x1 = W - RW - BX - 8, all = [...C, ...L.map(l => l.v)].filter(v => v > 0), lo = Math.min(...all), hi = Math.max(...all);
  const X = i => 2 + i / Math.max(1, n - 1) * (x1 - 4), Y = v => 12 + (Math.log(hi) - Math.log(v)) / (Math.log(hi / lo) || 1) * (H - 44), P = a => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const line = (a, c, w) => a.length > 1 ? `<polyline points="${P(a)}" fill="none" stroke="var(${c})" stroke-width="${w}"/>` : '';
  let s = `<svg width="${W}" height="${H}" role="img" aria-label="주봉 종가와 오르면 점검할 자리, 내리면 파는 기준. 값은 아래 표에 있음">`, last = -99;
  D.forEach((x, i) => { const mo = +x.slice(5, 7); if (mo % 6 === 1 && +x.slice(8) <= 7 && X(i) - last > 44) { last = X(i); s += `<path d="M${last.toFixed(1)} 6V${H - 24}" stroke="var(--hair)"/><text x="${Math.max(18, last).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--tx2)">${mo === 1 ? x.slice(0, 4) : '7월'}</text>`; } });
  const box = (a, b, c, o) => `<rect x="${x1 + 4}" y="${Y(a).toFixed(1)}" width="${BX}" height="${Math.max(0, Y(b) - Y(a)).toFixed(1)}" fill="var(${c})" opacity="${o}"/>`, t = !z.big && z.s != null && z.s < z.e ? z.near : null;
  if (t) {
    s += box(z.e, z.s, '--dn', .28) + box(t.v, z.e, '--up', t.ref ? .16 : .28);
    if (!phone && !z.p && Math.min(Y(z.e) - Y(t.v), Y(z.s) - Y(z.e)) >= 16) for (const v of [t.v, z.s]) s += `<text x="${x1 + 4 + BX / 2}" y="${((Y(z.e) + Y(v)) / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="12" fill="var(--tx)">${pct(v / z.e - 1, 0)}</text>`;
  }
  if (!z.big) { const at = x => { const i = D.findIndex(y => y >= x); return X(i < 0 ? n - 1 : i); }; s += line(z.E.map((v, i) => [z.M.d[i], v]).filter(([x, v]) => v != null && x >= D[0] && v >= lo && v <= hi).map(([x, v]) => [at(x), Y(v)]), '--m150', 1.5); }
  if (z.big || z.was) s += line(z.wk.slice(-n).map((v, i) => v == null || v < lo || v > hi ? null : [X(i), Y(v)]).filter(Boolean), '--tx2', 1.5);
  s += line(C.map((v, i) => [X(i), Y(v)]), '--tx', 1.7);
  L.forEach((l, i) => { l.y = Math.max(Y(l.v) + 4, i ? L[i - 1].y + 15 : 12); });
  for (let i = L.length - 1; i >= 0; i--) L[i].y = Math.min(L[i].y, i === L.length - 1 ? H - 26 : L[i + 1].y - 15);
  for (const l of L) { const y = Y(l.v), x = W - RW; s += `<path d="M${x1.toFixed(1)} ${y.toFixed(1)}H${x.toFixed(1)}" stroke="var(${l.c})" stroke-width="${l.w ? 1.6 : 1.3}"${l.a ? ' stroke-dasharray="4 4"' : ''}/><path d="M${x.toFixed(1)} ${y.toFixed(1)}l7 ${(l.y - 4 - y).toFixed(1)}" stroke="var(${l.c})"/><text x="${(x + 10).toFixed(1)}" y="${l.y.toFixed(1)}" font-size="12" fill="var(${l.c})"${l.w ? ' font-weight="600"' : ''}>${l.n} ${f(l.v)}</text>`; }
  return s + '</svg>';
}
// 급등 뒤 윗꼬리: 아직 고가를 넘지 못한 가장 최근의 월봉과 주봉. 비율은 개별 종목으로 잰 값이라 ETF에는 없다
function blowT(d, r) {
  const o = S.params.levels.blow.odds[r.mk], ls = ['M', 'W'].flatMap(k => { const l = d.lv.tf?.[k], b = l?.blow?.find(v => v.live); return b ? [{k, b, h: l.h[b.i], d: l.d[b.i]}] : []; });
  return ls.length ? `<div class="blow"><b>급등 뒤 윗꼬리, 분할매도 점검</b>${ls.map(({k, b, h, d: t}) => `<div>${k === 'M' ? `${t.slice(0, 4)}년 ${+t.slice(5, 7)}월 월봉` : `${md(t)} 끝난 주봉`}, 고가 ${fp(h, r.mk)}에서 ${pct(b.back, 0)} 밀려 마감${r.etf || !o ? '' : `<small>과거 같은 모양의 ${o[k][0]}%가 6달 안에 30% 넘게 더 하락. 안 밀린 비슷한 급등은 ${o[k][1]}%</small>`}</div>`).join('')}</div>` : '';
}
function sellPn(d, r, W) {
  const z = sellOf(d, r), {R, q, p, near} = z, f = v => fp(v, r.mk), n1 = v => v == null ? '—' : v.toFixed(1), nr = near && near.v > z.e ? z.rr(near.v) : null, F = d.lv.fib, auto = z.up.some(u => /^피보/.test(u.n));
  const row = (u, k) => `<tr${u.off ? ' class="off"' : ''}><th scope="row">${k && u === near ? `<b>${u.n}</b>` : u.n}${u.s ? `<small>${u.s}</small>` : ''}${u.st ? `<small>${u.st}</small>` : ''}</th><td>${f(u.v)}</td><td>${u.off ? '' : pct(u.v / q - 1)}</td><td>${p ? (!k && u.v > q ? '' : `<b>${pct(u.v / p - 1)}</b>`) : k ? `<span class="rr${u === near ? ' one' : ''}${u.ref || u !== near ? ' ref' : ''}">${n1(z.rr(u.v))}</span>` : ''}</td></tr>`;
  const none = t => `<tr><th colspan="4" class="mut">${t}</th></tr>`, sub = z.big ? `매수가의 ${R.gain}배를 넘어 ${R.weeks}주선 사용` : z.brk ? `${z.brk.d} 이탈 가격 아래로 마감` : nr == null ? (z.s == null ? '이탈 가격 없음' : near && near.v <= z.e ? `가까운 ${near.ref ? '참고 자리가' : '저항이'} 매수가 아래` : '') : `${p ? '매수가 기준 손익비' : '지금 사면 손익비'} ${n1(nr)}${near.ref ? ' 참고' : ''}`;
  // 넓으면 왼쪽에 오를 때, 오른쪽에 내릴 때. 좁으면 지금 가격 줄을 경계로 위아래
  const two = W >= 560, last = p ? '매수가 대비' : '손익비', on = z.dn.filter(u => !u.off).length, now = `<tr class="now"><th scope="row">지금</th><td>${f(q)}</td><td></td><td>${p ? pct(q / p - 1) : ''}</td></tr>`;
  const sec = (k, t, s, c) => `<tr class="sec ${k}"><th scope="col"><h3>${t}</h3><small>${s}</small></th>${c.map(x => `<td>${x}</td>`).join('')}</tr>`;
  const hi = sec('up', '오르면 점검', '파는 가격 아님', ['가격', '지금 대비', last]) + (z.up.map(u => row(u, 1)).join('') || none('위쪽에 견줄 가격 없음'));
  const lo = sec('dn', '내리면 매도', z.was ? '산 시점에 따라 적용' : on > 1 ? '먼저 닿는 쪽 적용' : on ? '아래 기준에 닿으면' : '지금 쓸 기준 없음', two ? ['가격', '지금 대비', p ? last : ''] : ['', '', '']) + (z.dn.map(u => row(u, 0)).join('') || none('쓸 수 있는 기준 없음'));
  return ckPn('팔 자리', sub, '', blowT(d, r) + (EDIT ? `<div class="qin"><label>내 매수가 <input id="ckOwn" data-fk="own" inputmode="decimal" autocomplete="off" placeholder="입력"></label>${p ? `<label>산 날짜 <input id="ckDay" data-fk="day" autocomplete="off" value="${z.bought || ''}" placeholder="예: 10/7"></label><label>이탈 가격 <input id="ckStop" data-fk="stop" inputmode="decimal" autocomplete="off" value="${z.fix ? z.fix.v.toLocaleString('en-US', {maximumFractionDigits: 4}) : ''}" placeholder="입력"></label>` : ''}</div>` : '') + (z.W ? sellPlot(z, f, W) : '')
    + (two ? `<div class="duo"><table class="lad"><tbody>${hi}</tbody></table><table class="lad"><tbody>${lo}</tbody></table></div>` : `<table class="lad"><tbody>${hi}${now}</tbody><tbody>${lo}</tbody></table>`)
    + ckNote([z.big && `${R.weeks}주선 = 크게 오른 뒤 번 것을 덜 돌려주려고 바꿔 쓰는 기준`,
      z.was && `최근 1년 안에 매수가의 ${R.gain}배를 넘은 적 있음. 그 전에 샀다면 ${R.weeks}주선, 뒤에 샀다면 ${R.months}개월선`, p && !z.fix && `${z.bought ? '산 날 종가로 계산한 이탈 가격이 없거나 매수가 이상' : '이탈 가격이 없음. 산 날짜를 넣으면 그날 값으로 계산'}. 직접 적으면 그 값으로 고정`,
      p && !z.big && z.m != null && q < z.m && `선 아래에서 샀다면 추세 기준은 ${R.months}개월선 위로 올라선 뒤부터 사용`,
      !p && z.s == null && '아래에 지지 밴드가 없어 이탈 가격과 손익비 없음', z.m == null && `상장 ${R.months}개월이 안 되어 ${R.months}개월선 없음`])
    + `<details class="help"><summary>기준 설명</summary>${ckNote([`손익비 = 그 자리까지 오를 폭 ÷ 이탈까지 내릴 폭${near && nr != null ? '. 제목의 값은 가장 가까운 저항이나 피보나치 기준' : ''}`,
      auto && `피보 = 위에 저항이 모자랄 때의 참고값. ${md(F.a[0])} 고점에서 ${md(F.b[0])} 저점까지 내린 폭을 늘린 가격이고, 멈추는 자리라는 근거 없음`,
      !z.big && `${p ? `${f(R.gain * p)}(매수가의 ${R.gain}배)을` : `매수가의 ${R.gain}배를`} 넘으면 매도 기준을 ${R.weeks}주선으로 교체`,
      !p && z.s != null && '이탈 가격 = 지금 사는 경우의 값. 지지와 함께 매일 바뀌므로, 산 뒤에는 산 날의 값을 그대로 사용',
      EDIT && !p && '매수가를 넣으면 지금의 이탈 가격을 함께 저장해 고정하고, 팔았을 때의 수익을 표시. 예전에 샀다면 산 날짜도 넣기. 이 PC에만 저장',
      z.fix && `이탈 가격 = ${z.fix.asof ? `${z.day(z.fix.asof)} 종가로 계산해 고정한 값${z.bought ? '' : '. 그 전에 샀다면 산 날짜 넣기'}` : '직접 적은 값'}`,
      `${R.months}개월선 = 매수가보다 위로 올라온 뒤에는 이익을 지키는 기준`, !z.mine && '차트에 피보나치를 그리면 그 확장 가격도 함께 표시'])}</details>` + SELL_WHY);
}
// 수량 (2026-12-27): 틀렸을 때 잃는 돈이 비슷해지게 손절 폭에 맞춘다. 금액은 이 PC에만 있어 로컬 화면에서만 보인다
let SIZE = {};  // 시장 → {risk_amount, max_amount}
const ckAmt = (v, mk) => mk === 'KR' ? `${Math.round(v).toLocaleString('en-US')}원` : `$${Math.round(v).toLocaleString('en-US')}`;
function ckQty(p, z) {  // 1주 손실로 나눈 수량. 최대 금액을 넘으면 줄인다(cap)
  if (!(z.risk_amount > 0) || !(p.e > p.s)) return null;
  const a = Math.floor(z.risk_amount / (p.e - p.s) + 1e-9), c = z.max_amount > 0 ? Math.floor(z.max_amount / p.e + 1e-9) : Infinity;
  return {n: Math.min(a, c), cap: c < a};
}
function ckSizeBind(d, r) {
  for (const i of document.querySelectorAll('#ck input[data-sz]')) i.onchange = async () => {
    const raw = i.value.trim(), v = Number(raw.replace(/,/g, ''));
    if (raw && !(v > 0)) { toast('금액은 0보다 큰 숫자로 적어 주세요'); return; }
    try { SIZE = (await post('sizing', r, {field: i.dataset.sz, value: raw ? v : null})).items; } catch (e) { toast(e.message); return; }
    if (cur === r.id) redraw(() => ckRender(d, r));
  };
}
function ckStopBind(d, r) {
  const i = $('ckStop'); if (!i) return;
  i.onchange = async () => {
    const raw = i.value.trim(), v = Number(raw.replace(/,/g, ''));
    if (raw && !(v > 0)) { toast('이탈 가격은 0보다 큰 숫자로 적어 주세요'); return; }
    try { ownSet(await post('positions', r, {stop: raw ? v : null})); } catch (e) { toast(e.message); return; }
    redraw(renderWatch);
    if (cur === r.id) redraw(() => ckRender(d, r));
  };
}
function ckDayBind(d, r) {  // 산 날짜. 10/7처럼 연도를 빼면 가장 가까운 지난 날짜로 본다
  const i = $('ckDay'); if (!i) return;
  i.onchange = async () => {
    const raw = i.value.trim(), m = raw.match(/^(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2})$/), n = new Date(), iso = y => `${y}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    if (raw && !m) { toast('산 날짜는 2026-10-07이나 10/7처럼 적어 주세요'); return; }
    const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`, day = !raw ? null : m[1] ? iso(m[1]) : iso(n.getFullYear()) > today ? iso(n.getFullYear() - 1) : iso(n.getFullYear());
    try { ownSet(await post('positions', r, {date: day})); } catch (e) { toast(e.message); return; }
    redraw(renderWatch);
    if (cur === r.id) redraw(() => ckRender(d, r));
  };
}
function ckRender(d, r) {
  const b = d.lv, f = v => fp(v, r.mk), el = $('ck'), rows = ckPlans(b), z = SIZE[r.mk] || {}, Q = EDIT ? rows.map(p => ckQty(p, z)) : null, ks = rows.map(p => ratio(p.risk).slice(0, -1)).sort((a, x) => a - x);
  const w = Math.max(260, el.clientWidth - (NARROW.matches ? 24 : 36));
  el.innerHTML = ckPn('사는 자리 비교', !ks.length ? '' : `손절 폭 ${[...new Set([ks[0], ks[ks.length - 1]])].join('~')}%`, ckGo('lv', '차트'), ''
    + (Q && rows.length ? `<div class="qin">${[['risk_amount', '틀렸을 때 잃을 금액', '입력'], ['max_amount', '한 종목 최대 금액', '없음']].map(([k, t, h]) => `<label>${t} <input data-sz="${k}" data-fk="sz-${k}" inputmode="decimal" autocomplete="off" value="${z[k] ? z[k].toLocaleString('en-US') : ''}" placeholder="${h}"> ${r.mk === 'KR' ? '원' : '달러'}</label>`).join('')}</div>` : '')
    + spotTable(b, rows, f, w, Q, r.mk)
    + ckNote([!rows.length && '계산할 수 있는 자리 없음', ...spotNote(b, rows, f, w),
      ...(Q && rows.length ? [z.risk_amount ? '수량 = 잃을 금액 ÷ 1주당 손실 (매수가 − 이탈 가격)' : '틀렸을 때 잃을 금액을 넣으면 수량 계산', Q.some(q => q?.cap) && '* 최대 금액에 맞춰 줄인 수량', Q.some(q => q && !q.n) && '0주 = 1주만 사도 정한 금액을 넘음',
        z.risk_amount && '이탈 가격보다 낮게 시작하는 날은 손실이 더 커질 수 있음', `금액은 ${r.mk === 'KR' ? '국장' : '미장'} 종목에 함께 쓰고 이 PC에만 저장`] : [])]))
    + sellPn(d, r, w) + ckPn('배경', '', '', `<table class="ckb"><tbody>${ckMkt(d, r)}${r.etf ? '' : ckVal(d, r) + ckFs(d, r)}</tbody></table>`);
  if (EDIT) ckSizeBind(d, r);
  if (EDIT) { ownBind($('ckOwn'), d, r, () => ckRender(d, r)); ckStopBind(d, r); ckDayBind(d, r); }
}
