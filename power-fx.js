/* ═══════════════════════════════════════════════════════════════
   power-fx.js — 戦闘力の演出の道具

   火花・衝撃波・斬撃・破片・集中線・いなずま・紙吹雪・オーラ・画面のゆれ・音。
   戦闘力の画面（power.html）が使う。絵はその場で描く。音は sounds/ の録音（オーケストラ）を鳴らす。

     var st = new PowerFX.Stage(canvas);       // canvas の大きさに合わせる
     st.hit(x, y, '#FF7A45', 1);               // 1発（星・輪・火花）
     PowerFX.shake(el, 10, 300);               // ゆれ
     PowerFX.setSound(true);                   // 音を出す（ここで初めて音を読みこむ）
     PowerFX.music('bgm'); PowerFX.play('stab3', { beat:true });   // 音楽と、その拍にそろえた1発

   ・動きを減らす設定の端末・「演出を出さない」のときは、power.html の側で呼ばない
   ・画面全体の光（flash）は、続けて出ないよう1秒に2回まで（強い点滅で気分が悪くなる人がいるため）
   ・音は最初は切ってある。画面の「音」を押した人だけ鳴る（店頭で急に鳴らないように）。切ってある人は、音のファイルを読まない
   ・重い端末では、粒の数を自動で減らす
   ═══════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  var Q = 1;   // 粒の数の倍率。コマ落ちが続いたら下げる
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function out3(k) { return 1 - Math.pow(1 - k, 3); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // '#RRGGBB' → 'rgba(…)'
  function rgba(hex, a) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
    var n = parseInt(h, 16);
    if (isNaN(n)) n = 0xFFFFFF;
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // ぼけた光の玉。色ごとに1回だけ作って使い回す（毎回グラデーションを作ると重い）
  var glows = {};
  function glow(color) {
    if (glows[color]) return glows[color];
    var s = 64, cv = document.createElement('canvas'); cv.width = cv.height = s;
    var c = cv.getContext('2d'), g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, rgba(color, 1)); g.addColorStop(.3, rgba(color, .55)); g.addColorStop(.65, rgba(color, .16)); g.addColorStop(1, rgba(color, 0));
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    return (glows[color] = cv);
  }

  /* ─── 舞台：canvas 1枚。動くものがあるあいだだけ描く ─── */
  function Stage(cv, o) {
    this.cv = cv; this.c = cv.getContext('2d');
    this.list = []; this.run = false; this.freeze = 0; this.slow = 0;
    this.maxDpr = (o && o.dpr) || 2;
    this.fit();
  }
  var S = Stage.prototype;
  S.fit = function () {
    var w = this.cv.clientWidth, h = this.cv.clientHeight, d = Math.min(this.maxDpr, global.devicePixelRatio || 1);
    if (!w || !h) { this.w = this.w || 0; this.h = this.h || 0; return this; }
    if (this.w === w && this.h === h && this.d === d) return this;
    this.w = w; this.h = h; this.d = d;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    return this;
  };
  // it: { life:ms, delay:ms, add:光を足す, draw(c, k:0→1, dt:1＝1/60秒, age:ms) }
  S.add = function (it) {
    it.age = -(it.delay || 0); this.list.push(it);
    if (!this.run) { this.run = true; this.last = 0; var me = this; requestAnimationFrame(function (t) { me.tick(t); }); }
    return it;
  };
  S.tick = function (t) {
    var me = this, ms = this.last ? Math.min(48, t - this.last) : 16.7;
    if (this.last) {   // 重い端末を見つけたら、粒を減らす
      this.slow = clamp(this.slow + (t - this.last > 30 ? 1 : -.5), 0, 20);
      if (this.slow > 14 && Q > .5) { Q = .5; this.slow = 0; }
    }
    this.last = t;
    if (this.freeze > 0) { this.freeze -= ms; ms = 0; }   // ヒットストップ（一瞬止める）
    var c = this.c, dt = ms / 16.7;
    c.setTransform(this.d, 0, 0, this.d, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    this.list = this.list.filter(function (it) {
      it.age += ms;
      if (it.age < 0) return true;
      if (it.age >= it.life) return false;
      c.save();
      c.globalCompositeOperation = it.add ? 'lighter' : 'source-over';
      it.draw(c, it.age / it.life, dt, it.age);
      c.restore();
      return true;
    });
    if (this.list.length) requestAnimationFrame(function (n) { me.tick(n); });
    else { this.run = false; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height); }
  };
  S.clear = function () { this.list = []; this.freeze = 0; };
  S.stop = function (ms) { this.freeze = Math.max(this.freeze, ms); };

  /* ─── 描くもの ─── */
  // 光のふくらみ
  S.glow = function (x, y, r, color, life, delay) {
    var g = glow(color);
    return this.add({ life: life || 320, delay: delay, add: true, draw: function (c, k) {
      var s = r * (.5 + .5 * out3(k)) * 2; c.globalAlpha = 1 - k; c.drawImage(g, x - s / 2, y - s / 2, s, s);
    } });
  };
  // 広がる輪（衝撃波）
  S.ring = function (x, y, r, color, o) {
    o = o || {};
    return this.add({ life: o.life || 380, delay: o.delay, add: true, draw: function (c, k) {
      var e = out3(k); c.globalAlpha = 1 - k; c.strokeStyle = color; c.lineWidth = (o.w || 16) * (1 - k) + .5;
      c.beginPath(); c.ellipse(x, y, r * e, r * e * (o.flat || 1), o.tilt || 0, 0, TAU); c.stroke();
    } });
  };
  // 当たった瞬間のギザギザの星
  S.star = function (x, y, r, color, o) {
    o = o || {};
    var n = o.n || 11, rot = rnd(0, TAU), pts = [], i;
    for (i = 0; i < n * 2; i++) pts.push(i % 2 ? rnd(.26, .4) : rnd(.68, 1.15));
    function path(c, s) {
      c.beginPath();
      for (var j = 0; j < pts.length; j++) { var a = rot + j / pts.length * TAU; c[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * pts[j] * s, y + Math.sin(a) * pts[j] * s); }
      c.closePath();
    }
    return this.add({ life: o.life || 210, delay: o.delay, draw: function (c, k) {
      var s = r * (k < .22 ? .4 + .6 * out3(k / .22) : 1 + (k - .22) * .22);
      c.globalAlpha = k < .5 ? 1 : 1 - (k - .5) / .5;
      c.fillStyle = color; path(c, s); c.fill();
      c.fillStyle = '#FFFFFF'; path(c, s * .6); c.fill();
    } });
  };
  // 火花（線）
  S.sparks = function (x, y, n, cols, o) {
    o = o || {}; n = Math.max(4, Math.round(n * Q));
    var ps = [], life = o.life || 620, g = o.g == null ? .24 : o.g, drag = o.drag || .92, i, a, v;
    for (i = 0; i < n; i++) {
      a = o.dir == null ? rnd(0, TAU) : o.dir + rnd(-1, 1) * (o.spread || .5);
      v = rnd(o.v0 || 3, o.v1 || 15);
      ps.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: rnd(1.2, o.w || 3.4), l: rnd(life * .4, life), c: cols[i % cols.length] });
    }
    return this.add({ life: life, delay: o.delay, add: true, draw: function (c, k, dt, age) {
      c.lineCap = 'round';
      for (var j = 0; j < ps.length; j++) {
        var p = ps[j]; if (age > p.l) continue;
        var d = Math.pow(drag, dt), f = 1 - age / p.l;
        p.vx *= d; p.vy = p.vy * d + g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        c.globalAlpha = f; c.strokeStyle = p.c; c.lineWidth = p.w * (.35 + .65 * f);
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 2.3, p.y - p.vy * 2.3); c.stroke();
      }
    } });
  };
  // 斬撃：三日月の形に、光が走る
  S.slash = function (x, y, len, ang, color, o) {
    o = o || {};
    var w = o.w || len * .06, bend = o.bend == null ? len * .13 : o.bend, N = 22, ca = Math.cos(ang), sa = Math.sin(ang);
    function shape(c, a, b, ww) {
      var i, s, px, py, hw, up = [], dn = [];
      for (i = 0; i <= N; i++) {
        s = a + (b - a) * i / N;
        px = (s - .5) * len; py = -Math.sin(Math.PI * s) * bend;
        hw = ww * Math.pow(Math.sin(Math.PI * clamp((i / N) * .92 + .04, 0, 1)), 1.4);
        up.push([px, py - hw]); dn.push([px, py + hw * .5]);
      }
      c.beginPath();
      up.concat(dn.reverse()).forEach(function (q, j) { var qx = x + q[0] * ca - q[1] * sa, qy = y + q[0] * sa + q[1] * ca; c[j ? 'lineTo' : 'moveTo'](qx, qy); });
      c.closePath(); c.fill();
    }
    return this.add({ life: o.life || 260, delay: o.delay, add: true, draw: function (c, k) {
      var head = out3(clamp(k / .42, 0, 1)), tail = Math.pow(clamp((k - .32) / .68, 0, 1), 1.6);
      if (head - tail < .01) return;
      c.globalAlpha = .5 * (1 - k * .5); c.fillStyle = color; shape(c, tail, head, w * 2.1);
      c.globalAlpha = 1; c.fillStyle = color; shape(c, tail, head, w * 1.15);
      c.fillStyle = '#FFFFFF'; shape(c, tail, head, w * .62);
    } });
  };
  // 破片（三角のかけら）
  S.shards = function (x, y, n, cols, o) {
    o = o || {}; n = Math.max(5, Math.round(n * Q));
    var ps = [], life = o.life || 900, i, a, v, s;
    for (i = 0; i < n; i++) {
      a = rnd(0, TAU); v = rnd(o.v0 || 3, o.v1 || 13); s = rnd(o.s0 || 5, o.s1 || 20);
      ps.push({ x: x + Math.cos(a) * rnd(0, o.r || 20), y: y + Math.sin(a) * rnd(0, o.r || 20), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, r: rnd(0, TAU), vr: rnd(-.25, .25),
        t: [[-s, rnd(-s, s) * .6], [s * rnd(.4, 1), -s * rnd(.3, .9)], [s * rnd(-.2, .6), s * rnd(.4, 1)]], c: cols[i % cols.length] });
    }
    return this.add({ life: life, delay: o.delay, draw: function (c, k, dt) {
      var d = Math.pow(.965, dt);
      c.globalAlpha = k < .6 ? 1 : 1 - (k - .6) / .4;
      ps.forEach(function (p) {
        p.vx *= d; p.vy = p.vy * d + .34 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        var cs = Math.cos(p.r), sn = Math.sin(p.r);
        c.fillStyle = p.c; c.beginPath();
        p.t.forEach(function (q, j) { c[j ? 'lineTo' : 'moveTo'](p.x + q[0] * cs - q[1] * sn, p.y + q[0] * sn + q[1] * cs); });
        c.closePath(); c.fill();
      });
    } });
  };
  // 切り抜いた絵のかけら（壁のブロックなど）。list: [{sx,sy,sw,sh,x,y,vx,vy,delay}]、img は canvas
  S.blocks = function (img, list, o) {
    o = o || {};
    var k0 = o.scale || 1, life = o.life || 1300;
    list.forEach(function (p) { p.r = 0; p.vr = p.vr == null ? rnd(-.16, .16) : p.vr; });
    return this.add({ life: life, delay: o.delay, draw: function (c, k, dt) {
      var d = Math.pow(.985, dt);
      c.globalAlpha = k < .72 ? 1 : 1 - (k - .72) / .28;
      list.forEach(function (p) {
        p.vx *= d; p.vy = p.vy * d + .5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        var w = p.sw / k0, h = p.sh / k0, z = 1 + k * .25;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(z, z); c.drawImage(img, p.sx, p.sy, p.sw, p.sh, -w / 2, -h / 2, w, h); c.restore();
      });
    } });
  };
  // 回る光の筋（ランクアップ・優勝）
  S.rays = function (x, y, r, color, o) {
    o = o || {}; var n = o.n || 14, rot = rnd(0, TAU), ws = [], i;
    for (i = 0; i < n; i++) ws.push(rnd(.05, .13));
    return this.add({ life: o.life || 1000, delay: o.delay, add: true, draw: function (c, k, dt) {
      rot += .006 * dt;
      var a = (k < .15 ? k / .15 : 1 - (k - .15) / .85) * (o.a || .5), R2 = r * (.7 + .3 * out3(k));
      var g = c.createRadialGradient(x, y, 0, x, y, R2); g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
      c.fillStyle = g; c.beginPath();
      for (var j = 0; j < n; j++) { var t = rot + j / n * TAU; c.moveTo(x, y); c.lineTo(x + Math.cos(t - ws[j]) * R2, y + Math.sin(t - ws[j]) * R2); c.lineTo(x + Math.cos(t + ws[j]) * R2, y + Math.sin(t + ws[j]) * R2); c.closePath(); }
      c.fill();
    } });
  };
  // 集中線（ふちから中心へ）
  S.lines = function (x, y, color, o) {
    o = o || {}; var n = Math.round((o.n || 46) * Q), hold = 0, ls = [], me = this, R0 = Math.max(me.w, me.h);
    function make() { ls = []; for (var i = 0; i < n; i++) ls.push([rnd(0, TAU), rnd(.006, .022), rnd(o.r0 || .3, (o.r0 || .3) + .28) * R0]); }
    make();
    return this.add({ life: o.life || 420, delay: o.delay, draw: function (c, k, dt) {
      hold += dt; if (hold > 3) { hold = 0; make(); }
      c.globalAlpha = (o.a || .75) * (k < .7 ? 1 : 1 - (k - .7) / .3); c.fillStyle = color; c.beginPath();
      ls.forEach(function (l) { var R2 = R0 * 1.2; c.moveTo(x + Math.cos(l[0]) * l[2], y + Math.sin(l[0]) * l[2]); c.lineTo(x + Math.cos(l[0] - l[1]) * R2, y + Math.sin(l[0] - l[1]) * R2); c.lineTo(x + Math.cos(l[0] + l[1]) * R2, y + Math.sin(l[0] + l[1]) * R2); c.closePath(); });
      c.fill();
    } });
  };
  // いなずま
  function zig(x1, y1, x2, y2, sway) {
    var pts = [[x1, y1], [x2, y2]], i, j;
    for (i = 0; i < 4; i++) {
      var nx = [pts[0]];
      for (j = 1; j < pts.length; j++) { var a = pts[j - 1], b = pts[j]; nx.push([(a[0] + b[0]) / 2 + rnd(-sway, sway), (a[1] + b[1]) / 2 + rnd(-sway, sway)], b); }
      pts = nx; sway *= .55;
    }
    return pts;
  }
  S.bolt = function (x1, y1, x2, y2, color, o) {
    o = o || {}; var pts = zig(x1, y1, x2, y2, Math.hypot(x2 - x1, y2 - y1) * .14);
    return this.add({ life: o.life || 170, delay: o.delay, add: true, draw: function (c, k) {
      c.lineJoin = 'round'; c.lineCap = 'round';
      [[o.w || 9, .35, color], [(o.w || 9) * .4, .9, color], [(o.w || 9) * .18, 1, '#FFFFFF']].forEach(function (z) {
        c.globalAlpha = z[1] * (1 - k); c.strokeStyle = z[2]; c.lineWidth = z[0]; c.beginPath();
        pts.forEach(function (q, j) { c[j ? 'lineTo' : 'moveTo'](q[0], q[1]); }); c.stroke();
      });
    } });
  };
  // 土けむり
  S.dust = function (x, y, n, color, o) {
    o = o || {}; n = Math.max(3, Math.round(n * Q)); var ps = [], g = glow(color), i;
    for (i = 0; i < n; i++) ps.push({ x: x + rnd(-8, 8), y: y + rnd(-4, 4), vx: rnd(o.vx0 == null ? -2 : o.vx0, o.vx1 == null ? 2 : o.vx1), vy: rnd(-1.1, -.1), s: rnd(14, o.s || 40) });
    return this.add({ life: o.life || 620, delay: o.delay, draw: function (c, k, dt) {
      c.globalAlpha = (o.a || .4) * (1 - k);
      ps.forEach(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(.95, dt); var s = p.s * (.5 + k); c.drawImage(g, p.x - s / 2, p.y - s / 2, s, s); });
    } });
  };
  // 紙吹雪
  S.confetti = function (n, cols, o) {
    o = o || {}; n = Math.round(n * Q); var ps = [], w = this.w, h = this.h, i;
    for (i = 0; i < n; i++) ps.push({ x: rnd(0, w), y: rnd(-h * .7, -10), vx: rnd(-.7, .7), vy: rnd(1.8, 4.6), r: rnd(0, TAU), vr: rnd(-.12, .12), s: rnd(0, TAU), w: rnd(4, 8), h: rnd(7, 13), c: cols[i % cols.length] });
    return this.add({ life: o.life || 4200, delay: o.delay, draw: function (c, k, dt) {
      c.globalAlpha = k < .8 ? 1 : 1 - (k - .8) / .2;
      ps.forEach(function (p) {
        p.s += .12 * dt; p.x += (p.vx + Math.sin(p.s) * .8) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(1, Math.abs(Math.cos(p.s)) * .9 + .1); c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
      });
    } });
  };
  // 1発：level 1＝小 2＝中 3＝大
  S.hit = function (x, y, color, level) {
    level = level || 1;
    this.glow(x, y, 60 + level * 45, color, 260 + level * 60);
    this.star(x, y, 34 + level * 30, color, { n: 9 + level * 2, life: 170 + level * 40 });
    this.ring(x, y, 50 + level * 50, '#FFFFFF', { w: 6 + level * 5, life: 300 + level * 60 });
    this.sparks(x, y, 10 + level * 14, [color, '#FFFFFF', '#FFE9A8'], { v1: 10 + level * 5, life: 480 + level * 120 });
  };

  /* ─── オーラ：キャラのうしろで燃える光（ずっと動くので、小さい canvas に粗く描いて軽くする） ─── */
  function Aura(cv) {
    this.cv = cv; this.c = cv.getContext('2d'); this.ps = []; this.on = false; this.cols = ['#9AA6C4']; this.n = 10; this.bolt = 0; this.seen = true;
    var me = this;
    if (global.IntersectionObserver) new IntersectionObserver(function (es) { me.seen = es[0].isIntersecting; if (me.seen) me.go(); }).observe(cv);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) me.go(); });
  }
  var A = Aura.prototype;
  // o: { cols:[下の色, 上の色…], n:炎の数, h:高さ(0〜1), bolt:いなずまの多さ(0〜1), cx, base }
  A.set = function (o) { this.cols = o.cols; this.n = o.n; this.hh = o.h || .8; this.bolt = o.bolt || 0; this.cx = o.cx == null ? .5 : o.cx; this.base = o.base == null ? .95 : o.base; this.wd = o.w || .5; this.go(); };
  A.start = function () { this.on = true; this.go(); };
  A.stop = function () { this.on = false; this.ps = []; if (this.c) this.c.clearRect(0, 0, this.cv.width, this.cv.height); };
  A.go = function () { if (this.on && this.seen && !document.hidden && !this.run) { this.run = true; this.last = 0; var me = this; requestAnimationFrame(function (t) { me.tick(t); }); } };
  A.tick = function (t) {
    var me = this;
    if (!this.on || !this.seen || document.hidden) { this.run = false; return; }
    requestAnimationFrame(function (n) { me.tick(n); });
    if (this.last && t - this.last < 31) return;   // 1秒に30コマで十分
    var dt = this.last ? Math.min(4, (t - this.last) / 16.7) : 1; this.last = t;
    var cw = this.cv.clientWidth, ch = this.cv.clientHeight, k = .5;
    if (!cw || !ch) return;
    if (this.cv.width !== Math.round(cw * k)) { this.cv.width = Math.round(cw * k); this.cv.height = Math.round(ch * k); }
    var c = this.c, W = this.cv.width, H = this.cv.height, want = Math.round(this.n * Q);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    while (this.ps.length < want) this.ps.push(this.seed(W, H, Math.random()));
    for (var i = this.ps.length - 1; i >= 0; i--) {
      var p = this.ps[i]; p.k += p.sp * dt;
      if (p.k >= 1) { if (this.ps.length > want) { this.ps.splice(i, 1); continue; } p = this.ps[i] = this.seed(W, H, 0); }
      p.x += (Math.sin(p.ph + p.k * 7) * .5 + p.lean) * dt * k; p.y -= p.v * dt * k;
      var f = Math.sin(Math.PI * Math.min(1, p.k * 1.15)), s = p.s * k * (1 - p.k * .55);
      c.globalAlpha = Math.max(0, f) * p.a;
      c.drawImage(glow(p.k < .45 ? this.cols[0] : this.cols[p.ci % this.cols.length]), p.x - s / 2, p.y - s * 1.1, s, s * 2.2);
    }
    if (this.bolt && Math.random() < this.bolt * .06 * dt) this.flash = { pts: zig(W * (this.cx + rnd(-.3, .3)), H * rnd(.05, .3), W * (this.cx + rnd(-.34, .34)), H * rnd(.6, .92), W * .12), a: 1 };
    if (this.flash) {
      var z = this.flash; z.a -= .16 * dt;
      if (z.a <= 0) this.flash = null;
      else [[4.5, .35], [1.3, 1]].forEach(function (q) { c.globalAlpha = z.a * q[1]; c.strokeStyle = q[1] === 1 ? '#FFFFFF' : me.cols[me.cols.length - 1]; c.lineWidth = q[0]; c.beginPath(); z.pts.forEach(function (o, j) { c[j ? 'lineTo' : 'moveTo'](o[0], o[1]); }); c.stroke(); });
    }
  };
  A.seed = function (W, H, k) {
    var u = rnd(-1, 1), y = H * this.base - Math.abs(u) * H * .06, v = rnd(1.4, 3.4) * (this.hh || .8) * (1.15 - Math.abs(u) * .5);
    return { x: W * (this.cx + u * this.wd * .5), y: y - k * v * 45 * .5, v: v, k: k, sp: rnd(.011, .02), s: rnd(46, 104), a: rnd(.18, .42), ph: rnd(0, TAU), lean: -u * .35, ci: Math.floor(rnd(1, 9)) };
  };

  /* ─── 画面のゆれ・光 ─── */
  function shake(el, amp, ms) {
    if (!el) return;
    var id = (el._shake = (el._shake || 0) + 1), t0 = performance.now();
    (function step(t) {
      if (el._shake !== id) return;
      var k = (t - t0) / ms;
      if (k >= 1) { el.style.transform = ''; return; }
      var a = amp * (1 - k) * (1 - k);
      el.style.transform = 'translate(' + (rnd(-1, 1) * a).toFixed(1) + 'px,' + (rnd(-1, 1) * a).toFixed(1) + 'px) rotate(' + (rnd(-1, 1) * a * .05).toFixed(2) + 'deg)';
      requestAnimationFrame(step);
    })(t0);
  }
  var flashAt = [];
  function flash(box, color, a, ms) {
    var now = performance.now(); flashAt = flashAt.filter(function (t) { return now - t < 1000; });
    if (flashAt.length >= 2 || !box) return false;
    flashAt.push(now);
    var d = document.createElement('div');
    d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:60;background:' + color + ';opacity:' + a;
    box.appendChild(d);
    var end = function () { d.remove(); };
    if (d.animate) { d.animate([{ opacity: a }, { opacity: 0 }], { duration: ms || 260, easing: 'ease-out', fill: 'forwards' }).onfinish = end; }
    setTimeout(end, (ms || 260) + 60);
    return true;
  }
  // 振動は、画面に一度さわったあとだけ（さわる前はブラウザが止めて、警告を出す）
  function buzz(p) { try { var u = navigator.userActivation; if (navigator.vibrate && (!u || u.hasBeenActive)) navigator.vibrate(p); } catch (e) {} }

  /* ─── 音 ───
     sounds/ の録音を、場面に合わせて重ねる（出どころと作り方は sounds/README.md）。
     ・音を出す設定の人だけ読みこむ（全部で約1.1MB。1回読めば端末に残る）。読めなかった音は、だまって飛ばす
     ・music() が流れているあいだ、play(名前, { beat:true }) は音楽の拍（16分音符）にそろえて鳴らす
     ・締めの音（SOLO）は、鳴っている音と音楽を引っこめて主役にする（数字＝引っこめる秒数） */
  var AC = null, out = null, mus = null, soundOn = false, lib = {}, live = [], song = null, loading = null, turn = 0, aim = 0;
  var S16 = 60 / 140 / 4;   // 16分音符の長さ（秒）。音楽は1分に140拍、16拍で1まわり
  var SND_DIR = ((document.currentScript || {}).src || '').replace(/[^\/]*$/, '') + 'sounds/', SND_V = '.mp3?v=1';   // 音を作り直したら数字を上げる（sw.js の SOUND_CACHE も）
  var BATTLE = 'ok go land bgm stab5 stab4 stab3 stab2 stab1 stab0 a-mnp a-fix a-term a-card a-new cut heavy rank fanfare whoosh'.split(' ');
  var OTHERS = 'crash1 crash2 crash3 triumph lose bed roll'.split(' ');
  var PEAK = { cut: 1, rank: 1.55, roll: 1.5 };   // せり上がる音が頂点になる秒。次の音は、ここにぴったり合わせる
  var SOLO = { cut: .2, heavy: .12, rank: .4, ok: .2, fanfare: .25, triumph: .25, lose: .3, roll: .6 };

  // 大きさの山：当たるたびに少しずつ大きく、とどめでいちばん大きく、締めの曲は堂々と
  var VOL = { bgm: .8, land: .95, stab0: .7, stab1: .75, stab2: .8, stab3: .86, stab4: .93, heavy: 1.3, rank: 1.15, fanfare: 1.35, triumph: 1.3, ok: 1.1, lose: 1.15 };

  function audio() {   // 鳴らす用意。さわる前はブラウザが止めているので、呼ばれるたびに起こす
    if (!soundOn) return null;
    if (!AC) {
      var K = global.AudioContext || global.webkitAudioContext;
      if (!K) return null;
      try { AC = new K(); } catch (e) { return null; }
      var lim = AC.createDynamicsCompressor();   // 音が重なっても割れないように、頭をおさえる
      lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .12;
      out = AC.createGain(); out.gain.value = .6;   // 全体の大きさ（動画サイトの音と同じくらい）
      out.connect(lim); lim.connect(AC.destination);
      mus = AC.createGain(); mus.connect(out);
    }
    if (AC.state !== 'running' && AC.resume) { var p = AC.resume(); if (p && p.catch) p.catch(function () {}); }
    return AC;
  }
  // 頭に入れてある目印（短いパルス）を探す。mp3 は機種によって頭に無音が付くので、これで正確な位置から鳴らす
  function headOf(b) {
    var d = b.getChannelData(0), n = Math.round(b.sampleRate * .07), m = 0, k = 0;
    for (var i = 0; i < n; i++) { var a = Math.abs(d[i]); if (a > m) { m = a; k = i; } }
    return (m > .3 ? k / b.sampleRate : .012) + .12;
  }
  function load() {   // 4つずつ、バトルで使うものから読む
    if (loading || !audio()) return;
    var q = BATTLE.concat(OTHERS).filter(function (n) { return !lib[n]; }); if (!q.length) return;
    function next() {
      var n = q.shift(); if (!n || !soundOn) return Promise.resolve();
      return fetch(SND_DIR + n + SND_V, { priority: 'low' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (a) { return new Promise(function (ok, ng) { var p = AC.decodeAudioData(a, ok, ng); if (p && p.catch) p.catch(ng); }); })
        .then(function (b) { lib[n] = { b: b, t: headOf(b) }; }).catch(function () {}).then(next);
    }
    loading = Promise.all([next(), next(), next(), next()]).then(function () { loading = null; });
  }
  function until(test, ms) {   // test が通るまで待つ。長くても ms だけ
    var end = Date.now() + ms;
    return new Promise(function (ok) { (function look() { if (test() || Date.now() >= end) ok(); else setTimeout(look, 30); })(); });
  }
  function drop(v, t, sec) { v.g.gain.setTargetAtTime(0, t, sec / 4); try { v.s.stop(t + sec * 1.5); } catch (e) {} }
  function quiet(t, sec) { live.forEach(function (v) { drop(v, t, sec); }); if (song) { drop(song, t, sec); song = null; } }
  function voice(n, t, vol, to) {
    var s = AC.createBufferSource(), g = AC.createGain(), v = { n: n, s: s, g: g };
    s.buffer = lib[n].b; g.gain.value = vol * (VOL[n] || 1); s.connect(g); g.connect(to);
    s.onended = function () { var i = live.indexOf(v); if (i >= 0) live.splice(i, 1); g.disconnect(); };
    return v;
  }
  // o.vol＝大きさ、o.beat＝音楽の拍にそろえる、o.wait＝まだ鳴らせないとき（読みこみ中・さわった直後）に待ってよいミリ秒
  function play(n, o) {
    o = o || {};
    if (!soundOn || document.hidden || !audio()) return;
    if (AC.state !== 'running' || !lib[n]) {   // 遅れて鳴るとおかしいので、待つのは頼まれたときだけ
      var id = turn, end = o.end || (o.wait ? Date.now() + o.wait : 0);
      if (Date.now() < end) setTimeout(function () { if (id === turn) play(n, { vol: o.vol, end: end }); }, 40);
      return;
    }
    var now = AC.currentTime, t = now + .012, kind = n.replace(/^(stab|a-|crash).*/, '$1');
    if (o.beat && song) t = Math.max(song.t + Math.round((now + .01 - song.t) / S16) * S16, now + .003);
    else if (Math.abs(aim - t) < .08) t = Math.max(aim, now + .003);
    if (SOLO[n]) { aim = t + (PEAK[n] || 0); turn++; quiet(t, SOLO[n]); }
    else live.forEach(function (v) { if (v.kind === kind && kind !== n) drop(v, t, .3); });   // 同じ仲間の前の音は、次が鳴ったら引く（和音がにごらない）
    if (song && kind !== n) { mus.gain.cancelScheduledValues(t); mus.gain.setTargetAtTime(.6, t, .008); mus.gain.setTargetAtTime(1, t + .12, .08); }   // 当たった瞬間だけ、音楽を下げる
    var v = voice(n, t, o.vol || 1, out); v.kind = kind; live.push(v); v.s.start(t, lib[n].t);
  }
  function music(n) {   // くり返す音楽。拍の頭は、いまから0.04秒あと（画面の動きが少し遅れても、当たりの音を拍に間に合わせるため）
    turn++; if (!soundOn || document.hidden || !audio() || AC.state !== 'running' || !lib[n]) return;
    var t = AC.currentTime + .04, a = lib[n].t; if (song) drop(song, t, .1);
    song = voice(n, t, 1, mus); song.t = t; mus.gain.cancelScheduledValues(0); mus.gain.setValueAtTime(1, AC.currentTime);
    song.s.loop = true; song.s.loopStart = a; song.s.loopEnd = a + S16 * 64; song.s.start(t, a); song.s.stop(t + 40);   // 止め忘れても40秒で終わる
  }
  function stop(sec) { turn++; if (AC) quiet(AC.currentTime, sec || .02); }
  // iPhone は、画面にさわったときでないと音を始められない。さわるたびに確かめる
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { if (soundOn) audio(); }, { passive: true }); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(0); else if (AC) audio(); });

  global.PowerFX = {
    Stage: Stage, Aura: Aura, shake: shake, flash: flash, buzz: buzz, rgba: rgba, rnd: rnd, pick: pick,
    S16: S16, play: play, music: music, stop: stop,
    setSound: function (v) { if (!v) stop(.05); soundOn = !!v; load(); },
    ready: function (ms) { load(); return until(function () { return !soundOn || !AC || !loading || BATTLE.every(function (n) { return lib[n]; }); }, ms); },   // バトルの音がそろうまで
    wake: function (ms) { audio(); return until(function () { return !soundOn || !AC || AC.state === 'running'; }, ms); },   // 音が出せるようになるまで
    locked: function () { return soundOn && !!AC && AC.state !== 'running'; },   // 音を出す設定なのに、まださわっていないので鳴らせない
    quality: function () { return Q; }
  };
})(this);
