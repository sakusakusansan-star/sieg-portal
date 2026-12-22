/* Sieg 資料置き場 — 共通の動き
   ・最終更新から日がたった資料に「確認が必要かも」を出す（.updated の「最終更新 yyyy-mm-dd」を読む）
   ・料金改定のカード：改定日までの残り日数、1つだけ開く、始まったものは「もう始まっている」へ
   ・予約番号：いま受付時間内か（.c-hours の「9:00〜20:00」を読む）、会社の絞り込み
   ・光の解約金：会社の切り替え、工事費の残りの計算、期限つきの案内（data-until の日をすぎたら出さない）
   ・資料一覧：各資料の最終更新、近い料金改定、会社からさがす（資料のページを読んで出す。ページが正本） */
(function (global) {
  'use strict';
  var STALE_DAYS = 60;   // これより古い資料は「確認が必要かも」

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // 日本時間のきょう（yyyy-mm-dd）と、いまの分（0:00 からの分）
  function jstNow(now) {
    var d = new Date((now || new Date()).getTime() + 9 * 3600 * 1000);
    return { ymd: d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
  function dayNum(ymd) { var p = String(ymd).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function daysBetween(a, b) { return Math.round(dayNum(b) - dayNum(a)); }
  function md(ymd) { var p = ymd.split('-'); return (+p[1]) + '/' + (+p[2]); }
  function updatedOf(text) { var m = String(text || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : ''; }

  // 最終更新 → { ymd, days, stale }
  function freshness(updated, today) {
    if (!updated) return null;
    var days = daysBetween(updated, today);
    return { ymd: updated, days: days, stale: days > STALE_DAYS };
  }

  // 「9:00〜20:00」→ { from, to }（分）。時刻でない書き方は null
  function parseHours(text) {
    var m = String(text || '').replace(/[０-９：]/g, function (c) { return c === '：' ? ':' : String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .match(/(\d{1,2}):(\d{2})\s*[〜~\-–ー]\s*(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return { from: +m[1] * 60 + +m[2], to: +m[3] * 60 + +m[4], fromText: +m[1] + ':' + m[2], toText: +m[3] + ':' + m[4] };
  }
  // いまの分 → { open, label }
  function openState(h, min) {
    if (!h) return null;
    if (min >= h.from && min < h.to) {
      var left = h.to - min;
      return { open: true, soon: left <= 30, label: left <= 30 ? 'あと' + left + '分で受付終了' : '受付中（' + h.toText + 'まで）' };
    }
    return { open: false, label: min < h.from ? '受付前（' + h.fromText + 'から）' : '受付終了（あす ' + h.fromText + 'から）' };
  }

  // 改定日 → { left, label, state: 'soon'|'later'|'past' }
  function countdown(date, today) {
    var left = daysBetween(today, date);
    if (left > 0) return { left: left, state: left <= 31 ? 'soon' : 'later', label: 'あと' + left + '日' };
    if (left === 0) return { left: 0, state: 'soon', label: 'きょうから' };
    return { left: left, state: 'past', label: '実施済み' };
  }

  // キャンペーンの受付 → { state: 'before'|'on'|'soon'|'off', label }（終了日がなければ「受付中」のまま）
  function campaign(start, end, today) {
    if (start && daysBetween(today, start) > 0) return { state: 'before', label: md(start) + 'から（あと' + daysBetween(today, start) + '日）' };
    if (end) {
      var left = daysBetween(today, end);
      if (left < 0) return { state: 'off', label: '受付終了' };
      if (left <= 14) return { state: 'soon', label: left === 0 ? 'きょうで受付終了' : 'あと' + left + '日で受付終了', left: left };
      return { state: 'on', label: '受付中（' + md(end) + 'まで）' };
    }
    return { state: 'on', label: '受付中' + (start ? '（' + md(start) + '〜）' : '') };
  }

  // ─── ページの中で使う ───
  function paintUpdated(doc, today) {
    var el = doc.querySelector('.updated');
    if (!el) return;
    var f = freshness(updatedOf(el.textContent), today);
    if (!f || !f.stale) return;
    var w = doc.createElement('div');
    w.className = 'stale-note';
    w.setAttribute('role', 'note');
    w.textContent = '最終更新から' + f.days + '日たっています。公式サイトで確かめてから案内してください。';
    el.parentNode.insertBefore(w, el.nextSibling);
  }

  function initNews(doc, today) {
    var cards = Array.prototype.slice.call(doc.querySelectorAll('.news-card'));
    if (!cards.length) return;
    cards.forEach(function (card, i) {
      var btn = card.querySelector('.news-summary'), detail = card.querySelector('.news-detail');
      if (!btn || !detail) return;
      detail.id = detail.id || 'news-detail-' + (i + 1);
      btn.setAttribute('aria-controls', detail.id);
      btn.setAttribute('aria-expanded', 'false');
      var date = card.getAttribute('data-date');
      if (date) {
        var c = countdown(date, today), badge = doc.createElement('span');
        badge.className = 'pill ' + c.state;
        badge.textContent = c.label;
        var d = btn.querySelector('.news-date');
        if (d) d.parentNode.insertBefore(badge, d.nextSibling);
        if (c.state === 'past') card.classList.add('past');
      }
      btn.addEventListener('click', function () {
        var open = !card.classList.contains('open');
        cards.forEach(function (o) {   // 開くのは1つだけ
          if (o !== card && o.classList.contains('open')) { o.classList.remove('open'); var b = o.querySelector('.news-summary'); if (b) b.setAttribute('aria-expanded', 'false'); }
        });
        card.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', String(open));
        if (open && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' });
      });
    });
    // 始まったカードは「もう始まっている」へ
    var past = doc.getElementById('news-past'), done = cards.filter(function (c) { return c.classList.contains('past'); });
    if (past && done.length) {
      done.sort(function (a, b) { return a.getAttribute('data-date') < b.getAttribute('data-date') ? 1 : -1; });   // 新しい順
      done.forEach(function (c) { past.appendChild(c); });
      past.hidden = false;
    }
    var next = doc.getElementById('news-next');
    if (next && !next.querySelector('.news-card')) next.hidden = true;
    openHash(doc, function (el) { if (el.classList.contains('news-card') && !el.classList.contains('open')) el.querySelector('.news-summary').click(); });
  }

  // #au などで開いたとき（開いたまま # だけ変わったときも）、その場所を見せる
  function openHash(doc, fn) {
    function go() {
      var id = decodeURIComponent((global.location.hash || '').slice(1)), el = id && doc.getElementById(id);
      if (!el) return;
      fn(el);
      el.scrollIntoView({ block: 'start' });
    }
    go();
    global.addEventListener('hashchange', go);
  }

  function initCampaigns(doc, today) {
    var list = Array.prototype.slice.call(doc.querySelectorAll('.camp[data-start]'));
    if (!list.length) return;
    var after = list[list.length - 1];   // 終わったものは、キャンペーンの並びの最後へ
    list.forEach(function (c) {
      var st = campaign(c.getAttribute('data-start'), c.getAttribute('data-end'), today), b = doc.createElement('span');
      b.className = 'pill ' + st.state; b.textContent = st.label;
      (c.querySelector('.camp-top') || c).appendChild(b);
      if (st.state === 'off') c.classList.add('ended');
    });
    list.filter(function (c) { return c.classList.contains('ended'); }).forEach(function (c) {
      if (c !== after) { after.parentNode.insertBefore(c, after.nextSibling); after = c; }
    });
  }

  function paintHours(doc, now) {
    var min = jstNow(now).min;
    Array.prototype.forEach.call(doc.querySelectorAll('.carrier .c-head'), function (head) {
      var st = openState(parseHours((head.querySelector('.c-hours') || {}).textContent), min), el = head.querySelector('.pill');
      if (!st) return;
      if (!el) { el = doc.createElement('span'); head.appendChild(el); }
      el.className = 'pill' + (st.open ? (st.soon ? ' warn' : ' on') : '');
      el.textContent = st.label.replace(/（.*/, '');   // 時間は会社名の下に出ている
    });
  }

  // 予約番号：会社の絞り込み
  function initFilter(doc) {
    var input = doc.getElementById('q'), noHit = doc.getElementById('no-hit'), items = doc.querySelectorAll('[data-search]');
    if (!input || !noHit) return;
    input.addEventListener('input', function () {
      var q = norm(input.value), hit = 0;
      Array.prototype.forEach.call(items, function (el) {
        el.hidden = !!q && norm(el.getAttribute('data-search') + el.textContent).indexOf(q) < 0;
        if (!el.hidden) hit++;
      });
      noHit.hidden = hit > 0;
    });
    openHash(doc, function () {});
  }

  // 光の解約金：1社ずつ見せる
  function initTabs(doc) {
    var bar = doc.getElementById('tabs'), secs = Array.prototype.slice.call(doc.querySelectorAll('.hk'));
    if (!bar || !secs.length) return;
    var KEY = 'siegDocsHikari';
    function ids(id) { return secs.some(function (s) { return s.id === id; }); }
    function show(id) {
      secs.forEach(function (s) { s.hidden = s.id !== id; });
      Array.prototype.forEach.call(bar.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-id') === id)); });
    }
    var saved = '';
    try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
    var hash = (global.location.hash || '').slice(1);
    bar.hidden = false;
    show(ids(hash) ? hash : ids(saved) ? saved : secs[0].id);
    global.addEventListener('hashchange', function () {
      var h = (global.location.hash || '').slice(1);
      if (ids(h)) { show(h); doc.getElementById(h).scrollIntoView({ block: 'start' }); }
    });
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var id = b.getAttribute('data-id');
      show(id);
      try { localStorage.setItem(KEY, id); history.replaceState(null, '', '#' + id); } catch (err) {}
      var top = bar.nextElementSibling.getBoundingClientRect().top - bar.offsetHeight;   // 下まで読んでいたら、会社の先頭へ戻す
      if (top < 0) global.scrollBy(0, top);
    });
  }

  // 期限つきの案内：残り日数を出し、その日をすぎたら出さない
  function initUntil(doc, today) {
    Array.prototype.forEach.call(doc.querySelectorAll('[data-until]'), function (el) {
      var left = daysBetween(today, el.getAttribute('data-until')), pill = el.querySelector('.left');
      el.hidden = left < 0;
      if (pill) pill.textContent = left === 0 ? 'きょうまで' : 'あと' + left + '日';
    });
  }

  // 工事費の残り（月々の分割額 × 残り回数）
  function initCalc(doc) {
    Array.prototype.forEach.call(doc.querySelectorAll('.calc'), function (box) {
      var unit = box.querySelector('.unit'), rest = box.querySelector('.rest'), out = box.querySelector('.out');
      var units = box.previousElementSibling && box.previousElementSibling.classList.contains('units') ? box.previousElementSibling : null;
      function calc() {
        var u = parseFloat(unit.value), r = parseFloat(rest.value), ok = u > 0 && r > 0;
        out.textContent = ok ? Math.round(u * r).toLocaleString('ja-JP') + '円' : '残り回数を入れる';
        out.classList.toggle('zero', !ok);
        if (units) Array.prototype.forEach.call(units.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-u') === unit.value)); });
      }
      if (units) units.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { unit.value = b.getAttribute('data-u'); calc(); } });
      unit.addEventListener('input', calc);
      rest.addEventListener('input', calc);
      calc();
    });
  }

  // ─── 資料一覧 ───
  // さがすときは、大文字小文字・全角半角・ひらがなカタカナのちがいを気にしない
  function norm(v) {
    return String(v || '').normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); }).replace(/[\s・:：]/g, '');
  }
  function text(root, sel) { var el = root.querySelector(sel); return el ? el.textContent.trim().replace(/\s+/g, ' ') : ''; }

  // 資料のページ → さがせる項目 [{ kind, name, sub, href, key, mk }]
  function collect(page, href, today) {
    var out = [], each = function (sel, fn) { Array.prototype.forEach.call(page.querySelectorAll(sel), fn); };
    each('.carrier', function (c) {
      var mk = c.querySelector('.mk');
      out.push({ kind: '予約番号', name: text(c, '.c-name'), sub: text(c, '.tel') + '　' + text(c, '.c-hours'), href: href + '#' + c.id, key: c.getAttribute('data-search') + text(c, '.c-name'), mk: mk ? mk.outerHTML : '' });
    });
    each('.web', function (c) { out.push({ kind: '予約番号', name: 'Webだけで発行', sub: Array.prototype.map.call(c.querySelectorAll('.chips span'), function (s) { return s.textContent; }).join('・'), href: href + '#' + c.id, key: c.getAttribute('data-search') + text(c, '.chips'), mk: '' }); });
    each('.hk', function (c) {
      var mk = c.querySelector('.mk');
      out.push({ kind: '光の解約金・工事費', name: text(c, '.hk-name'), sub: '違約金・工事費の残り・撤去費', href: href + '#' + c.id, key: c.getAttribute('data-search') + text(c, '.hk-name'), mk: mk ? mk.outerHTML : '' });
    });
    each('.news-card', function (n) {
      var date = n.getAttribute('data-date'), c = date ? countdown(date, today) : null;
      out.push({ kind: '料金改定・お知らせ', name: text(n, '.news-title'), sub: c ? md(date) + '（' + c.label + '）' : text(n, '.news-date'), href: href + '#' + n.id, key: text(n, '.news-title') + text(n, '.news-tags'), mk: '', c: c, date: date });
    });
    each('.camp[data-start]', function (n) {
      out.push({ kind: 'キャンペーン', name: text(n, '.camp-name'), sub: campaign(n.getAttribute('data-start'), n.getAttribute('data-end'), today).label, href: href, key: text(n, '.camp-name') + text(n, '.camp-top'), mk: '' });
    });
    return out;
  }
  function search(items, q) { q = norm(q); return q ? items.filter(function (i) { return norm(i.key).indexOf(q) >= 0; }) : []; }
  function rowHtml(i) { return '<a class="row s" href="' + esc(i.href) + '">' + i.mk + '<span><b>' + esc(i.name) + '</b><span class="d">' + esc(i.sub) + '</span></span></a>'; }

  function initIndex(doc, today) {
    var cards = Array.prototype.slice.call(doc.querySelectorAll('[data-doc]'));
    if (!cards.length || !global.fetch || !global.DOMParser) return;
    Promise.all(cards.map(function (card) {
      var href = card.getAttribute('href');
      return fetch(href).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
        if (!html) return [];
        var page = new DOMParser().parseFromString(html, 'text/html');
        var f = freshness(updatedOf(text(page, '.updated')), today);
        if (f) {
          var m = doc.createElement('span');
          m.className = 'm' + (f.stale ? ' stale' : '');
          m.textContent = md(f.ymd) + ' 更新' + (f.stale ? '（確認が必要かも）' : '');
          card.querySelector('.d').parentNode.appendChild(m);
        }
        return collect(page, href, today);
      }).catch(function () { return []; });
    })).then(function (lists) {
      var items = [].concat.apply([], lists);
      if (!items.length) return;
      var soon = items.filter(function (i) { return i.c && i.c.state === 'soon'; }).sort(function (a, b) { return a.c.left - b.c.left; }).slice(0, 2);
      if (soon.length) {
        var box = doc.getElementById('soon');
        box.querySelector('.list').innerHTML = soon.map(function (i) {
          return '<a class="row s" href="' + esc(i.href) + '"><span class="pill soon">' + esc(i.c.label) + '</span><span><b>' + esc(i.name) + '</b><span class="d">' + md(i.date) + 'から</span></span></a>';
        }).join('');
        box.hidden = false;
      }
      initFinder(doc, items);
    });
  }

  function initFinder(doc, items) {
    var input = doc.getElementById('q'), quick = doc.getElementById('quick'), hits = doc.getElementById('hits'), docs = doc.getElementById('docs');
    if (!input || !quick) return;
    var KEY = 'siegDocsQ';
    function paint() {
      var q = input.value.trim(), found = search(items, q), html = '', last = '';
      Array.prototype.forEach.call(quick.children, function (b) { b.setAttribute('aria-pressed', String(norm(b.textContent) === norm(q))); });
      found.forEach(function (i) {
        if (i.kind !== last) { html += (last ? '</div>' : '') + '<h2 class="res-h">' + esc(i.kind) + '</h2><div class="box list">'; last = i.kind; }
        html += rowHtml(i);
      });
      hits.innerHTML = html ? html + '</div>' : '<p class="no-hit">「' + esc(q) + '」の資料はありません</p>';
      hits.hidden = !q; docs.hidden = !!q;
      try { if (q) sessionStorage.setItem(KEY, q); else sessionStorage.removeItem(KEY); } catch (e) {}   // 資料を見て戻ったとき、続きから
    }
    try { if (!input.value) input.value = sessionStorage.getItem(KEY) || ''; } catch (e) {}
    input.addEventListener('input', paint);
    quick.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      input.value = b.getAttribute('aria-pressed') === 'true' ? '' : b.textContent;   // もう一度おすと元にもどる
      paint();
    });
    paint();
  }
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  global.SiegDocs = { campaign: campaign, freshness: freshness, parseHours: parseHours, openState: openState, countdown: countdown, jstNow: jstNow, search: search, STALE_DAYS: STALE_DAYS };

  if (global.document) {
    var doc = global.document, today = jstNow().ymd;
    var run = function () {
      paintUpdated(doc, today);
      initNews(doc, today);
      initCampaigns(doc, today);
      paintHours(doc);
      if (doc.querySelector('.carrier .c-hours')) setInterval(function () { paintHours(doc); }, 60000);
      initFilter(doc);
      initTabs(doc);
      initCalc(doc);
      initUntil(doc, today);
      initIndex(doc, today);
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', run); else run();
  }
})(this);
