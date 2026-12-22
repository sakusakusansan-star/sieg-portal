// 実行: node gas/shift-api.test.js  （Node単体で動く。GASへ貼る前の確認用）
// 実シート「Siegシフト表」と同じ構造のモックで shift-api.gs を検証する
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const LABELS = ['取引先', 'キャリア／店舗', '開催場所', 'ホテル'];

function makeShiftSheet(name, a1, b1, days) {
  const cols = 2 + days;
  const g = [];
  const row = () => new Array(cols).fill('');
  const r0 = row(); r0[0] = a1; r0[1] = b1; g.push(r0);
  const r1 = row(); r1[1] = '曜日'; g.push(r1);
  const r2 = row(); r2[1] = '日付';
  for (let d = 1; d <= days; d++) r2[d + 1] = d;
  g.push(r2);
  ['福岡', '清田', '福山', '古川'].forEach(n => {
    const a = row(); a[0] = n; g.push(a);
    LABELS.forEach(l => { const x = row(); x[1] = l; g.push(x); });
  });
  return { name, grid: g };
}

function Sheet(def) {
  const g = def.grid;
  const cell = (r, c) => (g[r - 1] && g[r - 1][c - 1] !== undefined) ? g[r - 1][c - 1] : '';
  const block = (r, c, nr, nc) => {
    const rows = [];
    for (let i = 0; i < (nr || 1); i++) {
      const line = [];
      for (let j = 0; j < (nc || 1); j++) line.push(cell(r + i, c + j));
      rows.push(line);
    }
    return rows;
  };
  return {
    getName: () => def.name,
    getLastRow: () => g.length,
    getLastColumn: () => (g[0] ? g[0].length : 0),
    appendRow: (vals) => g.push(vals.slice()),
    getMaxRows: () => g.length,
    insertRowsBefore: (at, n) => { g.splice(at - 1, 0, ...Array.from({ length: n }, () => new Array((g[0] || []).length).fill(''))); },
    insertRowsAfter: (after, n) => { g.splice(after, 0, ...Array.from({ length: n }, () => new Array((g[0] || []).length).fill(''))); },
    _grid: g,
    _writes: 0,
    _reads: 0,
    getRange(r, c, nr, nc) {
      const self = this;
      self._reads++;
      return {
        getValue: () => cell(r, c),
        getValues: () => block(r, c, nr, nc),
        getDisplayValues: () => block(r, c, nr, nc).map(l => l.map(v => String(v))),
        setValue: (v) => { self._writes++; g[r - 1][c - 1] = v; },
        copyTo: (dest, type) => { self._copies = (self._copies || 0) + 1; },
        setValues: (vals) => {
          self._writes++;
          for (let i = 0; i < vals.length; i++)
            for (let j = 0; j < vals[i].length; j++) g[r - 1 + i][c - 1 + j] = vals[i][j];
        }
      };
    }
  };
}

function setup(defs) {
  const sheets = defs.map(Sheet);
  const ss = {
    getSheets: () => sheets,
    getSheetByName: (n) => sheets.find(s => s.getName() === n) || null,
    getSpreadsheetTimeZone: () => 'Asia/Tokyo',
    insertSheet: (n) => { const s = Sheet({ name: n, grid: [] }); sheets.push(s); return s; }
  };
  const cache = {};
  global.SpreadsheetApp = { openById: () => ss, getActiveSpreadsheet: () => ss, flush: () => {}, CopyPasteType: { PASTE_FORMAT: 'format' } };
  global.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  global.CacheService = { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; } }) };
  global.ContentService = {
    MimeType: { JSON: 'json' },
    createTextOutput: (t) => ({ text: t, setMimeType() { return this; } })
  };
  global.Utilities = { formatDate: () => '2026/10/11 9:00:00' };
  global.Logger = { log() {} };
  const code = fs.readFileSync(process.env.SHIFT_API_GS || path.join(__dirname, 'shift-api.gs'), 'utf8');
  // 関数宣言をグローバルに出すため、間接 eval で読み込む
  (0, eval)(code);
  return { ss, sheets };
}

function post(body) {
  return JSON.parse(doPost({ postData: { contents: JSON.stringify(Object.assign({ token: TOKEN }, body)) } }).text);
}

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('✓ ' + name); }

// ─────────────────────────────────────────────

test('同じ月に「（保存）」の控えと本番があれば、本番に書き込む', () => {
  const { sheets } = setup([
    makeShiftSheet('2026-11（保存）', '2026', '11月', 30),
    makeShiftSheet('シフト表　11月', '2026', '11月', 30),
    { name: '送信ログ', grid: [['日時', '操作', '名前']] }
  ]);
  const res = post({ name: '清田', year: 2026, month: 11, entries: [{ start: 3, end: 3, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' }] });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.sheet, 'シフト表　11月');
  const months = listMonths().months;
  assert.strictEqual(months.length, 1, '同じ月が2回出ない');
  assert.strictEqual(months[0].sheet, 'シフト表　11月');
  // 控えには書かれていない
  assert.ok(sheets[0]._grid.every(r => r.indexOf('ダル') < 0));
});

test('来月のシフト表ができたら：今月（保存）も来月も選べて、来月に先に入力できる', () => {
  // シフト表のメニュー「翌月へ切り替え」のあとの形（11月は「（保存）」のタブ、12月が今のシフト表）
  const { sheets } = setup([
    makeShiftSheet('シフト表　12月', '2026', '12月', 31),
    makeShiftSheet('2026-11（保存）', '2026', '11月', 30),
    { name: '送信ログ', grid: [['日時', '操作', '名前']] }
  ]);
  assert.deepStrictEqual(listMonths().months.map(m => [m.month, m.sheet]), [[11, '2026-11（保存）'], [12, 'シフト表　12月']]);
  const dec = post({ name: '清田', year: 2026, month: 12, entries: [{ start: 5, end: 5, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' }] });
  assert.strictEqual(dec.ok, true);
  assert.strictEqual(dec.sheet, 'シフト表　12月');
  // 今月の残り（11月）も直せる。書き込み先は「（保存）」のタブ
  const nov = post({ name: '清田', year: 2026, month: 11, entries: [{ start: 28, end: 28, client: 'NOON', carrier: 'au', place: '近見', hotel: '' }] });
  assert.strictEqual(nov.ok, true);
  assert.strictEqual(nov.sheet, '2026-11（保存）');
  assert.ok(sheets[0]._grid.some(r => r.indexOf('ダル') >= 0) && sheets[0]._grid.every(r => r.indexOf('NOON') < 0));
  assert.ok(sheets[1]._grid.some(r => r.indexOf('NOON') >= 0));
});

test('来月のタブを手で足したとき（今月のタブも残っている）：両方選べる', () => {
  setup([
    makeShiftSheet('シフト表　11月', '2026', '11月', 30),
    makeShiftSheet('シフト表　12月', '2026', '12月', 31)
  ]);
  assert.deepStrictEqual(listMonths().months.map(m => m.month), [11, 12]);
  assert.strictEqual(findMonthSheet(SpreadsheetApp.openById(), 2026, 12).getName(), 'シフト表　12月');
  assert.strictEqual(findMonthSheet(SpreadsheetApp.openById(), 2026, 11).getName(), 'シフト表　11月');
});

test('控えしか無い月は控えを使う', () => {
  setup([makeShiftSheet('2026-07（保存）', '2026', '7月', 31)]);
  assert.strictEqual(findMonthSheet(SpreadsheetApp.openById(), 2026, 7).getName(), '2026-07（保存）');
});

test('シート名だけで判別するとき「1月」が「11月」に当たらない', () => {
  setup([
    makeShiftSheet('2027年11月', '', '', 30),
    makeShiftSheet('2027年1月', '', '', 31)
  ]);
  assert.strictEqual(findMonthSheet(SpreadsheetApp.openById(), 2027, 1).getName(), '2027年1月');
  assert.strictEqual(findMonthSheet(SpreadsheetApp.openById(), 2027, 11).getName(), '2027年11月');
});

test('B1 が数字の 9 でも月として読める', () => {
  setup([makeShiftSheet('シフト表', '2026', 9, 30)]);
  assert.deepStrictEqual(listMonths().months.map(m => m.month), [9]);
});

test('飛び飛びの日も正しいセルに書き、書き込み回数はかたまり単位', () => {
  const { sheets } = setup([makeShiftSheet('シフト表　10月', '2026', '10月', 31)]);
  const sh = sheets[0];
  const res = post({
    name: '福山', year: 2026, month: 10,
    entries: [
      { start: 5, end: 9, client: '南国殖産', carrier: 'docomo', place: '近見', hotel: '' },
      { start: 20, end: 20, client: 'ハイコム', carrier: 'SoftBank', place: '健軍', hotel: 'ホテルA' }
    ]
  });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.days, 6);
  // 2エントリ × 4行 = 8回（以前は 6日 × 4行 = 24回）
  assert.strictEqual(sh._writes, 8);

  const list = listShift('福山', 2026, 10);
  assert.deepStrictEqual(Object.keys(list.days).map(Number), [5, 6, 7, 8, 9, 20]);
  assert.deepStrictEqual(list.days[7], { client: '南国殖産', carrier: 'docomo', place: '近見', hotel: '' });
  assert.deepStrictEqual(list.days[20], { client: 'ハイコム', carrier: 'SoftBank', place: '健軍', hotel: 'ホテルA' });
  // 隣の日や他のスタッフには書いていない
  assert.strictEqual(list.days[4], undefined);
  assert.deepStrictEqual(listShift('古川', 2026, 10).days, {});
});

test('取り消しでその日のセルが空になる', () => {
  setup([makeShiftSheet('シフト表　10月', '2026', '10月', 31)]);
  post({ name: '古川', year: 2026, month: 10, entries: [{ start: 1, end: 3, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' }] });
  const res = post({ action: 'delete', name: '古川', year: 2026, month: 10, entries: [{ start: 2, end: 2 }] });
  assert.strictEqual(res.ok, true);
  assert.deepStrictEqual(Object.keys(listShift('古川', 2026, 10).days).map(Number), [1, 3]);
});

test('同じ送信IDが2回来ても、送信ログは1行だけ', () => {
  const { ss } = setup([
    makeShiftSheet('シフト表　10月', '2026', '10月', 31),
    { name: '送信ログ', grid: [['日時', '操作', '名前', '年', '月', '開始日', '終了日', '取引先', 'キャリア', '開催場所', 'ホテル']] }
  ]);
  const body = { requestId: 'abc-123', name: '清田', year: 2026, month: 10, entries: [{ start: 8, end: 8, client: 'サンコミ', carrier: 'au', place: '下通', hotel: '' }] };
  const first = post(body);
  const second = post(body);
  assert.strictEqual(first.ok, true);
  assert.deepStrictEqual(second, first);
  assert.strictEqual(ss.getSheetByName('送信ログ').getLastRow(), 2);
});

test('合言葉なしで読み書きできる（合言葉は使わない）', () => {
  setup([makeShiftSheet('シフト表　10月', '2026', '10月', 31)]);
  const res = JSON.parse(doPost({ postData: { contents: JSON.stringify({ name: '清田', year: 2026, month: 10, entries: [{ start: 1, client: 'ダル', carrier: 'docomo', place: '下通' }] }) } }).text);
  assert.strictEqual(res.ok, true, JSON.stringify(res));
  const got = JSON.parse(doGet({ parameter: { action: 'list', name: '清田', year: '2026', month: '10' } }).text);
  assert.strictEqual(got.ok, true, JSON.stringify(got));
  assert.strictEqual(got.days['1'].client, 'ダル');
});

// ── 名簿B：書き込める人は名簿の社員。名簿に足した社員は、送ったときに行を作る ──
const ROSTER = (rows) => ({ name: '名簿', grid: [['名前', '区分', 'フルネーム', 'キャリア', '稼働費', '経費精算', 'みんなの状況', '外した日', '直した日時']].concat(rows.map(r => [r[0], r[1], '', '', '', '', '', r[2] || '', ''])) });
function withMark(def) {   // 実シートと同じく、社員の下に「▼ 取引先担当者」とパートナーの行
  const g = def.grid, w = g[0].length, row = () => new Array(w).fill('');
  const m = row(); m[0] = '▼ 取引先担当者（フォーム入力）'; g.push(m);
  ['鈴木'].forEach(n => { const a = row(); a[0] = n; g.push(a); LABELS.forEach(l => { const x = row(); x[1] = l; g.push(x); }); });
  return def;
}
test('名簿に足した社員（佐藤）は、送ると ▼ の上に行を作ってから書く', () => {
  const { sheets } = setup([withMark(makeShiftSheet('シフト表 12月', '2026', '12月', 31)),
    ROSTER([['福岡', '社員'], ['清田', '社員'], ['福山', '社員'], ['古川', '社員'], ['佐藤', '社員'], ['鈴木', 'パートナー'], ['古川2', '社員', '2026-11-01']])]);
  const sh = sheets[0];
  const res = post({ name: '佐藤', year: 2026, month: 12, entries: [{ start: 3, end: 4, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' }] });
  assert.strictEqual(res.ok, true, JSON.stringify(res));
  const colA = sh._grid.slice(3).map(r => r[0]).filter(Boolean);
  assert.deepStrictEqual(colA, ['福岡', '清田', '福山', '古川', '佐藤', '▼ 取引先担当者（フォーム入力）', '鈴木']);
  assert.strictEqual(sh._copies, 1, '書式はほかの人の行から');
  assert.deepStrictEqual(Object.keys(listShift('佐藤', 2026, 12).days).map(Number), [3, 4]);
  assert.deepStrictEqual(Object.keys(listShift('鈴木', 2026, 12).days), [], 'パートナーの行はずれない');
  // 2回目は行を作らない
  post({ name: '佐藤', year: 2026, month: 12, entries: [{ start: 6, end: 6, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' }] });
  assert.strictEqual(sh._grid.slice(3).map(r => r[0]).filter(Boolean).length, 7);
});
test('名簿があるとき：パートナー・外した人・名簿に無い人は書けない', () => {
  setup([withMark(makeShiftSheet('シフト表 12月', '2026', '12月', 31)), ROSTER([['福山', '社員'], ['鈴木', 'パートナー'], ['古川', '社員', '2026-11-01']])]);
  const e = [{ start: 1, end: 1, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' }];
  ['鈴木', '古川', '清田'].forEach(n => {
    const res = post({ name: n, year: 2026, month: 12, entries: e });
    assert.strictEqual(res.ok, false, n);
    assert.ok(res.error.includes('対象外'), n + ' ' + res.error);
  });
  assert.strictEqual(post({ name: '福山', year: 2026, month: 12, entries: e }).ok, true);
});
test('名簿が無いときは、今までどおり ALLOW_STAFF（行は作らない）', () => {
  const { sheets } = setup([withMark(makeShiftSheet('シフト表 12月', '2026', '12月', 31))]);
  const e = [{ start: 1, end: 1, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' }];
  assert.strictEqual(post({ name: '佐藤', year: 2026, month: 12, entries: e }).ok, false);
  assert.strictEqual(post({ name: '清田', year: 2026, month: 12, entries: e }).ok, true);
  assert.strictEqual(sheets[0]._copies, undefined);
});
test('checkRoster：名簿をログに出すだけ（無いときは読めませんと出す）', () => {
  const logs = [];
  setup([withMark(makeShiftSheet('シフト表 12月', '2026', '12月', 31))]);
  global.Logger = { log: m => logs.push(String(m)) };
  checkRoster();
  setup([withMark(makeShiftSheet('シフト表 12月', '2026', '12月', 31)), ROSTER([['福山', '社員'], ['古川', '社員', '2026-11-01']])]);
  global.Logger = { log: m => logs.push(String(m)) };
  checkRoster();
  global.Logger = { log() {} };
  assert.deepStrictEqual(logs, ['名簿シートが読めません（まだ無いか、権限がありません）', '名簿 2人：福山・古川（外した）']);
});

// ── タブが増えても遅くならない：関係ないタブは開かない ──
const manyTabs = () => [
  makeShiftSheet('シフト表 1月', '2027', '1月', 31),
  { name: '集計', grid: [['集計', '', ''], ['', '', '']] },
  { name: '送信ログ', grid: [['日時', '操作', '名前']] },
  ...[7, 8, 9, 10, 11].map(m => makeShiftSheet('2026-' + String(m).padStart(2, '0') + '（保存）', '2026', m + '月', 30)),
  { name: '11月集計', grid: [['集計', '', ''], ['', '', '']] },
  makeShiftSheet('2026-12（保存）', '2026', '12月', 31),
  makeShiftSheet('2026-12（保存）_2', '2026', '12月', 31),
  { name: 'メモ', grid: [['x', 'y', 'z']] }
];
const opened = sheets => sheets.filter(s => s._reads).map(s => s.getName());
test('保存した月は、いまのシフト表とその月のタブだけを開く', () => {
  const { sheets } = setup(manyTabs());
  assert.strictEqual(listShift('福山', 2026, 12).sheet, '2026-12（保存）');
  assert.deepStrictEqual(opened(sheets), ['シフト表 1月', '2026-12（保存）']);
});
test('いまの月は、いまのシフト表だけを開く。「日付」の行は1回だけ読む', () => {
  const { sheets } = setup(manyTabs());
  assert.strictEqual(listShift('福山', 2027, 1).sheet, 'シフト表 1月');
  assert.deepStrictEqual(opened(sheets), ['シフト表 1月']);
  assert.strictEqual(sheets[0]._reads, 4, 'A1・B1／日付の行／名前の列／その人の行');
});
test('まだ無い月は「まだありません」。控え・集計・送信ログは開かない', () => {
  const { sheets } = setup(manyTabs());
  assert.ok(listShift('福山', 2027, 2).error.includes('まだありません'));
  assert.deepStrictEqual(opened(sheets), ['シフト表 1月', 'メモ']);
});
test('月の一覧は、控えを開かずに名前で出す', () => {
  const { sheets } = setup(manyTabs());
  assert.deepStrictEqual(listMonths().months.map(m => m.year + '-' + m.month + ' ' + m.sheet), [
    '2026-7 2026-07（保存）', '2026-8 2026-08（保存）', '2026-9 2026-09（保存）', '2026-10 2026-10（保存）', '2026-11 2026-11（保存）', '2026-12 2026-12（保存）', '2027-1 シフト表 1月']);
  assert.deepStrictEqual(opened(sheets), ['シフト表 1月', 'メモ']);
});
test('名前と中身の月が違うタブには書かない', () => {
  const { sheets } = setup([makeShiftSheet('シフト表 12月', '2027', '1月', 31), makeShiftSheet('2026-12（保存）', '2026', '11月', 30)]);
  const res = post({ name: '福山', year: 2026, month: 12, entries: [{ start: 1, end: 1, client: 'ダル', carrier: 'docomo', place: '下通' }] });
  assert.strictEqual(res.ok, false);
  assert.ok(sheets.every(s => s._writes === 0));
  assert.strictEqual(findMonthSheet(SpreadsheetApp.openById(), 2027, 1).getName(), 'シフト表 12月');
});
test('3つのかたまりを送っても、送信ログは1回だけ探して3行書く', () => {
  const { ss, sheets } = setup(manyTabs());
  const e = d => ({ start: d, end: d, client: 'ダル', carrier: 'docomo', place: '下通', hotel: '' });
  assert.strictEqual(post({ name: '福山', year: 2026, month: 12, entries: [e(1), e(5), e(9)] }).sheet, '2026-12（保存）');
  assert.strictEqual(ss.getSheetByName('送信ログ').getLastRow(), 4);
  assert.strictEqual(ss.getSheetByName('送信ログ')._reads, 1);
  assert.deepStrictEqual(Object.keys(listShift('福山', 2026, 12).days).map(Number), [1, 5, 9]);
});

console.log('\n' + passed + '件すべて成功');
