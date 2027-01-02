// Alex Stock Screener 대시보드 (스펙 §8, M4). 판단 로직은 빌드(site/build.py)가 계산해 summary.json에 넣는다.
// 여기서는 그리기와 화면 필터만 한다. 로컬 서버(serve.py)로 열면 관심 종목을 바꿀 수 있고, 공개 페이지에서는 텔레그램으로 요청한다.
// 2026-12-25 새 화면: 목록과 상세를 나란히 두고, 고른 종목은 탭마다 따로 기억한다. 1000px 이하는 상세가 따로 열린다
'use strict';
const $ = id => document.getElementById(id);
const ST_ORDER = ['BREAKOUT', 'ABOVE_PIVOT_LOW_VOL', 'WATCH', 'FORMING', 'FAILED', 'MISSED', 'EXTENDED', 'UNTRACKED', 'NO_SETUP', 'NO_DATA'];
const IDX = {'^GSPC': 'S&P 500', '^IXIC': '나스닥', '^KS11': '코스피', '^KQ11': '코스닥', 'KRW=X': '원달러 환율'};
const MKS = {US: '미장', KR: '국장'};
const REASON = {NOT_DECREASING: '수축 깊이가 매번 줄지 않음', MANY_CONTRACTIONS: '수축이 너무 많음',
  FEW_CONTRACTIONS: '수축이 1회뿐', FINAL_OUT_OF_RANGE: '마지막 수축 깊이가 범위 밖', FIRST_TOO_DEEP: '첫 수축이 너무 깊음',
  LOWER_LOW: '저점이 높아지지 않음', NO_CONTRACTION: '수축 없음', SHORT_HISTORY: '이력 부족'};
const GRADE_ORDER = {'A+': 4, A: 3, B: 2, C: 1};
const PAGE = 100, NEAR = 10;  // 전체 후보 한 번에 100줄, 오늘 탭 관찰과 형성은 피벗에 가까운 10줄
const TABS = ['today', 'watch', 'all', 'market'];

const VER = (document.querySelector('meta[name=build]') || {}).content || '';
const V = u => VER ? `${u}?v=${VER}` : u;  // 빌드 번호로 캐시 무효화 (Pages 캐시 10분)
let S = null, R = [], BY = {}, EST = {}, EDIT = false, ITEMS = {}, cur = null, tab = 'today', allLimit = PAGE;
const DET = {}, CUR = {};
const NARROW = matchMedia('(max-width:1000px)')  // style.css와 같은 값;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const cv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const fp = (v, mk) => v == null ? '—' : mk === 'FX' ? v.toLocaleString('en-US', {minimumFractionDigits: 1, maximumFractionDigits: 1}) : mk === 'IX' ? v.toLocaleString('en-US', {maximumFractionDigits: v < 1000 ? 1 : 0}) : mk === 'KR' ? Math.round(v).toLocaleString('ko-KR')
  : v.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const pct = (v, d = 1) => { if (v == null) return '—'; const s = Math.abs(v * 100).toFixed(d); return (+s === 0 ? '' : v > 0 ? '+' : '−') + s + '%'; };
const ratio = v => v == null ? '—' : (v * 100).toFixed(1) + '%';
const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
// 회사명 꼬리(Inc., Corporation 등)는 화면에서만 뗀다. 전체 이름은 title에
const shortNm = r => (r.nm || r.tk).replace(/(,? (Inc\.?|Incorporated|Corporation|Corp\.?|Holdings|Ltd\.?|Limited|plc|PLC|N\.V\.|B\.V\.|S\.A\.))+$/, '');
// 국장은 회사명, 미장은 티커가 먼저
const names = r => { const n = shortNm(r); return r.ix ? [n, n] : r.mk === 'KR' ? [n, r.tk] : [r.tk, n]; };
const nameH = r => { const [a, b] = names(r); return `<span class="nm" title="${esc(r.nm || r.tk)}"><b>${esc(a)}</b><i>${a === b ? '' : esc(b)}</i></span>`; };
// 공개 페이지 별 (2026-10-15): 텔레그램으로 요청한 것을 이 브라우저에 기억해 다음 빌드 전에도 별을 바꿔 보인다.
// 요청 시각보다 새 빌드가 오면 빌드 값(실제 관심 목록)을 믿고 지운다
const PKEY = 'pendingStars';
let PEND = {};
function loadPend() {
  try { PEND = JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch (e) { PEND = {}; }
  const built = Date.parse(S.builtAt);
  for (const [k, v] of Object.entries(PEND)) if (!(v && v.at > built)) delete PEND[k];
  savePend();
}
function savePend() { try { localStorage.setItem(PKEY, JSON.stringify(PEND)); } catch (e) { /* 저장 불가: 이번 화면에서만 */ } }
const watched = r => r.id in ITEMS || (!EDIT && (PEND[r.id] ? PEND[r.id].op === 'w' : r.w));
const addedClose = r => (ITEMS[r.id] && ITEMS[r.id].added_close) ?? r.addedClose;

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}
// 로컬 서버에 저장하고 응답을 돌려준다. 실패하면 화면에 보일 이유를 담은 Error
async function post(api, r, body) {
  let res;
  try { res = await fetch('api/' + api, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({market: r.mk, ticker: r.tk, ...body})}); }
  catch (e) { throw new Error('저장하지 못했습니다. 로컬 서버가 꺼져 있습니다.'); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(j.error || '저장하지 못했습니다');
  return j;
}
// 다시 그려 사라진 버튼에 초점을 돌려준다 (data-fk가 같은 것)
function redraw(fn) {
  const a = document.activeElement, k = a?.dataset?.fk;
  fn();
  if (k && !a.isConnected) document.querySelector(`[data-fk="${CSS.escape(k)}"]`)?.focus({preventScroll: true});
}

const starBtn = r => {
  if (r.ix) return '';
  const on = watched(r), bot = S.params.bot, t = on ? '관심 해제' : '관심 추가', lab = `${esc(names(r)[0])} ${t}`;
  if (EDIT) return `<button class="lnk" data-star="${esc(r.id)}" data-fk="star" aria-label="${lab}">${t}</button>`;
  if (bot) return `<a class="lnk" data-tgstar="${esc(r.id)}" data-fk="star" href="https://t.me/${encodeURIComponent(bot)}?start=${on ? 'u' : 'w'}_${r.mk}_${encodeURIComponent(r.tk)}" target="_blank" rel="noopener"
    title="텔레그램이 열립니다. 시작을 누르면 다음 자동 실행 때 반영됩니다." aria-label="${lab} (텔레그램 열림)">${t}</a>${PEND[r.id] ? '<span class="mut">요청함</span>' : ''}`;
  return on ? '<span class="mut">관심 종목</span>' : '';
};

// 고른 종목의 상태를 한 문장으로. 기준은 S.params.judge (config), 규칙에 걸린 이유 r.act는 빌드(buy_check)가 정한다
// 피벗 아래로 되밀린 돌파는 배치(s4_risk)가 피벗 매수로 계산한다
const atPiv = r => r.rb === 'plan' || r.dist < 0;
const WHY = {
  stop: r => `${atPiv(r) ? '피벗에서' : '지금'} 사면 손절까지 ${ratio(r.risk)}, 한도 ${pctN(S.params.judge.maxStop)}%를 넘음`,
  below: r => `피벗 아래로 ${ratio(-r.dist)} 밀림`,
  far: r => `피벗에서 ${ratio(r.dist)} 올라 매수 구간을 지남`};
const pctN = v => +(v * 100).toFixed(1);
function whyT(r) {
  if (r.etf) return 'ETF';
  const J = S.params.judge, d = r.dist, out = [];
  let st = r.stk || '';
  if (r.days != null && (watched(r) || held(r))) st += ` ${r.days}일째${r.daysOpen ? ' 이상' : ''}`;
  if (r.chg === true) st += r.stp ? ` (전날 ${S.stateKo[r.stp] || r.stp})` : ' (신규)';
  if (st) out.push(st);
  if (r.act) out.push(...(r.act.length ? r.act.map(a => WHY[a](r)) : ['매수 구간 안']));
  else if (r.piv != null && d != null) {
    if (r.stop != null && r.cl <= r.stop) out.push('손절가 이하');
    else if (d < 0) out.push(`피벗까지 ${ratio(r.piv / r.cl - 1)}`);
    else if (d > J.skipAbove) out.push(`피벗 ${pct(d)}, 추격 금지`);
    else if (d > J.buyZone) out.push(`피벗 ${pct(d)}, 매수 구간을 지남`);
    else out.push(`피벗 ${pct(d)}`);
  } else if (r.ts != null) out.push(`템플릿 ${r.ts}/8`);
  return out.join(', ');
}

// 가격 위치 그림: 왼쪽 끝 손절, 세로선 피벗, 칠한 칸 매수 구간, 굵은 막대 종가. 피벗 기준 -13%~+9%, 넘으면 끝에 붙인다
const LO = -13, HI = 9, sx = v => (Math.max(LO, Math.min(HI, v * 100)) - LO) / (HI - LO) * 220 + 5;
function strip(r) {
  if (r.piv == null || r.dist == null) return '<span></span>';
  const p = sx(0), c = sx(r.dist), k = r.over ? '--bad' : '--risk', z = sx(S.params.judge.buyZone);
  const s = r.stop == null ? null : sx(r.stop / r.piv - 1);
  return `<svg viewBox="0 0 230 20" height="20" preserveAspectRatio="none" aria-hidden="true"><rect x="${p}" y="3" width="${z - p}" height="14" fill="var(--zone)"/>` +
    (s == null ? '' : `<path d="M${s} 10H${atPiv(r) ? p : c}M${s} 5V15" stroke="var(${k})" stroke-width="1.5" fill="none"/>`) +
    `<path d="M${p} 0V20" stroke="var(--tx2)"/><rect x="${c - 2.5}" y="4" width="5" height="12" fill="var(--tx)"/></svg>`;
}
const offPivot = r => r.act?.includes('below') || r.act?.includes('far');
const sel = (r, list) => `data-k="${esc(r.id)}" data-fk="${list}:${esc(r.id)}" aria-current="${r.id === CUR[list]}"`;
function row(r, list) {
  const st = list === 'all', g = r.grade || '—';
  const lab = `${names(r).join(' ')}, ${r.stk || '상태 없음'}, 피벗 대비 ${pct(r.dist)}, 손절 폭 ${ratio(r.risk)}${r.over ? ' 한도 초과' : ''}, RS ${r.rs ?? '없음'}, 재무 ${g}`;
  return `<button type="button" class="rw${st ? ' a' : ''}" ${sel(r, list)} aria-label="${esc(lab)}">${nameH(r)}${st ? `<span>${esc(r.stk || '')}</span>` : ''}${strip(r)}` +
    `<span class="${offPivot(r) ? 'bad' : ''}">${r.dist == null ? '' : pct(r.dist)}</span><span class="${r.over ? 'bad' : ''}">${r.risk == null ? '' : ratio(r.risk)}</span><span>${r.rs ?? '—'}</span><span>${esc(g)}</span></button>`;
}

// 정렬 (2026-10-11). 첫 클릭은 보통 먼저 보고 싶은 쪽, 두 번째는 반대, 세 번째는 기본 순서. 값이 없으면 맨 아래
const SORTS = {dist: {t: '피벗 대비', get: r => r.dist, first: -1, lab: ['낮은 순', '높은 순']},
  risk: {t: '손절 폭', get: r => r.risk, first: 1, lab: ['좁은 순', '넓은 순']},
  rs: {t: 'RS', get: r => r.rs, first: -1, lab: ['낮은 순', '높은 순']},
  grade: {t: '재무', get: r => GRADE_ORDER[r.g], first: -1, lab: ['낮은 순', '높은 순']}};
const byRank = (a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (b.rs ?? -1) - (a.rs ?? -1);
const F0 = () => ({mk: '', st: '', sec: '', gr: '', k: '', dir: 0, near: false, rest: false});
const F = {today: F0(), all: F0()};
function sorter(f) {
  if (!f.k) return byRank;
  const g = SORTS[f.k].get;
  return (a, b) => {
    const x = g(a), y = g(b);
    if (x == null || y == null) return (x == null) - (y == null) || byRank(a, b);
    return (x - y) * f.dir || byRank(a, b);
  };
}
const keep = (f, skip) => r => (skip === 'mk' || !f.mk || r.mk === f.mk) && (skip === 'sec' || !f.sec || r.sec === f.sec);
// 오늘 탭: 그날 상태가 바뀐 종목 + 전에 돌파해 아직 매수 구간인 종목 (2026-12-25)
const held = r => r.chg !== true && r.act?.length === 0;
const todayBase = () => R.filter(r => r.chg === true || held(r));
const watchRows = () => R.filter(watched).sort((a, b) => a.wr - b.wr || (b.rs ?? -1) - (a.rs ?? -1));
const allRows = () => candidates(filt()).sort(sorter(F.all));
const NEXT = ['WATCH', 'FORMING'];

const mkSeg = (list, v) => [['', '전체'], ['US', '미장'], ['KR', '국장']].map(([k, t]) =>
  `<button type="button" data-mk="${k}" data-list="${list}" data-fk="mk:${list}:${k}" aria-pressed="${v === k}">${t}</button>`).join('');
function head(list) {
  const f = F[list], J = S.params.judge;
  const ax = `<div class="ax" aria-hidden="true">${[[-J.maxStop, `−${pctN(J.maxStop)}%`], [0, '피벗'], [J.buyZone, `+${pctN(J.buyZone)}%`]].map(([v, l]) => `<span style="left:${sx(v) / 2.3}%">${l}</span>`).join('')}</div>`;
  const b = k => {
    const o = SORTS[k], on = f.k === k, next = !on ? o.first : f.dir === o.first ? -o.first : 0;
    return `<span><button type="button" data-sort="${k}" data-list="${list}" data-fk="so:${list}:${k}"${on ? ' data-on' : ''} aria-label="${o.t}, ${next ? o.lab[next > 0 ? 0 : 1] + '으로 정렬' : '기본 순서로'}">${o.t}${on ? (f.dir > 0 ? ' ↑' : ' ↓') : ''}</button></span>`;
  };
  return `<div class="hd${list === 'all' ? ' a' : ''}"><span>종목</span>${list === 'all' ? '<span>상태</span>' : ''}${ax}${b('dist')}${b('risk')}${b('rs')}${b('grade')}</div>`;
}

// 오늘 탭 묶음: 매수 구간에 새로 든 돌파, 전에 돌파해 아직 매수 구간, 돌파했지만 제외, 피벗에 가까운 관찰과 형성(10줄), 후보에서 빠진 종목(접음)
function renderToday() {
  const f = F.today, base = todayBase(), by = sorter(f), rows = base.filter(keep(f)).sort(by), L = $('todayList');
  $('todayMk').innerHTML = base.length ? mkSeg('today', f.mk) : ''; $('todaySec').innerHTML = base.length ? secBtn('today') : '';
  if (!base.length) {
    const first = Object.values(S.markets).every(m => m.firstRun);
    $('todayH').textContent = first ? '첫 실행이라 전날과 비교할 수 없습니다' : '상태가 바뀐 종목이 없습니다';
    L.innerHTML = '<p class="empty">관찰 중인 종목은 <button class="lnk" data-go="watch">관심 종목</button>과 <button class="lnk" data-go="all">전체 후보</button>에서 볼 수 있습니다.</p>';
    return;
  }
  const ok = rows.filter(r => r.chg === true && r.act?.length === 0), old = rows.filter(held), out = rows.filter(r => r.act?.length), rest = rows.filter(r => !r.act && !NEXT.includes(r.st));
  const next = rows.filter(r => !r.act && NEXT.includes(r.st));
  if (!f.k) old.sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9) || by(a, b));  // 최근에 돌파한 것부터
  if (!f.k) next.sort((a, b) => (a.dist == null) - (b.dist == null) || Math.abs(a.dist) - Math.abs(b.dist) || by(a, b));
  const where = [f.mk && MKS[f.mk], f.sec].filter(Boolean).join(' ');
  $('todayH').textContent = ok.length ? `${where ? where + ', ' : ''}매수 구간에 새로 든 돌파 ${ok.length}종목`
    : `${where ? where + '에는 ' : lateMarkets().length ? '' : '오늘은 '}매수 구간에 새로 든 돌파가 없습니다`;
  const R_ = rs => rs.map(r => row(r, 'today')).join(''), n = f.near ? next.length : NEAR;
  const sum = Object.entries(countBy(rest, 'st')).sort((a, b) => b[1] - a[1]).map(([s, c]) => `${esc(S.stateKo[s] || s)} ${c}`).join(', ');
  L.innerHTML = head('today') + R_(ok) +
    (old.length ? `<h2>전에 돌파, 아직 매수 구간 <span>${old.length}</span></h2>` + R_(old) : '') +
    (out.length ? `<h2>돌파했지만 제외 <span>${out.length}</span></h2>` + R_(out) : '') +
    (next.length ? `<h2>${f.k ? '관찰, 형성' : '피벗에 가까운 순'} <span>${f.k ? '' : '관찰, 형성 '}${next.length}</span></h2>` + R_(next.slice(0, n)) +
      (next.length > n ? `<button type="button" class="more" data-near data-fk="near">나머지 ${next.length - n}종목</button>` : '') : '') +
    (rest.length ? `<h2>후보에서 빠짐 <span>${rest.length}</span></h2><button type="button" class="more" data-rest data-fk="rest" aria-expanded="${f.rest}">${sum}</button>` + (f.rest ? R_(rest) : '') : '') +
    (rows.length ? '' : '<p class="empty">조건에 맞는 종목이 없습니다.</p>');
}

function countBy(rows, k) { const n = {}; for (const r of rows) if (r[k]) n[r[k]] = (n[r[k]] || 0) + 1; return n; }
function stOpts(rows, v) {
  const n = countBy(rows, 'st'), ks = ST_ORDER.filter(k => n[k] || k === v);
  return '<option value="">전체</option>' + ks.map(k => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(S.stateKo[k] || k)} (${n[k] || 0})</option>`).join('');
}
function sortOpts(f) {
  return '<option value="">순위</option>' + Object.entries(SORTS).map(([k, o]) => [o.first, -o.first].map(d =>
    `<option value="${k}:${d}"${f.k === k && f.dir === d ? ' selected' : ''}>${o.t} ${o.lab[d > 0 ? 0 : 1]}</option>`).join('')).join('');
}
// 상단 날짜 줄 (2026-12-16): 늦은 시장이 있으면 "미장 12/9 기준 (12/15 종가 대기 중) · 국장 최신".
// 늦은 거래일은 여는 시점에 센다. 빌드가 멈춰도 '최신'으로 남지 않게 (2026-12-25)
const lateOf = x => (x.closes || []).filter(c => Date.parse(c[1]) <= Date.now());
const lateMarkets = () => Object.keys(S.markets).filter(m => lateOf(S.markets[m]).length);
function asofLine() {
  const ms = Object.entries(S.markets), any = lateMarkets().length;
  return ms.map(([m, x]) => {
    const late = lateOf(x), nr = x.notRegular ? ` <span class="stale">(정규장 종가 아닌 날 ${x.notRegular}일)</span>` : '';
    if (!any) return `${MKS[m]} ${md(x.asof)}${nr}`;
    return !late.length ? `${MKS[m]} 최신${nr}`
      : `<span class="stale">${MKS[m]} ${md(x.asof)} 기준 (${x.pending ? md(x.pending) + ' 종가 대기 중' : md(late[late.length - 1][0]) + ' 미처리'})</span>`;
  }).join(' · ');
}
// 수집률 경고 (2026-10-15). 미장 10/14가 47.7%였는데 화면에 아무 표시가 없었다
function dqBanner() {
  const min = S.params.minCoverage, bad = Object.entries(S.markets).filter(([, x]) =>
    x.degraded || (min != null && x.coverage != null && x.coverage < min));
  $('dqBan').hidden = !bad.length;
  $('dqBan').innerHTML = bad.map(([m, x]) => `<b>${MKS[m]} ${md(x.asof)} 수집률 ${(x.coverage * 100).toFixed(1)}%</b>` +
    `${min != null ? ` (기준 ${Math.round(min * 100)}%)` : ''}. 가격을 다 받지 못해 숫자가 불완전할 수 있습니다. 다음 자동 실행에서 다시 만듭니다.`).join('<br>');
}

// 섹터 고르기 (2026-10-13 B안). 기본 드롭다운은 다크 모드에서 흰 바탕에 흐린 글자가 되고, 두 시장 업종이 섞여 읽기 어려웠다.
// 검색칸, 시장별 묶음(미장 섹터, 국장 업종), 오른쪽 건수. 목록은 body에 하나만 띄워 표를 다시 그려도 열린 상태가 남는다
const MKLAB = {US: '미장 섹터', KR: '국장 업종'};
let SP = null;  // 열린 목록 {list, q, act, opts}
const secRowsOf = list => list === 'all' ? candidates({...filt(), sec: ''}) : todayBase().filter(keep(F.today, 'sec'));
function secBtn(list) {
  const v = F[list].sec, open = !!(SP && SP.list === list);
  return `<button type="button" class="ddb${v ? ' on' : ''}" data-secdd="${list}" data-fk="sec:${list}" aria-haspopup="listbox" aria-expanded="${open}" aria-label="섹터로 거르기, 지금 ${esc(v || '전체')}">` +
    `<span>${esc(v || (list === 'today' ? '섹터 전체' : '전체'))}</span><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`;
}
function secItems(list, q) {
  // 건수는 섹터를 뺀 나머지 조건 기준. 섹터가 없는 종목은 '섹터 전체'에만 센다
  const rows = secRowsOf(list), cur = F[list].sec, ql = q.toLowerCase(), out = [{v: '', t: '섹터 전체', n: rows.length, all: true}];
  for (const m of ['US', 'KR']) {
    const n = countBy(rows.filter(r => r.mk === m), 'sec');
    const ks = Object.keys(n).filter(k => !ql || k.toLowerCase().includes(ql)).sort((a, b) => n[b] - n[a] || a.localeCompare(b, 'ko'));
    if (ks.length) out.push({grp: MKLAB[m], n: ks.reduce((t, k) => t + n[k], 0)}, ...ks.map(k => ({v: k, t: k, n: n[k]})));
  }
  if (cur && !ql && !out.some(x => x.v === cur)) out.splice(1, 0, {v: cur, t: cur, n: 0});  // 다른 조건으로 0건이 된 선택도 보이게
  return out;
}
function secFill(initial) {
  const it = secItems(SP.list, SP.q), opts = it.filter(x => !x.grp), cur = F[SP.list].sec;
  if (initial) SP.act = Math.max(0, opts.findIndex(o => o.v === cur));
  SP.act = Math.min(SP.act, opts.length - 1); SP.opts = opts;
  let k = -1;
  $('secL').innerHTML = it.map(x => {
    if (x.grp) return `<div class="grp" role="presentation"><span>${x.grp}</span><span>${x.n}</span></div>`;
    k++;
    return `<div class="opt${x.all ? ' all' : ''}${k === SP.act ? ' act' : ''}" id="secO${k}" role="option" data-i="${k}" aria-selected="${x.v === cur}">` +
      `<span class="nm">${esc(x.t)}</span><span class="n">${x.n}</span></div>`;
  }).join('') + (opts.length === 1 && SP.q ? '<div class="none">맞는 업종이 없습니다</div>' : '');
  $('secQ').setAttribute('aria-activedescendant', 'secO' + SP.act);
  $('secO' + SP.act)?.scrollIntoView({block: 'nearest'});
}
function secOpen(btn) {
  const pop = $('secPop');
  SP = {list: btn.dataset.secdd, q: '', act: 0};
  pop.innerHTML = '<input id="secQ" type="search" placeholder="업종 검색 (예: 반도체)" aria-label="섹터 검색" autocomplete="off" role="combobox" aria-controls="secL" aria-expanded="true">' +
    '<div class="sl" id="secL" role="listbox" aria-label="섹터"></div>';
  pop.hidden = false;
  secFill(true);
  const r = btn.getBoundingClientRect(), w = Math.min(340, innerWidth - 32);
  Object.assign(pop.style, {width: w + 'px', top: (r.bottom + scrollY + 4) + 'px', left: (Math.max(16, Math.min(r.left, innerWidth - w - 16)) + scrollX) + 'px'});
  btn.setAttribute('aria-expanded', 'true');
  $('secQ').focus();
}
function secClose(refocus) {
  if (!SP) return;
  const b = document.querySelector(`[data-secdd="${SP.list}"]`);
  SP = null; $('secPop').hidden = true;
  if (b) { b.setAttribute('aria-expanded', 'false'); if (refocus) b.focus(); }
}
function secPick(i) {
  const {list} = SP, v = SP.opts[i].v;
  secClose(false);
  F[list].sec = v; relist(list);
  document.querySelector(`[data-secdd="${list}"]`)?.focus();
}
function relist(list) {
  if (list === 'all') { allLimit = PAGE; redraw(renderAll); } else redraw(renderToday);
  // 고른 종목이 걸러져 사라지면 첫 줄로. 두면 목록에 없는 종목의 상세가 남는다
  const l = listEls(list);
  if (list === tab && l.length && !l.some(e => e.dataset.k === CUR[list])) pick(l[0].dataset.k);
}

function renderEvents() {
  const ev = (S.events || []).filter(e => BY[e.id] && watched(BY[e.id]));
  $('watchEvents').innerHTML = ev.map(e => `<div class="ev"><span>${md(e.date)}</span><span>${esc(names(BY[e.id])[0])}</span><span>${esc(e.text)}</span></div>`).join('')
    || '<p class="empty">아직 알림 기록이 없습니다.</p>';
}

const sinceAdd = r => { const a = addedClose(r); return a && r.cl ? r.cl / a - 1 : null; };
const earnT = r => r.earn ? `실적 ${md(r.earn)}${r.earnDays != null && r.earnDays >= 0 ? ` (${r.earnDays}일 후)` : ''}` : '';
// 관심 종목 분류 (2026-12-26): 한 종목은 하나에만. 위에서 고른 분류(GF)만 보이고 null이면 전체. 바꾸기는 로컬 서버에서만
const ETC = '미분류';
let GRP = null, GF = null, GE = false;
const grpOf = r => { const g = GRP ? GRP.of[r.id] : r.grp; return grpOrder().includes(g) ? g : ETC; };
const grpOrder = () => (GRP ? GRP.order : S.groups) || [];
const grpSel = (r, fk) => `<select data-grp="${esc(r.id)}" data-fk="${fk}:${esc(r.id)}" aria-label="${esc(names(r)[0])} 분류">${[...grpOrder(), ETC].map(g => `<option${g === grpOf(r) ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select>`;
// 안에 종목이 있는 분류만. 분류를 하나도 쓰지 않으면 줄을 내지 않는다
function grpBar(rows) {
  const g = [...grpOrder(), ETC].map(n => { const l = rows.filter(r => grpOf(r) === n); return [n, l.length, l.filter(r => r.lv?.near).length]; }).filter(x => x[1]);
  if (!g.some(x => x[0] === GF)) GF = null;
  if (!g.some(x => x[0] !== ETC)) return '';
  return `<div class="wgf" role="group" aria-label="분류로 거르기">${[[null, rows.length], ...g].map(([n, c, k]) => `<button data-gf="${esc(n ?? '')}" data-fk="gf${esc(n ?? '')}" aria-pressed="${n === GF}">${esc(n ?? '전체')} <i>${c}</i>${k ? `<em>지지 ${k}</em>` : ''}</button>`).join('')}</div>`;
}
function grpEdit(rows) {
  const o = grpOrder(), b = (n, i, d, t) => `<button class="lnk" data-gm="${esc(n)}" data-d="${d}" data-fk="gm${d}${esc(n)}" aria-label="${esc(n)} ${t}"${o[i + d] == null ? ' disabled' : ''}>${t}</button>`;
  return '<h3 class="wgh">분류 이름과 순서</h3>' + o.map((n, i) => `<div class="wge"><input value="${esc(n)}" data-gn="${esc(n)}" maxlength="20" aria-label="분류 이름">${b(n, i, -1, '위로')}${b(n, i, 1, '아래로')}<button class="lnk" data-gx="${esc(n)}" aria-label="${esc(n)} 삭제">삭제</button></div>`).join('') +
    '<div class="wge"><input id="gNew" data-fk="gNew" maxlength="20" placeholder="새 분류 이름" aria-label="새 분류 이름"><button class="lnk" data-gadd>추가</button></div>' +
    '<h3 class="wgh">종목별 분류</h3>' + rows.map(r => `<div class="wge">${nameH(r)}${grpSel(r, 'ge')}</div>`).join('');
}
// 저장하고 다시 그린다. 실패하면 저장된 값으로 되돌려 보인다
async function grpSave(r, body) {
  let ok = true;
  try { GRP = await post('groups', r, body); } catch (e) { toast(e.message); ok = false; }
  if (ok || !body.op || body.op !== 'add') redraw(() => { renderWatch(); if (BY[cur]) headH(BY[cur]); navState(); });
  return ok;
}
async function grpAdd() { const v = $('gNew').value.trim(); if (v && await grpSave({}, {op: 'add', name: v})) $('gNew')?.focus(); }
function grpPick(g) {
  GF = g || null; redraw(renderWatch);
  const l = listEls('watch');
  if (NARROW.matches || !l.length || l.some(e => e.dataset.k === cur)) navState(); else pick(l[0].dataset.k);
}
// 목록 한 줄. 위치 = 지금 자리 한 마디, 둘째 줄 = 최근에 생긴 일만. 늘 비슷한 값(기저 상태, 추가 후, 먼 실적일)은 상세의 상자에
function wlSig(r) {
  if (r.flags?.includes('NEW')) return newT(r);
  const l = r.lv, o = [];
  if (r.flags?.includes('OUT_OF_UNIVERSE')) o.push('유니버스 밖 (가격 없음)');
  if (l?.new && l.st.startsWith('지지')) o.push('지지 확인 전');
  if (l?.broke) o.push(l.lost ? `<span class="bad">${fp(l.broke, r.mk)} 이탈</span>` : `${fp(l.broke, r.mk)} 아래로 내려옴`);
  if (l?.line?.st === 'brk') o.push(`추세선 돌파 ${md(l.line.day)}`);
  if (r.dist != null) o.push(`피벗 대비 ${pct(r.dist)}`);
  if (r.toStop != null && (r.near || r.toStop < 0)) o.push(`<span class="bad">${r.toStop < 0 ? `손절가 이탈 ${pct(r.toStop)}` : `손절까지 ${ratio(r.toStop)}`}</span>`);
  if (r.earnSoon) o.push(`<span class="late">${earnT(r)}</span>`);
  return o.join(', ');
}
// 매도 기준에 가깝거나 닿은 종목만 한 줄 더 (2026-12-27, 목업 1안). 산 날의 이탈 가격은 이 PC에만 있어 공개 화면에는 안 나온다
function wlSell(r) {
  const m = r.lv?.m20, hit = m20Hit(r), R = S.params.levels.sell, need = R.confirm[r.mk], n = `${R.months}개월선`, o = [], st = OWN[r.id] && OWNS[r.id];
  if (st && r.cl < st.v) o.push('<span class="bad">산 날의 이탈 가격 아래</span>');
  if (hit && !need) o.push(`<span class="bad">${n} 아래 ${pct(m.gap, 0)}</span>`);
  if (m && need) {
    if (hit) o.push(`<span class="bad">${m.gap < 0 ? `${n} ${m.run}달째 아래` : `${n} ${m.run}달 연속 아래였음, 지금은 위`}</span>`);
    else if (m.gap < 0) o.push(m.run ? `${n} 월말 ${m.run}번 아래` : `${n} 이번 달 아래`);
  }
  return o.map(t => `<small>${t}</small>`).join('');
}
function wlRow(r) {
  const l = r.lv, w = nowOf(r), none = '<i>없음</i>';
  const pos = !l ? '' : l.st === '저항 근처' && l.lost ? '이탈한 지지 근처' : l.st;
  return `<button type="button" class="rw w" ${sel(r, 'watch')}>${nameH(r)}<span class="pos"><b class="${l?.near ? 'good' : l?.st === '중간' ? 'q' : ''}">${pos}</b><small>${wlSig(r)}</small>${wlSell(r)}</span>` +
    `<span>${!l ? '—' : w.risk == null ? none : pct(-w.risk)}</span><span class="tp">${!l ? '—' : w.up == null ? none : pct(w.up)}</span><span>${w.rr == null ? '<i>—</i>' : `<b>${w.rr.toFixed(1)}</b>`}</span></button>`;
}
function renderWatch() {
  renderEvents();
  const rows = watchRows(), near = rows.filter(r => r.lv?.near);
  if (!rows.length) GE = false;
  $('watchGrp').innerHTML = GRP && rows.length ? `<button class="lnk" data-ge data-fk="ge">${GE ? '편집 끝내기' : '분류 편집'}</button>` : '';
  const dn = rows.filter(m20Hit).length, sm = S.params.levels.sell.months;
  $('watchH').textContent = !rows.length ? '관심 종목이 없습니다' : `지지 근처 ${near.length}개, ${sm}개월선 기준 아래 ${dn}개`;
  $('watchDefs').innerHTML = `<dt>순서</dt><dd>자리별 = 지지 근처, 저항 근처, 나머지. 같은 묶음 안에서는 돌파와 피벗 ${pctN(S.params.judge.buyZone)}% 이내, 손절가 이탈, 손절가 ${(S.watch.stopNear * 100).toFixed(0)}% 이내와 템플릿 탈락 순. 내 순서 = 줄을 끌어 정한 순서. 키보드는 줄을 고르고 Alt와 위아래 화살표. ${EDIT ? '저장되고, 공개 사이트에는 다음 게시 때 반영' : '여기서 바꾼 순서는 이 기기에만 기억'}. 숫자 칸 제목을 누르면 그 값으로 정렬</dd>` +
    '<dt>위치</dt><dd>가까운 지지와 저항 밴드를 기준으로 한 종가의 자리. 자세한 기준은 상세의 차트 읽는 법에 있습니다</dd><dt>위치 아래 줄</dt><dd>최근에 생긴 일. 지지 이탈, 추세선 돌파, 피벗까지 거리, 가까운 손절가, 임박한 실적</dd><dt>20개월선</dt><dd>매도 기준의 상태. 한국 = 지금 선 아래인 거리, 미국 = 월말 종가가 아래였던 달 수. 빨강 = 기준에 닿음. 선 아래에서 산 종목에는 다시 올라선 뒤부터 적용. 선 위인 종목은 표시 없음</dd><dt>이탈까지</dt><dd>지금 가격에서 이탈 가격까지의 거리. 아래에 지지가 없으면 없음</dd><dt>위 저항</dt><dd>종가에서 위쪽 저항 밴드까지의 거리. 최근 1년 안에 없으면 없음</dd><dt>손익비</dt><dd>위 저항까지의 폭 ÷ 이탈까지의 폭. 지금 가격에 사는 경우</dd><dt>며칠째</dt><dd>그 상태가 된 뒤 지난 거래일. 기록이 쌓인 만큼만 세고, "이상"은 기록 이전부터라는 뜻</dd><dt>추가 후</dt><dd>추가한 날 종가 대비 등락</dd>' +
    `<dt>알림</dt><dd>지지 근처(직전 ${S.watch.quietDays}거래일은 아니었을 때), 지지 이탈, 상태 변화, 손절가 이탈, 템플릿 탈락, 실적 발표 ${S.watch.earnDays}일 전(미국만)</dd>` +
    `<dt>추가와 해제</dt><dd>${EDIT ? '위 검색칸에서 추가하고, 이름 옆의 관심 해제로 뺍니다' : S.params.bot ? '위 검색칸에서 추가하거나 이름 옆의 관심 해제를 누르면 텔레그램이 열리고, 시작을 누르면 반영됩니다' : '공개 페이지에서는 바꿀 수 없습니다'}</dd>` +
    '<dt>차트 확대</dt><dd>봉 위에서 휠이나 두 손가락 = 기간 확대와 축소, 매물대부터 오른쪽에서 휠이나 끌기 = 봉의 위아래 크기(두 번 누르면 자동 맞춤), 봉 위에서 끌기 = 이동(휴대폰은 좌우만), 두 번 누르기 = 처음 범위. 지지와 저항, 매물대는 지난 구간에서도 오늘 기준</dd>' +
    `<dt>분류</dt><dd>옆의 "지지 2"는 지지 근처인 종목 수. ${GRP ? '한 종목은 한 분류에만. 이름은 다음 게시 때 공개 사이트에도 나옵니다' : '노트북의 로컬 화면에서 정합니다'}</dd>`;
  if (!rows.length) { $('watchList').innerHTML = '<p class="empty">위 칸에 종목명이나 코드를 넣어 추가하세요.</p>'; return; }
  if (GE) { $('watchList').innerHTML = grpEdit(rows); return; }
  $('watchList').innerHTML = wlList(rows);
}

// 전체 후보: 템플릿 조건 중 RS를 뺀 7개 통과 + RS 최소. 손절 폭은 피벗이 있는 종목에만
function candidates(f) {
  return R.filter(r => r.t17 && r.rs != null && r.rs >= f.rs && (r.risk == null || r.risk * 100 <= f.rk + 1e-9)
    && (!f.mk || r.mk === f.mk) && (!f.st || r.st === f.st) && (!f.sec || r.sec === f.sec) && (!f.gr || (GRADE_ORDER[r.g] || 0) >= GRADE_ORDER[f.gr]));
}
const filt = () => ({rs: F.all.rs, rk: F.all.rk, mk: F.all.mk, st: F.all.st, sec: F.all.sec, gr: F.all.gr});

function renderAll() {
  const f = F.all, rows = allRows();
  $('allH').textContent = `후보 ${rows.length}종목`;
  $('allMk').innerHTML = mkSeg('all', f.mk); $('allSec').innerHTML = '섹터 ' + secBtn('all');
  $('fSt').innerHTML = stOpts(candidates({...filt(), st: ''}), f.st); $('fSort').innerHTML = sortOpts(f);
  $('fGr').value = f.gr; $('fRs').value = f.rs; $('fRk').value = f.rk;
  $('allList').innerHTML = head('all') + (rows.slice(0, allLimit).map(r => row(r, 'all')).join('') || '<p class="empty">조건에 맞는 후보가 없습니다.</p>') +
    (rows.length > allLimit ? `<button type="button" class="more" data-more data-fk="more">${rows.length - allLimit}종목 더 보기</button>` : '');
}

function cycleSort(list, k) {
  const f = F[list], first = SORTS[k].first;
  [f.k, f.dir] = f.k !== k ? [k, first] : f.dir === first ? [k, -first] : ['', 0];
}

function exportCsv() {
  const rows = allRows();
  const cols = [['market', r => r.mk], ['ticker', r => r.tk], ['name', r => r.nm], ['state', r => r.st], ['pivot', r => r.piv],
    ['close', r => r.cl], ['vs_pivot', r => r.dist], ['risk', r => r.risk], ['risk_basis', r => r.rb], ['stop', r => r.stop],
    ['rs', r => r.rs], ['grade', r => r.grade], ['rank', r => r.rank], ['sector', r => r.sec], ['sector_detail', r => r.secd]];
  const q = v => v == null ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const text = '﻿' + [cols.map(c => c[0]).join(','), ...rows.map(r => cols.map(c => q(c[1](r))).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type: 'text/csv'}));
  a.download = `candidates_${Object.values(S.markets).map(m => m.asof).sort().pop()}.csv`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function renderMkt() {
  const ms = Object.entries(S.markets), ix = ms.flatMap(([, x]) => x.panel?.indices || []), nm = i => IDX[i.symbol] || i.symbol;
  const good = ix.filter(i => !i.error && i.above200 != null), lo = good.filter(i => !i.above200).map(nm);
  $('mktH').textContent = !good.length ? '지수 데이터가 없습니다' : lo.length ? `200일선 아래: ${lo.join(', ')}` : '모든 지수가 200일선 위입니다';
  const num = v => v == null ? '—' : v.toLocaleString();
  const tr = (t, fn) => `<tr><td>${t}</td>${ms.map(([, x]) => `<td>${fn(x.funnel || {}, x)}</td>`).join('')}</tr>`;
  const bare = ix.filter(i => !i.s);  // 그래프가 없는 지수(받기 실패, 예전 스냅샷)는 숫자만
  $('mkt').innerHTML = (bare.length ? '<table><thead><tr><th>지수</th><th>종가</th></tr></thead><tbody>' + bare.map(i => `<tr><td>${esc(nm(i))}</td><td>${i.close == null ? '없음' : i.close.toLocaleString()}</td></tr>`).join('') + '</tbody></table>' : '') + `<table><thead><tr><th>종목 수</th>${ms.map(([m]) => `<th>${MKS[m]}</th>`).join('')}</tr></thead><tbody>` +
    tr('전체', f => num(f.universe)) +
    tr('템플릿 통과', f => f.universe ? `${num(f.template_pass)}<i>${(f.template_pass / f.universe * 100).toFixed(1)}%</i>` : '—') +
    tr('VCP 감지', f => num(f.vcp_valid)) + tr(`피벗 ±${pctN(S.params.judge.buyZone)}% 이내`, f => num(f.within_buy_zone_of_pivot)) +
    tr('가격 수집률', (f, x) => x.coverage == null ? '—' : (x.coverage * 100).toFixed(1) + '%') + '</tbody></table><p class="note">시장 상태는 참고용이며 종목을 거르는 데 쓰지 않습니다.</p>';
}

// 시장별 52주 신고가(위)와 신저가(아래) 일별 막대. 숨은 탭에서 그리면 폭이 0이라 시장 탭이 보일 때만 그린다
// 가로로 끌어 구간 확대. 손가락 기기는 스크롤과 겹쳐 확대 창에서만
let brMonths = 0, brDirty = true, brBigMk = null;
const FINE = matchMedia('(hover:hover) and (pointer:fine)').matches;
const brSeries = m => S.markets[m]?.panel?.highs_series;
function brStart(s) {
  const end = s.date[s.date.length - 1];
  if (!brMonths) return s.date[0];
  const d = new Date(end); d.setMonth(d.getMonth() - brMonths);
  const st = d.toISOString().slice(0, 10);
  return st > s.date[0] ? st : s.date[0];
}
// 그래프는 칸 폭이 바뀔 때마다 맞춘다 (2026-10-12). plotly responsive는 창 resize만 보고 숨은 그래프는 건너뛴다.
// 다른 탭에 있을 때 창 크기가 바뀌면 돌아와도 예전 폭(638px가 918px 칸 왼쪽에)으로 남던 버그. 숨었다 보이는 순간도 폭 변화로 잡힌다
function fitEl(el) {
  if (el._fullLayout && el.clientWidth && Math.abs(el._fullLayout.width - el.clientWidth) > 1) Plotly.Plots.resize(el);
}
const fitRO = new ResizeObserver(es => es.forEach(e => fitEl(e.target)));
const fitWatch = el => { fitRO.observe(el); return el; };

function brFitY(gd, s) {
  // 위아래 눈금은 보이는 구간의 최고치
  const r = gd._fullLayout.xaxis.range.map(v => String(v).slice(0, 10));
  let h = 1, l = 1;
  s.date.forEach((d, i) => { if (d >= r[0] && d <= r[1]) { h = Math.max(h, s.new_high[i] || 0); l = Math.max(l, s.new_low[i] || 0); } });
  Plotly.relayout(gd, {'yaxis.range': [-l * 1.06, h * 1.06], 'yaxis.tickvals': [-l, 0, h], 'yaxis.ticktext': [l.toLocaleString(), '0', h.toLocaleString()]});
}
function brPlot(el, s, zoom) {
  fitWatch(el);
  const bar = (y, sign, name, c) => ({x: s.date, y: y.map(v => v == null ? null : v * sign), customdata: y, name, type: 'bar', marker: {color: cv(c)},
    hovertemplate: `${name} %{customdata:,}<extra></extra>`});
  return Plotly.react(el, [bar(s.new_high, 1, '신고가', '--up'), bar(s.new_low, -1, '신저가', '--dn')], {
    margin: {l: 0, r: 44, t: 8, b: 34}, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', barmode: 'relative', bargap: .2, showlegend: false,
    font: {color: cv('--tx2'), size: 12, family: cv('--sans')}, hovermode: 'x unified', hoverlabel: {bgcolor: cv('--bg'), bordercolor: cv('--line')}, dragmode: zoom ? 'zoom' : false,
    xaxis: {type: 'date', range: [brStart(s), s.date[s.date.length - 1]], showgrid: false, tickformat: '%-m월\n%Y', hoverformat: '%Y-%m-%d', nticks: 8, tickangle: 0, fixedrange: !zoom},
    yaxis: {side: 'right', showgrid: false, zeroline: true, zerolinecolor: cv('--tx2'), zerolinewidth: 1, fixedrange: true, tickmode: 'array'},
  }, {displayModeBar: false, responsive: true, doubleClick: false}).then(gd => {
    brFitY(gd, s);
    if (!gd._brFit) {  // 가로 범위가 바뀐 이벤트에서만 (세로축 변경 이벤트로 다시 부르지 않게)
      gd._brFit = true;
      gd.on('plotly_relayout', e => { if ('xaxis.range[0]' in e || 'xaxis.range' in e || 'xaxis.autorange' in e) brFitY(gd, gd._brS); });
      // 두 번 누르면 지금 고른 기간으로 (plotly 기본 reset은 처음 그린 범위로 돌아가 기간 버튼과 어긋난다)
      gd.on('plotly_doubleclick', () => { const s = gd._brS; Plotly.relayout(gd, {'xaxis.range': [brStart(s), s.date[s.date.length - 1]]}); });
    }
    gd._brS = s;
  });
}
// 지수 (2026-12-25)와 원달러 환율(S.fx, 2026-12-28): 종가와 50일선, 200일선. 기간은 신고가 그래프와 같이 움직이고, 모두 같은 날짜를 함께 짚는다
const ixId = i => i.id || 'IX:' + i.symbol.slice(1);
let IXS = [];
function renderIx() {
  const ix = Object.values(S.markets).flatMap(x => x.panel?.indices || []).concat(S.fx || []).filter(i => i.s), f2 = v => v.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  $('ix').hidden = $('ixT').hidden = !ix.length;
  $('ix').innerHTML = ix.map((i, n) => { const c = i.s.c, k = c.length - 1;
    const id = ixId(i), fx = i === S.fx, go = BY[id] ? ` data-ix="${id}" data-k="${id}" role="button" tabindex="0" aria-label="${esc(IDX[i.symbol] || i.symbol)} 차트 열기"` : '';
    return `<div class="pn${fx ? ' fx' : ''}"${go}><div class="ixh"><b>${esc(IDX[i.symbol] || i.symbol)}</b><span class="v" id="ixv${n}"></span><span id="ixd${n}"></span></div><div class="ixm"><span>50일선 <i>${pct(c[k] / i.s.a[k] - 1)}</i></span><span>200일선 <i>${pct(c[k] / i.s.b[k] - 1)}</i></span>${fx ? `<span class="fxn">1달러당 원, 환전 수수료 제외. 오르면 원화 약세 (${md(i.at)} ${i.at.slice(11)} 기준)</span>` : ''}</div><div class="ixc" id="ixc${n}"></div></div>`; }).join('');
  IXS = ix.map((i, n) => {
    const s = i.s, el = $('ixc' + n), W = el.clientWidth, H = 170, M = 48, st = brStart({date: s.d}), o = Math.max(0, s.d.findIndex(d => d >= st)), N = s.d.length, q = N - o;
    const all = [...s.c.slice(o), ...s.a.slice(o), ...s.b.slice(o)].filter(v => v != null), lo0 = Math.min(...all), hi0 = Math.max(...all), p = (hi0 - lo0) * .05, lo = lo0 - p, hi = hi0 + p;
    const x = j => (j - o) / (q - 1) * (W - M), y = v => (hi - v) / (hi - lo) * (H - 22), ln = a => a.slice(o).map((v, j) => v == null ? '' : `${j ? 'L' : 'M'}${x(j + o).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    const tx = (X, Y, t, a = 'start', b = 400, c = '--tx2') => `<text x="${X.toFixed(1)}" y="${Y.toFixed(1)}" font-size="12" text-anchor="${a}" font-weight="${b}" fill="var(${c})">${t}</text>`;
    const r0 = v => Math.round(v).toLocaleString(), last = s.c[N - 1], mx = Math.max(...s.c.slice(o)), mn = Math.min(...s.c.slice(o));
    let g = `<path d="${ln(s.b)}" fill="none" stroke="var(--tx2)" stroke-width="1.2" stroke-dasharray="4 3"/><path d="${ln(s.a)}" fill="none" stroke="var(--tx2)" stroke-width="1.2"/><path d="${ln(s.c)}" fill="none" stroke="var(--tx)" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${x(N - 1)}" cy="${y(last).toFixed(1)}" r="3" fill="var(--tx)"/>` + tx(W - M + 7, y(last) + 4, r0(last), 'start', 600, '--tx');
    for (const v of [mx, mn]) if (Math.abs(y(v) - y(last)) > 15) g += tx(W - M + 7, y(v) + 4, r0(v));
    let pm = s.d[o].slice(0, 7), lx = -99; const step = q > 160 ? 3 : 1; for (let j = o; j < N; j++) { const m = s.d[j].slice(0, 7); if (m === pm) continue; pm = m; if ((+m.slice(5) - 1) % step || x(j) - lx < 36 || x(j) < 10 || x(j) > W - M - 8) continue; g += tx(x(j), H - 4, m.endsWith('-01') ? m.slice(0, 4) : +m.slice(5) + '월', 'middle'); lx = x(j); }
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(IDX[i.symbol] || i.symbol)} 종가와 50일선, 200일선">${g}<path class="cx" stroke="var(--tx2)" stroke-dasharray="2 2"/></svg>`;
    const show = d => { let j = N - 1; if (d) { while (j > o && s.d[j] > d) j--; } const pv = j ? s.c[j - 1] : s.p, ch = s.c[j] / pv - 1; $('ixv' + n).textContent = f2(s.c[j]); $('ixd' + n).textContent = pct(ch); $('ixd' + n).style.color = i === S.fx ? '' : `var(${ch < 0 ? '--dn' : '--up'})`; el.querySelector('.cx').setAttribute('d', d ? `M${x(j).toFixed(1)} 0V${H - 20}` : ''); return s.d[j]; };
    show();
    el.onpointermove = e => { const b = el.getBoundingClientRect(), j = Math.max(o, Math.min(N - 1, Math.round((e.clientX - b.left) / (W - M) * (q - 1)) + o)); IXS.forEach(f => f(s.d[j])); ixNote(s.d[j]); };
    el.onpointerleave = () => { IXS.forEach(f => f()); ixNote(); };
    return show;
  });
  ixNote();
}
const ixNote = d => { $('ixT').innerHTML = `<span class="ixl"></span>50일선 <span class="ixl d" style="margin-left:14px"></span>200일선 <span style="margin-left:14px">${d ? md(d) + ' 종가' : '등락은 전 거래일 대비. 그래프에 올리면 모든 그래프의 그날 값, 누르면 큰 차트가 나옵니다'}</span>`; };
let ixW = 0;
new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== ixW) { ixW = w; if (S && tab === 'market' && !IXO) renderIx(); } }).observe($('ix'));
function renderBreadth() {
  if (tab !== 'market' || IXO) { brDirty = true; return; }
  brDirty = false; renderIx();
  const ms = Object.keys(S.markets).filter(m => brSeries(m)?.date?.length);
  if (!ms.length) { $('br').innerHTML = '<p class="empty">아직 데이터가 없습니다. 다음 배치부터 표시됩니다.</p>'; return; }
  $('br').innerHTML = ms.map(m => {
    const x = S.markets[m], h = x.panel.highs || {}, n = v => v == null ? '—' : v.toLocaleString();
    return `<div class="mh"><b>${MKS[m]}</b><span>신고가 ${n(h.new_high)}, 신저가 ${n(h.new_low)} (${md(x.asof)}, ${n(h.eligible)}종목 중)</span>` +
      `<button class="lnk" data-brzoom="${m}" aria-label="${MKS[m]} 그래프 크게 보기">크게</button></div>` +
      `<div class="brch" id="brch${m}" role="img" aria-label="${MKS[m]} 52주 신고가와 신저가 종목 수 일별 그래프"></div>`;
  }).join('');
  for (const m of ms) brPlot($('brch' + m), brSeries(m), FINE);
  if ($('brdlg').open && brBigMk) brPlot($('brBig'), brSeries(brBigMk), true);
}
function openBrBig(m) {
  brBigMk = m;
  $('brdTitle').textContent = `${MKS[m]} 52주 신고가와 신저가`;
  $('brBig').setAttribute('aria-label', `${MKS[m]} 52주 신고가와 신저가 종목 수 일별 그래프, 크게 보기`);
  $('brdlg').showModal();  // 연 다음에 그려야 폭이 잡힌다
  brPlot($('brBig'), brSeries(m), true);
}
function setBrMonths(v) {
  brMonths = v;
  for (const g of ['brRng', 'brdRng']) $(g).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.m === v));
  renderBreadth();
}

async function loadDetail(id) {
  if (!DET[id]) {
    const r = BY[id];
    const res = await fetch(V(`data/t/${r.mk}_${encodeURIComponent(r.tk)}.json`));
    if (!res.ok) throw new Error(res.status);
    DET[id] = await res.json();
  }
  return DET[id];
}

// 상세 내용이 없거나 못 불러오면 차트 자리에 이유만 남긴다. 나머지를 두면 직전 종목 것이 새 이름 아래 보인다 (2026-12-25)
function detailEmpty(msg) {
  $('vwBar').hidden = $('lvv').hidden = $('fsv').hidden = $('vlv').hidden = $('ck').hidden = true; lvDraw = null;
  $('dEmpty').textContent = msg; $('dEmpty').hidden = false;
  $('dmemo').innerHTML = ''; $('qcard').hidden = true;
}
const kvFill = (id, kv) => { $(id).innerHTML = kv.map(([k, v, w]) => `<dt>${esc(k)}</dt><dd${w ? ' class="bad"' : ''}>${esc(v)}</dd>`).join(''); };
// 마지막 변화: 템플릿에서 탈락하면 상태도 함께 없어지므로 탈락만 적는다
const lastT = s => { const m = /^(\d\d)-(\d\d) (.*)$/.exec(s || ''); if (!m) return '없음'; const p = m[3].split(', '), out = p.find(x => x.startsWith('템플릿 탈락'));
  return `${+m[1]}/${+m[2]} ${out || p.join(', ').replace(/^상태 없음 → /, '').replace(/^(.*) → 상태 없음$/, '$1에서 빠짐')}`; };
const setupKv = (d, r) => { const v = d.vcp || {}, p = v.vdu == null ? null : Math.round((v.vdu - 1) * 100);
  return r.piv != null ? [] : [...(v.reason ? [['기저', `없음 (${REASON[v.reason] || v.reason})`]] : []), ...(p == null ? [] : [['최근 5일 거래량', p ? `50일 평균보다 ${Math.abs(p)}% ${p < 0 ? '적음' : '많음'}` : '50일 평균과 같음']])]; };
// 종목 정보 묶음 (2026-12-26): 매수 기준(피벗이 있을 때), 추세, 재무, 기록. 증가율은 분기 실적 그래프에만
function infoRender(d, r) {
  const t = d.tpl, J = S.params.judge, stock = !r.ix && !r.etf, bad = t ? t.conds.filter(c => c.enabled && c.pass === false && c.k !== 'T8') : [];
  $('pDkv').hidden = !r.ix && r.piv == null;  // 피벗이 없으면 기저와 거래량만 추세 칸에
  $('pTr').hidden = !stock; $('pFin').hidden = !stock || (!!r.fs && ckHas(r) && !fsOn(r)); $('pLog').hidden = !!r.ix; $('tcard').hidden = !t;
  if (stock) {
    kvFill('trKv', [['RS', r.rs == null ? '—' : r.rs + (r.rs < J.rsMin ? ` (기준 ${J.rsMin} 미만)` : ''), r.rs < J.rsMin], ['템플릿', t ? `${t.n_pass}/${t.n}` : '—'], ...(bad.length < 4 ? bad.map(c => [`탈락: ${c.label}`, c.val ?? '—', true]) : []), ...setupKv(d, r)]);
    const ch = d.chips || [], run = k => { const m = ch.map(c => new RegExp(`^${k} (\\d+)분기`).exec(c)).find(Boolean); return m ? `${m[1]}분기 연속` : '없음'; }, ok = d.status === 'OK' || d.status === 'INSUFFICIENT_QUARTERS';
    kvFill('finKv', ok ? [['등급', r.g || '—'], ['EPS 가속', run('EPS 가속')], ['매출 가속', run('매출 가속')], ['마진 확대', run('마진 확대')], ['Code 33', ch.includes('Code 33') ? '충족' : d.status === 'OK' ? '아님' : '분기 부족']] : []);
    $('dfund').innerHTML = ok ? ch.filter(c => /주의|흑자/.test(c)).map(c => /주의/.test(c) ? `<span class="late">${esc(c)}</span>` : esc(c)).join(', ') : esc(d.fund || '재무 없음');
  }
  const log = stock ? [['섹터', r.sec || '—'], ...(r.st && r.st !== 'NO_SETUP' ? [['상태', `${r.stk}${r.days ? `, ${r.days}${r.daysOpen ? '일 이상' : '일째'}` : ''}`]] : []), ['마지막 변화', lastT(r.last)]] : [];
  if (watched(r)) log.push(['추가 후', pct(sinceAdd(r))]);
  if (r.earn) log.push(['실적 발표', earnT(r).slice(3)]);
  kvFill('logKv', log);
  const n = [...$('info').children].filter(e => !e.hidden).length;
  $('info').style.setProperty('--n', n); $('info').style.setProperty('--x', n % 2 ? '1/-1' : 'auto');
}
const whyOf = r => r.lv && (r.ix || tab === 'watch') ? lvWhy(r) : whyT(r);
function headH(r) {
  const [a, b] = names(r), J = S.params.judge, n = shortNm(r);
  $('dhead').innerHTML = `<strong title="${esc(r.nm || '')}">${esc(n)}</strong>${a === b || n === r.tk ? '' : `<span class="mut">${esc(r.tk)}</span>`}${starBtn(r)}${GRP && grpOrder().length && !r.ix && watched(r) ? `<label class="wgl">분류 ${grpSel(r, 'gh')}</label>` : ''}<span class="px"><span class="sr">종가 </span>${fp(r.cl, r.mk)}</span>`;
  const own = tab === 'watch' && r.lv && ckHas(r) && !r.flags?.includes('NEW'), kp = fsOn(r) && DET[r.id]?.kpi?.sum;
  $('dwhy').classList.toggle('has', !!own);
  if (own) $('dwhy').innerHTML = sumH(r, DET[r.id]) + (kp ? `<p>${esc(kp)}</p>` : ''); else $('dwhy').textContent = whyOf(r);
  const kv = [];
  if (r.piv != null) {
    kv.push(['피벗', fp(r.piv, r.mk)], ['손절', fp(r.stop, r.mk)],
      [atPiv(r) ? '피벗에서 사면 손절 폭' : '지금 사면 손절 폭', ratio(r.risk), r.over],
      ['피벗 기준 2R, 3R', r.t2 == null ? '—' : `${fp(r.t2, r.mk)} / ${fp(r.t3, r.mk)}`]);
  }
  if (r.ix) kv.push(...r.sma.map(([n, v]) => [`${n}일선 대비`, pct(v)]), ['52주 고점 대비', pct(r.hi)], ['52주 저점 대비', pct(r.lo)]);
  $('pDkvT').textContent = r.ix ? '이동평균과 52주' : r.piv != null ? '매수 기준' : '';
  $('dkv').classList.toggle('k1', !r.ix);
  if (r.ix && kv.length % 2) kv.push(['', '']);
  kvFill('dkv', kv);
}
const detailShown = () => (tab !== 'market' || IXO) && (!NARROW.matches || $('cols').classList.contains('open'));
function quarters(d, r) {
  if (d.q) { qcards(d.q, d.mk || r.mk); return; }
  qNow = null; $('qtag').textContent = $('fq').className = ''; $('fq').innerHTML = `<p class="empty">분기 실적 없음: ${esc(d.fund || '재무 없음')}</p>`;
}
async function draw(id) {
  const r = BY[id]; if (!r || !detailShown()) return;  // 휴대폰은 열 때 그린다
  cur = id;
  redraw(() => headH(r));
  if (r.flags?.includes('NEW')) { detailEmpty(newT(r)); return; }
  if (!r.detail) { detailEmpty('차트는 템플릿 7/8 이상, 기저가 있는 종목, 관심 종목만 만듭니다. 관심 종목에 추가하면 다음 배치부터 나옵니다.'); return; }
  let d;
  try { d = await loadDetail(id); } catch (e) { if (cur === id) detailEmpty('상세 데이터를 불러오지 못했습니다. 새 데이터가 올라왔을 수 있으니 새로고침해 주세요.'); return; }
  if (cur !== id) return;
  if (!d.lv) { detailEmpty('거래 이력이 짧아 차트를 만들지 못했습니다.'); return; }
  const fs = fsOn(r) && !!d.q, va = vaOn(r) && !!d.val, ck = ckOn(r);
  if (ckHas(r)) redraw(() => headH(r));  // 시장, 매출, 밸류는 상세를 받은 뒤에 안다
  $('vwBar').hidden = false; $('dEmpty').hidden = true; $('vw').hidden = !ckHas(r); $('lvv').hidden = $('lvRng').hidden = $('lvTf').hidden = fs || va || ck; $('fsv').hidden = !fs; $('vlv').hidden = !va; $('ck').hidden = !ck;
  document.querySelectorAll('#vw [data-vw]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.vw === (fs ? 'fs' : va ? 'val' : ck ? 'ck' : 'lv')); b.hidden = b.dataset.vw === 'ck' ? !ckHas(r) : b.dataset.vw === 'fs' ? !r.fs : b.dataset.vw === 'val' && !r.va; });
  lvDraw = fs ? null : va ? () => vaRender(d.val, r) : ck ? () => ckRender(d, r) : () => lvChart(d, r);
  if (va || ck) { lvDraw(); return; }
  // 점검과 실적 화면이 있는 종목은 겹치는 표를 차트에서 빼고, 재무 등급은 실적 화면에 둔다 (2026-12-27)
  if (fs) $('fsv').append($('qcard'), $('pFin')); else { $('lvHelp').before($('qcard')); $('pLog').before($('pFin')); }
  evSet(d); evRender(d, r);
  $('qcard').hidden = !!(r.etf || r.ix || (!fs && r.fs && ckHas(r))); if (r.etf || r.ix) qNow = null; else quarters(d, r);
  if (fs) { infoRender(d, r); kcards(d.kpi); return; }
  setupMemo(d);
  const t = d.tpl;
  if (t) $('tc').innerHTML = t.conds.map(c => `<div><span>${c.pass === true ? '통과' : '<span class="bad">탈락</span>'} <span class="mut">·</span> ${esc(c.label)}${c.enabled ? '' : ' (꺼짐)'}</span><span>${c.val ?? '—'}</span></div>`).join('');
  infoRender(d, r);
  lvRender(d, r);
}

function renderLists() { redraw(() => { renderToday(); renderWatch(); renderAll(); }); }

// 화면에 보이는 줄 순서가 곧 이동 순서 (묶음, 필터, 정렬 그대로)
const listEls = t => [...document.querySelectorAll(`[data-panel="${t}"] :is(.rw,[data-ix])[data-k]`)];
let listY = 0;
function navState() {
  const l = listEls(tab), i = l.findIndex(e => e.dataset.k === cur);
  $('navPrev').disabled = i < 1; $('navNext').disabled = i < 0 || i === l.length - 1;
}
function pick(id, open) {
  if (tab === 'watch' && GF && BY[id] && grpOf(BY[id]) !== GF) { GF = null; redraw(renderWatch); }  // 가려진 종목을 열면 전체로
  CUR[tab] = cur = id;
  document.querySelectorAll('.rw[data-k]').forEach(e => e.setAttribute('aria-current', e.dataset.k === CUR[e.closest('[data-panel]').dataset.panel]));
  if (open && NARROW.matches && !$('cols').classList.contains('open')) {
    listY = scrollY; $('cols').classList.add('open');
    history.pushState({det: 1}, '');  // 휴대폰 뒤로 가기는 목록으로
  }
  if (NARROW.matches && $('cols').classList.contains('open')) scrollTo(0, 0); else $('detail').scrollTop = 0;
  navState();
  return draw(id);
}
// 지수 상세: 시장 탭 위에 크게 열고, 닫으면 시장 탭으로 돌아온다
let IXO = false, IXB = null;  // IXB: 종목 화면에서 지수로 들어왔을 때 돌아갈 자리
function openIx(id) {
  if (!BY[id]?.ix) return;
  listY = scrollY; IXO = true;
  if (NARROW.matches) history.pushState({det: 1}, '');
  $('detail').hidden = false; $('bigBtn').hidden = true; $('cols').classList.add('big', 'open'); $('cols').classList.remove('wide');
  $('navBack').textContent = IXB ? `${names(BY[IXB.id])[0]} 화면으로` : '목록으로';
  scrollTo(0, 0); pick(id, true); $('navBack').focus({preventScroll: true});
}
function closeIx() {
  IXO = false; lvDraw = null; $('cols').classList.remove('big', 'open'); $('bigBtn').hidden = false;
  const b = IXB; IXB = null; $('navBack').textContent = '목록으로';
  if (tab !== 'market') return;
  if (b) { ixBack(b); return; }
  $('detail').hidden = true; $('cols').classList.add('wide'); if (brDirty) renderBreadth();
  scrollTo(0, listY); listEls('market').find(e => e.dataset.k === cur)?.focus({preventScroll: true});
}
// 종목 화면의 시장 칸: 따르는 지수의 차트를 열고, 닫으면 보던 종목과 화면, 스크롤 자리로 (2026-12-27)
const inPage = () => NARROW.matches || isBig();  // 상세가 따로 스크롤되지 않고 페이지와 함께 움직이는 때
function ixFrom(ix) {
  const b = {id: cur, tab, big: isBig(), y: inPage() ? scrollY : $('detail').scrollTop, list: listY};
  if (NARROW.matches) history.scrollRestoration = 'manual';  // 뒤로 올 때 브라우저가 목록의 자리로 덮어쓰지 않게
  setTab('market'); IXB = b; openIx(ix);
}
async function ixBack(b) {
  setTab(b.tab);
  if (NARROW.matches) { listY = b.list; $('cols').classList.add('open'); }
  if (b.big) setBig(true);
  await draw(b.id);
  if (cur !== b.id) return;
  if (inPage()) scrollTo(0, b.y); else $('detail').scrollTop = b.y;
  document.querySelector('.dsum [data-mix]')?.focus({preventScroll: true});
}
async function ckSec(i) {  // 점검 화면의 i번째 상자로
  const id = cur; VW[tab] = 'ck'; await draw(id);
  const el = document.querySelector(`#ck>.pn:nth-child(${i})`), h = el?.querySelector('h2'); if (!el || cur !== id) return;
  const y = el.getBoundingClientRect().top - 10;
  if (inPage()) scrollBy(0, y); else $('detail').scrollTop += y - $('detail').getBoundingClientRect().top;
  h.tabIndex = -1; h.focus({preventScroll: true});
}
function closeDetail() {
  if (IXO) { closeIx(); return; }
  if (!$('cols').classList.contains('open')) return;
  $('cols').classList.remove('open'); scrollTo(0, listY);
  listEls(tab).find(e => e.dataset.k === cur)?.focus({preventScroll: true});
}
function step(d) {
  if (tab === 'market' && !IXO) return;
  const l = listEls(tab), t = l[l.findIndex(e => e.dataset.k === cur) + d];
  if (!t) return;
  if (!NARROW.matches) { t.focus({preventScroll: true}); t.scrollIntoView({block: 'nearest'}); }
  pick(t.dataset.k);
}

function setTab(t) {
  tab = t; closeDetail();
  document.querySelectorAll('[role=tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== t);
  $('detail').hidden = t === 'market'; $('cols').classList.toggle('wide', t === 'market');
  if (location.hash.slice(1) !== t) history.replaceState(history.state, '', '#' + t);
  if (t === 'market') { if (brDirty) renderBreadth(); return; }
  // 목록이 비면 전체 후보 1위라도 보인다
  const id = CUR[t] || listEls(t)[0]?.dataset.k || (t === 'watch' && watchRows()[0]?.id) || listEls('all')[0]?.dataset.k || R[0]?.id;
  if (id) pick(id);
}

// 텔레그램 캡션 링크 (#t=시장:종목): 그 종목 상세를 연다 (M5)
function openTicker(raw) {
  let id = raw; try { id = decodeURIComponent(raw); } catch (e) { /* 깨진 주소: 아래에서 없는 종목으로 */ }
  const r = BY[id];
  if (!r) { toast(`${id.split(':').pop()}: 지금 목록에 없는 종목입니다`); history.replaceState(history.state, '', '#' + tab); return false; }
  if (r.ix) { setTab('market'); openIx(id); return true; }
  const t = watched(r) ? 'watch' : r.chg === true || held(r) ? 'today' : 'all';
  CUR[t] = id; setTab(t);
  if (!listEls(t).some(e => e.dataset.k === id)) {  // 접혔거나 걸러진 종목이면 펼쳐서 보인다
    if (t === 'today') { F.today = {...F0(), near: true, rest: !r.act && !NEXT.includes(r.st)}; redraw(renderToday); }
    else if (t === 'all') { allLimit = R.length; redraw(renderAll); }
  }
  pick(id, true);
  listEls(t).find(e => e.dataset.k === id)?.scrollIntoView({block: 'nearest'});
  return true;
}

async function toggleStar(id) {
  const r = BY[id], on = id in ITEMS;
  let j;
  try { j = await post('watchlist', r, {op: on ? 'remove' : 'add'}); } catch (e) { toast(e.message); return; }
  setItems(j.items);
  toast(on ? '관심 종목에서 뺐습니다.' : '추가했습니다. 1분쯤 뒤 차트가 나옵니다.');
  if (!on) watchBuild(id);
  // 분류를 골라 놓고 추가하면 그 분류로
  if (!on && tab === 'watch' && GRP && GF && GF !== ETC && !GRP.of[id]) try { GRP = await post('groups', r, {group: GF}); } catch (e) { toast(e.message); }
  renderLists();
  if (!on && tab === 'watch') pick(id); else draw(cur);
}
function setItems(items) { ITEMS = {}; for (const i of items) { const id = `${i.market}:${i.ticker}`; ITEMS[id] = i; stub(id); } }

// 관심 종목 추가 (2026-12-25): 전 종목 이름을 처음 누를 때 받아 이 화면에서 찾는다
let AQ = null, AL = [], AI = 0, BUILD = null, ALIAS = {};
const EXCH = /^(amex|nyse|nysearca|arca|krx)$/;  // 차트 사이트에 티커처럼 보이는 거래소 이름
// 아직 빌드에 없는 종목은 자리만 만들어 목록 맨 위에 보인다
function stub(id, nm) {
  if (BY[id]) return;
  const i = id.indexOf(':');
  R.push(BY[id] = {id, mk: id.slice(0, i), tk: id.slice(i + 1), nm: nm || null, st: null, stk: '—', w: false, flags: ['NEW'], wr: -1, detail: false});
}
async function addLoad() {
  if (!AQ) AQ = fetch(V('data/search.json')).then(x => { if (!x.ok) throw new Error(x.status); return x.json(); })
    .then(j => { ALIAS = j.alias; return Object.entries(j.items).flatMap(([mk, a]) => a.map(([tk, nm, v, etf]) => ({id: `${mk}:${tk}`, mk, tk, nm, v, etf, w: ' ' + nm.toLowerCase(), k: nm.toLowerCase().replace(/\s+/g, '')}))); });
  try { return await AQ; } catch (e) { AQ = null; throw e; }
}
// 코드가 같음, 이름이 같음, 나머지 순. 나머지는 거래대금이 큰 것부터 (s.v 10 = 10배), 코드나 낱말 앞부분이 맞으면 30배로 친다
function findStocks(all, text) {
  const t = text.toLowerCase().replace(/^[a-z]+:\s*/, ''), cut = t.replace(/\s*etf$/, '') || t, q = cut.replace(/\s+/g, ''), T = q.toUpperCase();
  const al = (Object.hasOwn(ALIAS, q) ? ALIAS[q] : []).map(w => new RegExp(/^[a-z]/.test(w) ? `[^a-z]${w}(?![a-z])` : w));
  const sc = s => s.tk === T ? 1e4 : s.k === q || s.k === t.replace(/\s+/g, '') ? 1e3 : s.tk.startsWith(T) || s.k.startsWith(q) || s.w.includes(' ' + cut) || s.etf && al.some(r => r.test(s.w)) ? s.v + 15 : s.k.includes(q) ? s.v : -1;
  const hit = all.map(s => [sc(s), s]).filter(x => x[0] >= 0).sort((a, b) => b[0] - a[0] || a[1].nm.length - b[1].nm.length).map(x => x[1]), top = hit.slice(0, 8);
  // 한글로 찾았는데 미국 ETF가 자리를 다 채우면 국내 것도 둘 보인다 (ETF 먼저)
  return al.length && top.every(s => s.mk === 'US') ? [...top.slice(0, 6), ...hit.filter(s => s.mk === 'KR').sort((a, b) => (b.etf || 0) - (a.etf || 0)).slice(0, 2), ...top.slice(6)].slice(0, 8) : top;
}
async function addFill() {
  const raw = $('addQ').value.trim(), q = raw.toLowerCase().replace(/\s+/g, ''), box = $('addL');
  if (!q) { addClose(); return; }
  let all; try { all = await addLoad(); } catch (e) { box.innerHTML = '<p>종목 목록을 불러오지 못했습니다. 새로고침해 주세요.</p>'; box.hidden = false; return; }
  if ($('addQ').value.trim() !== raw) return;
  AL = findStocks(all, raw);
  AI = Math.min(AI, Math.max(0, AL.length - 1));
  const bot = S.params.bot;
  box.innerHTML = (EXCH.test(q) ? `<p>${esc(raw.toUpperCase())}: 거래소 이름. 티커나 종목 이름으로 찾기 (예: XBI)</p>` : '') + (AL.map((s, i) => {
    const on = BY[s.id] && watched(BY[s.id]), link = !on && !EDIT && bot;
    return `<a role="option" id="addO${i}" data-add="${esc(s.id)}" aria-selected="${i === AI}"${link ? ` href="https://t.me/${encodeURIComponent(bot)}?start=w_${s.mk}_${encodeURIComponent(s.tk)}" target="_blank" rel="noopener"` : ''}>${nameH(s)}<span class="mut">${MKS[s.mk]}</span><span>${on ? '보기' : '추가'}</span></a>`;
  }).join('') || '<p>찾는 종목이 없습니다. 이름이나 코드를 확인해 주세요.</p>');
  box.hidden = false; $('addQ').setAttribute('aria-expanded', 'true');
  if (AL.length) $('addQ').setAttribute('aria-activedescendant', `addO${AI}`); else $('addQ').removeAttribute('aria-activedescendant');
}
function addClose() { $('addL').hidden = true; $('addQ').setAttribute('aria-expanded', 'false'); $('addQ').removeAttribute('aria-activedescendant'); AI = 0; }
function addPick(a, e) {
  const s = AL.find(x => x.id === a.dataset.add), done = () => { $('addQ').value = ''; addClose(); };
  if (!s) return;
  if (BY[s.id] && watched(BY[s.id])) { e.preventDefault(); done(); pick(s.id, true); return; }
  if (EDIT) { e.preventDefault(); done(); stub(s.id, s.nm); toggleStar(s.id); return; }
  if (!S.params.bot) { toast('공개 페이지에서는 추가할 수 없습니다'); return; }
  // 링크는 그대로 열리게 두고 요청만 기억한다
  stub(s.id, s.nm); if (BY[s.id].w) delete PEND[s.id]; else PEND[s.id] = {op: 'w', at: Date.now(), nm: s.nm};
  savePend(); setTimeout(() => { done(); renderLists(); pick(s.id); });
  toast('텔레그램에서 시작을 누르면 추가됩니다. 1~4분 뒤 새로고침하면 차트가 나옵니다.');
}
// 로컬: 추가하면 서버가 뒤에서 다시 빌드한다. 끝나면 새로 읽어 그 종목을 연다
async function watchBuild(id) {
  const busy = BUILD != null; BUILD = id;
  if (busy) return;
  for (;;) {
    await new Promise(r => setTimeout(r, 2000));
    let j; try { j = await (await fetch('api/build')).json(); } catch (e) { BUILD = null; toast('로컬 서버가 꺼져 있습니다'); return; }
    if (j.running) continue;
    const go = BUILD; BUILD = null;
    if (j.error) { toast('차트를 만들지 못했습니다. 다음 자동 실행 때 나옵니다.'); renderLists(); if (cur) draw(cur); return; }
    if (document.activeElement?.matches('#addQ,#ownIn,#ckOwn') && document.activeElement.value) { toast('차트가 준비됐습니다. 새로고침하면 나옵니다.'); return; }
    if (go) history.replaceState(null, '', '#t=' + encodeURIComponent(go));
    location.reload(); return;
  }
}

document.addEventListener('click', e => {
  const path = e.composedPath(), at = s => e.target.closest(s);
  if (SP && !path.some(n => n.id === 'secPop' || n.dataset?.secdd)) secClose(false);
  const sd = at('[data-secdd]');
  if (sd) { const same = SP && SP.list === sd.dataset.secdd; secClose(false); if (!same) secOpen(sd); return; }
  const so_ = at('#secPop .opt'); if (so_) { secPick(+so_.dataset.i); return; }
  if (at('#secPop')) return;
  if (!at('#add')) addClose();
  let b;
  if (b = at('[data-tgstar]')) {  // 링크는 그대로 열리게 두고, 요청을 기억해 화면을 바로 바꾼다
    const r = BY[b.dataset.tgstar], op = watched(r) ? 'u' : 'w';
    if ((op === 'w') === !!r.w) delete PEND[r.id]; else PEND[r.id] = {op, at: Date.now()};
    savePend(); setTimeout(() => { renderLists(); draw(cur); });  // 링크가 열린 뒤에 바꾼다
    toast(`텔레그램에서 시작을 누르면 ${op === 'w' ? '추가' : '해제'}됩니다. 이 기기에는 바로 표시해 둡니다.`);
  } else if (b = at('[data-star]')) toggleStar(b.dataset.star);
  else if (b = at('[data-vm]')) { VM[cur] = b.dataset.vm; redraw(() => lvDraw?.()); }
  else if (b = at('[data-mix]')) ixFrom(b.dataset.mix);
  else if (b = at('[data-sec]')) ckSec(+b.dataset.sec);
  else if (b = at('[data-vw]')) { VW[tab] = b.dataset.vw; if (!b.closest('#vw')) document.querySelector(`#vw [data-vw=${b.dataset.vw}]`).focus(); draw(cur); }
  else if (b = at('#lvRng [data-v], #ctl [data-v]')) { ZV = null; if (TF === 'D' || !DET[cur]?.lv?.tf?.[TF]) chView = +b.dataset.v; else TFV[TF] = +b.dataset.v; redraw(() => lvDraw?.()); }
  else if (at('[data-ctl]')) { CTL = !CTL; redraw(() => lvDraw?.()); }
  else if (b = at('[data-ev]')) evSave(b);
  else if (b = at('[data-cl]')) clSet();
  else if (b = at('[data-vp]')) vpSet();
  else if (b = at('[data-ma]')) maSet(+b.dataset.ma);
  else if (b = at('[data-tl]')) tlSave(b.dataset.tl);
  else if (b = at('[data-tf]')) { TF = b.dataset.tf; draw(cur); }
  else if (b = at('[data-add]')) addPick(b, e);
  else if (b = at('[data-ws]')) wlSort(b.dataset.ws);
  else if (b = at('[data-wm]')) wlSetMode(b.dataset.wm);
  else if (b = at('[data-gf]')) grpPick(b.dataset.gf);
  else if (at('[data-ge]')) { GE = !GE; redraw(renderWatch); navState(); }
  else if (b = at('[data-gm]')) grpSave({}, {op: 'move', name: b.dataset.gm, to: +b.dataset.d});
  else if (b = at('[data-gx]')) { const g = b.dataset.gx, n = R.filter(r => watched(r) && grpOf(r) === g).length; if (!n || confirm(`${g} 분류를 지울까요? 종목 ${n}개는 ${ETC}로 옮깁니다.`)) grpSave({}, {op: 'delete', name: g}); }
  else if (at('[data-gadd]')) grpAdd();
  else if (b = at('[data-go]')) setTab(b.dataset.go);
  else if (at('[data-more]')) { allLimit += PAGE; redraw(renderAll); }
  else if (at('[data-near]')) { F.today.near = true; redraw(renderToday); }
  else if (at('[data-rest]')) { F.today.rest = !F.today.rest; redraw(renderToday); }
  else if (b = at('[data-mk]')) { F[b.dataset.list].mk = b.dataset.mk; relist(b.dataset.list); }
  else if (b = at('[data-sort]')) { cycleSort(b.dataset.list, b.dataset.sort); relist(b.dataset.list); }
  else if (b = at('[data-ix]')) openIx(b.dataset.ix);
  else if (b = at('.rw[data-k]')) pick(b.dataset.k, true);
  else if (b = at('[role=tab]')) { setBig(false); setTab(b.dataset.tab); scrollTo(0, 0); }
});

document.addEventListener('change', e => {
  const t = e.target, d = t.dataset || {};
  if (d.grp) grpSave(BY[d.grp], {group: t.value});
  else if (d.gn && t.value.trim() !== d.gn) grpSave({}, {op: 'rename', name: d.gn, to: t.value});
});
document.addEventListener('keydown', e => { if (e.target.id === 'gNew' && e.key === 'Enter' && !e.isComposing) grpAdd(); });

async function init() {
  S = await (await fetch(V('data/summary.json'))).json();
  loadPend();
  R = S.rows; BY = Object.fromEntries([...R, ...S.indices || []].map(r => [r.id, r]));
  for (const [id, p] of Object.entries(PEND)) if (p.op === 'w') stub(id, p.nm);
  const P = S.params.filters, F1 = () => ({...F0(), rs: P.rsMin.default, rk: P.riskMax.default});
  F.all = F1();
  // plotly는 그릴 때의 글꼴로 글자 폭을 잰다. 웹 글꼴이 도착한 뒤 첫 차트를 그린다 (최대 1.5초 대기)
  await Promise.race([document.fonts?.load('14px "Plex KR"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  if (['127.0.0.1', 'localhost'].includes(location.hostname)) try {  // 공개 페이지는 API가 없으니 묻지 않는다
    const res = await fetch('api/watchlist');
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) { setItems((await res.json()).items); EDIT = true; }
    const gr = await fetch('api/groups'); if (gr.ok) GRP = await gr.json();
    const own = await fetch('api/positions'); if (own.ok) ownSet(await own.json());
    const sz = await fetch('api/sizing'); if (sz.ok) SIZE = (await sz.json()).items;
    const es = await fetch('api/estimates'); if (es.ok) EST = (await es.json()).items;
    const tls = await fetch('api/trendlines'); if (tls.ok) for (const [id, o] of Object.entries((await tls.json()).items)) for (const f in o) TLS[id + f] = o[f];
    const ev = await fetch('api/events'); if (ev.ok) { const j = await ev.json(); EV = j.items; CAND = j.cand; }
    const dw = await fetch('api/drawings'); if (dw.ok) DW = (await dw.json()).items;
  } catch (e) { /* 공개 페이지: API 없음 */ }
  dwInit(); zInit(); wlDragInit();
  const asof = () => { $('asof').innerHTML = asofLine(); };
  asof(); document.addEventListener('visibilitychange', () => { asof(); redraw(renderToday); });  // 열어 둔 탭으로 돌아와도 다시 센다
  dqBanner();
  $('built').textContent = `빌드 ${S.builtAt.slice(0, 16).replace('T', ' ')} UTC`;
  addEventListener('resize', () => { secClose(false); if (lvDraw && detailShown() && !$('dwEd')) lvDraw(); });  // 휴대폰은 글자판이 뜨면 크기가 바뀐다. 쓰던 메모를 지우지 않는다
  $('secPop').addEventListener('input', e => { if (e.target.id === 'secQ') { SP.q = e.target.value.trim(); SP.act = 0; secFill(); } });
  $('secPop').addEventListener('keydown', e => {
    if (!SP) return;
    const n = SP.opts.length;
    if (e.key === 'ArrowDown') { SP.act = (SP.act + 1) % n; secFill(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { SP.act = (SP.act - 1 + n) % n; secFill(); e.preventDefault(); }
    else if (e.key === 'Enter') { secPick(SP.act); e.preventDefault(); }
    else if (e.key === 'Escape') { secClose(true); e.preventDefault(); }
    else if (e.key === 'Tab') secClose(false);
  });
  $('bigBtn').onclick = () => setBig(!isBig());
  $('navBack').onclick = () => isBig() ? setBig(false) : history.state?.det ? history.back() : closeDetail();
  addEventListener('popstate', closeDetail);
  $('navPrev').onclick = () => step(-1); $('navNext').onclick = () => step(1);
  addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.ix) { e.preventDefault(); openIx(e.target.dataset.ix); return; }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && isBig()) { setBig(false); return; }
    const d = {ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1}[e.key]; if (!d) return;
    if (e.target.closest?.('[role=tablist]')) {  // 탭에서는 ←→로 탭 이동
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const t = TABS[(TABS.indexOf(tab) + d + 4) % 4]; setTab(t); document.querySelector(`[data-tab=${t}]`).focus(); e.preventDefault(); }
      return;
    }
    if (tab === 'market' || SP || e.target.closest?.('input,select,textarea,.det')) return;
    step(d); e.preventDefault();
  });
  $('addQ').addEventListener('focus', () => { addLoad().catch(() => {}); if ($('addQ').value) addFill(); });
  $('addQ').addEventListener('input', () => { AI = 0; addFill(); });
  $('addQ').addEventListener('keydown', e => {
    if (e.isComposing) return;  // 한글 조합 중 Enter는 글자 확정
    if (e.key === 'Escape') { $('addQ').value = ''; addClose(); return; }
    if ($('addL').hidden || !AL.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { AI = (AI + (e.key === 'ArrowDown' ? 1 : -1) + AL.length) % AL.length; addFill(); e.preventDefault(); }
    else if (e.key === 'Enter') { $('addO' + AI)?.click(); e.preventDefault(); }
  });
  $('params').innerHTML = S.params.batch.map(p => `<span>${esc(p.label)}</span><span>${esc(p.value)}</span><span>${esc(p.tag)}</span>`).join('');
  for (const [id, k, p] of [['fRs', 'rs', P.rsMin], ['fRk', 'rk', P.riskMax]]) {
    Object.assign($(id), {min: p.min, max: p.max}); $(id + 'L').title = `${p.min}~${p.max}, 기본 ${p.default} (${p.tag})`;
    $(id).addEventListener('change', () => { const v = parseFloat($(id).value); F.all[k] = isNaN(v) ? p.default : Math.min(p.max, Math.max(p.min, v)); relist('all'); });
  }
  $('fSt').onchange = e => { F.all.st = e.target.value; relist('all'); };
  $('fGr').onchange = e => { F.all.gr = e.target.value; relist('all'); };
  $('fSort').onchange = e => { const [k, d] = e.target.value.split(':'); [F.all.k, F.all.dir] = k ? [k, +d] : ['', 0]; relist('all'); };
  $('csv').onclick = exportCsv;
  $('reset').onclick = () => { F.all = F1(); relist('all'); };
  for (const d of ['qdlg', 'brdlg']) $(d).addEventListener('click', e => { if (e.target === $(d) || e.target.closest('.close')) $(d).close(); });
  if (EDIT) fetch('api/build').then(x => x.json()).then(j => { if (j.running) { watchBuild(''); renderLists(); } }).catch(() => {});
  renderMkt(); renderLists();
  const h0 = location.hash.slice(1);
  if (!(h0.startsWith('t=') && openTicker(h0.slice(2)))) setTab(TABS.includes(h0) ? h0 : 'today');
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { draw(cur); renderBreadth(); });
  NARROW.addEventListener('change', () => { if (!IXO) $('cols').classList.remove('open'); draw(cur); });
  for (const g of ['brRng', 'brdRng']) $(g).addEventListener('click', e => { const b = e.target.closest('button'); if (b) setBrMonths(+b.dataset.m); });
  $('br').addEventListener('click', e => { const b = e.target.closest('[data-brzoom]'); if (b) openBrBig(b.dataset.brzoom); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h.startsWith('t=')) openTicker(h.slice(2)); else if (h !== tab && TABS.includes(h)) setTab(h); });
}
// 나머지 파일(results.js, chart.js, value.js, draw.js)을 모두 읽은 뒤 시작한다
addEventListener('DOMContentLoaded', () => init().catch(e => { $('cols').insertAdjacentHTML('beforebegin', `<p class="bad">데이터를 불러오지 못했습니다: ${esc(e.message)}</p>`); }));
