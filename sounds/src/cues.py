# 戦闘力の音：譜面（旋律はすべて自作）。1つの関数＝1つの音。群れごとに stems/ へ書き出す（まとめは mixdown.py）
import sys
from inst import *

def fp(t, d, a=0., dip=-5., end=-1.):   # 強く入って、すっと引き、また押し出す
    return ((t, a), (t + .07, a), (t + min(.3, d * .5), a + dip), (t + d, a + end))
def fade(t, d, a=0., b=-6.): return ((t, a), (t + d, b))

STAB = [(62, 'm'), (65, 'M'), (67, 'm'), (69, 'm'), (70, 'M'), (72, 'M')]   # 当たるたびに1段ずつ上がる：Dm→F→Gm→Am→B♭→C→（とどめで D）
def stab(k):
    s = Score(1.7, 20 + k); R, q = STAB[k]; th = 3 if q == 'm' else 4; e = k / 5
    with s.on('mel'): brass(s, (R + 7, R + 12) if k < 3 else (R + 7, R + th), (R,), (), (), 0, .24, 0, fade(0, .3), rel=.2)
    brass(s, (R + th,), (R - 5,), (R - 12, R - 5), (R - 24,), 0, .22, 0, fade(0, .3), rel=.2)
    for m in (R + 12, R + 7, R): spicc(s, m, 0, 0)
    s.note('vcs', R - 12, 0, .2, 2, n=3); s.note('cbs', R - 24, 0, .25, 4, n=2)
    taiko(s, 0, 3 + e, 8); s.perc(BD[k % 3], 0, 2, -3, 0, -5, 1.4); timp(s, R - 12 if R < 69 else R - 24, 0, 2); snare(s, 0, -4 + 2 * e); sub(s, 0, -5 + 2 * e, 88, 46, .8); cymbal(s, 0, -10 + 5 * e, 1.4, k)
    return s

def go():      # 飛びこんでくる：0.56秒かけて頂点へ
    s = Score(.62, 31); T = .555; s.put(sweep(T, ((0, 240), (.7, 1300), (1, 4200)), .8, ((0, 0), (.45, .22), (.9, 1), (1, .8)), 3), 0, 0, 0, -9); revcym(s, T, T, 1, 2); revcym(s, T, T, -2, 0, -4)
    for m in (50, 57, 62, 69, 74): s.note('vct' if m < 55 else 'vat' if m < 66 else 'vnt', m, .0, T - .03, 0, n=3, rel=.04, curve=((0, -16), (T, 2)))
    timproll(s, 50, 0, T, -12, 4); timproll(s, 45, 0, T, -14, 3); snroll(s, .1, T, -18, -3); x, _ = prep(SPI + 'ambi_swoosh.flac', 'long'); s.put(x[:, int(.35 * SR):int(.95 * SR)], T - .58, -3, 0, -10)
    return s

def land():    # 着地：太鼓の群れと低い金管
    s = Score(2.2, 32); taiko(s, 0, 5, 12); sub(s, 0, 1, 100, 40, 1.3)
    for i, p in enumerate(BD): s.perc(p, .005 * i, 3, -2 - i, (-.3, .3, 0)[i], -4, 1.8)
    brass(s, (62, 69), (57, 62), (38, 45, 50), (26, 38), 0, .5, 0, fade(0, .6), rel=.4); braam(s, (26, 38, 45), 0, .7, 0, 2.6, fade(0, .8, 0, -8)); s.note('cb', 26, 0, .8, 2, n=2); s.note('vc', 38, 0, .7, 0, n=3); cymbal(s, 0, -2, 2.1, 1); timp(s, 50, 0, 2); timp(s, 38, .004, 2); snare(s, 0, -3)
    return s

LOOP = int(round(16 * B * SR))
def bgm():     # バトル中に回す音楽：4小節（16拍）
    s = Score(16 * B + 3.2, 40); st = B / 4
    acc = [{0: 62, 3: 65, 6: 64, 8: 62, 11: 69, 14: 65}, {0: 62, 3: 65, 6: 67, 8: 69, 11: 67, 14: 65}, {0: 62, 3: 65, 6: 64, 8: 62, 11: 70, 14: 69}, {0: 67, 3: 65, 6: 64, 8: 65, 11: 64, 14: 61}]
    tk = [{0: 5, 3: -1, 6: 2, 8: 3, 11: -1, 12: 2, 14: 0}, {0: 4, 3: -1, 6: 2, 8: 3, 10: 0, 12: 3, 13: -3, 14: 1, 15: -2}, {0: 4, 3: -1, 6: 2, 8: 3, 11: -1, 12: 2, 14: 0}, {0: 4, 3: 0, 6: 2, 8: 3, 10: 1, 11: 0, 12: 3, 13: 1, 14: 2, 15: 3}]
    for b in range(4):
        for i in range(16):
            t = (b * 16 + i) * st; hot = i in acc[b]; m = acc[b].get(i, 57)
            with s.on('mel' if hot else 'str'): spicc(s, m, t, 2 if hot else -5)
            if hot:
                with s.on('mel'): spicc(s, m + 12, t, -1)
            if i % 2 == 0: s.note('vcs', 50 if i % 4 else 38, t, .15, 2 if i in (0, 6, 12) else -1, n=3); s.note('cbs', 38, t, .16, 4 if i in (0, 6, 12) else 0, n=2)
            if i in tk[b]: taiko(s, t, tk[b][i], 7 if tk[b][i] > 0 else 4)
            elif i % 2: tick(s, t, -8)
            if i in (4, 12): snare(s, t, -4, 3)
        t0 = b * 4 * B; hi = b in (1, 3)
        for j, (u, d) in enumerate(((0, 1.4), (1.5, 1.4), (3, .9))):   # 低い金管が「ダーン、ダーン、ダン」と刻む
            brass(s, (), (57, 62) if hi else (57,), (38, 45, 50), (38,), t0 + u * B, d * B, -4 + hi * 1.5, fp(t0 + u * B, d * B, 0, -6, -4), 1, True, .15)
        choir(s, ((57, 0, 4 * B), (62, 0, 4 * B), (69, 0, 4 * B)), t0, -8, ((t0, -4 if hi else -9), (t0 + 4 * B, 2 if hi else -4)), rel=.3)
        if b in (0, 2): s.perc(BD[b // 2], t0, 3, -3, 0, -5, 1.8); sub(s, t0, -2, 84, 41, 1.1)
    cymbal(s, 0, -5, 2.6, 2); cymroll(s, 8 * B, -8); cymroll(s, 16 * B, -4); timproll(s, 45, 14 * B, 16 * B, -12, 1)
    return s

def cut():     # 必殺技のため：ちょうど1.00秒で頂点になって、息をのむ
    s = Score(1.03, 50); E = .975
    s.put(blade(.8, 1.0, 4), .0, 0, -.1, -7, 1.3); s.put(sweep(.3, ((0, 900), (.35, 5200), (1, 1500)), .8, ((0, .2), (.3, 1), (1, 0)), 8), 0, 0, -.2, -8, 1.3); taiko(s, 0, 2, 7); sub(s, 0, -4, 80, 42, .5)
    revcym(s, E, .95, 1, 2, -1); revcym(s, E, .9, -2, 0, -5); s.put(sweep(E - .1, ((0, 180), (.6, 900), (1, 6000)), .75, ((0, 0), (.4, .15), (.92, 1), (1, .85)), 9), .1, 0, 0, -9)
    timproll(s, 50, .06, E, -12, 6); timproll(s, 45, .06, E, -13, 5); snroll(s, .2, E, -18, 1)
    for m, v in ((50, 'vct'), (57, 'vat'), (62, 'vat'), (69, 'vnt'), (74, 'vnt'), (81, 'vnt')):   # 弦が滑り上がる
        q = Score(1.4, m); q.note(v, m, 0, 1.3, 0, n=3); L = int((E - .06) * SR); u = np.arange(L) / L; pos = np.cumsum(2 ** ((u ** 2.2) * 7 / 12)); Q = q.dry; y = np.vstack([np.interp(pos, np.arange(q.n), Q[c]) for c in (0, 1)]); y[:, -300:] *= np.linspace(1, 0, 300); s.put(y, .06, -2, SEAT[v][0], -7, 1.2, 0, ((.06, -14), (E, 2)), 'str')
    choir(s, ((62, 0, .9), (69, 0, .9), (74, 0, .9)), .06, -3, ((.06, -16), (E, 3)), rel=.02)
    return s

def heavy():   # とどめ：全員で一撃 → 長い余韻
    s = Score(4.2, 60); taiko(s, 0, 7, 12); taiko(s, .016, 3, 9, -3)
    for i, p in enumerate(BD): s.perc(p, .004 * i, 5, -3 - 1.5 * i, (-.35, .35, 0)[i], -2, 2.6)
    for i, p in enumerate(BDN): s.perc(p, .003, 3, -4, (-.5, .5)[i], -2, 2.6)
    sub(s, 0, 5, 112, 36.7, 2.2, 2.8); sub(s, 0, -2, 150, 55, .8, 3); c = ((0, 2), (.1, 1), (.38, -5), (1.0, -9), (2.2, -18)); ch = ((0, 0), (.25, 1), (1.4, -3), (2.8, -13))
    braam(s, (26, 38, 45, 50), 0, 2.0, 2, 3.4, c, 3200)
    with s.on('mel'): brass(s, (69, 74, 81), (62, 69), (), (), 0, 1.6, 0, c, 1, True, .7)
    brass(s, (), (57,), (38, 45, 50, 57), (26, 38), 0, 1.6, 0, c, 1, True, .7); choir(s, tuple((m, 0, 2.4) for m in (50, 57, 62, 69, 74)), 0, 2, ch, rel=.6); tutti(s, (50, 57, 62, 69, 74, 81), 0, 1.6, -3, 26, c, True, .7)
    cymbal(s, 0, 2, 3.6, 0); cymbal(s, .01, -1, 3.4, 2, -2); gong(s, 0, -1, 3.8, -4); timp(s, 38, 0, 5, sec=3); timp(s, 50, .003, 4, sec=2.4); snare(s, 0, 1, 5); s.put(rubble(1.1, 60, 5, 200, 1800, .3), .05, -8, 0, -8, 1.3); s.perc(RIM[0], 0, -6, -5, 0, -8, .4)
    return s

def rank():    # ランク到達：B♭→C と せり上がって、次のファンファーレへ渡す
    h = .775; s = Score(2.5, 70)
    for t, tp, hn, tb, tu, ch, lo, k in ((0, (77, 74), (62, 65), (46, 53, 58), 34, (58, 65, 70, 74, 77), 34, 0), (h, (79, 76), (64, 67), (48, 55, 60), 36, (60, 67, 72, 76, 79), 36, 1)):
        d = h - .03 + .25 * k; c = fp(t, d, 0, -6, 1 + k); r = .1 + .4 * k
        with s.on('mel'): brass(s, tp, hn, (), (), t, d, k, c, 1, True, r)
        brass(s, (tp[1] - 4 + k,), (), tb, (tu,), t, d, 0, c, 1, True, r); s.note('cb', tu, t, d, 3, n=2, rel=r, curve=c); s.note('vc', tu + 12, t, d, 1, n=3, rel=r, curve=c)
        choir(s, tuple((m, 0, h + .3 * k) for m in ch), t, k, c, rel=r); tutti(s, ch, t, h + .2 * k, -2 + k, None, c, True, r); taiko(s, t, 5, 10); s.perc(BD[k], t, 3, -3, 0, -4, 1.6); sub(s, t, -1, 90, 41, 1.); cymbal(s, t, -2 + 2 * k, 1.9, k); timp(s, lo + 12, t, 4)
        for i, u in enumerate((.5, .75) if k == 0 else (.375, .5, .625, .75, .875)): taiko(s, t + h * u, -1 + i * (2 - k), 6)
    timproll(s, 48, h, 2 * h, -8, 5); snroll(s, h, 2 * h, -16, -2); cymroll(s, 2 * h, 1); s.perc('Percussion/BellTree_Stroke3_v1_Sum.wav', .1, -8, 0, .3, -6, 2.2, 1, 'long', bus='fx')
    return s

MEL = [(0, 1.5, 74), (1.5, .5, 69), (2, .5, 74), (2.5, .5, 76), (3, 1, 78), (4, 1.5, 77), (5.5, .5, 74), (6, 1.5, 79), (7.5, .5, 76)]
BELL = {62: ('Percussion/TB_hit_C4_v4_rr1.wav', 2), 69: ('Percussion/TB_hit_G4_v4_rr1.wav', 2), 74: ('Percussion/TB_hit_C5_v4_rr1.wav', 2), 58: ('Percussion/TB_hit_C4_v4_rr1.wav', -2), 70: ('Percussion/TB_hit_C5_v4_rr1.wav', -2)}
def theme(s, b, mel, sec2, chords, end, hold):
    """旋律（トランペット＋8度下のホルン＋8度上のバイオリン）、対旋律、和音、低音、合唱、ティンパニ"""
    for t, d, m in mel:
        f = t >= end; dd = hold if f else d * b * (.9 if d > .5 else .82); r = .45 if f else .1; c = fp(t * b, dd, .5, -4, 2) if f else ((t * b, 1), (t * b + .12, 0), (t * b + dd, -2.5))
        with s.on('mel'): brass(s, (m,), (m - 12,), (), (), t * b, dd, 1 + min(1.5, t * .12), c, 1, True, r); s.note('vn', min(m + 12, 88), t * b, dd, -5, n=3, rel=r, curve=c); s.note('vn', m, t * b, dd, -3, n=3, rel=r, curve=c)
    for t, d, m in sec2: f = t >= end; dd = hold if f else d * b * .88; brass(s, (m,), (), (), (), t * b, dd, -1, fp(t * b, dd, 0, -5, 1 if f else -2), 0, True, .4 if f else .12)
    for t, d, tb, tu, ch in chords:
        f = t >= end; dd = hold if f else d * b * .92; r = .45 if f else .12; c = fp(t * b, dd, 0, -5.5, 2 if f else -1)
        brass(s, (), (), tb, (tu,), t * b, dd, 0, c, 1, True, r); s.note('cb', tu if tu >= 28 else tu + 12, t * b, dd, 4, n=2, rel=r, curve=c); s.note('vc', tu + 12, t * b, dd, 2, n=3, rel=r, curve=c); s.note('vcs', tu + 12, t * b, .2, 3, n=3); s.note('cbs', tu + 12 if tu < 28 else tu, t * b, .2, 4, n=2)
        choir(s, tuple((m, 0, dd) for m in ch), t * b, f, c, rel=r); tutti(s, [m for m in ch if m < 75], t * b, dd, -3, None, c, True, r); timp(s, (tu + 12 if tu < 42 else tu), t * b, 4, sec=1.6)
def button(s, t):   # 最後の「ドン！」
    with s.on('mel'): brass(s, (74, 78, 81), (62, 69), (), (), t, .26, 2, fade(t, .3), 1, True, .3)
    brass(s, (), (), (38, 50, 57, 62), (26, 38), t, .26, 1, fade(t, .3), 1, True, .3); s.note('cbs', 38, t, .3, 5, n=2); s.note('vcs', 38, t, .3, 4, n=3); [spicc(s, m, t, 1) for m in (62, 69, 74, 81, 86)]
    taiko(s, t, 8, 12); s.perc(BD[0], t, 5, -3, 0, -2, 1.8); s.perc(BD[1], t + .004, 4, -4, 0, -2, 1.8); sub(s, t, 3, 100, 37, 1.6); timp(s, 50, t, 5); timp(s, 38, t, 4); cymbal(s, t, 1, 1.8, 1); snare(s, t, 0, 5)
def fanfare():   # バトルの締め（ニ長調・140BPM・3小節＋終止＋最後の一打）
    b = B; H = 3.55 * b; s = Score(16 * b + 1.75, 80)
    theme(s, b, MEL + [(8, 2, 81), (10, 1, 83), (11, 1, 85), (12, 4, 86)], [(0, 1.5, 69), (2, 1, 69), (3, 1, 74), (4, 1.5, 74), (6, 1.5, 76), (8, 2, 78), (10, 1, 79), (11, 1, 81), (12, 4, 81), (12, 4, 78)],
          [(0, 2, (50, 57, 62), 38, (62, 66, 69, 74)), (2, 2, (50, 57, 62), 38, (62, 66, 69, 74)), (4, 2, (46, 53, 58, 62), 34, (58, 62, 65, 70, 74)), (6, 2, (48, 55, 60, 64), 36, (60, 64, 67, 72, 76)), (8, 2, (50, 57, 62), 42, (62, 66, 69, 74)), (10, 1, (55, 59, 62), 43, (62, 67, 71, 74)), (11, 1, (45, 52, 57, 61), 33, (61, 64, 69, 73)), (12, 4, (38, 45, 50, 57, 62), 26, (62, 66, 69, 74, 78, 81))], 12, H)
    run = [74, 78, 81, 78, 74, 78, 81, 86] * 2 + [70, 74, 77, 74, 77, 74, 70, 74] + [72, 76, 79, 76, 79, 76, 72, 76] + [74, 78, 81, 78, 81, 86, 81, 78] + [79, 83, 86, 83, 81, 83, 85, 86]
    for i, m in enumerate(run): spicc(s, m, i * b / 4, -3 if i % 4 else 0)
    for t, g in ((0, 6), (1.5, 2), (2, 3), (3, 3), (3.5, 2), (4, 5), (5.5, 2), (6, 4), (7, 2), (7.25, 0), (7.5, 2), (7.75, 3), (8, 5), (9, 1), (9.5, 2), (10, 4), (10.5, 2), (11, 4), (11.25, 1), (11.5, 3), (11.75, 4), (12, 8)): taiko(s, t * b, g, 11 if g >= 5 else 7)
    for t, g, k in ((0, 0, 0), (4, -3, 2), (8, -2, 1), (12, 3, 0)): cymbal(s, t * b, g, 3.0 if t == 12 else 2.2, k); sub(s, t * b, -1 if t < 12 else 3, 92, 38, 1.4); s.perc(BD[k % 3], t * b, 4, -3, 0, -4, 1.7)
    for i in range(8): snare(s, (11 + i / 8) * b, -9 + i * .9, 2)
    timproll(s, 45, 10 * b, 12 * b, -8, 5); cymroll(s, 12 * b, 0); timproll(s, 50, 12.4 * b, 15.8 * b, -8, 5); cymroll(s, 15.9 * b, -1); snroll(s, 14 * b, 15.8 * b, -18, -3); gong(s, 12 * b, -6, 3.2)
    for m in (62, 69, 74): s.perc(BELL[m][0], 12 * b, -3, BELL[m][1], .4, -6, 3, 1.6, bus='fx')
    button(s, 16 * b); return s

def triumph():   # 壁の突破・1位の発表：同じ旋律を大きく（120BPM・4小節＋終止＋最後の一打）
    b = .5; H = 3.6 * b; s = Score(20 * b + 1.95, 90)
    theme(s, b, MEL + [(8, 1.5, 81), (9.5, .5, 78), (10, 1, 83), (11, .5, 81), (11.5, .5, 79), (12, 1.5, 82), (13.5, .5, 81), (14, 1.5, 84), (15.5, .5, 84), (16, 4, 86)], [(0, 1.5, 69), (2, 1, 69), (3, 1, 74), (4, 1.5, 74), (6, 1.5, 76), (8, 2, 78), (10, 2, 79), (12, 2, 77), (14, 2, 79), (16, 4, 81), (16, 4, 78)],
          [(0, 2, (50, 57, 62), 38, (62, 66, 69, 74)), (2, 2, (50, 57, 62), 38, (62, 66, 69, 74)), (4, 2, (46, 53, 58, 62), 34, (58, 62, 65, 70, 74)), (6, 2, (48, 55, 60, 64), 36, (60, 64, 67, 72, 76)), (8, 2, (50, 57, 62), 42, (62, 66, 69, 74, 78)), (10, 2, (55, 59, 62), 43, (62, 67, 71, 74, 79)), (12, 2, (46, 53, 58, 62), 34, (62, 65, 70, 74, 77)), (14, 2, (48, 55, 60, 64), 36, (64, 67, 72, 76, 79)), (16, 4, (38, 45, 50, 57, 62), 26, (62, 66, 69, 74, 78, 81))], 16, H)
    ar = {0: (74, 78, 81, 86), 4: (70, 74, 77, 82), 6: (72, 76, 79, 84), 8: (74, 78, 81, 86), 10: (74, 79, 83, 86), 12: (74, 77, 82, 86), 14: (76, 79, 84, 88)}
    for i in range(64): a = ar[max(k for k in ar if k <= i / 4)]; spicc(s, a[(0, 1, 2, 3, 2, 1, 2, 1)[i % 8]], i * b / 4, -3.5 if i % 4 else -.5)
    for j in range(4):
        for t, g in ((0, 5), (1.5, 2), (2, 3), (3, 3), (3.5, 2), (3.75, 1)): taiko(s, (j * 4 + t) * b, g + .5 * j, 11 if t == 0 else 7)
        cymbal(s, j * 4 * b, -1, 2.6, j); sub(s, j * 4 * b, 0, 92, 40, 1.4); s.perc(BD[j % 3], j * 4 * b, 4, -3, 0, -4, 1.8)
    for i in range(12): snare(s, (14.5 + i / 8) * b, -9 + i * .7, 2)
    taiko(s, 16 * b, 9, 12); cymbal(s, 16 * b, 3, 3.4, 0); cymbal(s, 16 * b + .01, 0, 3.2, 2, -2); sub(s, 16 * b, 4, 100, 36.7, 2.0); gong(s, 16 * b, -3, 3.5); s.perc(BD[1], 16 * b, 6, -4, 0, -3, 2.2)
    timproll(s, 48, 14 * b, 16 * b, -8, 5); cymroll(s, 8 * b, -4); cymroll(s, 16 * b, 1); timproll(s, 50, 16.4 * b, 19.8 * b, -8, 5); cymroll(s, 19.9 * b, 0); snroll(s, 18 * b, 19.8 * b, -18, -2)
    for t, ms in ((0, (62, 74)), (4, (58, 70)), (8, (62, 74)), (12, (58, 70)), (16, (62, 69, 74))):
        for m in ms: s.perc(BELL[m][0], t * b, -5 if t < 16 else -1, BELL[m][1], .4, -6, 2.2 if t < 16 else 3.6, 1.4, bus='fx')
    button(s, 20 * b); return s

def ok():      # 音を出すにしたとき・小さな更新：「ジャ、ジャーン」
    s = Score(2.7, 100); b = B / 2
    with s.on('mel'): brass(s, (76, 72), (64,), (), (), 0, b * .7, -1, rel=.06)
    brass(s, (), (60,), (48, 55), (36,), 0, b * .7, -1, rel=.06); taiko(s, 0, 1, 7); timp(s, 48, 0, 2); tutti(s, (60, 67, 72, 76), 0, b * .8, -5, 36, None, False, .06); snare(s, 0, -7)
    c = ((b, 1), (b + .15, 0), (b + .9, -5), (b + 1.6, -12))
    with s.on('mel'): brass(s, (81, 78), (66, 69), (), (), b, .95, 1, c, 1, True, .6)
    brass(s, (74,), (62,), (50, 57, 62), (38,), b, .95, 0, c, 1, True, .6); choir(s, tuple((m, 0, 1.3) for m in (62, 66, 69, 74, 78)), b, -1, c, rel=.6); tutti(s, (62, 69, 74, 78), b, 1.1, -3, 38, c, True, .6); taiko(s, b, 5, 11); s.perc(BD[0], b, 3, -3, 0, -4, 1.6); timp(s, 50, b, 4); sub(s, b, 0, 90, 40, 1.1); cymbal(s, b, -2, 2.4, 0); snare(s, b, -4)
    return s

def crash(k):  # 壁をこわす（1人1発）：石＋太鼓。k＝大きさ
    s = Score(1.5 + .25 * k, 110 + k); taiko(s, 0, 3 + 2 * k, 7 + 2 * k); s.put(rubble(.9 + .3 * k, 70 + 40 * k, 6 + k, 240 - 40 * k, 2600, .2 + .08 * k), .004, 2, 0, -8, 1.3); s.put(sweep(.35, ((0, 2600), (1, 500)), 1.3, ((0, 1), (.15, .7), (1, 0)), 12 + k), 0, 0, 0, -8, 1.2)
    s.perc('Percussion/BrakeDrum1_Hammer_v3_Sum.wav', 0, -8, -7 - k, .2, -8, .6); s.perc(BD[k], .003, 3 + k, -3 - k, 0, -4, 1.5); sub(s, 0, -2 + 3 * k, 95, 42 - 2 * k, .8 + .2 * k)
    if k == 2: gong(s, 0, -6, 1.9, -5); cymbal(s, 0, -6, 1.7, 1)
    return s

def roll():    # 1位の前のため：ちょうど1.50秒で頂点
    s = Score(1.53, 120); E = 1.485; snroll(s, 0, E, -11, 3); timproll(s, 45, 0, E, -10, 6); timproll(s, 50, .4, E, -14, 5); revcym(s, E, 1.3, 0, 2); revcym(s, E, 1.1, -3, 1, -3); cymroll(s, E, 0)
    for m, v in ((45, 'vct'), (57, 'vat'), (61, 'vat'), (64, 'vat'), (69, 'vnt'), (73, 'vnt'), (76, 'vnt'), (81, 'vnt')): s.note(v, m, 0, E, -3, n=3, rel=.03, curve=((0, -13), (E, 2)))
    brass(s, (), (57, 61), (45, 52, 57), (33,), .1, E - .1, -2, ((0, -14), (E * .6, -5), (E, 2)), 1, False, .03); choir(s, ((57, 0, E), (64, 0, E), (69, 0, E), (73, 0, E)), 0, -3, ((0, -14), (E, 2)), rel=.03)
    return s

def bed():     # 結果発表の幕が上がるまで：低い弦のざわめきと、心臓の音
    s = Score(6.4, 130); E = 5.6; c = ((0, -12), (.6, -6), (4.2, 1), (E, 1))
    s.note('cbt', 38, 0, E, 3, n=2, rel=.6, curve=c); s.note('vct', 38, 0, E, 1, n=3, rel=.6, curve=c); s.note('vct', 45, 0, E, -1, n=3, rel=.6, curve=c); s.note('vat', 57, 0, E, -4, n=3, rel=.6, curve=c); s.note('vnt', 81, 0, E, -10, n=3, rel=.6, curve=c); s.note('vnt', 82, 1.9, E - 1.9, -11, n=3, rel=.6, curve=((1.9, -14), (4.2, 1), (E, 1)))
    s.note('tu', 38, .3, E - .3, -3, n=2, rel=.6, atk=.8, curve=c); choir(s, ((50, 0, E), (57, 0, E)), 0, -5, c, rel=.6, atk=1.2); s.perc(M_ + 'Gong/gong_hit_mf.wav', 0, -5, -5, 0, -4, 4.5, 3, 'long', bus='cym')
    for i in range(6):
        t = .1 + i * .86
        for d, g in ((0, 0), (.24, -4)): s.perc(BD[0], t + d, 2 + g + i * .5, -6, 0, -6, .9, .6, lp=420)
        sub(s, t, -6 + i * .5, 70, 45, .5)
    return s

def lose():    # 壁がまだ残っているとき：次へ続く終わり方（レ短調→ラで止める）
    s = Score(4.3, 140); h = 1.15; c1 = fp(0, h, 0, -4, -2); c2 = ((h, 0), (h + .4, -4), (h + 1.2, -4), (h + 2.2, -12)); tutti(s, (50, 57, 62, 65), 0, h - .05, 0, 38, c1, True, .2); tutti(s, (49, 57, 61, 64), h, 1.9, 0, 33, c2, True, .9)
    with s.on('mel'): brass(s, (65,), (65,), (), (), 0, h - .1, 0, c1, 1, True, .15); brass(s, (64,), (64,), (), (), h, 1.6, 0, c2, 1, True, .8)
    brass(s, (), (57,), (38, 45, 50), (38,), 0, h - .1, 0, c1, 1, True, .2); brass(s, (), (57, 61), (45, 49, 52), (33,), h, 1.6, 0, c2, 1, True, .8); choir(s, ((57, 0, h), (62, 0, h), (65, 0, h)), 0, -3, c1, rel=.2); choir(s, ((57, 0, 1.8), (61, 0, 1.8), (64, 0, 1.8)), h, -3, c2, rel=.8)
    taiko(s, 0, 4, 9); timp(s, 50, 0, 4); taiko(s, h * .75, 0, 5); taiko(s, h, 4, 9); timp(s, 45, h, 4, sec=2.4); timproll(s, 45, h + .1, h + 1.9, -3, -16); cymbal(s, h, -8, 2.5, 1); sub(s, 0, -3, 84, 41, 1.); sub(s, h, -3, 84, 41, 1.2)
    return s

# ── 技ごとの効果音（画面の絵に合わせる）──
def a_mnp():   # 斬撃：風切り→刃鳴り
    s = Score(1.05, 150); s.put(sweep(.2, ((0, 900), (.6, 6500), (1, 2600)), .75, ((0, .1), (.55, 1), (1, 0)), 21), 0, 4, -.3, -9, 1.4); s.put(blade(.85, 1.05, 6), .045, 0, .15, -6, 1.3); s.perc('Percussion/Anvil_Hit1_v3_Sum.wav', .045, -6, 3, .2, -7, .7, bus='fx'); s.perc(M_ + 'Cymbals/susp/susp_hit_metal_2_fff.wav', .045, -2, 2, -.3, -8, .9, .6, hp=900, bus='fx'); s.perc(SPI + 'perc_swash.flac', .08, 1, 0, 0, -9, .3, bus='fx'); taiko(s, .045, -2, 5)
    return s
def a_fix():   # いなずま
    s = Score(1.6, 151); s.put(thunder(1.5, 5), 0, 5, 0, -5, 1.3); s.put(thunder(1.2, 11), .05, 0, .3, -5, 1.3); s.perc(M_ + 'Gong/gong_smack_3.wav', 0, -4, -4, .2, -7, 1., bus='fx'); s.perc(BD[1], .012, 2, -5, 0, -4, 1.4); s.perc(D_ + 'bass/bdrum_roll_short_1.wav', .5, 0, -4, 0, -5, 1.1, .7, 'long'); s.put(sweep(.18, ((0, 9000), (1, 3000)), 1.2, ((0, 1), (.3, .5), (1, 0)), 23), 0, 0, 0, -10, 1.4); sub(s, .01, -2, 90, 40, 1.)
    return s
def a_term():  # 連打：4発を畳みかける
    s = Score(1.0, 152)
    for i in range(4):
        t = i * .062; g = (-4, -3, -2, 1)[i]; s.perc(HAND[i % 3], t, g + 1, -2 + i * .8, (-.3, .3, -.2, 0)[i], -9, .5); s.perc(GIANT[i % 3], t, g + 1, -1 + i, 0, -9, .6); s.perc(SN[(i * 2) % 5], t, g - 5, -4, (.3, -.3, .2, 0)[i], -9, .25); s.put(sweep(.07, ((0, 2200), (1, 700)), 1.1, ((0, 1), (1, 0)), 30 + i), t, g - 2, 0, -12)
    taiko(s, .186, 2, 6); sub(s, .186, -2, 95, 44, .5); return s
def a_card():  # 細い三連斬り
    s = Score(.95, 153)
    for i in range(3): t = i * .075; s.put(sweep(.11, ((0, 2500), (.6, 8800), (1, 5000)), .6, ((0, .1), (.5, 1), (1, 0)), 40 + i), t, 2 + i, (-.5, .5, 0)[i], -10, 1.2); s.put(blade(.45, 1.12 + .1 * i, 9 + i, .95), t + .03, -3 + i, (-.45, .45, 0)[i], -7, 1.2); s.perc(RIM[i], t + .03, -7, 2, (-.4, .4, 0)[i], -9, .3, bus='fx'); taiko(s, t + .03, -4 + 2 * i, 3)
    s.perc('Percussion/Anvil_Hit1_v3_Sum.wav', .18, -9, 5, 0, -7, .6, bus='fx'); return s
def a_new():   # 吹き上げ：下から上へ噴き出す
    s = Score(1.25, 154); s.put(sweep(.75, ((0, 160), (.3, 900), (.7, 4200), (1, 7500)), .9, ((0, 1), (.12, .8), (.5, .6), (1, 0)), 50), 0, 3, 0, -8, 1.4); taiko(s, 0, 4, 8); sub(s, 0, 0, 60, 60, .5); s.perc(CR[3], .02, -5, 2, .2, -8, 1.1, .8, hp=500, bus='cym'); s.perc('Percussion/BellTree_Stroke3_v1_Sum.wav', .0, -10, 3, -.2, -6, 1., .6, 'long', bus='fx'); x, _ = prep(SPI + 'ambi_dark_woosh.flac', 'long'); s.put(fadeout(x[:, :int(.9 * SR)], .5), 0, -4, 0, -9); return s
def whoosh():  # 相手が入ってくる・切りかえ（頂点 0.15 秒）
    s = Score(.62, 155); s.put(sweep(.58, ((0, 500), (.4, 1900), (1, 420)), .62, ((0, 0), (.12, .12), (.25, .5), (.4, 1), (.6, .5), (1, 0)), 60), 0, 2, -.3, -9, 1.4); s.put(sweep(.55, ((0, 900), (.45, 4200), (1, 800)), .5, ((0, 0), (.2, .25), (.42, 1), (.7, .3), (1, 0)), 61), .03, -4, .4, -9, 1.4); x, _ = prep(SPI + 'ambi_swoosh.flac', 'long'); y = x[:, int(.55 * SR):int(1.1 * SR)].copy(); y[:, :3000] *= np.linspace(0, 1, 3000); s.put(fadeout(y, .3), 0, -3, -.2, -9); return s

CUES = {**{'stab%d' % k: functools.partial(stab, k) for k in range(6)}, 'go': go, 'land': land, 'bgm': bgm, 'cut': cut, 'heavy': heavy, 'rank': rank, 'fanfare': fanfare, 'triumph': triumph, 'ok': ok,
        **{'crash%d' % (k + 1): functools.partial(crash, k) for k in range(3)}, 'roll': roll, 'bed': bed, 'lose': lose, 'a-mnp': a_mnp, 'a-fix': a_fix, 'a-term': a_term, 'a-card': a_card, 'a-new': a_new, 'whoosh': whoosh}
def stem(n):
    import time; t = time.time(); s = CUES[n](); np.savez(BASE + '/stems/%s.npz' % n, n=s.n, **{g + '_' + k: v[i].astype(np.float32) for g, v in s.b.items() for i, k in enumerate('dw')}); return n, round(time.time() - t, 1), sorted(s.b)
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor, as_completed
    os.makedirs(BASE + '/stems', exist_ok=True); names = sys.argv[1:] or list(CUES); names.sort(key=lambda n: -{'triumph': 9, 'fanfare': 8, 'bgm': 7, 'heavy': 6, 'rank': 5}.get(n, 0)); out = []
    with ProcessPoolExecutor(4) as ex:
        for f in as_completed([ex.submit(stem, n) for n in names]): out.append('%s %.1f秒' % f.result()[:2])
    print(' / '.join(out))
