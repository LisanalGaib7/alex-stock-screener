// 차트 화면: 지지와 저항, 추세선, 이평선, 구름, 매물대, RSI (2026-12-26 app.js에서 나눔). 공용 함수와 상태는 app.js, 직접 그리는 도구는 draw.js
// 가격대 화면 (2026-12-25): 관심 종목만. 계산은 빌드(levels.py), 여기서는 그리기만. 탭마다 고른 화면을 기억한다
const VW = {today: 'lv', watch: 'ck', all: 'lv', market: 'lv'};
let OWN = {}, OWNS = {}, OWND = {}, lvDraw = null;  // 종목 → 매수가, 종목 → 산 날의 이탈 가격 {v, asof}, 종목 → 산 날짜
const ownSet = j => { OWN = j.items; OWNS = j.stops || {}; OWND = j.dates || {}; };
const stopOf = (r, b) => OWN[r.id] ? OWNS[r.id]?.v ?? null : b.stop;  // 산 종목은 산 날의 값만. 매일 바뀌는 값을 따라가지 않는다
const divT = v => `${v.n > 1 ? ({2: '이중', 3: '삼중'}[v.n] || v.n + '중') + ' ' : ''}${v.bull ? '상승' : '하락'} 다이버전스`;
// 크게 보기 (데스크톱): 목록을 접고 차트를 화면 가득. Esc나 목록으로로 돌아간다
const isBig = () => $('cols').classList.contains('big') && !NARROW.matches;
function setBig(on) {
  if (IXO) { if (!on) closeIx(); return; }
  if (on === $('cols').classList.contains('big')) return;
  $('cols').classList.toggle('big', on);
  $('bigBtn').lastElementChild.textContent = on ? '작게 보기' : '크게 보기';
  scrollTo(0, 0); lvDraw?.();
}
const fsOn = r => !!r.fs && VW[tab] === 'fs';  // 실적 화면은 관심 종목만. 나머지는 차트
// 밴드의 이름은 과거 역할(저점 = 지지, 고점 = 저항)과 지금 자리를 나눠 적는다 (2026-12-25). 종가 위에 있다고 저항이라 부르지 않는다
const zCnt = z => [z.low ? `지지 ${z.low}번` : '', z.n > z.low ? `저항 ${z.n - z.low}번` : ''].filter(Boolean).join(', ');
const zNote = (z, up, q) => up ? (z.role === 'sup' ? ' (이탈)' : '') : z.low ? '' : q > z.hi ? ' (돌파, 지지 확인 전)' : ' (지지 확인 전)';
const ZC = {sup: ['--zone', '--up'], res: ['--rz', '--bad'], mix: ['--band', '--tx2']};
const lvBroke = v => v.broke ? `${fp(v.broke, v.mk)} ${v.lost ? '지지 이탈' : '아래로 내려옴'}` : '';
const lvSt = v => v.st === '저항 근처' && v.lost ? '이탈한 지지 근처' : v.st + (v.new && v.st.startsWith('지지') ? ' (지지 확인 전)' : '');
const PLAN = {sup: [() => '지지에서 매수', b => (b.st === '지지 밴드 안' ? '지지 밴드 안이라 지금 가격' : '지지 밴드 위끝까지 내려오면') + (b.zones[b.s].low ? '' : '. 지지 확인 전')],
  res: [b => b.zones[b.r].role === 'sup' ? '이탈한 지지 회복 매수' : '저항 돌파 매수', b => b.zones[b.r].role === 'sup' ? '종가가 밴드를 다시 넘으면' : '종가가 저항 밴드를 넘으면'], line: [() => '추세선 돌파 매수', () => '주봉 종가가 추세선을 넘으면']};
const lineT = l => !l ? '' : l.st === 'brk' ? `주봉 하락 추세선 돌파 (${md(l.day)})` : l.st === 'back' ? `${md(l.day)}에 추세선을 넘었다가 다시 아래`
  : l.st === 'pending' ? '추세선 위, 이번 주 종가로 확정' : `주봉 하락 추세선까지 ${pct(l.gap)}`;
const newT = r => !EDIT ? '텔레그램에서 시작을 누르면 반영됩니다' : BUILD ? '차트를 만드는 중입니다' : '다음 자동 실행 때 차트가 나옵니다';
const lvWhy = r => [lvSt(r.lv), lvBroke({...r.lv, mk: r.mk}), r.lv.res == null ? '위 저항 없음' : `${r.lv.lost ? '이탈한 지지' : '저항'}까지 ${pct(r.lv.res)}`, lineT(r.lv.line)].filter(Boolean).join(', ');

// 봉 종류. 일봉은 추세 차트의 봉을 같이 쓰고, 주봉과 월봉은 빌드가 따로 만든 것(lv.tf). 기간은 봉 종류마다 기억한다
let TF = 'D';
const TLS = {};  // 종목과 봉별로 고른 추세선. 로컬 서버는 저장된 값, 공개 화면은 빌드에 든 값에서 시작해 새로고침 전까지만
const SPAN = (n, tf = TF) => { const y = n / YR[tf]; return y < .9 ? `${Math.round(y * 12)}개월` : `${Math.round(y)}년`; };
const dnOf = l => l.tf === 'D' ? l.dn : l.line, HL = /^(up|dn|up,dn)$/;  // 상승선과 하락선만 함께 켤 수 있다 (2026-12-26). 지금 없는 선은 뺀다
const tlWant = (id, l) => { const w = TLS[id + l.tf] || !EDIT && DET[id]?.lv?.pick?.[l.tf] || 'auto'; if (HL.test(w)) return w.split(',').filter(k => k === 'up' ? l.up : dnOf(l)).join(',') || 'auto'; return w[0] === 'c' && !(l.ch || []).some(c => 'c' + c.n === w) ? 'auto' : (w === 'pt' || w === 'fl') && !ptOf(l, w) ? 'auto' : w; };
const ptOf = (l, k) => (l.pt || []).find(t => (t.kind === 'flag') === (k === 'fl'));  // pt: 삼각수렴, fl: 불플래그
// 자동: 뚜렷한 채널 가운데 가장 짧은 기간 -> 없으면 아직 안 깨진 하락 추세선 (일봉은 주봉에서 찾은 선) -> 없음
function tlPick(l, id) {
  const want = tlWant(id, l), ch = l.ch || [], a = ch.find(c => c.ok), dn = dnOf(l), on = HL.test(want) ? want.split(',') : [];
  if (want === 'pt' || want === 'fl') return {key: want, pt: ptOf(l, want)};
  if (want !== 'auto') return {key: want, ch: ch.find(c => 'c' + c.n === want), up: on.includes('up') && l.up, dn: on.includes('dn') && dn};
  return a ? {key: 'c' + a.n, auto: true, ch: a} : l.line && l.line.brk == null ? {key: 'dn', auto: true, dn: l.line, wk: l.tf === 'D'} : {key: 'off', auto: true};
}
async function tlSave(k, tf = TF) {  // tf가 ma, maW, maM이면 이평선, cl이면 구름
  const id = cur, key = id + tf, old = TLS[key]; TLS[key] = k; redraw(() => lvDraw?.());
  if (!EDIT) return;
  try { await post('trendlines', BY[id], {tf, kind: k}); }
  catch (e) { if (TLS[key] === k) TLS[key] = old; toast(e.message); if (cur === id) lvDraw?.(); }
}
const TLI = {ch: '<path d="M1 8L13 1M5 11L17 4"/>', up: '<path d="M1 11L17 2"/>', dn: '<path d="M1 2L17 11"/>', pt: '<path d="M1 1L16 5.5M1 11L16 6.5"/>', fl: '<path d="M2 12L7 2M7 1L17 4M7 6L17 9"/>'}, BAR = {D: '일봉', W: '주봉', M: '월봉'};
// 이평선: 추세선과 따로, 여러 개를 함께 켠다. 켠 것은 일봉, 주봉, 월봉마다 따로 기억한다 (§4-83).
// 종목별로 저장 (2026-12-26): 로컬 서버는 추세선과 같은 파일, 공개 화면은 이 기기(MAKEY). 고르지 않은 종목은 빌드에 든 값, 없으면 기본
const MAKEY = 'maPicks', MAU = {D: '일', W: '주', M: '개월'}, MAF = {D: 'ma', W: 'maW', M: 'maM'}, MADEF = {D: '50,150,200', W: '20,50,100,200', M: '10,20'};
let MAL = {};
try { MAL = JSON.parse(localStorage.getItem(MAKEY)) || {}; localStorage.removeItem('maDays'); } catch (e) { /* 저장 불가 */ }
const maKey = (id, tf) => tf === 'D' ? id : id + tf;  // 예전에 기억한 일봉 선택을 그대로 쓴다
const maPub = (id, tf) => !EDIT && DET[id]?.lv?.pick?.[MAF[tf]] || MADEF[tf];
const maOwn = (id, tf) => { const v = EDIT ? TLS[id + MAF[tf]] : MAL[maKey(id, tf)]; return v && v !== 'auto' ? v : null; };  // 이 화면에서 직접 고른 값
const maOnOf = (id, tf) => (maOwn(id, tf) || maPub(id, tf)).split(',').map(Number).filter(Boolean);
function maOf(d, l) {
  return (l.ma || []).map(([n, v]) => ({k: n, t: n + MAU[l.tf], v, ok: v.some(q => q != null)}));
}
function maSet(k) {  // k가 0이면 기본으로
  const tf = TF, id = maKey(cur, tf), L = maOnOf(cur, tf), v = (L.includes(k) ? L.filter(i => i !== k) : [...L, k]).sort((a, b) => a - b).join(',') || 'none', w = !k || v === maPub(cur, tf) ? 'auto' : v;
  if (EDIT) { tlSave(w, MAF[tf]); return; }
  if (w === 'auto') delete MAL[id]; else MAL[id] = w;
  try { localStorage.setItem(MAKEY, JSON.stringify(MAL)); } catch (e) { /* 이번 화면에서만 */ }
  redraw(() => lvDraw?.());
}
// 일목균형표의 구름: 이평선처럼 종목별로 기억, 처음에는 꺼짐 (2026-12-26). 공개 화면에서 끈 것은 노트북에서 켠 것보다 우선
const CLKEY = 'clPicks';
let CLL = {};
try { CLL = JSON.parse(localStorage.getItem(CLKEY)) || {}; } catch (e) { /* 저장 불가 */ }
const clPub = id => DET[id]?.lv?.pick?.cl === 'on';
const clOn = id => EDIT ? TLS[id + 'cl'] === 'on' : CLL[id] ? CLL[id] === 'on' : clPub(id);
function clSet() {
  const on = !clOn(cur);
  if (EDIT) { tlSave(on ? 'on' : 'auto', 'cl'); return; }
  if (on === clPub(cur)) delete CLL[cur]; else CLL[cur] = on ? 'on' : 'off';
  try { localStorage.setItem(CLKEY, JSON.stringify(CLL)); } catch (e) { /* 이번 화면에서만 */ }
  redraw(() => lvDraw?.());
}
// 매물대 칸: 화면 폭 문제라 종목이 아니라 기기마다 한 번만 기억 (2026-12-26). 끄면 그만큼 봉이 넓어진다
const VPKEY = 'vpOff';
let VPON = true;
try { VPON = localStorage.getItem(VPKEY) !== '1'; } catch (e) { /* 저장 불가 */ }
function vpSet() {
  VPON = !VPON;
  try { if (VPON) localStorage.removeItem(VPKEY); else localStorage.setItem(VPKEY, '1'); } catch (e) { /* 이번 화면에서만 */ }
  redraw(() => lvDraw?.());
}
const ptN = t => ({sym: '대칭 삼각수렴', asc: '상승 삼각수렴', desc: '하락 삼각수렴', flag: '불플래그'})[t.kind];
// 넓은 화면은 차트 왼쪽 도구 막대(tlRow), 휴대폰은 요약 한 줄과 펼침(ctl). 2026-12-25
let CTL = false;
function tlBar(l, r, pk, mas) {  // l.nv: 거래량이 없는 환율
  const ch = l.ch || [], mk = r.mk, w = tlWant(r.id, l), dn = dnOf(l), on = HL.test(w) ? w.split(',') : [], flip = k => ['up', 'dn'].filter(q => on.includes(q) !== (q === k)).join(',') || 'off', best = ch.find(c => c.ok) || ch[ch.length > 1 ? 1 : 0];
  const b = (k, t, on, o = {}) => `<button type="button" data-tl="${k}" data-fk="tl:${o.fk || k}" aria-pressed="${on}"${o.off ? ` disabled title="${o.off}"` : o.tip ? ` title="${o.tip}"` : ''} class="${o.cls || ''}">${o.ic ? `<svg viewBox="0 0 18 12" aria-hidden="true">${TLI[o.ic]}</svg>` : ''}<span>${t}</span></button>`;
  const isCh = w[0] === 'c', per = ch.map(c => b('c' + c.n, SPAN(c.n, l.tf), w === 'c' + c.n, {cls: 'sub' + (c.ok ? '' : ' weak'), tip: c.ok ? '선에 잘 맞음' : '선에 잘 맞지 않아 참고만'})).join('');
  const auto = b('auto', '자동', w === 'auto'), chan = b(best ? 'c' + best.n : 'x', '채널', isCh, {ic: 'ch', fk: 'ch', off: best ? '' : '이력이 짧아 없음'}),
    rest = b(flip('up'), '상승선', on.includes('up'), {ic: 'up', fk: 'up', off: l.up ? '' : '높아지는 저점이 없음'}) + b(flip('dn'), '하락선', on.includes('dn'), {ic: 'dn', fk: 'dn', off: dn ? '' : '낮아지는 고점이 없음'}) + '<div class="ptp">' + b('pt', '삼각수렴', w === 'pt', {ic: 'pt', off: ptOf(l, 'pt') ? '' : '보이는 모양이 없음'}) + b('fl', '불플래그', w === 'fl', {ic: 'fl', off: ptOf(l, 'fl') ? '' : '보이는 모양이 없음'}) + '</div>' + b('off', '선 없음', w === 'off');
  const MAON = maOnOf(r.id, l.tf), maB = mas.map(m => `<button type="button" class="mab" data-ma="${m.k}" data-fk="ma:${m.k}" aria-pressed="${m.ok && MAON.includes(m.k)}"${m.ok ? '' : ' disabled title="이력이 짧아 없음"'}><svg viewBox="0 0 22 6" aria-hidden="true"><path d="M0 3H22" stroke="var(--m${m.k})"/></svg><span>${m.t}</span></button>`).join('') + (maOwn(r.id, l.tf) ? '<button type="button" class="mad" data-ma="0" data-fk="ma:0" title="이 종목의 이평선을 기본으로"><span>기본</span></button>' : '');
  const clB = `<button type="button" class="mab clb" data-cl data-fk="cl" aria-pressed="${!!(clOn(r.id) && l.cl)}"${l.cl ? '' : ' disabled title="이력이 짧아 없음"'}><svg viewBox="0 0 22 8" aria-hidden="true"><path d="M0 6C6 6 8 1 22 1V5C12 5 8 8 0 8z" fill="var(--clt0)" stroke="none"/></svg><span>구름</span></button>${l.nv ? '' : `<button type="button" class="mab clb" data-vp data-fk="vp" aria-pressed="${VPON}"><svg viewBox="0 0 22 8" aria-hidden="true"><path d="M0 0H12V2H0zM0 3H22V5H0zM0 6H8V8H0z" fill="var(--vpa)" stroke="none"/></svg><span>매물대</span></button>`}`;
  $('tlRow').innerHTML = auto + chan + (isCh ? per : '') + rest + `<div class="mag" role="group" aria-label="이평선"><span>이평선</span>${maB}</div><div class="mag" role="group" aria-label="보조 표시"><span>보조</span>${clB}</div>`;
  const now = w === 'auto' ? '자동' : isCh ? `${SPAN(+w.slice(1), l.tf)} 채널` : w === 'pt' || w === 'fl' ? ptN(ptOf(l, w)) : {up: '상승선', dn: '하락선', 'up,dn': '상승선, 하락선', off: '없음'}[w];
  $('ctl').innerHTML = (`<button type="button" class="sum" data-ctl data-fk="ctl" aria-expanded="${CTL}"><b>${BAR[l.tf]}</b><b>${$('lvRng').querySelector('[aria-pressed=true]')?.textContent || '확대 중'}</b><span>추세선 <b>${now}</b></span><u>${CTL ? '접기' : '바꾸기'}</u></button>`
    + (CTL ? [['봉', $('lvTf').innerHTML], ['기간', $('lvRng').innerHTML], ['추세선', auto + rest], ['채널', per], ['이평선', maB], ['보조', clB]].map(([t, h]) => h && `<div class="cr" role="group" aria-label="${t}"><span>${t}</span><div>${h}</div></div>`).join('') : '')).replace(/data-fk="(?!ctl")/g, 'data-fk="p:');
  const c = pk.ch, q = l.q, m = t => `<span class="mut">${t}</span>`, au = pk.auto ? m('자동') : '', gap = v => pct(v / q - 1), B = BAR[l.tf]; let s = '';
  if (pk.pt) {
    const t = pk.pt, st = t.brk ? `${t.brk === 'up' ? '위로' : '아래로'} 벗어남` : t.pend ? `${t.pend === 'up' ? '위로' : '아래로'} 벗어나는 중, 이번 봉 종가로 확정` : '안에서 움직이는 중', R = v => Math.round(v * 100) + '%';
    s = !t.pole ? `<span><b>${ptN(t)}</b> ${st}</span><span>위 ${fp(t.hi[1], mk)}, 아래 ${fp(t.lo[1], mk)}</span><span>폭 ${R(t.w0)} → ${R(t.w1)}</span>` + m(`고점 ${t.nu}번, 저점 ${t.nd}번 닿음`)
      : `<span><b>${ptN(t)}</b> ${st}</span><span>깃대 ${pct(t.gain)}</span><span>되돌림 ${R(t.ret)}</span><span>위 ${fp(t.hi[1], mk)}, 아래 ${fp(t.lo[1], mk)}</span>`;
    s += m('구조 참고용');
  } else if (c) {
    const dir = c.yr > .1 ? '상승' : c.yr < -.1 ? '하락' : '횡보';
    s = `<span>${au} <b>${SPAN(c.n, l.tf)} ${dir} 채널</b></span><span class="gz" role="img" aria-label="채널 안 위치 ${Math.round(c.pos * 100)}%"><i>${fp(c.lo[1], mk)}</i><span><b style="left:${Math.max(0, Math.min(100, c.pos * 100))}%"></b></span><i>${fp(c.hi[1], mk)}</i></span>`
      + `<span>${c.pos < 0 ? '아래선 이탈' : c.pos > 1 ? '위선 위' : `이탈까지 ${gap(c.lo[1])}`}</span>` + (!c.ok ? m('선에 잘 맞지 않아 참고만') : c.w >= S.params.levels.wide ? m('폭이 넓어 방향만 참고') : '');
  } else if (pk.up || pk.dn) {
    const one = (t, u) => { const nm = `${pk.wk ? '주봉' : B} ${u ? '상승' : '하락'} 추세선`; return `<span>${au} <b>${nm}${t.brk != null ? (u ? ' 이탈' : ' 돌파') : ''}</b></span><span>${fp(t.end[1], mk)}</span><span>${t.brk != null ? dt(l.d[t.brk] || '', l.tf) : `${u ? '이탈' : '돌파'}까지 ${gap(t.end[1])}`}</span>`; };
    s = (pk.dn ? one(pk.dn, false) : '') + (pk.up ? one(pk.up, true) : '') + (pk.auto ? m('뚜렷한 채널 없음') : '');
    if (pk.up && pk.dn) {  // 두 선 사이의 폭: 둘 다 있기 시작한 봉과 지금. 삼각수렴이라고는 부르지 않는다 (기준은 패턴에만)
      const at = (t, x) => t.a[1] * (t.end[1] / t.a[1]) ** ((x - t.a[0]) / (t.end[0] - t.a[0])), x0 = Math.max(pk.up.a[0], pk.dn.a[0]), w = x => at(pk.dn, x) / at(pk.up, x) - 1, w0 = w(x0), w1 = w(pk.up.end[0]), R = v => (v * 100).toFixed(1) + '%';
      s += w1 <= 0 ? m('두 선이 이미 엇갈림') : pk.up.brk != null || pk.dn.brk != null || w0 <= 0 ? '' : `<span>폭이 ${w1 < w0 ? '좁아지는' : '넓어지는'} 중, ${R(w0)} → ${R(w1)}</span>`;
    }
  } else s = pk.auto ? m('자동') + '<span>뚜렷한 채널이나 추세선 없음</span>' : m('추세선을 껐습니다');
  for (const k of ['pt', 'fl']) { const q = ptOf(l, k); if (q && pk.key !== k) s += `<button type="button" class="lnk" data-tl="${k}">${ptN(q)} 보기</button>`; }
  $('tlTxt').innerHTML = s;
}
const TFV = {}, YR = {D: 250, W: 52, M: 12};
const yLabel = v => !v ? '전체' : TF === 'D' ? vLabel(v) : `${Math.round(v / YR[TF])}년`;
function tfOf(d) {
  if (TF !== 'D' && d.lv.tf?.[TF]) return {...d.lv.tf[TF], tf: TF};
  return {...d.lv, ...d.lv.day, tf: 'D'};
}
const dt = (s, tf) => tf === 'D' ? md(s) : tf === 'M' ? `${s.slice(0, 4)}.${+s.slice(5, 7)}` : `${s.slice(0, 4)}.${+s.slice(5, 7)}.${+s.slice(8, 10)}`;
const fv = v => v == null ? '—' : v >= 1e8 ? (v / 1e8).toFixed(1) + '억' : v >= 1e4 ? Math.round(v / 1e4).toLocaleString() + '만' : v.toLocaleString();
function lvChart(d, r) {
  const l = tfOf(d), O = l.o, H = l.h, L = l.l, C = l.c, D = l.d, N = C.length, mk = r.mk, P = S.params.levels, day = l.tf === 'D';
  // 3년은 긴 이력을 실은 종목(관심 종목, 지수)에만 둔다
  const vs = day ? S.params.chart.views.filter(v => v <= YR.D || N > YR.D) : P.frames[l.tf].views;
  const has = (v, i) => !i || vs[i - 1] < N;  // 앞 버튼이 이미 전체를 덮으면 끈다
  let view = day ? chView ?? ($('lvCh').clientWidth < 480 ? S.params.chart.viewMobile : S.params.chart.view) : TFV[l.tf] ?? P.frames[l.tf].view;
  if (!vs.includes(view)) view = vs[vs.length - 1];
  while (!has(view, vs.indexOf(view))) view = vs[vs.indexOf(view) - 1];
  const zv = ZV?.k === r.id + l.tf ? ZV : null, s0 = zv ? zv.e - zv.n : N - Math.min(view || N, N), o = zv ? Math.max(0, Math.ceil(s0 - .5)) : s0, E = zv ? Math.min(N, Math.floor(zv.e + .5)) : N, n = E - o, END = E === N;  // 보이는 봉은 o부터 E 앞까지. s0은 왼쪽 끝 자리(소수), 끌면 봉 사이에서도 멈춘다
  document.querySelectorAll('[data-tf]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.tf === l.tf); b.disabled = b.dataset.tf !== 'D' && !d.lv.tf?.[b.dataset.tf]; });
  $('lvRng').innerHTML = vs.map(v => `<button type="button" data-v="${v}" data-fk="lv:${v}" aria-pressed="${v === view && !zv}"${has(v, vs.indexOf(v)) ? '' : ' disabled title="상장 기간이 짧아 없음"'}>${yLabel(v)}</button>`).join('') + (zv ? '<button type="button" data-zr data-fk="zr"><span class="zr">원래대로</span></button>' : '');
  const W = Math.max(300, $('lvCh').clientWidth), M = mk === 'KR' ? 66 : 58, clamp = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)));
  // 매물대는 봉과 겹치지 않게 오른쪽 칸(VX부터 VW폭)에 따로. 높이는 창에 맞춘다
  const VP = VPON && !l.nv, VW = VP ? clamp(W * .13, 44, 170) : 0, VX = W - M - VW, PW = VX - (VP ? 8 : 0), AX = W - M + 6, wide = !NARROW.matches, big = isBig();
  // 위에서부터 RSI(y는 음수), 가격(0부터 PH), 거래량. RSI를 가격 바로 위에 두어 다이버전스를 견준다 (2026-12-26)
  const G = l.nv ? 0 : 24, RH = big ? 150 : wide ? 124 : 100, VH0 = big ? 84 : wide ? 70 : 54, VH = l.nv ? 0 : VH0, PH = (big ? clamp(innerHeight - 615, 320, 720) : wide ? clamp(innerHeight - 508, 316, 456) : 300) + (l.nv ? VH0 + 24 : 0),
    VY = PH + G, RY = -(RH + 20), TOP = RH + 40, BOT = VY + VH, HT = BOT + 22;
  const pk = tlPick(l, r.id), cn = pk.ch; const mas = maOf(d, l), MAON = maOnOf(r.id, l.tf), maOn = mas.filter(m => m.ok && MAON.includes(m.k)); tlBar(l, r, pk, mas);
  const idx = [...Array(n).keys()].map(i => i + o).filter(i => L[i] > 0 && C[i] > 0), own = OWN[r.id];
  const a0 = Math.min(...idx.map(i => L[i]), cn && END ? cn.lo[1] : 1e12, END && r.piv != null && r.stop || 1e12), b0 = Math.max(...idx.map(i => H[i]), cn && END ? cn.hi[1] : 0, END && r.piv || 0), lg = true,  // 피벗과 손절은 늘 보인다. 주봉과 월봉은 몇 배씩 움직여 로그 눈금. 채널이 곧게 보인다
    mg0 = l.div.some(v => v.a[0] >= o && v.b[0] < E) ? .15 : .06,  // 화살표와 글자가 들어갈 위아래 여백
    pad = (b0 - a0) * mg0, k5 = (b0 / a0) ** mg0, lo = zv?.y ? zv.y[0] : lg ? a0 / k5 : a0 - pad, hi = zv?.y ? zv.y[1] : lg ? b0 * k5 : b0 + pad;
  const cl = clOn(r.id) && l.cl, fu = cl && END ? Math.min(cl[0].length - N, zv ? Math.max(0, Math.ceil(zv.e - N)) : 99) : 0, nx = zv ? zv.n : n + fu; let vmx = 1;
  const x = i => (i - s0 + .5) / nx * (PW - 4), y = v => (lg ? Math.log(hi / Math.max(v, lo / 9)) / Math.log(hi / lo) : (hi - v) / (hi - lo)) * PH, rv = l.rsi.slice(o, E).filter(v => v != null),
    r0 = Math.min(20, ...rv.map(v => v - 3)), r1 = Math.max(80, ...rv.map(v => v + 3)), ry = v => RY + (r1 - v) / (r1 - r0) * RH;  // RSI 눈금은 20~80, 벗어나면 그만큼만 넓힌다
  const seen = v => v > lo && v < hi, T = (X, Y, t, c = '--tx2', a = 'start', b = 400) => `<text class="halo" x="${X.toFixed(1)}" y="${Y.toFixed(1)}" text-anchor="${a}" font-size="12" font-weight="${b}" fill="var(${c})">${t}</text>`;
  let s = `<clipPath id="lvClip"><rect width="${W - M}" height="${PH}"/></clipPath><clipPath id="lvPl"><rect width="${PW}" height="${PH}"/></clipPath><g clip-path="url(#lvClip)">`, late = '', ex = '';
  if (VP) l.vp.forEach((p, i) => { const t = y(l.ve[i + 1]), h = y(l.ve[i]) - t; if (p) s += `<rect x="${VX}" y="${(t + .5).toFixed(1)}" width="${(p * VW).toFixed(1)}" height="${Math.max(1, h - 1).toFixed(1)}" fill="var(${(l.ve[i] + l.ve[i + 1]) / 2 > l.q ? '--vpa' : '--vpb'})"/>`; });
  if (VP) s += `<path d="M${VX - .5} 0V${PH}" stroke="var(--line)"/>`;
  s += '<g clip-path="url(#lvPl)">';
  if (cn) {
    const X = cn.i.map(x), p = (a, b) => `${X[0].toFixed(1)} ${y(a).toFixed(1)}L${X[1].toFixed(1)} ${y(b).toFixed(1)}`, md = i => Math.sqrt(cn.lo[i] * cn.hi[i]);
    s += `<path d="M${p(cn.lo[0], cn.lo[1])}L${X[1].toFixed(1)} ${y(cn.hi[1]).toFixed(1)}L${X[0].toFixed(1)} ${y(cn.hi[0]).toFixed(1)}z" fill="var(--tx)" opacity=".05"/>`;
    late += `<path d="M${p(cn.lo[0], cn.lo[1])}M${p(cn.hi[0], cn.hi[1])}" stroke="var(--tx)" stroke-width="1.8"/><path d="M${p(md(0), md(1))}" stroke="var(--tx2)" stroke-dasharray="4 4"/>`;
  }
  if (r.piv != null) { const t = y(Math.min(hi, r.piv * (1 + S.params.judge.buyZone))); s += `<rect width="${PW}" y="${t.toFixed(1)}" height="${Math.max(0, y(r.piv) - t).toFixed(1)}" fill="var(--zone)"/>`; }
  l.zones.forEach((z, i) => {
    if ((cn || pk.pt) && i !== l.s && i !== l.r) return;  // 채널을 그릴 때는 가까운 지지와 저항만
    const near = i === l.s || i === l.r, [zf, zt] = ZC[near ? z.role : 'mix'], t = y(z.hi), h = Math.max(3, y(z.lo) - t);
    s += `<rect width="${PW}" y="${t.toFixed(1)}" height="${h.toFixed(1)}" fill="var(${zf})" opacity="${near ? .8 : .5}"/>`;
    // 밴드를 만든 저점(지지, 초록)과 고점(저항, 빨강)
    z.pts.forEach(([j, v, top]) => { if (j >= o) late += `<circle class="lvp" cx="${x(j).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${near ? 4 : 2.5}" fill="${near ? 'var(--bg)' : 'none'}" fill-opacity=".6" stroke="var(${top ? '--bad' : '--up'})"${near ? '' : ' opacity=".7"'} stroke-width="${near ? 1.6 : 1}"/>`; });
    if (near && z.hi > lo && z.lo < hi) late += T(4, Math.max(12, Math.min(PH - 4, t + h / 2 + 4)), zCnt(z) + zNote(z, i === l.r, l.q), zt);
  });
  if (cl) {  // 구름: 선행스팬 A가 위면 양운, B가 위면 음운. 뒤집히는 자리는 두 선의 교점
    const [A, B] = cl, P = [[], []]; let run = null;
    const flush = () => { if (run && run.p.length > 1) P[run.k].push('M' + run.p.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'L' + run.p.slice().reverse().map(q => q[0].toFixed(1) + ' ' + q[2].toFixed(1)).join('L') + 'z'); run = null; };
    for (let i = o; i < E + fu; i++) {
      if (A[i] == null || B[i] == null) { flush(); continue; }
      const X = x(i), a = y(A[i]), b = y(B[i]), k = a <= b ? 0 : 1;
      if (run && run.k !== k) { const [X0, a0, b0] = run.p[run.p.length - 1], u = (b0 - a0) / ((b0 - a0) - (b - a) || 1), c = [X0 + (X - X0) * u, a0 + (a - a0) * u]; c.push(c[1]); run.p.push(c); flush(); run = {k, p: [c]}; }
      run = run || {k, p: []}; run.p.push([X, a, b]);
    }
    flush();
    s += `<path d="${P[0].join('')}" fill="var(--clu)" stroke="var(--clt0)" stroke-width="1"/><path d="${P[1].join('')}" fill="var(--cld)" stroke="var(--clt)" stroke-width="1"/>`;
    const X = x(N - .5); s += `<path d="M${X.toFixed(1)} 0V${PH}" stroke="var(--tx2)" stroke-dasharray="1 4"/>`;
  }
  const bw = Math.max(1, (PW - 4) / nx * .62), cu = S.candle.up, cd = S.candle.dn, w = {[cu]: '', [cd]: ''}, b = {[cu]: '', [cd]: ''};
  idx.forEach(i => { const q = C[i] >= O[i] ? cu : cd, X = x(i), t = y(Math.max(C[i], O[i])), z = y(Math.min(C[i], O[i])); w[q] += `M${X.toFixed(1)} ${y(H[i]).toFixed(1)}V${y(L[i]).toFixed(1)}`; b[q] += `M${(X - bw / 2).toFixed(1)} ${t.toFixed(1)}h${bw.toFixed(1)}v${Math.max(1, z - t).toFixed(1)}h-${bw.toFixed(1)}z`; });
  for (const q of new Set([cu, cd])) s += `<path d="${w[q]}" stroke="${q}" fill="none"/><path d="${b[q]}" fill="${q}"/>`;
  for (const m of maOn) { let p = '', on = false; for (let i = o; i < E; i++) { const v = m.v[i]; if (v == null) { on = false; continue; } p += `${on ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; on = true; } s += `<path d="${p}" fill="none" stroke="var(--m${m.k})" stroke-width="1.5"/>`; }
  const tags = [], hl = (v, c, da, wd = 1) => { if (v == null || !seen(v)) return; ex += `<path d="M0 ${y(v).toFixed(1)}H${W - M}" stroke="var(${c})" stroke-width="${wd}" stroke-dasharray="${da}"/>`; tags.push([y(v), c, fp(v, mk)]); };
  hl(l.q, '--tx', '', .6); hl(r.piv != null ? r.stop : d.lv.stop, '--bad', '6 4'); hl(r.piv, '--tx', '', 1.4); hl(own, '--tx', '2 3');
  if (VP && seen(l.poc)) { ex += `<path d="M${VX} ${y(l.poc).toFixed(1)}H${W - M}" stroke="var(--vpt)" stroke-width="1.5"/>`; tags.push([y(l.poc), '--vpt', fp(l.poc, mk)]); }
  if (cn) { tags.push([y(cn.lo[1]), '--tx2', fp(cn.lo[1], mk)], [y(cn.hi[1]), '--tx2', fp(cn.hi[1], mk)]); }
  const pt = pk.pt;
  if (pt) {
    const e = pt.i[1], A = !pt.pole ? [pt.ia, pt.ip] : [pt.i[0], pt.i[0]], g = (a, v) => `M${x(a).toFixed(1)} ${y(v[0]).toFixed(1)}L${x(e).toFixed(1)} ${y(v[1]).toFixed(1)}`;
    s += `<path d="${g(A[0], pt.hi)}L${x(e).toFixed(1)} ${y(pt.lo[1]).toFixed(1)}L${x(A[1]).toFixed(1)} ${y(pt.lo[0]).toFixed(1)}z" fill="var(--tx)" opacity=".06"/>`;
    late += `<path d="${g(A[0], pt.hi)}${g(A[1], pt.lo)}" stroke="var(--tx)" stroke-width="1.8" fill="none"/>` + (pt.pole ? `<path d="M${x(pt.pole[0]).toFixed(1)} ${y(pt.pole[1]).toFixed(1)}L${x(pt.pole[2]).toFixed(1)} ${y(pt.pole[3]).toFixed(1)}" stroke="var(--tx2)" stroke-width="1.6" stroke-dasharray="5 4"/>` : '');
    tags.push([y(pt.hi[1]), '--tx2', fp(pt.hi[1], mk)], [y(pt.lo[1]), '--tx2', fp(pt.lo[1], mk)]);
  }
  const tlab = [], brks = [], both = pk.up && pk.dn;  // tlab: [왼쪽, 오른쪽, 선의 높이, 이름, 아래부터 볼지]
  const dl = [], hit = (a, b, w) => Math.abs(a[0] - b[0]) < w && Math.abs(a[1] - b[1]) < 16;
  for (const [tl, rise] of [[pk.dn, false], [pk.up, true]]) {
    if (!tl) continue;
    const [xa, ya] = tl.a, [xb, yb] = tl.b, [xe, ye] = tl.end;
    s += `<path d="M${x(xa).toFixed(1)} ${y(ya).toFixed(1)}L${x(xb).toFixed(1)} ${y(yb).toFixed(1)}L${x(xe).toFixed(1)} ${y(ye).toFixed(1)}" stroke="var(--tx)" stroke-width="1.8"/>`;
    if (tl.brk != null && tl.brk >= o && tl.brk < E) {
      const X = Math.max(80, Math.min(x(tl.brk), PW - 4)); let Y = Math.min(PH - 6, y(L[tl.brk]) + 22);
      if (brks.some(q => hit(q, [X, Y], 130))) Y += Y > PH - 24 ? -18 : 18;
      brks.push([X, Y]); dl.push([X - 58, Y]); late += T(X, Y, `${both ? (rise ? '상승선' : '하락선') : '추세선'} ${rise ? '이탈' : '돌파'} ${dt(D[tl.brk], l.tf)}`, '--tx', 'end', 600);
    } else if (tl.brk == null) tlab.push([Math.max(x(xa), 0), x(xe), X => y(ya) + (y(ye) - y(ya)) * (X - x(xa)) / (x(xe) - x(xa)), `${pk.wk ? '주봉' : BAR[l.tf]} ${rise ? '상승' : '하락'} 추세선`, both && rise]);
  }
  if (cn) { const X0 = x(cn.i[0]), X1 = x(cn.i[1]); tlab.push([Math.max(X0, 0), X1, X => y(cn.lo[0]) + (y(cn.lo[1]) - y(cn.lo[0])) * (X - X0) / (X1 - X0), `${SPAN(cn.n, l.tf)} 채널`, true]); }
  if (pt) { const X0 = x(pt.pole ? pt.i[0] : pt.ip), X1 = x(pt.i[1]); tlab.push([Math.max(X0, 0), Math.max(X1, X0 + 1), X => y(pt.lo[0]) + (y(pt.lo[1]) - y(pt.lo[0])) * (X - X0) / Math.max(1, X1 - X0), ptN(pt), true]); }
  s += late + '</g>' + ex + '</g>';
  // 가격 눈금은 종가, 이탈, 매수가 글자와 겹치지 않는 것만
  const st = (hi - lo) / 5, mg = 10 ** Math.floor(Math.log10(st)), sp = [1, 2, 5, 10].map(a => a * mg).find(a => a >= st);
  if (zv) tags.splice(0, 99, ...tags.filter(t => t[0] >= 0 && t[0] <= PH)); tags.sort((a, b) => a[0] - b[0]); tags.forEach((t, i) => { if (i && t[0] - tags[i - 1][0] < 15) t[0] = tags[i - 1][0] + 15; s += T(AX, t[0] + 4, t[2], t[1], 'start', 600); });
  const tk = []; if (lg && hi / lo > 4) for (let e = Math.floor(Math.log10(lo)); 10 ** e < hi; e++) tk.push(10 ** e, 2 * 10 ** e, 5 * 10 ** e); else for (let i = Math.ceil(lo / sp); i * sp < hi; i++) tk.push(i * sp);
  for (const v of tk) if (v > 0 && y(v) < PH - 2 && y(v) > 8 && !tags.some(t => Math.abs(t[0] - y(v)) < 15)) s += T(AX, y(v) + 4, fp(v, mk));
  s += `<path d="M0 ${ry(70)}H${PW}M0 ${ry(30)}H${PW}" stroke="var(--line)" stroke-dasharray="3 3"/>` + T(PW + 6, ry(70) + 4, '70') + T(PW + 6, ry(30) + 4, '30') + T(0, RY - 6, 'RSI') + (l.nv ? '' : T(0, VY - 6, '거래량')) + (VP ? T(VX, PH + 16, '매물대', '--vpt') : '');
  if (!l.nv) {  // 거래량: 진한 막대는 직전 평균의 돌파 기준 배수 이상
    const V = l.v, A = l.va, mx = vmx = Math.max(...V.slice(o, E), 1), vy = v => VY + VH - v / mx * VH; let g = '', k = '', av = '', on = false;
    for (let i = o; i < E; i++) {
      if (V[i]) { const t = `M${(x(i) - bw / 2).toFixed(1)} ${BOT}V${vy(V[i]).toFixed(1)}h${bw.toFixed(1)}V${BOT}z`; if (A[i - 1] && V[i] >= A[i - 1] * S.volMult) k += t; else g += t; }
      if (A[i] != null) { av += `${on ? 'L' : 'M'}${x(i).toFixed(1)} ${Math.max(VY, vy(A[i])).toFixed(1)}`; on = true; }
    }
    s += `<path d="${g}" fill="var(--vbar)"/><path d="${k}" fill="var(--spike)"/><path d="${av}" fill="none" stroke="var(--tx2)" stroke-dasharray="2 2"/>`;
  }
  let p = '', on = false; for (let i = o; i < E; i++) { const v = l.rsi[i]; if (v == null) { on = false; continue; } p += `${on ? 'L' : 'M'}${x(i).toFixed(1)} ${ry(v).toFixed(1)}`; on = true; }
  s += `<path d="${p}" fill="none" stroke="var(--tx2)" stroke-width="1.4"/>`;
  // 다이버전스: 두 점을 잇는 화살표를 봉과 RSI 선에서 띄워 나란히. 상승은 아래, 하락은 위. 사이의 봉에도 닿지 않게 밀어낸다
  const arrow = (i, a, j, b, at, gap, dn, c, op) => {
    let d = 0; for (let m = i; m <= j; m++) { const v = at(m); if (v != null) d = Math.max(d, (dn ? 1 : -1) * (v - a - (b - a) * (m - i) / (j - i))); }
    d = (d + gap) * (dn ? 1 : -1);
    const X = x(i), Y = a + d, X2 = x(j), Y2 = b + d, t = Math.atan2(Y2 - Y, X2 - X), h = q => `${(X2 - 9 * Math.cos(t + q)).toFixed(1)} ${(Y2 - 9 * Math.sin(t + q)).toFixed(1)}`;
    s += `<g opacity="${op}"><path d="M${X.toFixed(1)} ${Y.toFixed(1)}L${(X2 - 6 * Math.cos(t)).toFixed(1)} ${(Y2 - 6 * Math.sin(t)).toFixed(1)}" stroke="var(${c})" stroke-width="2"/><path d="M${X2.toFixed(1)} ${Y2.toFixed(1)}L${h(.45)}L${h(-.45)}z" fill="var(${c})"/></g>`;
    return [(X + X2) / 2, Math[dn ? 'max' : 'min'](Y, Y2)];
  };
  const dv = l.div.filter(v => v.a[0] >= o && v.b[0] < E);
  const labs = [];
  dv.forEach((v, n) => {
    const c = v.bull ? '--up' : '--dn', [i, pa, ra] = v.a, [j, pb, rb] = v.b, last = n === dv.length - 1, w = dv[dv.length - 1],
      op = last || w.bull === v.bull && w.n > 1 && n >= dv.length - w.n ? 1 : .65;
    if (zv?.y) s += '<g clip-path="url(#lvPl)">'; const [X, Y] = arrow(i, y(pa), j, y(pb), m => C[m] > 0 ? y(v.bull ? L[m] : H[m]) : null, 12, v.bull, c, op); if (zv?.y) s += '</g>';
    const q = arrow(i, ry(ra), j, ry(rb), m => l.rsi[m] == null ? null : ry(l.rsi[m]), 8, v.bull, c, op);
    s += T(q[0], q[1] + (v.bull ? 17 : -9), `${rb < ra ? '−' : '+'}${Math.abs(rb - ra).toFixed(1)}`, c, 'middle', 600);  // RSI 차이. 어디서나 통하는 최소 차이가 없어 숫자로 보여 준다 (m4_findings §4-75)
    // 이름은 가장 최근 것과, 이어진 것(이중, 삼중)의 마지막 화살표에
    if (zv?.y && (Y < 0 || Y > PH)) return;
    if (last || v.n > 1 && !dv.some(q => q.bull === v.bull && q.n === v.n + 1 && q.a[0] === v.b[0])) labs.unshift([clamp(X, 58, PW - 58), clamp(Y + (v.bull ? 17 : -9), 12, PH - 3), divT(v), c]);
  });
  labs.forEach(q => { if (dl.some(k => hit(q, k, 116))) return; dl.push(q); s += T(q[0], q[1], q[2], q[3], 'middle', 600); });
  // 급등 뒤 윗꼬리: 봉을 가리지 않게 고가 위에 역삼각형. 지난 것은 흐리게, 이름은 아직 유효한 것만. 하락 다이버전스 화살표가 끝나는 봉이면 이름 앞에 붙인다
  for (const b of l.blow || []) {
    if (b.i < o || b.i >= E) continue; const X = x(b.i), Y = y(H[b.i]), ty = Math.max(16, Y - 9), on = b.live && dv.some(q => !q.bull && q.b[0] === b.i);
    if (Y < 0 || Y > PH) continue;
    // 이름 자리: 고가 위(가격 칸 위 여백까지), 없으면 봉 왼쪽. 자리가 없어도 역삼각형은 남긴다
    const cx = clamp(X, 48, PW - 48), at = b.live && [...[14, 28, 42].map(v => [cx, Math.max(-6, ty - v)]), [Math.max(48, X - 56), Y + 14], [Math.max(48, X - 56), Y + 30]].find(q => !dl.some(k => hit(q, k, 88)));
    if (!on || !at) s += `<path d="M${(X - 5).toFixed(1)} ${(ty - 8).toFixed(1)}h10l-5 8z" fill="var(--bad)"${b.live ? '' : ' opacity=".5"'}/>`;
    if (at) { dl.push(at); s += T(at[0], at[1], `${on ? '▼ ' : ''}윗꼬리 −${Math.round(-b.back * 100)}%`, '--bad', 'middle', 600); }
  }
  // 셋업의 수축 깊이와 돌파일 (일봉만)
  (l.sp || []).forEach(([i, j, q]) => {
    if (i < o || j >= E) return; const X = x(j + 1.5), t = y(H[i]), b = y(L[j]), w = '−' + Math.round(q * 100) + '%', Y = (t + b) / 2 + 4; if (t < 0 || b > PH) return;
    s += `<path d="M${X.toFixed(1)} ${t.toFixed(1)}V${b.toFixed(1)}M${(X - 4).toFixed(1)} ${t.toFixed(1)}h8M${(X - 4).toFixed(1)} ${b.toFixed(1)}h8" stroke="var(--tx2)" stroke-width="1.2"/>`;
    if (X + 40 < PW && !dl.some(k => hit([X + 20, Y], k, 80))) { dl.push([X + 20, Y]); s += T(X + 5, Y, w); }
  });
  if (l.br != null && l.br >= o && l.br < E) {
    const X = x(l.br), w = `돌파 ${md(D[l.br])}`, cx = clamp(X, 36, PW - 36), Y = [12, PH - 6, 28, PH - 22].find(y => !dl.some(k => hit([cx, y], k, 96)));
    s += `<path d="M${X.toFixed(1)} 0V${BOT}" stroke="var(--tx)" stroke-width="${Math.max(3, bw + 2).toFixed(1)}" opacity=".12"/>`;
    if (r.piv != null && H[l.br] >= r.piv && seen(r.piv)) s += `<circle cx="${X.toFixed(1)}" cy="${y(r.piv).toFixed(1)}" r="4.5" fill="var(--bg)" stroke="var(--tx)" stroke-width="1.5"/>`;
    if (Y != null) { dl.push([cx, Y]); s += T(cx, Y, w, '--tx', 'middle', 600); }
  }
  // 사건: 그날이 든 봉에 점선, 이름은 위쪽부터 빈자리에. 누르면 공시
  evOf(d).forEach(e => {
    const i = D.findIndex(q => q >= e.d); if (i < o || i >= E || i < 0 || i === 0 && e.d < D[0]) return;
    const X = x(i), w = e.t.length * 12, cx = clamp(X, w / 2 + 2, PW - w / 2 - 2);
    s += `<path d="M${X.toFixed(1)} 0V${PH}" stroke="var(--tx2)" stroke-dasharray="3 3"/>`;
    const Y = [12, PH - 6, 28, PH - 22].find(y => !dl.some(k => hit([cx, y], k, (w + 120) / 2))); if (Y == null) return;
    dl.push([cx, Y]); const g = T(cx, Y, esc(e.t), '--tx', 'middle', 600);
    s += e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${g}</a>` : g;
  });
  for (const [l0, l9, at, name, under] of tlab) { const l1 = Math.min(l9, PW); if (l0 > PW - 60 || l1 < 60) continue;  // 추세선 이름은 선 가운데 위부터, 다이버전스 이름과 겹치면 빈자리로
    const spots = [];
    for (const up of under ? [false, true] : [true, false]) for (const q of [.5, .3, .7, .1, .9]) { const X = clamp(l0 + (l1 - l0) * q, 52, PW - 52), Y = at(X) + (up ? -10 : 22); if (Y > 11 && Y < PH - 4) spots.push([X, Y]); }
    const sp = spots.find(q => !dl.some(k => hit(q, k, 104)));
    if (sp) { dl.push(sp); s += T(...sp, name, '--tx', 'middle'); }
  }
  for (const m of maOn) {  // 이평선 이름은 오른쪽 끝부터 빈자리에, 다른 이평선이 더 가까운 자리는 피한다. 자리가 없으면 위 수치 줄의 값으로 안다
    const near = (i, Y) => maOn.some(k => k !== m && [-1, 0, 1].some(e => { const v = k.v[Math.max(o, Math.min(N - 1, i + Math.round(e * 18 / PW * nx)))]; return v != null && Math.abs(y(v) - Y + 4) < 20; }));
    const sp = [.95, .88, .81, .74, .67, .6, .53, .46, .39, .32, .25].flatMap(q => { const i = o + Math.round((n - 1) * q), v = m.v[i], X = clamp(x(i), 20, PW - 20); return v == null ? [] : [y(v) - 7, y(v) + 16].filter(Y => !near(i, Y)).map(Y => [X, Y]); }).find(q => q[1] > 11 && q[1] < PH - 4 && !dl.some(k => hit(q, k, 80)));
    if (sp) { dl.push(sp); s += T(...sp, m.t, `--m${m.k}`, 'middle', 600); }
  }
  if (day && n <= 70) { const g = Math.max(1, Math.ceil(52 / ((PW - 4) / nx))); for (let i = E - 1; i >= o; i -= g) if (x(i) > 14 && x(i) < PW - 14) s += T(x(i), HT - 4, md(D[i]), '--tx2', 'middle'); }  // 가까이 보면 날짜
  else { let last = '', lx = -99; for (let i = o; i < E; i++) { const yr = !day && n > 60 || l.tf === 'M', m = D[i].slice(0, yr ? 4 : 7); if (m === last) continue; if (last && x(i) - lx > (W < 480 ? 44 : 34) && x(i) > 12 && x(i) < PW - 12) { s += T(x(i), HT - 4, yr || m.endsWith('-01') ? m.slice(0, 4) : +m.slice(5) + '월', '--tx2', 'middle'); lx = x(i); } last = m; } }
  $('lvCh').innerHTML = `<svg viewBox="0 ${-TOP} ${W} ${HT + TOP}" height="${HT + TOP}" role="img" aria-label="${esc(shortNm(r))} ${{D: '일봉', W: '주봉', M: '월봉'}[l.tf]}. RSI, 지지와 저항${l.nv ? '' : ', 매물대, 거래량'}. ${esc(whyOf(r))}">${s}<g id="lvX" pointer-events="none"></g></svg>`;
  const clT = i => { if (!cl || cl[0][i] == null || cl[1][i] == null || C[i] == null) return ''; const a = cl[0][i], b = cl[1][i], h = Math.max(a, b), w = Math.min(a, b); return `  구름 ${C[i] > h ? '위' : C[i] < w ? '아래' : '안'} (${a >= b ? '양운' : '음운'} ${fp(w, mk)}~${fp(h, mk)})`; };
  const tip = i => { $('lvTip').textContent = C[i] == null ? dt(D[i], l.tf) : `${dt(D[i], l.tf)}${l.open && i === N - 1 ? ' (진행 중)' : ''}  시 ${fp(O[i], mk)}  고 ${fp(H[i], mk)}  저 ${fp(L[i], mk)}  종 ${fp(C[i], mk)}${l.nv ? '' : `  거래량 ${fv(l.v[i])}`}  RSI ${l.rsi[i] ?? '—'}${maOn.map(m => `  ${m.t} ${fp(m.v[i], mk)}`).join('')}${clT(i)}${(l.blow || []).filter(b => b.i === i).map(b => `  윗꼬리로 고가 대비 ${pct(b.back, 0)} 마감`).join('')}`; };
  if (ZC0 && ZC0.k !== r.id + l.tf) XC = null; tip(E - 1); ZC0 = {k: r.id + l.tf, n: nx, e: s0 + nx, N, PW, PH, TOP, lo, hi}; dwMount(d, r, l, {x, y, o: s0, nx, PW, PH, hi, lo, TOP});
  // 십자가: 세로는 가까운 봉에, 가로는 마우스 높이 그대로. 오른쪽에 그 높이의 값(가격, RSI, 거래량), 아래에 날짜
  const cross = () => {
    const g = $('lvX'); if (!g) return; const X = XC?.[0], Y = XC?.[1] - TOP;
    if (!XC || X < 0 || X > W - M || Y < RY || Y > BOT) { g.innerHTML = ''; tip(E - 1); return; }
    const i = Math.floor(X / (PW - 4) * nx + s0), on = X <= PW && i >= 0, cx = x(i), lab = (x0, y0, w, t, a) => `<rect x="${x0.toFixed(1)}" y="${(y0 - 10).toFixed(1)}" width="${w}" height="20" fill="var(--tx)"/><text x="${(a === 'middle' ? x0 + w / 2 : AX).toFixed(1)}" y="${(y0 + 4).toFixed(1)}" text-anchor="${a}" font-size="12" font-weight="600" fill="var(--bg)">${t}</text>`;
    const v = Y >= 0 && Y <= PH ? fp(hi * (lo / hi) ** (Y / PH), mk) : Y <= RY + RH ? (r1 - (Y - RY) / RH * (r1 - r0)).toFixed(1) : !l.nv && Y >= VY ? fv(Math.round((BOT - Y) / VH * vmx)) : null;
    let q = `<path d="M0 ${Y.toFixed(1)}H${W - M}${on ? `M${cx.toFixed(1)} ${-TOP}V${BOT}` : ''}" stroke="var(--tx2)" stroke-dasharray="4 4" fill="none"/>`;
    if (v != null) q += lab(W - M, Y, M, v, 'start');
    if (on) { const s = D[i] || new Date(dwT(i) * 864e5).toISOString().slice(0, 10), t = l.tf === 'M' ? dt(s, 'M') : `${s.slice(0, 10)}${day ? ` (${'일월화수목금토'[new Date(s.slice(0, 10)).getUTCDay()]})` : ' 주'}`, w = l.tf === 'M' ? 64 : 112; q += lab(clamp(cx - w / 2, 0, W - M - w), BOT + 12, w, t, 'middle'); }
    g.innerHTML = q; tip(on && i >= o && i < E ? i : E - 1);
  };
  $('lvCh').onpointermove = e => { const q = $('lvCh').getBoundingClientRect(); XC = [e.clientX - q.left, e.clientY - q.top]; if (!e.buttons) $('lvCh').style.cursor = zAxis(XC[0]) ? 'ns-resize' : ''; cross(); };
  $('lvCh').onpointerleave = () => { XC = null; cross(); };
  if (XC) cross();  // 휠이나 끌기로 다시 그려도 십자가는 마우스 자리에 남는다
}
// 시장 상황 (2026-12-25, 목업 2안): 견줄 지수가 50일선과 200일선에서 떨어진 정도. 매수 신호가 아니라 위험의 크기를 보는 용도
function ownBind(inp, d, r, done) {  // 내 매수가 칸. 처음 넣으면 지금의 이탈 가격도 함께 저장해 고정한다. 차트와 점검 화면이 함께 쓴다. 이 PC에만 저장
  if (document.activeElement !== inp) inp.value = OWN[r.id] ? OWN[r.id].toLocaleString('en-US', {maximumFractionDigits: 4}) : '';
  inp.onchange = async () => {
    const raw = inp.value.trim(), v = parseFloat(raw.replace(/,/g, ''));
    if (raw && !(v > 0)) { toast('매수가는 0보다 큰 숫자로 적어 주세요'); return; }
    try { ownSet(await post('positions', r, raw ? {price: v, stop: d.lv.stop, asof: d.lv.day.d.at(-1)} : {price: null})); } catch (e) { toast(e.message); return; }
    redraw(renderWatch);  // 목록의 이탈 가격 표시
    if (cur === r.id) done();
  };
}
// 이 종목이 따르는 지수의 50일, 200일선 위치와 과거 하락 비율. 시장 상황과 사기 전 점검이 함께 쓴다
function mktOf(d, r) {
  const i = d.mkt && (d.mkt.ix === S.fx?.symbol ? S.fx : S.markets[r.home || r.mk]?.panel?.indices?.find(q => q.symbol === d.mkt.ix)); if (!i?.sma50 || !i.sma200) return null;
  const a5 = i.close / i.sma50 - 1, a2 = i.close / i.sma200 - 1, F = S.fallRates?.[i.symbol];
  return {id: ixId(i), n: IDX[i.symbol] || i.symbol, a5, a2, F, fr: F && F[a5 >= 0 ? a2 >= 0 ? 0 : 2 : a2 >= 0 ? 1 : 3]};
}
function mktRender(d, r) {
  $('pMktT').textContent = r.ix ? '이동평균 대비 위치' : '시장 상황';
  const m = d.mkt, k = mktOf(d, r); $('lvMkt').hidden = !k || ckHas(r); if ($('lvMkt').hidden) return;
  const {n, F} = k, A = [k.a5, k.a2], [a, b] = A.map(v => v >= 0), L = Math.max(.05, ...A.map(Math.abs));
  const bar = v => { const p = 50 + v / L * 32; return `<span class="ps"><i></i><b class="${v < 0 ? 'dn' : 'up'}" style="left:${p.toFixed(1)}%"></b><em style="${v < 0 ? `right:calc(${(100 - p).toFixed(1)}% + 10px)` : `left:calc(${p.toFixed(1)}% + 10px)`}">${pct(v)}</em></span>`; };
  const li = [F && `비슷한 위치에서 20일 안에 5% 이상 하락한 비율 ${k.fr}%${a && b ? '' : ` (두 선 위일 때 ${F[0]}%)`}`, m.beta != null && `${n} 1% 움직일 때 ${shortNm(r)} 평균 ${m.beta}% (최근 1년)`].filter(Boolean);
  $('lvMkt').innerHTML = `<p>${n}${/[0-9]$/.test(n) || (n.charCodeAt(n.length - 1) - 0xAC00) % 28 ? '은' : '는'} ${a && b ? '두 이동평균선 위' : !a && !b ? '두 이동평균선 아래' : `50일선 ${a ? '위' : '아래'}, 200일선 ${b ? '위' : '아래'}`}</p><div class="psg"><span>50일선</span>${bar(A[0])}<span>200일선</span>${bar(A[1])}</div>${notesH(li)}`;
}
function lvRender(d, r) {
  const b = d.lv, l = tfOf(d), mk = r.mk, D = l.d, f = v => fp(v, mk), P = S.params.levels, z = i => i == null ? '없음' : `${f(l.zones[i].lo)} ~ ${f(l.zones[i].hi)}`, tl = b.line, day = l.tf === 'D';
  const yrs = Math.max(1, Math.round(Math.min(l.c.length, day ? P.lookback : P.frames[l.tf].lookback) / YR[l.tf]));
  $('lvKv').innerHTML = [[l.s != null && !l.zones[l.s].low ? '아래 밴드 (지지 확인 전)' : '가까운 지지', z(l.s)], [l.r != null && l.zones[l.r].role === 'sup' ? '위 밴드 (이탈한 지지)' : '가까운 저항', z(l.r)], [day ? '이탈 가격' : '이탈 가격 (일봉)', b.stop == null ? '—' : `${f(b.stop)} (${pct(b.stop / b.q - 1)})`, b.stop != null && r.piv == null],
    ...(l.nv ? [] : [['<i class="sw b"></i>가장 두꺼운 매물대', `${f(l.poc)} 부근`], ['<i class="sw"></i>종가 위 매물', `${yrs}년 거래량의 ${Math.round(l.above * 100)}%`]]), ['주봉 하락 추세선', tl ? f(tl.now) : '없음']]
    .map(([k, v, w]) => `<dt>${k}</dt><dd${w ? ' class="bad"' : ''}>${v}</dd>`).join('');
  mktRender(d, r); $('pPlan').hidden = !!r.ix || ckHas(r);  // 점검 화면에 있으면 두 번 보이지 않는다
  $('lvPlan').innerHTML = b.plans.map(p => `<tr><td>${PLAN[p.k][0](b)}<small>${PLAN[p.k][1](b)}</small></td><td>${f(p.e)}</td><td>${f(p.s)}</td><td>${p.t == null ? '없음' : f(p.t)}</td><td>${ratio(p.risk)}</td><td><b>${p.rr == null ? '—' : p.rr.toFixed(1)}</b></td></tr>`).join('') || '<tr><td colspan="6">지지와 저항 밴드가 없어 계산하지 못했습니다</td></tr>';
  const dv = l.div[l.div.length - 1], li = [['RSI', dv ? `${divT(dv)}, ${dt(D[dv.b[0]], l.tf)} ${dv.bull ? '저점' : '고점'} (${dt(D[dv.conf], l.tf)} 확정). RSI ${dv.a[2].toFixed(1)} → ${dv.b[2].toFixed(1)}. 참고용` : '최근 다이버전스 없음']];
  if (tl) li.push(['추세선', `${b.lineD.map(q => dt(q, 'W')).join(' 고점과 ')} 고점을 이은 선. ${lineT(d.lvr.line)}`]);
  if (l.nv) li.push(['매물대', '환율은 한곳에 모인 거래량이 없어 매물대와 거래량을 표시하지 않음'], ['값', '1달러당 원. 은행 고시 환율이나 서울 15:30 종가와 조금 다를 수 있음. 2년보다 오래된 고가와 저가는 덜 정확함']);
  else if (r.ix) li.push(['매물대', '그날 시장 전체 거래량을 가격대에 나눈 추정치. 종목의 매물대보다 의미가 약함']);
  $('lvMemo').innerHTML = li.map(([k, t]) => `<li><span>${k}</span><span>${t}</span></li>`).join('');
  $('lvDefs').innerHTML = `<dt>지지, 저항 밴드</dt><dd>최근 ${yrs}년의 고점과 저점이 ${P.minTouch}번 이상 모인 가격대. 초록 원은 저점(지지로 버틴 자리), 빨간 원은 고점(저항에 막힌 자리). 종가 바로 위와 아래 밴드만 색을 칠하고, 더 많이 한 역할의 색을 씁니다. '이탈'은 지지였던 밴드 아래로 내려왔다는 뜻, '지지 확인 전'은 그 밴드에서 버틴 저점이 아직 없다는 뜻</dd>
    ${l.nv ? '' : `<dt>매물대</dt><dd>오른쪽 파란 막대. 진한 막대는 종가 위(올라갈 때 팔려는 물량), 옅은 막대는 종가 아래. 하루 거래량을 고가와 저가 사이에 나눠 추정한 가격별 거래량. 끄면 그만큼 봉이 넓어지고, 이 기기에 기억</dd>`}
    ${r.piv != null ? `<dt>피벗과 손절</dt><dd>실선은 피벗, 그 위 초록 면은 매수 구간(+${Math.round(S.params.judge.buyZone * 100)}%까지), 빨간 점선은 셋업의 손절. 세로선과 %는 수축 깊이, 동그라미는 피벗을 넘은 날</dd>` : ''}
    <dt>이탈 가격</dt><dd>${r.piv != null ? '차트에는 셋업의 손절을 대신 그림' : '빨간 점선'}. 지지 밴드 아래끝에서 하루 평균 변동폭(ATR)의 ${P.stopAtr}배를 더 내려간 가격</dd>
${r.ix ? '' : `<dt>손익비</dt><dd>목표까지의 폭 ÷ 손절까지의 폭. 2면 잃을 돈의 2배를 노리는 자리. 목표는 그 위의 다음 저항 밴드이고, 없으면 계산하지 않음</dd>`}
    ${l.nv ? '' : `<dt>거래량</dt><dd>점선은 평균(일봉 50일, 주봉 10주, 월봉 10개월). 진한 막대는 직전 평균의 ${S.volMult}배 이상</dd>`}
    <dt>이평선</dt><dd>고른 봉 수만큼의 종가 평균. ${S.params.levels.sell.months}개월선만 최근 값에 무게를 더 둔 지수이평이고, 점검 탭의 매도 기준과 같은 선. 켠 선은 종목과 봉 종류별로 ${EDIT ? '저장되고, 공개 사이트에는 다음 빌드 때 반영' : '이 기기에 기억'}. \'기본\'은 ${maPub(r.id, TF) === MADEF[TF] ? '처음 상태' : '노트북에서 고른 상태'}로 되돌리기</dd>
    <dt>구름</dt><dd>일목균형표의 선행스팬 두 선 사이(${P.cloud.join(', ')}). 청록은 양운, 주황은 음운. 세로 점선 오른쪽은 앞으로 ${P.cloud[1] - 1}봉의 구름. 켜고 끈 것은 이평선처럼 종목별로 기억</dd>
    <dt>그리기</dt><dd>직접 그린 것은 모두 분홍. 피보나치와 등락률은 두 점을 끌어 그리고, 끝점은 가까운 봉의 고가나 저가에 붙음. 피보나치는 되돌림 비율의 가격. 그린 것을 누르면 옮기거나 지우기. ${EDIT ? '이 PC에만 저장되고 공개 사이트에는 안 올라감' : '이 기기의 브라우저에만 저장. 다른 기기에는 안 보이고, 브라우저 기록을 지우면 함께 사라짐'}. 액면분할로 과거 주가가 바뀌면 그 비율만큼 함께 이동</dd>
    <dt>추세선</dt><dd>하락선은 고른 봉에서 최근 낮아지는 고점 둘을 이은 선. 끝난 봉의 종가가 넘으면 돌파. 상승선은 높아지는 저점 둘을 이은 선이고, 종가가 아래로 내려가면 이탈. 둘을 함께 켜면 두 선 사이의 폭이 처음과 지금 얼마인지 표시. 좁아져도 삼각수렴 기준을 통과했는지는 '패턴'에서 따로 확인</dd>
    <dt>채널</dt><dd>고른 기간의 추세와 나란한 두 선. 그 기간의 고가와 저가가 모두 안에 듭니다. 자동은 선에 잘 맞고 위아래에 두 번 이상 닿은 것 중 가장 짧은 기간을 고르고, 없으면 하락 추세선을 그립니다(일봉은 주봉의 하락 추세선). 점선 밑줄이 있는 기간은 잘 맞지 않아 참고만 하세요. 아래선 근처라고 살 자리는 아닙니다. 주봉으로 재면 과거에는 8주 안에 약 80%가 아래선을 깼습니다. ${EDIT ? '고른 선은 종목과 봉별로 저장되고, 공개 사이트에는 다음 빌드 때 반영됩니다' : '여기서 바꾼 선은 저장되지 않습니다'}</dd>
    <dt>패턴</dt><dd>삼각수렴은 고점을 이은 선과 저점을 이은 선이 좁아지는 모양, 불플래그는 크게 오른 뒤(점선) 얕게 쉬는 모양. 우연히도 자주 생기고 벗어난 뒤 수익률도 시장과 비슷했습니다. 매수 신호가 아니라 지금 구조를 보는 용도입니다</dd>
    <dt>윗꼬리</dt><dd>주봉과 월봉의 고가 위 역삼각형. 1년 저점의 ${S.params.levels.blow.up}배 이상에서 1년 신고가를 찍고, 봉 길이의 ${S.params.levels.blow.wick * 100}% 이상이 윗꼬리이며, 고가에서 ${S.params.levels.blow.back * 100}% 이상 밀려 마감한 봉. 고가를 다시 넘거나 1년이 지나면 흐리게 바뀝니다. 끝난 봉만 표시하고, 매도 신호가 아니라 분할매도를 점검할 자리입니다</dd>
    <dt>다이버전스</dt><dd>화살표. 최근의 가장 낮은 저점을 깼는데 RSI는 그때보다 높으면 상승(초록, 아래쪽), 가장 높은 고점을 넘었는데 RSI는 낮으면 하락(빨강, 위쪽). 사이의 얕은 저점과 고점은 건너뜀. 끝난 자리에서 같은 방향으로 바로 또 나오면 이중, 삼중. RSI 화살표 옆 숫자 = 두 자리의 RSI 차이, 0에 가까울수록 약한 신호. ${day ? `${P.swing}거래일` : `${P.frames[l.tf].swing}${l.tf === 'W' ? '주' : '달'}`} 뒤에 확정</dd>
    <dt>시장</dt><dd>지수 종가가 50일, 200일 이동평균선에서 떨어진 정도. 하락 비율은 과거 약 25~30년에 지수가 같은 자리에 있던 날들로 잰 값입니다. 수익률은 자리에 따라 뚜렷한 차이가 없었으므로, 살지 말지보다 수량과 손절 폭을 정할 때 참고하세요. 코스닥은 자리별 차이가 없어 비율을 적지 않습니다</dd>
    <dt>봉 종류</dt><dd>지지와 저항, 매물대, RSI는 고른 봉으로 다시 계산합니다. 이탈 가격과 매수 방식 표는 늘 일봉 기준이고, 끝나지 않은 이번 주와 이번 달 봉은 진행 중으로 표시합니다. 차트는 모두 로그 눈금입니다</dd>
    <dt>기준</dt><dd>모두 임시값입니다. 과거 2년으로 재면 이 신호만으로는 시장보다 나은 수익이 거의 없었습니다. 손절과 손익비를 미리 정하는 용도로 봐 주세요</dd>`;
  $('own').hidden = !EDIT || !!r.ix;
  const inp = $('ownIn');
  const show = () => {
    const v = OWN[r.id], c = (t, p) => `${t} <span class="${p >= v ? 'up' : 'dn'}">${pct(p / v - 1)}</span>`;
    $('ownT').innerHTML = !v ? '이 PC에만 저장되고 공개 사이트에는 올라가지 않습니다' : [c('지금', b.q), stopOf(r, b) != null ? c('이탈 가격에 팔면', stopOf(r, b)) : '', b.r != null ? c(b.zones[b.r].role === 'sup' ? '위 밴드(이탈한 지지)에서 팔면' : '가까운 저항에서 팔면', b.zones[b.r].lo) : ''].filter(Boolean).join(', ');
  };
  ownBind(inp, d, r, () => { show(); lvChart(d, r); });
  // 크게 보기의 칸 배치: 보이는 묶음만 넣는다. 차트가 이 폭에 맞춰 그려지므로 먼저 정한다
  const on = i => !$(i).hidden && $(i).parentNode === $('lvv'), mk3 = !$('lvMkt').hidden, m = mk3 ? 'm' : null;
  $('lvv').style.setProperty('--areas', ['c c c', ...(on('pPlan') ? [`k p ${m || 'p'}`, `k r ${m || 'r'}`] : [m ? 'k m r' : 'k r r']), 'i i i',
    on('qcard') && 'q q q', 'h h h'].filter(Boolean).map(a => `"${a}"`).join(' '));
  show();
  lvChart(d, r);
}

function setupMemo(d) {
  // 셋업 요약 3줄: 수축, 거래량, 주의 (2026-10-11). 87%처럼 비율만 쓰면 많은지 적은지 바로 안 읽혀서 말로 푼다
  const v = d.vcp || {}, dep = v.depths || [], li = [];
  if (v.valid) {
    const shr = dep.length > 1 && dep.every((x, i) => !i || x < dep[i - 1]);
    li.push(['수축', `<b>VCP ${dep.length}회</b>, 깊이 ${dep.map(x => '−' + Math.round(x * 100) + '%').join(' → ')}${shr ? ' <span class="mut">(얕아지는 중)</span>' : ''}`]);
  } else if (v.reason) li.push(['수축', `VCP 아님: ${esc(REASON[v.reason] || v.reason)}`]);
  if (v.vdu != null) {
    const p = Math.round((v.vdu - 1) * 100);
    li.push(['거래량', `최근 5일 평균이 50일 평균${p ? `보다 <b>${Math.abs(p)}% ${p < 0 ? '적음' : '많음'}</b>` : '과 <b>같음</b>'} <span class="mut">(${Math.round(v.vdu * 100)}%)</span>`]);
  }
  (d.flagsKo || []).forEach(f => li.push(['주의', esc(f), true]));
  $('dmemo').innerHTML = li.map(([k, t, w]) => `<li${w ? ' class="w"' : ''}><span>${k}</span><span>${t}</span></li>`).join('');
}

// 일봉 기간 버튼. 고른 기간은 종목을 바꿔도 유지
let chView = null;  // 고르기 전에는 차트 칸이 좁으면 6개월, 넓으면 1년
const vLabel = v => { const m = Math.round(v / 21); return m < 12 ? `${m}개월` : `${Math.round(m / 12)}년`; };

// 휠 확대와 끌어서 이동. ZV: 고른 구간(봉 수 n, 끝 e), ZC0: 지금 그린 구간
let ZV = null, ZC0 = null, zRaf = 0, zOut = 0, XC = null;  // XC: 차트 위 마우스 자리
const ZMIN = 20, ZEDGE = 5;  // 끝까지 밀어도 남는 봉 수
function zSet(n, e, y) {
  const c = ZC0; n = Math.max(Math.min(ZMIN, c.N), Math.min(c.N, n)); e = Math.max(Math.min(ZEDGE, c.N), Math.min(c.N + n - Math.min(ZEDGE, c.N), e)); ZV = {k: c.k, n, e, y: y !== undefined ? y : ZV?.k === c.k ? ZV.y : null};
  if (!zRaf) zRaf = requestAnimationFrame(() => { zRaf = 0; redraw(() => lvDraw?.()); });
}
const zNow = () => ZV?.k === ZC0.k ? ZV : {n: ZC0.n, e: ZC0.e};
const zReset = () => { ZV = null; redraw(() => lvDraw?.()); };
function zBy(f, X) {  // X 자리의 날짜를 그대로 두고 f배
  const c = ZC0, z = zNow(), q = Math.max(0, Math.min(1, X / (c.PW - 4))), n = Math.max(Math.min(ZMIN, c.N), Math.min(c.N, z.n * f)), at = z.e - z.n + q * z.n;
  zSet(n, at + (1 - q) * n);
}
const zAxis = X => X > ZC0.PW;  // 매물대부터 오른쪽: 휠과 끌기가 봉의 위아래 크기를 바꾼다. 매물대를 끄면 가격 눈금만
function zY(f, lo = ZC0.lo, hi = ZC0.hi) {  // 가운데 가격을 두고 보이는 폭을 f배. 작아지면 봉이 길어진다
  const z = zNow(), m = Math.log(lo * hi) / 2, h = Math.max(.005, Math.min(4, Math.log(hi / lo) / 2 * f)); zSet(z.n, z.e, [Math.exp(m - h), Math.exp(m + h)]);
}
function zInit() {
  const el = $('lvCh'), X = e => e.clientX - el.getBoundingClientRect().left, P = new Map(); let g = null, pin = null;
  addEventListener('wheel', e => { if (!el.contains(e.target)) zOut = e.timeStamp; }, {capture: true, passive: true});
  el.addEventListener('wheel', e => {
    if (!ZC0 || e.target.closest('#dwEd')) return; const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u, dy = e.shiftKey ? 0 : e.deltaY * u;
    if (e.timeStamp - zOut < 350) { zOut = e.timeStamp; return; }  // 화면을 넘기던 휠이 차트 위로 온 것
    if (zAxis(X(e))) { e.preventDefault(); zY(Math.exp(Math.max(-240, Math.min(240, dy)) * .0016)); return; }
    if (Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); const z = zNow(); zSet(z.n, z.e + dx / ZC0.PW * z.n); return; }
    e.preventDefault(); if (!DDRAG) zBy(Math.exp(Math.max(-240, Math.min(240, dy)) * (e.ctrlKey && Math.abs(dy) < 40 ? .01 : .0016)), X(e));
  }, {passive: false});
  const two = () => { const [a, b] = [...P.values()]; return [Math.max(20, Math.abs(a - b)), (a + b) / 2]; };
  el.addEventListener('pointerdown', e => {
    if (!ZC0 || DT || DDRAG || e.button || e.target.closest('#dwEd,[data-dw]')) return; P.set(e.pointerId, X(e));
    const z = zNow(); if (e.pointerType !== 'touch' && zAxis(X(e))) { g = {ax: true, mv: true, y: e.clientY, lo: ZC0.lo, hi: ZC0.hi}; el.setPointerCapture(e.pointerId); e.preventDefault(); } else if (P.size === 2) { const [w, m] = two(), c = ZC0; pin = {w, n: z.n, at: z.e - z.n + m / c.PW * z.n}; g = null; } else if (P.size === 1) { const Y = e.clientY - el.getBoundingClientRect().top - ZC0.TOP; g = {x: X(e), y: e.clientY, n: z.n, e: z.e, t: e.pointerType, free: e.pointerType !== 'touch' && Y > 0 && Y < ZC0.PH, on: ZV?.k === ZC0.k && ZV.y ? 0 : 14, lo: ZC0.lo, hi: ZC0.hi}; }
  });
  el.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, X(e));
    if (pin && P.size === 2) { const [w, m] = two(), n = Math.max(Math.min(ZMIN, ZC0.N), Math.min(ZC0.N, pin.n * pin.w / w)); zSet(n, pin.at + (1 - m / ZC0.PW) * n); return; }
    if (g?.ax) { if (e.clientY !== g.y) zY(Math.exp((e.clientY - g.y) / 160), g.lo, g.hi); return; }
    if (!g) return; const d = X(e) - g.x, v = e.clientY - g.y; if (!g.mv) { if (Math.abs(d) < 5 && (!g.free || Math.abs(v) < 5)) return; g.mv = true; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; }
    // 위아래로 조금 흔들린 것은 무시한다. 넘어서면 가격 눈금이 손을 따라가고, 그 뒤로는 자동으로 맞추지 않는다
    if (g.free && !g.vy && Math.abs(v) > g.on) g.vy = [Math.sign(v) * g.on];
    const f = g.vy ? (g.hi / g.lo) ** ((v - g.vy[0]) / ZC0.PH) : 1; zSet(g.n, g.e - d / ZC0.PW * g.n, g.vy && [g.lo * f, g.hi * f]);
  });
  const up = e => { if (!P.delete(e.pointerId)) return; if (g && !g.mv && g.t === 'touch' && e.type === 'pointerup') setTimeout(() => el.onpointermove?.(e)); el.style.cursor = ''; g = null; if (P.size < 2) pin = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('dblclick', e => {
    if (!ZV || DT || e.target.closest('[data-dw],#dwEd,a')) return;
    if (zAxis(X(e))) zSet(ZV.n, ZV.e, null); else zReset();  // 눈금은 위아래만 자동으로
  });
  document.addEventListener('click', e => { if (e.target.closest?.('[data-zr]')) zReset(); });
}
