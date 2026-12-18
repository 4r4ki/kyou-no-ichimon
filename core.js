'use strict';
// アプリのバージョン。上げるときは CHANGELOG.md と index.html の ?v= も合わせて変える
const APP_VERSION = '3.0.0';
// 画面に関係しないしくみ：日付、出題スケジュール、答え合わせ。
// index.html と tools/check.mjs の両方から読みこむ（problems.js・generated.js の後に読むこと）。

// ---------------------------------------------------------------------------
// 日付（端末の現地時刻で日付を区切る）
// ---------------------------------------------------------------------------
const LAUNCH = [2026, 10, 14]; // 第1問の日
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNum = d => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(LAUNCH[0], LAUNCH[1] - 1, LAUNCH[2])) / 86400000);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };

// ---------------------------------------------------------------------------
// 日曜日の特別問題：その日の日付（MMDD）の4つの数字で10を作る
// ---------------------------------------------------------------------------
function solve10(nums) {
  // nums: [{v, e}] 値と式。全組み合わせを試し、10になる式を1つ返す
  if (nums.length === 1) return Math.abs(nums[0].v - 10) < 1e-9 ? nums[0].e : null;
  for (let i = 0; i < nums.length; i++) for (let j = 0; j < nums.length; j++) {
    if (i === j) continue;
    const a = nums[i], b = nums[j];
    const rest = nums.filter((_, k) => k !== i && k !== j);
    const cand = [{ v: a.v + b.v, e: `(${a.e}+${b.e})` }, { v: a.v - b.v, e: `(${a.e}−${b.e})` }, { v: a.v * b.v, e: `(${a.e}×${b.e})` }];
    if (Math.abs(b.v) > 1e-12) cand.push({ v: a.v / b.v, e: `(${a.e}÷${b.e})` });
    for (const c of cand) { const r = solve10([...rest, c]); if (r) return r; }
  }
  return null;
}

function make10Problem(d) {
  const ds = `${pad(d.getMonth() + 1)}${pad(d.getDate())}`.split('').map(Number);
  const sol = solve10(ds.map(v => ({ v, e: String(v) })));
  if (!sol) return null;
  const clean = sol.replace(/^\((.*)\)$/, '$1');
  return {
    id: 'make10-' + ds.join(''), genre: 'season', level: 3, title: 'きょうの日付で10を作れ',
    q: `<p>きょうは ${d.getMonth() + 1}月${d.getDate()}日。日付を4けたで書くと</p><p class="big">${ds.join('　')}</p><p>この4つの数字を <b>1回ずつ全部</b> 使い、＋ − × ÷ と（ ）で <b>10</b> を作ってください。</p>`,
    type: 'expr', digits: ds, target: 10, help: '例：(1+4)×(1+1)　数字はつなげて2けたにはできません',
    hints: [ds.includes(0) ? '0 は「足しても引いても変わらない」「かけると0になる」数。うまく使おう。' : '先に2つの数で小さな数を作り、残りと組み合わせてみよう。', `最初の一手：${firstStep(sol)}`],
    explain: `<p>答えの一例：<b>${clean} = 10</b></p><p>ほかの式で作れていても、もちろん正解です。</p>`,
  };
}
function firstStep(sol) {
  const m = sol.match(/\(?(\d)([+−×÷])(\d)\)?/);
  return m ? `${m[1]} と ${m[3]} を ${m[2]} で組み合わせる式がある` : '大きい数どうしを先に組み合わせてみよう';
}

// ---------------------------------------------------------------------------
// 出題スケジュール
//   毎日「ふつう」と「難問」の2問。どちらも、手作りの問題と自動生成の問題を1日おきに出す。
//   特別な日・季節の問題・日曜日の日付パズルは「ふつう」のほうに出る。
// ---------------------------------------------------------------------------
function seededOrder(list, seed) {
  const a = list.slice(); let x = seed >>> 0;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const ALL_PROBLEMS = [...PROBLEMS, ...GENERATED];
const BY_ID = new Map(ALL_PROBLEMS.map(p => [p.id, p]));
const isGeneral = p => !p.date && !p.month;

// ---- 2026年12月18日までのスケジュール（そのころの問題だけで決める。過去の日の問題が変わらないように） ----
const V2_HAND = 255, V2_GEN = 1044; // そのときの手作り・自動生成の問題数（どちらも新しい問題は後ろに足す）
const POOLS = {
  normalHand: PROBLEMS.slice(0, V2_HAND).filter(p => isGeneral(p) && p.level <= 3),
  normalGen: GENERATED.slice(0, V2_GEN).filter(p => p.level <= 3),
  hardHand: PROBLEMS.slice(0, V2_HAND).filter(p => isGeneral(p) && p.level >= 4),
  hardGen: GENERATED.slice(0, V2_GEN).filter(p => p.level >= 4),
};
const orderCache = new Map();
function fromPool(name, idx, seed) {
  const pool = POOLS[name], n = pool.length, cycle = Math.floor(idx / n);
  const key = name + cycle;
  if (!orderCache.has(key)) orderCache.set(key, seededOrder(pool, seed + cycle * 7919));
  return orderCache.get(key)[((idx % n) + n) % n];
}
function normalV2(d) {
  if (d.getDay() === 0) { const p = make10Problem(d); if (p) return p; }
  const n = dayNum(d);
  return n % 2 === 0 ? fromPool('normalHand', Math.floor(n / 2), 20261016) : fromPool('normalGen', Math.floor(n / 2), 1016);
}
function hardV2(d) {
  const n = dayNum(d);
  return n % 2 !== 0 ? fromPool('hardHand', Math.floor(n / 2), 5552026) : fromPool('hardGen', Math.floor(n / 2), 2026);
}

// ---- 2026年12月19日からのスケジュール：似た問題が続かないようにする ----
//   ・同じ「種類」（家族）の問題は、ふつう・難問を合わせて SPREAD 日のあいだ出さない
//   ・出せる種類の中から、残りの多い種類ほど選ばれやすい確率で選ぶ（決まった周期にならず、いろいろな種類が出る）
//   ・それまでに出た問題は後回しにして、まだ出ていない問題から出す
//   ・日曜日の日付パズル（10を作れ）は2週に1回（毎週だと同じ問題に感じるので）
const V3_START = [2026, 12, 19];
const SPREAD = 12;
const FAMILY = { make10: 'make', make24: 'make', ops: 'make', pow10: 'pow', pow100: 'pow', divsum: 'div', divcnt: 'div', clock: 'clock', clockev: 'clock', week: 'week', weekx: 'week', squares: 'grid', rects: 'grid', pages: 'digits', digitcnt: 'digits', holesadd: 'holes', holesmul: 'holes', crypt: 'holes', sudoku4: 'sudoku', sudoku6: 'sudoku' };
// 手作りの問題：シリーズものは1つの家族。ほかは1問ずつ別の家族
const familyOf = p => p.kind ? (FAMILY[p.kind] || p.kind) : p.series || (/^wado-/.test(p.id) ? 'wado' : /^make10-/.test(p.id) ? 'make' : 'h:' + p.id);
const V3_POOLS = {
  normalHand: PROBLEMS.filter(p => isGeneral(p) && p.level <= 3),
  normalGen: GENERATED.filter(p => p.level <= 3),
  hardHand: PROBLEMS.filter(p => isGeneral(p) && p.level >= 4),
  hardGen: GENERATED.filter(p => p.level >= 4),
};
const v3Start = () => new Date(V3_START[0], V3_START[1] - 1, V3_START[2]);
const v3Days = []; // v3Days[i] = { normal, hard } （V3_START から i 日目）
let v3State = null;
function specialFor(d) {
  const mmdd = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const special = PROBLEMS.find(p => p.date === mmdd);
  if (special) return special;
  const pool = PROBLEMS.filter(p => p.month === d.getMonth() + 1);
  const slot = [15, 5, 25].indexOf(d.getDate()); // 季節の問題が1つなら15日、2つなら5日にも、3つなら25日にも
  if (slot >= 0 && slot < pool.length) return pool[slot];
  return null;
}
function v3Init() {
  const used = {}, order = {};
  for (const [name, pool] of Object.entries(V3_POOLS)) { used[name] = new Set(); order[name] = seededOrder(pool, 31337 + name.length * 101); }
  // それまでに出た問題は、使ったことにしておく
  const shown = new Set();
  for (let d = new Date(LAUNCH[0], LAUNCH[1] - 1, LAUNCH[2]); d < v3Start(); d = addDays(d, 1)) { shown.add(normalFor(d).id); shown.add(hardFor(d).id); }
  for (const name in V3_POOLS) for (const p of V3_POOLS[name]) if (shown.has(p.id)) used[name].add(p.id);
  const recent = []; // 最近出た家族（新しいものが後ろ）
  for (let d = addDays(v3Start(), -SPREAD); d < v3Start(); d = addDays(d, 1)) recent.push([familyOf(normalFor(d)), familyOf(hardFor(d))]);
  let x = 20261219;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  v3State = { rnd, used, order, recent, cycle: { normalHand: 0, normalGen: 0, hardHand: 0, hardGen: 0 } };
}
// 日曜日の日付パズル（2週に1回。その日の数字で10が作れる日だけ）
const sundayMake10 = d => d.getDay() === 0 && Math.floor(dayNum(d) / 7) % 2 === 1 ? make10Problem(d) : null;
// シリーズものの手作り問題は、あける日数を短めにする（数が多いので、長くあけると後に固まってしまう）
const familyWindow = f => (f === 'wado' ? 8 : SPREAD);
function v3Pick(name, ago, otherGenre) {
  // ago: 家族 → 何日前に出たか（0 は同じ日、またはこの先の日曜日に出る予定）
  const st = v3State, pool = V3_POOLS[name];
  if (st.used[name].size >= pool.length) { st.used[name].clear(); st.cycle[name]++; st.order[name] = seededOrder(pool, 31337 + name.length * 101 + st.cycle[name] * 7919); }
  const left = st.order[name].filter(p => !st.used[name].has(p.id));
  const count = new Map(); for (const p of left) { const f = familyOf(p); count.set(f, (count.get(f) || 0) + 1); }
  // 家族の条件を少しずつゆるめながらさがす。出せる家族の中から、残りの数が多い家族ほど選ばれやすく（残りの数の1.3乗に比例）1つ選ぶ。シリーズものが後に固まらないように、少し強めにしてある
  for (let w = SPREAD; w >= 0; w -= 3) {
    const first = new Map(); // 家族 → その家族でいちばん先の問題
    for (const p of left) { const f = familyOf(p); if (!(ago.has(f) && ago.get(f) <= Math.min(w, familyWindow(f))) && !first.has(f)) first.set(f, p); }
    if (!first.size) continue;
    const cand = [...first].map(([f, p]) => [p, count.get(f) ** 1.3 * (p.genre !== otherGenre ? 1.5 : 1)]);
    let r = st.rnd() * cand.reduce((t, c) => t + c[1], 0), best = cand[cand.length - 1][0];
    for (const [p, wt] of cand) { if ((r -= wt) < 0) { best = p; break; } }
    st.used[name].add(best.id); return best;
  }
  const p = left[0]; st.used[name].add(p.id); return p;
}
function v3For(d) {
  const i = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(V3_START[0], V3_START[1] - 1, V3_START[2])) / 86400000);
  if (!v3State) v3Init();
  while (v3Days.length <= i) {
    const day = addDays(v3Start(), v3Days.length), n = dayNum(day), st = v3State;
    const ago = new Map();
    st.recent.forEach((fs, k) => fs.forEach(f => ago.set(f, st.recent.length - k)));
    for (let k = 1; k <= 6; k++) if (sundayMake10(addDays(day, k))) ago.set('make', 0);
    const normal = specialFor(day) || sundayMake10(day) || v3Pick(n % 2 === 0 ? 'normalHand' : 'normalGen', ago, null);
    ago.set(familyOf(normal), 0);
    const hard = v3Pick(n % 2 !== 0 ? 'hardHand' : 'hardGen', ago, normal.genre);
    v3Days.push({ normal, hard });
    st.recent.push([familyOf(normal), familyOf(hard)]);
    if (st.recent.length > SPREAD) st.recent.shift();
  }
  return v3Days[i];
}

function normalFor(d) {
  if (d >= v3Start()) return v3For(d).normal;
  return specialFor(d) || normalV2(d);
}
function hardFor(d) {
  if (d >= v3Start()) return v3For(d).hard;
  return hardV2(d);
}

// 最初の版（56問・1日1問）のスケジュール。問題を記録していない古い記録のためだけに使う
function legacyFor(d) {
  const list = PROBLEMS.slice(0, 56);
  const GENERAL = list.filter(isGeneral);
  const mmdd = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const special = list.find(p => p.date === mmdd);
  if (special) return special;
  const pool = list.filter(p => p.month === d.getMonth() + 1);
  const slot = [15, 5, 25].indexOf(d.getDate());
  if (slot >= 0 && slot < pool.length) return pool[slot];
  if (d.getDay() === 0) { const p = make10Problem(d); if (p) return p; }
  const n = dayNum(d), cycle = Math.floor(n / GENERAL.length);
  const order = seededOrder(GENERAL, 20261014 + cycle * 7919);
  return order[((n % GENERAL.length) + GENERAL.length) % GENERAL.length];
}

// 記録に残っている問題IDから問題をとり出す
function problemById(id, d) {
  if (id.startsWith('make10-')) return make10Problem(d);
  return BY_ID.get(id) || null;
}

// ---------------------------------------------------------------------------
// 答え合わせ
// ---------------------------------------------------------------------------
function norm(s) {
  // 最後の単位は外す。ただし「回」「手」のように単位の字だけの答えは残す
  return String(s).normalize('NFKC').trim().toLowerCase().replace(/[\s,、]/g, '').replace(/^(.+?)(円|個|回転|回|日目|日|度|歳|通り|本|年|マス|分|秒|か月|月|ページ|種類|ピース|組|匹|人|番|面|色|試合|時間|か所|枚|段|手|倍|歩|km|m2|g|m|%)$/, '$1');
}
function toNum(s) {
  const t = norm(s);
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  const f = t.match(/^(-?\d+)\/(\d+)$/);
  if (f && Number(f[2]) !== 0) return Number(f[1]) / Number(f[2]);
  return null;
}
function hira(s) { return s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)); }
function matches(input, ans) {
  const a = toNum(input), b = toNum(ans);
  if (a !== null && b !== null) return Math.abs(a - b) < 1e-9;
  return hira(norm(input)) === hira(norm(ans));
}

// 安全な式の評価（数字1けた・+−×÷・かっこのみ）
function evalExpr(src, noParen) {
  const s = String(src).normalize('NFKC').replace(/\s+/g, '').replace(/[x*]/gi, '×').replace(/[\/]/g, '÷').replace(/[-ー－−]/g, '−').replace(/=.*$/, '');
  let i = 0; const digits = [];
  const peek = () => s[i];
  function expr() { let v = term(); while (peek() === '+' || peek() === '−') { const op = s[i++]; const r = term(); v = op === '+' ? v + r : v - r; } return v; }
  function term() { let v = factor(); while (peek() === '×' || peek() === '÷') { const op = s[i++]; const r = factor(); if (op === '÷' && r === 0) throw new Error('0で割っています'); v = op === '×' ? v * r : v / r; } return v; }
  function factor() {
    if (peek() === '(') { if (noParen) throw new Error('この問題ではかっこは使えません'); i++; const v = expr(); if (peek() !== ')') throw new Error('かっこが閉じていません'); i++; return v; }
    if (/[0-9]/.test(peek() || '')) { const d = s[i++]; if (/[0-9]/.test(peek() || '')) throw new Error('数字はつなげずに1つずつ使います'); digits.push(Number(d)); return Number(d); }
    throw new Error('式が読めません');
  }
  const v = expr();
  if (i !== s.length) throw new Error('式が読めません');
  return { v, digits };
}

// 答えを調べる。{ ok, invalid(回数に数えない書きまちがい), msg }
function checkAnswer(p, value) {
  if (p.type === 'choice') return { ok: Number(value) === p.answer };
  if (p.type === 'expr') {
    let r;
    try { r = evalExpr(value, p.noParen); } catch (e) { return { ok: false, invalid: true, msg: e.message }; }
    const target = p.target == null ? 10 : p.target;
    if (p.ordered) {
      if (r.digits.join(',') !== p.digits.join(',')) return { ok: false, invalid: true, msg: `${p.digits.join('・')} をこの順番のまま全部使ってね` };
    } else if (r.digits.slice().sort().join('') !== p.digits.slice().sort().join('')) {
      return { ok: false, invalid: true, msg: `${p.digits.join('・')} を1回ずつ全部使ってね` };
    }
    if (Math.abs(r.v - target) < 1e-9) return { ok: true };
    return { ok: false, invalid: true, msg: `その式は ${Math.round(r.v * 1000) / 1000} になります` };
  }
  let hit;
  if (p.set) {
    const letters = x => [...norm(x).replace(/[^a-z]/g, '')].sort().join('');
    hit = p.answer.find(a => letters(a) === letters(value));
  } else if (p.exact) {
    hit = p.answer.find(a => norm(a) === norm(value));
  } else {
    hit = p.answer.find(a => matches(value, a));
  }
  return { ok: !!hit, msg: hit && p.accept && p.accept[hit] };
}

function answerText(p) {
  if (p.type === 'choice') return p.choices[p.answer];
  if (p.type === 'expr') return '';
  return p.answer[0] + (p.unit || '');
}
