/* ═══════════════════════════════════════════════════════════════
   sieg-shift.js — パートナー様のシフトを読む（ホーム・ぼのぼの・みんなの状況で共通）

   シフト表は、月の途中で来月に切り替えることがある（12/17 に1月へ、など）。
   年月を付けずに getMyShifts を呼ぶと「いまのシフト表の月」＝来月が返るので、
   今月のシフトが「なし」に見えてしまう。ここでは必ず年月を付けて読む。

     SiegPartnerShift.load('毛利')                     … 今月と来月
     SiegPartnerShift.load('毛利', { next: false })    … 今月だけ
       → { v, ok:true, data:[…今月と来月の予定], known, nextEmpty }
          known     … 今月のシフト表がある（false なら、まだ今月のシフト表が無い）
          nextEmpty … 来月のシフト表ができているのに、この人の予定が1つも無い
     読めなかったときは reject

   予定が空のときは「シフト表が無い」のか「予定が無い」のか GAS の返事では分からないので、
   そのときだけ、いまのシフト表の月（getMonthInfo）も読んで見分ける。
   ═══════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  var V = 2;              // 端末に残した前の形（年月を付けずに読んだもの）と見分ける
  var NEXT_FROM = 15;     // 来月がまだかを確かめ始める日
  var info = null;        // いまのシフト表の月（1つの画面で1回だけ読む）

  function api() { return (global.SiegRoster || {}).shiftPartnerApi || ''; }
  function call(body) {
    return global.GasClient.post(api(), body, { retry: true }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || '読み込めませんでした');
      return r.data;
    });
  }
  function num(y, m) { return Number(y) * 12 + Number(m) - 1; }
  function monthOf(name, y, m) {
    return call({ action: 'getMyShifts', name: name, year: y, month: m }).then(function (list) {
      return (list || []).filter(function (x) { return Number(x.year) === y && Number(x.month) === m; });
    });
  }
  function sheetMonth() {
    if (!info) {
      info = call({ action: 'getMonthInfo' }).then(function (r) {
        var y = parseInt(r && r.year, 10), m = parseInt(r && r.month, 10);
        if (!y || !(m >= 1 && m <= 12)) throw new Error('シフト表の年月を読み取れませんでした');
        return num(y, m);
      });
      info.catch(function () { info = null; });   // 失敗したら、次に呼ばれたとき読み直す
    }
    return info;
  }

  function load(name, opts) {
    if (!global.GasClient || !api()) return Promise.reject(new Error('シフトの読み先がありません'));
    var now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, nx = new Date(y, m, 1);
    var withNext = !(opts && opts.next === false);
    return Promise.all([
      monthOf(name, y, m),
      withNext ? monthOf(name, nx.getFullYear(), nx.getMonth() + 1).catch(function () { return null; }) : null
    ]).then(function (r) {
      var cur = r[0], next = r[1], out = { v: V, ok: true, data: cur.concat(next || []), known: true, nextEmpty: false };
      var jobs = [];
      if (!cur.length) jobs.push(sheetMonth().then(function (s) { out.known = s >= num(y, m); }));
      if (next && !next.length && now.getDate() >= NEXT_FROM) {
        jobs.push(sheetMonth().then(function (s) { out.nextEmpty = s >= num(y, m) + 1; }, function () {}));   // 読めなければ、知らせないだけ
      }
      return Promise.all(jobs).then(function () { return out; });
    });
  }

  global.SiegPartnerShift = {
    load: load,
    month: monthOf,   // (名前, 年, 月) → その月の予定
    fresh: function (s) { return s && s.v === V ? s : null; }   // 端末に残した分が今の形のときだけ使う
  };
})(window);
