/**
 * Sieg シフト送信API（Google Apps Script）
 *
 * シフト表のスプレッドシートに紐づけて使う。
 * shift.html から送られた内容を
 *   1) その月のシフト表（スタッフの行 × 日付の列）に書き込み
 *   2) 送信ログのシートに1行ずつ残す
 * という2つの仕事をする。
 *
 * 設置のしかたは gas/README.md を参照。
 */

// ═══ 設定 ═══

// 書き込み先のシフト表のスプレッドシートID。
// （URLの /d/ と /edit のあいだの長い文字列）
// スプレッドシートに紐づいたスクリプトとして使う場合は空でよい。
// 独立したスクリプトとして作る場合は、必ずここにIDを入れる。
var SHEET_ID = '1wRBlTC_U2Mek5xj1YDFUEuAdRRlcVGZGIy_3WmmJLsQ';

// 合言葉。空なら確かめない（2026-10 から合言葉なしで運用）。
// 使う場合は shift.html から同じ文字列を token として送ること。
var TOKEN = '';

// 送信ログのシート名。空にすると「日時／操作／名前…」の見出しから自動で探し、
// 見つからなければ「送信ログ」を新しく作る。
var LOG_SHEET_NAME = '';

// 書き込めるのは、名簿（日報のスプレッドシートの「名簿」シート）の社員（外した人をのぞく）。
// 名簿シートがまだ無い・読めないときだけ、この ALLOW_STAFF を使う（空配列 [] なら全員を許可）。
// 名簿に足した社員でシフト表に行が無ければ、送ったときに行を作る（「▼ 取引先担当者」の行の上）。
var ALLOW_STAFF = ['福岡', '清田', '福山', '古川'];
var ROSTER_BOOK_ID = '1ffkmHDt_sz1ZQ3ZB_fXIaJeFhuW0wSI7bqwMpC9Z33g';   // 日報のスプレッドシート

// シフト表の各スタッフの見出し（B列）と、送るデータの対応
var LABEL_KEYS = ['client', 'carrier', 'place', 'hotel'];

// コードの版。?action=ping で表示されるので、再デプロイが反映されたかの確認に使う。
var CODE_VERSION = '2026-12-22';

// ═══ 入口 ═══

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};

    // 疎通確認だけは合言葉なしで通す（中身は何も返さない）
    if (p.action === 'ping') return json({ ok: true, message: 'shift-api is alive', version: CODE_VERSION });

    // シフトの中身は、合言葉が合っているときだけ返す
    if (TOKEN && String(p.token || '') !== TOKEN) {
      return json({ ok: false, error: '合言葉が違います' });
    }

    if (p.action === 'months') return json(listMonths());
    if (p.action === 'list') {
      return json(listShift(String(p.name || ''), Number(p.year), Number(p.month)));
    }
    return json({ ok: false, error: 'action が指定されていません' });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    if (TOKEN && String(body.token || '') !== TOKEN) {
      return json({ ok: false, error: '合言葉が違います' });
    }
    var action = body.action === 'delete' ? 'delete' : 'submit';
    var name = String(body.name || '').trim();
    var year = Number(body.year);
    var month = Number(body.month);
    var entries = body.entries || [];

    if (!name) return json({ ok: false, error: '名前がありません' });
    if (!staffAllowed(name)) {
      return json({ ok: false, error: name + ' さんはこのフォームの対象外です' });
    }
    if (!year || !month) return json({ ok: false, error: '年月がありません' });
    if (!entries.length) return json({ ok: false, error: '日にちが選ばれていません' });

    lock.waitLock(20000);

    // 通信が途中で切れたときにスマホ側が自動でやり直すので、同じ送信IDが
    // もう一度来たら書き込まずに前回の結果を返す（送信ログが2行になるのを防ぐ）。
    var requestId = String(body.requestId || '').slice(0, 100);
    var cache = CacheService.getScriptCache();
    if (requestId) {
      var done = cache.get('shift:' + requestId);
      if (done) return json(JSON.parse(done));
    }
    var result = writeShift(action, name, year, month, entries);
    if (result.ok && requestId) {
      try { cache.put('shift:' + requestId, JSON.stringify(result), 21600); } catch (ignore) {}
    }
    return json(result);

  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

// ═══ 書き込み ═══

function writeShift(action, name, year, month, entries) {
  var ss = book();
  var sheet = findMonthSheet(ss, year, month);
  if (!sheet) return { ok: false, error: year + '年' + month + '月のシフト表が見つかりません' };

  var header = findDayHeader(sheet);
  if (!header) return { ok: false, error: sheet.getName() + ' に「日付」の行が見つかりません' };

  var rows = findStaffRows(sheet, name, header.row);
  if (!rows && !isArchive(sheet) && addStaffRows(sheet, name, header.row)) rows = findStaffRows(sheet, name, header.row);
  if (!rows) return { ok: false, error: sheet.getName() + ' に「' + name + '」の行が見つかりません' };

  var del = (action === 'delete');
  var written = 0;
  var skipped = [];
  var logError = '';

  entries.forEach(function(entry) {
    var start = Number(entry.start);
    var end = Number(entry.end);
    if (!start) return;
    if (!end || end < start) end = start;

    var cols = [];
    for (var day = start; day <= end; day++) {
      var col = header.days[day];
      if (!col) { skipped.push(day); continue; }
      cols.push(col);
      written++;
    }

    // 1セルずつ書くと「日数×4行」回の書き込みになり遅いので、
    // 列が隣り合っているかたまりごとに1回で書く。
    // （ほかのセルを読み直して書き戻すことはしないので、数式などは壊さない）
    runsOf(cols).forEach(function(run) {
      LABEL_KEYS.forEach(function(key) {
        var row = rows[key];
        if (!row) return;
        var v = del ? '' : String(entry[key] || '');
        var line = [];
        for (var i = 0; i < run.count; i++) line.push(v);
        sheet.getRange(row, run.col, 1, run.count).setValues([line]);
      });
    });

    // ログはあくまで控え。ここで失敗してもシフト表への書き込みは生かす。
    try {
      appendLog(ss, {
        action: del ? '削除' : '送信',
        name: name, year: year, month: month,
        start: start, end: end,
        client: del ? '' : entry.client,
        carrier: del ? '' : entry.carrier,
        place: del ? '' : entry.place,
        hotel: del ? '' : entry.hotel
      });
    } catch (err) {
      logError = String(err && err.message || err);
    }
  });

  SpreadsheetApp.flush();

  return {
    ok: true,
    sheet: sheet.getName(),
    days: written,
    skipped: skipped,
    logError: logError
  };
}

/** 列番号の並びを、隣り合うかたまり {col, count} に分ける */
function runsOf(cols) {
  var sorted = cols.slice().sort(function(a, b) { return a - b; });
  var runs = [];
  sorted.forEach(function(c) {
    var last = runs[runs.length - 1];
    if (last && c === last.col + last.count) last.count++;
    else if (!last || c >= last.col + last.count) runs.push({ col: c, count: 1 });
  });
  return runs;
}

// ═══ 読み出し ═══

/**
 * 入力できる月の一覧。
 * 「日付」の行があるシート＝シフト表 だけを拾うので、
 * シフト表を1枚作れば、その月がそのままスマホ側の選択肢に出る。
 */
function listMonths() {
  var byYm = {};
  book().getSheets().forEach(function(sheet) {
    if (neverShift(sheet)) return;
    // 「2026-11（保存）」は名前で年月が分かるので、開かない（タブが増えても遅くならない）
    var ym = archiveYearMonth(sheet);
    if (!ym) {
      ym = sheetYearMonth(sheet);
      if (!ym) return;
      if (!findDayHeader(sheet)) return;   // 集計レポートなどはここで外れる
    }
    var key = ym.year * 100 + ym.month;
    // 同じ月に「（保存）」の控えと本番があれば本番を出す（書き込み先と揃える）
    if (byYm[key] && byYm[key].archive && !isArchive(sheet)) byYm[key] = null;
    if (!byYm[key]) byYm[key] = { year: ym.year, month: ym.month, sheet: sheet.getName(), archive: isArchive(sheet) };
  });
  var months = Object.keys(byYm).map(function(k) {
    var m = byYm[k];
    return { year: m.year, month: m.month, sheet: m.sheet };
  });
  months.sort(function(a, b) { return (a.year - b.year) || (a.month - b.month); });
  return { ok: true, months: months };
}

/** 「2026-07（保存）」のような控えのシートか */
function isArchive(sheet) {
  return sheet.getName().indexOf('保存') !== -1;
}

/** 月の切り替えで作る控え「2026-11（保存）」「2026-11（保存）_2」の年月。ほかの名前なら null */
function archiveYearMonth(sheet) {
  var hit = norm(sheet.getName()).match(/^(20\d{2})-(\d{1,2})[（(]保存[）)]/);
  return hit && Number(hit[2]) >= 1 && Number(hit[2]) <= 12 ? { year: Number(hit[1]), month: Number(hit[2]) } : null;
}

/** 名前だけで、シフト表ではないと分かるシートか（集計・送信ログ。開かずに飛ばす） */
function neverShift(sheet) {
  return /集計|ログ/.test(sheet.getName());
}

/** 月しか分からないときの年。今日に一番近い年（12月に見る「1月」は翌年）*/
function nearestYear(month) {
  var now = new Date();
  var y = now.getFullYear();
  var diff = month - (now.getMonth() + 1);
  if (diff > 6) return y - 1;
  if (diff < -6) return y + 1;
  return y;
}

/** シートが何年何月のものかを、A1・B1とシート名から読み取る */
function sheetYearMonth(sheet) {
  var year = 0, month = 0;

  if (sheet.getLastRow() >= 1 && sheet.getLastColumn() >= 2) {
    var head = sheet.getRange(1, 1, 1, 2).getValues()[0];
    var y = parseInt(norm(head[0]), 10);
    // B1 は「9月」の文字でも、数字の 9 でもよい
    var m = norm(head[1]).match(/^(\d{1,2})月?$/);
    if (y >= 2000 && y < 2100 && m) { year = y; month = Number(m[1]); }
  }

  if (!month) {
    var name = norm(sheet.getName());
    // 「11月」の中の「1月」に当たらないよう、数字の途中からは拾わない
    var hit = name.match(/(?:^|[^\d])(\d{1,2})月/);
    if (!hit) return null;
    month = Number(hit[1]);
    var yearHit = name.match(/(20\d{2})/);
    year = yearHit ? Number(yearHit[1]) : nearestYear(month);
  }

  if (month < 1 || month > 12) return null;
  return { year: year, month: month };
}

function listShift(name, year, month) {
  if (!name) return { ok: false, error: '名前がありません' };
  if (!year || !month) return { ok: false, error: '年月がありません' };

  var ss = book();
  var sheet = findMonthSheet(ss, year, month);
  if (!sheet) return { ok: false, error: year + '年' + month + '月のシフト表がまだありません' };

  var header = findDayHeader(sheet);
  if (!header) return { ok: false, error: '「日付」の行が見つかりません' };

  var rows = findStaffRows(sheet, name, header.row);
  if (!rows) return { ok: false, error: '「' + name + '」の行が見つかりません' };

  // 1セルずつ読むと最大で「31日×4行」回の読み込みになり遅いので、
  // そのスタッフの行をまとめて1回で読む。
  var rowNums = LABEL_KEYS.map(function(key) { return rows[key]; }).filter(function(r) { return r; });
  var top = Math.min.apply(null, rowNums);
  var bottom = Math.max.apply(null, rowNums);
  var block = sheet.getRange(top, 1, bottom - top + 1, sheet.getLastColumn()).getDisplayValues();

  var days = {};
  Object.keys(header.days).forEach(function(day) {
    var col = header.days[day];
    var out = {};
    var any = false;
    LABEL_KEYS.forEach(function(key) {
      var row = rows[key];
      var v = row ? String(block[row - top][col - 1]).trim() : '';
      out[key] = v;
      if (v) any = true;
    });
    if (any) days[day] = out;
  });

  return { ok: true, sheet: sheet.getName(), days: days };
}

// ═══ シート探し ═══

/**
 * 年・月からシフト表のシートを探す。
 * 集計レポートのシートも名前が似ているので、
 * 「日付」の行がある＝実際のシフト表であることまで確かめてから返す。
 */
function findMonthSheet(ss, year, month) {
  // 年月の読み取りは月一覧（listMonths）と同じ sheetYearMonth を使う。
  // 以前は名前の部分一致で探していたため、「1月」が「11月」に当たったり、
  // 「（保存）」の控えのシートに書き込んだりするおそれがあった。
  //
  // シートを1枚ずつ開いて A1・B1 を読むと、「（保存）」のタブが増えるほど遅くなる（7か月分で8秒）。
  // 名前は「どれから開くか」を決めるのに使い、決めるのは必ず中身（A1・B1 と「日付」の行）で行う。
  year = Number(year); month = Number(month);
  var isIt = function(sh) {
    var ym = sheetYearMonth(sh);
    return !!ym && ym.year === year && ym.month === month && !!findDayHeader(sh);
  };
  var first = [], saved = [], rest = [];
  ss.getSheets().forEach(function(sh) {
    if (neverShift(sh)) return;
    var ym = archiveYearMonth(sh);
    if (ym) { if (ym.year === year && ym.month === month) saved.push(sh); return; }   // ほかの月の控えは開かない
    var name = norm(sh.getName());
    (!isArchive(sh) && (name.indexOf('シフト') === 0 || /\d月/.test(name)) ? first : rest).push(sh);
  });
  var i;
  // ① いまのシフト表（「シフト表 1月」など） → ② その月の「2026-12（保存）」 → ③ 残りのシート
  for (i = 0; i < first.length; i++) if (isIt(first[i])) return first[i];
  for (i = 0; i < saved.length; i++) if (isIt(saved[i])) return saved[i];
  var archived = null;
  for (i = 0; i < rest.length; i++) {
    if (!isIt(rest[i])) continue;
    // 本番のシートを優先し、控えしか無いときだけ控えを使う（shift-form のGASと同じ決め方）
    if (isArchive(rest[i])) { archived = archived || rest[i]; continue; }
    return rest[i];
  }
  return archived;
}

/** 「日付」の行を探し、日にち → 列番号 の対応表を作る。同じ実行の中では、シートごとに1回だけ読む */
var dayHeaders = [];
function findDayHeader(sheet) {
  for (var i = 0; i < dayHeaders.length; i++) if (dayHeaders[i].sheet === sheet) return dayHeaders[i].header;
  var header = readDayHeader(sheet);
  dayHeaders.push({ sheet: sheet, header: header });
  return header;
}
function readDayHeader(sheet) {
  var lastRow = Math.min(15, sheet.getLastRow());
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 2) return null;

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  for (var r = 0; r < lastRow; r++) {
    for (var c = 0; c < Math.min(3, lastCol); c++) {
      if (norm(values[r][c]) !== '日付') continue;
      var days = {};
      for (var cc = c + 1; cc < lastCol; cc++) {
        var raw = values[r][cc];
        var n = (raw instanceof Date) ? raw.getDate() : parseInt(String(raw).trim(), 10);
        if (n >= 1 && n <= 31 && !days[n]) days[n] = cc + 1;
      }
      if (Object.keys(days).length) return { row: r + 1, days: days };
    }
  }
  return null;
}

/**
 * A列からスタッフ名の行を探し、その下の
 * 取引先／キャリア／開催場所／ホテル が何行目かを返す。
 * 行の位置を決め打ちしないので、行が増減しても動く。
 */
function findStaffRows(sheet, name, fromRow) {
  var lastRow = sheet.getLastRow();
  if (lastRow < fromRow) return null;
  var values = sheet.getRange(1, 1, lastRow, 2).getValues();

  for (var r = fromRow; r < lastRow; r++) {   // fromRow は「日付」行なので、その次から
    if (norm(values[r][0]) !== name) continue;

    var rows = {};
    for (var k = r + 1; k < Math.min(r + 9, lastRow); k++) {
      if (norm(values[k][0]) !== '') break;   // 次のスタッフの見出しに当たったら終わり
      var key = labelKey(values[k][1]);
      if (key && !rows[key]) rows[key] = k + 1;
    }
    if (rows.client || rows.carrier || rows.place) return rows;
  }
  return null;
}

// ═══ 名簿 ═══

// 名簿の人（外した人も入れる）。名簿シートがまだ無い・読めないときは null。2分覚えておく
function roster() {
  var cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e) {}
  var hit = cache && cache.get('roster:v1');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var list = null;
  try {
    var sh = SpreadsheetApp.openById(ROSTER_BOOK_ID).getSheetByName('名簿');
    if (sh && sh.getLastRow() >= 2) {
      list = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().filter(function(r) { return norm(r[0]); }).map(function(r) {
        return { name: norm(r[0]), group: String(r[1]).indexOf('パートナー') >= 0 ? 'partner' : 'staff', hidden: norm(r[7]) !== '' };
      });
    }
  } catch (e) { list = null; }
  try { if (cache) cache.put('roster:v1', JSON.stringify(list), 120); } catch (e) {}
  return list;
}

/** 書き込んでよい人か：名簿の社員（外した人をのぞく）。名簿が読めなければ ALLOW_STAFF */
function staffAllowed(name) {
  var r = roster();
  if (r) return r.some(function(p) { return p.name === name && p.group === 'staff' && !p.hidden; });
  return !ALLOW_STAFF.length || ALLOW_STAFF.indexOf(name) >= 0;
}

// 最初に一度エディタで実行して、日報のスプレッドシート（名簿）を読む権限を許可する。何も書き換えない
function checkRoster() {
  var r = roster();
  Logger.log(r ? '名簿 ' + r.length + '人：' + r.map(function(p) { return p.name + (p.hidden ? '（外した）' : ''); }).join('・') : '名簿シートが読めません（まだ無いか、権限がありません）');
}

/**
 * 名簿に足した社員の行（名前＋取引先・キャリア／店舗・開催場所・ホテルの4行）を作る。
 * 「▼ 取引先担当者」の行があればその上に、無ければいちばん下の人の下に、ほかの人の行と同じ書式で足す。
 * パートナー用シフトの GAS も同じ形で作る（どちらかが先に作れば、もう片方は作らない）。
 */
function addStaffRows(sheet, name, dayRow) {
  if (!roster() || !staffAllowed(name)) return false;
  var lastRow = sheet.getLastRow();
  var values = sheet.getRange(1, 1, lastRow, 2).getValues();
  var blocks = [], mark = -1, KEYS = ['client', 'carrier', 'place', 'hotel'];
  for (var r = dayRow; r < values.length; r++) {   // dayRow は「日付」行（1始まり）なので、その次の行から
    var a = norm(values[r][0]);
    if (!a) continue;
    if (a.indexOf('▼') === 0) { if (mark < 0) mark = r + 1; continue; }
    if (r + 4 >= values.length) continue;
    var ok = KEYS.every(function(key, k) { return labelKey(values[r + 1 + k][1]) === key; });
    if (ok) blocks.push(r + 1);
  }
  if (!blocks.length) return false;
  var sample = blocks[blocks.length - 1];
  var at = mark > 0 ? mark : sample + 5;
  if (at <= sheet.getMaxRows()) sheet.insertRowsBefore(at, 5); else sheet.insertRowsAfter(sheet.getMaxRows(), 5);
  if (sample >= at) sample += 5;
  var width = sheet.getLastColumn();
  sheet.getRange(sample, 1, 5, width).copyTo(sheet.getRange(at, 1, 5, width), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sheet.getRange(at, 1, 5, 2).setValues([[name, ''], ['', '取引先'], ['', 'キャリア／店舗'], ['', '開催場所'], ['', 'ホテル']]);
  return true;
}

/** B列の見出しを、送るデータのキーに読み替える */
function labelKey(label) {
  var s = norm(label);
  if (s.indexOf('取引先') === 0) return 'client';
  if (s.indexOf('キャリア') === 0) return 'carrier';
  if (s.indexOf('開催場所') === 0) return 'place';
  if (s.indexOf('ホテル') === 0) return 'hotel';
  return '';
}

function norm(v) {
  return String(v == null ? '' : v).replace(/[\s　]/g, '');
}

// ═══ 送信ログ ═══

var LOG_HEADER = ['日時', '操作', '名前', '年', '月', '開始日', '終了日', '取引先', 'キャリア', '開催場所', 'ホテル'];

function appendLog(ss, r) {
  var sheet = findLogSheet(ss);
  if (!sheet) return;
  var stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy/MM/dd H:mm:ss');
  sheet.appendRow([
    stamp, r.action, r.name, r.year, r.month, r.start, r.end,
    r.client || '', r.carrier || '', r.place || '', r.hotel || ''
  ]);
}

var logSheet = null;   // 同じ実行の中では、1回だけ探す
function findLogSheet(ss) {
  return logSheet || (logSheet = searchLogSheet(ss));
}
function searchLogSheet(ss) {
  if (LOG_SHEET_NAME) {
    var named = ss.getSheetByName(LOG_SHEET_NAME);
    if (named) return named;
  }
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    if (isArchive(sh) || /集計|^シフト表/.test(sh.getName())) continue;   // シフト表・控え・集計は開かない
    if (sh.getLastRow() < 1 || sh.getLastColumn() < 3) continue;
    var head = sh.getRange(1, 1, 1, 3).getValues()[0];
    if (norm(head[0]) === '日時' && norm(head[1]) === '操作' && norm(head[2]) === '名前') return sh;
  }
  var created = ss.insertSheet(LOG_SHEET_NAME || '送信ログ');
  created.appendRow(LOG_HEADER);
  return created;
}

// ═══ 共通 ═══

/**
 * 書き込み先のスプレッドシート。
 * SHEET_ID があればそれを開き、無ければ紐づいているシートを使う。
 */
function book() {
  return SHEET_ID
    ? SpreadsheetApp.openById(SHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * スクリプトエディタから直接実行して、シートを正しく読めているか確認する。
 * 実行ログに、見つかったシート名と行番号が出る。
 */
function testFindRows() {
  var ss = book();
  var now = new Date();
  var year = now.getFullYear();
  var month = now.getMonth() + 1;
  var sheet = findMonthSheet(ss, year, month);
  Logger.log('シフト表: %s', sheet ? sheet.getName() : '見つかりません');
  if (!sheet) return;
  var header = findDayHeader(sheet);
  Logger.log('日付の行: %s / 日数: %s', header ? header.row : '?', header ? Object.keys(header.days).length : 0);
  if (!header) return;
  var r = roster();
  (r ? r.filter(function(p) { return p.group === 'staff' && !p.hidden; }).map(function(p) { return p.name; }) : ALLOW_STAFF).forEach(function(name) {
    Logger.log('%s: %s', name, JSON.stringify(findStaffRows(sheet, name, header.row)));
  });
  Logger.log('送信ログ: %s', findLogSheet(ss).getName());
  Logger.log('入力できる月: %s', JSON.stringify(listMonths().months));
}
