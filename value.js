// 밸류 화면 (2026-12-27): 앞으로 12개월(NTM) 예상 실적 기준 배수를 피어와 비교. 값은 valuation.py가 만들고 공용 함수와 상태는 app.js에 있다
const VM = {};  // 종목별로 고른 지표 (per, evs). 저장하지 않는다
const vaOn = r => !!r.va && VW[tab] === 'val';
const median = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const mult = v => v == null ? '—' : v.toFixed(v < 100 ? 1 : 0) + '배', gpct = v => v == null ? '—' : `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`.replace('-', '−');

// 성장(가로)과 배수(세로, 로그). 이름은 점 가까운 빈 자리에 붙이고, 멀어지면 가는 선으로 잇는다
function vaPlot(pts, me, o) {
  const {W, md, g, m, xT, yT} = o, H = W < 500 ? 270 : 330, L = 50, R = 16, B = 40, top = 14;
  const xs = pts.map(g), lo = Math.min(0, ...xs), hi = Math.max(...xs), x1 = lo < 0 ? lo - .04 : lo, x2 = hi + ((hi - lo) * .14 || .05), ls = pts.map(p => Math.log(p[m])), a = Math.min(...ls) - .22, b = Math.max(...ls) + .22;
  const X = v => L + (v - x1) / (x2 - x1) * (W - L - R), Y = v => top + (b - Math.log(v)) / (b - a) * (H - top - B);
  const T = (x, y, s, c, an, w) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${an || 'start'}" fill="var(${c || '--tx2'})" font-size="12"${w ? ' font-weight="600"' : ''} class="halo">${esc(s)}</text>`;
  let s = `<svg width="${W}" height="${H}" role="img" aria-label="${xT}과 ${yT} 비교. 값은 아래 표에 있음">`;
  for (const v of [.2, .5, 1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 100, 200, 500]) if (Math.log(v) > a && Math.log(v) < b) s += `<path d="M${L} ${Y(v).toFixed(1)}H${W - R}" stroke="var(--hair)"/>` + T(L - 8, Y(v) + 4, `${v}배`, 0, 'end');
  const st = [.05, .1, .2, .5, 1, 2, 5].find(v => (x2 - x1) / v <= (W < 500 ? 5 : 8)) || 10;
  for (let v = Math.ceil(x1 / st) * st; v <= x2; v += st) s += T(X(v), H - B + 18, `${Math.round(v * 100)}%`, 0, 'middle');
  s += T(W - R, H - 5, `${xT} (다음 회계연도)`, 0, 'end');
  const box = pts.map(p => ({x: X(g(p)) - 7, y: Y(p[m]) - 7, w: 14, h: 14})), hit = c => box.some(q => c.x < q.x + q.w && q.x < c.x + c.w && c.y < q.y + q.h && q.y < c.y + c.h);
  if (md) { s += `<path d="M${L} ${Y(md).toFixed(1)}H${W - R}" stroke="var(--tx2)" stroke-dasharray="4 4"/>` + T(L + 4, Y(md) - 6, `피어 중간값 ${mult(md)}`); box.push({x: L, y: Y(md) - 19, w: 122, h: 16}); }
  const tw = t => [...t].reduce((n, c) => n + (c > '\u1100' ? 12 : 7.2), 2);
  for (const p of [...pts].sort((c, d) => (d === me) - (c === me))) {
    const x = X(g(p)), y = Y(p[m]), w = tw(p.nm); let at = null, off = 0;
    for (const k of [0, -15, 15, -30, 30, -45, 45]) {
      const c = [x + 10, x - 10 - w, ...(k ? [x - w / 2] : [])].map(l => ({x: l, y: y + k - 7, w, h: 14})).find(q => q.x > L && q.x + w < W - 2 && q.y > 0 && q.y + 14 < H - B + 4 && !hit(q));
      if (c) { at = c; off = k; break; }
    }
    at ??= {x: Math.min(x + 10, W - 2 - w), y: y - 7, w, h: 14}; box.push(at);
    if (Math.abs(off) > 20) s += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}L${(at.x + w / 2).toFixed(1)} ${(at.y + (off > 0 ? 1 : 13)).toFixed(1)}" stroke="var(--tx2)" stroke-width=".8"/>`;
    s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p === me ? 7 : 5}" fill="var(${p === me ? '--vme' : '--tx2'})"/>` + T(at.x, at.y + 11, p.nm, p === me ? '--vme' : '--tx', 'start', p === me);
  }
  return s + '</svg>';
}

// 처음 고르는 지표: 이 종목이 흑자이고 피어 절반 이상을 PER과 이익 성장으로 비교할 수 있으면 PER, 아니면 EV/매출
const vaDef = z => z.me.per && z.peers.filter(p => p.per && p.ge != null).length * 2 >= z.peers.length ? 'per' : 'evs';
function vaCmp(z, m) {  // 비교할 수 있는 피어 ok, 중간값 md, 성장 g와 그 중간값 gm
  const P = m === 'per', g = p => P ? p.ge : p.gs, ok = z.peers.filter(p => p[m] && !(P && p.n < S.params.minAnalysts)), md = ok.length > 1 ? median(ok.map(p => p[m])) : null, gr = md ? ok.map(g).filter(v => v != null) : [];
  return {P, g, ok, md, gm: gr.length > 1 ? median(gr) : null};
}

function vaRender(z, r) {
  const el = $('vlv'), few = S.params.minAnalysts, me = {...z.me, nm: shortNm(r)}, all = [me, ...z.peers];
  const m = VM[r.id] || vaDef(z), {P, g, ok, md, gm} = vaCmp(z, m);
  const xT = P ? 'EPS 성장' : '매출 성장', yT = P ? 'NTM PER' : 'NTM EV/매출', f = v => fp(v, r.mk);
  const df = md && me[m] ? me[m] / md - 1 : null;
  const note = [];
  if (!md) note.push(z.peers.length || z.miss.length ? `비교할 수 있는 피어가 ${ok.length}곳뿐이라 중간값 없음` : '정해 둔 피어 없음');
  else if (ok.length === 2) note.push('피어가 2곳뿐이라 중간값은 두 회사의 평균');
  if (me.n < few) note.push(me.n ? `이 종목의 예상치는 분석가 ${me.n}명, 참고만` : '이 종목의 예상치 없음');
  if (z.miss.length) note.push(`값을 못 받은 피어: ${z.miss.map(esc).join(', ')}`);
  if (g(me) != null) note.push(`${xT} ${gpct(g(me))}${gm != null ? `, 피어 중간값 ${gpct(gm)}` : ''}`);
  const pts = all.filter(p => p[m] && g(p) != null && (p === me || !P || p.n >= few)), out = all.filter(p => !pts.includes(p));
  const why = p => p[m] ? P && p.turn ? '흑자 전환이라 성장률 없음' : P && p.n < few ? `분석가 ${p.n}명` : '성장률 없음' : p.why || '계산 불가';
  const pad = getComputedStyle(document.querySelector('#detail .pn')), W = Math.max(270, Math.floor(el.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight)));
  let h = `<div class="pn"><div class="vtop"><h2 class="ph">피어와 비교</h2><span class="seg" role="group" aria-label="지표">${[['per', 'PER'], ['evs', 'EV/매출']].map(([k, n]) => `<button type="button" data-vm="${k}" data-fk="vm:${k}" aria-pressed="${k === m}">${n}</button>`).join('')}</span></div>`;
  h += `<p class="vbig">${yT} ${me[m] ? `<b>${mult(me[m])}</b>` : `계산 불가${me.why ? ` (${me.why})` : ''}`}${df == null ? '' : `<span>피어 중간값 ${mult(md)}${Math.abs(df) < .005 ? '와 같음' : `보다 ${Math.abs(Math.round(df * 100))}% ${df > 0 ? '높음' : '낮음'}`}</span>`}</p>`;
  h += `<ul class="vn">${note.map(t => `<li>${t}</li>`).join('')}</ul>`;
  if (pts.length > 1) h += vaPlot(pts, me, {W, md, g, m, xT, yT}) + (out.length ? `<p class="vn0">그림에서 빠짐: ${out.map(p => `${esc(p.nm)} (${why(p)})`).join(', ')}</p>` : '');
  const sm = t => t ? `<small>${t}</small>` : '';
  h += `</div><div class="pn"><h2 class="ph">피어 표 <span>${yT} 높은 순</span></h2><div class="vsc"><table class="vt"><thead><tr><th>회사</th><th>PER</th><th>EV/매출</th><th>EPS 성장</th><th>매출 성장</th><th>영업이익률</th><th>분석가</th></tr></thead><tbody>` +
    [...all].sort((a, b) => (b[m] || -1) - (a[m] || -1)).map(p => `<tr${p === me ? ' class="me"' : ''}><td>${esc(p.nm)}${sm(p.why || (p.n < few ? '참고만' : ''))}</td><td>${mult(p.per)}</td><td>${p.evs ? mult(p.evs) : mult(p.tts) + sm(p.tts && '지난 12개월')}</td><td>${p.turn ? '흑자 전환' : gpct(p.ge)}</td><td>${gpct(p.gs)}</td><td>${p.om == null ? '—' : `${Math.round(p.om * 100)}%`.replace('-', '−')}</td><td>${p.n || '—'}</td></tr>`).join('') + '</tbody></table></div></div>';
  if (md && (P ? me.e > 0 : me.s && me.debt != null)) {
    const u = ok.map(p => p[m]), ks = [['가장 낮은 피어', Math.min(...u)], ['피어 중간값', md], ['가장 높은 피어', Math.max(...u)]], c = ks.map(([, v]) => P ? v * me.e : (v * me.s - me.debt) / me.cap), q = me.px;
    const a = Math.log(Math.min(q, ...c.filter(v => v > 0))) - .08, b = Math.log(Math.max(q, ...c)) + .08, X = v => v > 0 ? (Math.log(v) - a) / (b - a) * 100 : 0;
    h += `<div class="pn"><h2 class="ph">피어 배수를 적용한 가격 <span>지금 ${f(q)}</span></h2><div class="vr" aria-hidden="true"><i style="left:${X(c[0])}%;width:${X(c[2]) - X(c[0])}%"></i><b style="left:${X(c[1])}%"></b><em style="left:${X(q)}%"></em></div><dl class="kv k1">` +
      ks.map(([n, v], i) => `<dt>${n} ${mult(v)}</dt><dd>${c[i] > 0 ? `${f(r.mk === 'KR' ? Math.round(c[i]) : c[i])} <span class="mut">${pct(c[i] / q - 1)}</span>` : '—'}</dd>`).join('') + '</dl><ul class="vn"><li>파란 세로선 = 지금 가격, 둥근 점 = 피어 중간값</li><li>목표가가 아니라 피어와 같은 배수를 받는다고 가정한 값</li></ul></div>';
  }
  el.innerHTML = h + `<div class="pn"><h2 class="ph">읽는 법</h2><ul class="vn"><li>NTM = 앞으로 12개월. 올해와 내년 예상치를 결산일까지 남은 날로 섞은 값</li><li>PER = 주가 ÷ 예상 EPS. 적자이거나 이익이 아주 작으면 못 씀</li><li>EV/매출 = 시가총액에 순부채를 더한 값 ÷ 예상 매출. 마진이 다르면 직접 비교 어려움</li><li>성장 = 올해 대비 다음 회계연도 예상치</li><li>출처: 야후 파이낸스 예상치 평균 (2차), ${z.at} 수집</li></ul></div>`;
}
