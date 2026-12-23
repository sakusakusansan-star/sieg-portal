# 楽団：打楽器・合唱・金管・弦のまとまりと、風・刃・石・雷の効果音
from kit import *

B = 60 / 140          # バトル中の1拍（0.42857秒）。画面の攻撃の間隔もこれに合わせる
V1 = 'VSCO 1 Percussion/'; D_ = V1 + 'drums/'; M_ = V1 + 'varMetal/'
GIANT = [D_ + 'other/ethnic/giant/mallet/EthnicLargeMallet_hit_' + x + '.wav' for x in ('ff_1', 'ff_2', 'f_1')]
STICK = [D_ + 'other/ethnic/giant/sticks/EthnicLargeSticks_hit_' + x + '.wav' for x in ('fff_1', 'f_1', 'f_2')]
HAND = [D_ + 'other/ethnic/giant/hand/EthnicLargeHand_hit_' + x + '.wav' for x in ('ff_1', 'ff_2', 'f_4')]
RIM = [D_ + 'other/ethnic/giant/EthnicLargeStick_rimshot_%d.wav' % i for i in (1, 2, 3)]
TENL = [D_ + 'tenor/tenor_lower/tenor_fff_%d.wav' % i for i in (1, 2, 3, 4)]; TENH = [D_ + 'tenor/tenor_higher/tenorH_fff_%d.wav' % i for i in (1, 2, 3, 4)]
BD = [D_ + 'bass/bdrum_fff_1.wav', D_ + 'bass/bdrum_fff_2.wav', D_ + 'bass/bdrum3_fff_1.wav']; BDN = ['Percussion/BDrumNewhit_v7_rr1_Sum.wav', 'Percussion/BDrumNewhit_v7_rr2_Sum.wav']
SN = [D_ + 'snare/drum1/snare1_fff_1.wav', D_ + 'snare/drum1/snare1_fff_2.wav', D_ + 'snare/drum3_marching/snare3_fff_1.wav', 'Percussion/Snare2-HitSN_v9_rr1_Sum.wav', 'Percussion/Snare2-HitSN_v9_rr2_Sum.wav']
CR = [M_ + 'Cymbals/clash/crash_hit_fff_loose.wav', M_ + 'Cymbals/clash/crash_hit_fff_loose_2.wav', 'Percussion/cymbal-crash1_ff_rr1.wav', 'Percussion/cymbal-crash1_ff_rr2.wav']
GONG = [M_ + 'Gong/gong_hit_fff.wav', M_ + 'Gong/gong_hit_ff_hard.wav', 'Percussion/gongHit_fff.wav']
TIMP = [(41.46, ['Percussion/Timpani/Timpani1_Hit_v3_rr%d_Sum.wav' % i for i in (1, 2)], 'Percussion/Timpani/Rolls/Timpani1_Roll_v5_rr1_Sum.wav')] + [(m, ['Percussion/Timpani/Timpani%d_Hit_v4_rr%d_Sum.wav' % (k, i) for i in (1, 2)], 'Percussion/Timpani/Rolls/Timpani%d_Roll_v%d_rr1_Sum.wav' % (k, 4 if k == 5 else 5)) for k, m in ((2, 46.82), (3, 49.5), (4, 52.45), (5, 54.6))]

# ───────── 打楽器 ─────────
def taiko(s, t, g=0., men=6, low=0., send=-5.):
    """太鼓の群れ。録音をいくつも低くずらして、わずかに出だしをばらす"""
    src = GIANT + TENL[:2] + BD[:1] + STICK[:1] + GIANT[:2] + TENL[2:] + HAND[:1]; st = [-4, -6, -3, -7, -9, -2, -5, -8, -1, -6, -5, -4]
    for k in range(men):
        s.perc(src[k % len(src)], t + (0 if k == 0 else s.rng.uniform(0, .013)), g - 2.5 - k * .9, st[k % len(st)] + low + s.rng.uniform(-.4, .4), (0 if k == 0 else (-1) ** k * (.25 + .11 * k)), send, 1.3, .7)
def tick(s, t, g=0.):   # 軽い連打（太鼓のふちと小さい太鼓）
    s.perc(TENH[int(s.rng.integers(4))], t + s.rng.uniform(0, .004), g - 3, s.rng.uniform(-1.5, .5), s.rng.uniform(-.6, .6), -8, .5, .3); s.perc(STICK[1 + int(s.rng.integers(2))], t, g - 5, s.rng.uniform(-3, 0), s.rng.uniform(-.7, .7), -8, .5, .3)
def snare(s, t, g=0., n=3):
    for k in range(n): s.perc(SN[(k + int(s.rng.integers(5))) % 5], t + (0 if k == 0 else s.rng.uniform(.001, .012)), g - 4.8, s.rng.uniform(-1, .6), (-.5, .45, 0, .7, -.8)[k % 5], -7, .6, .35)
def timp(s, m, t, g=0., send=-6., sec=1.8):
    b, fs, _ = min(TIMP, key=lambda z: abs(z[0] - m)); s.perc(fs[int(s.rng.integers(2))], t, g, m - b, -.12, send, sec, sec * .6)
def timproll(s, m, t0, t1, g0, g1, send=-6.):
    b, _, f = min(TIMP, key=lambda z: abs(z[0] - m)); x, off = shifted(f, 'perc', round(m - b, 3), t1 - t0 + .5); n = int((t1 - t0) * SR); y = x[:, off:off + n].copy(); y[:, -int(.03 * SR):] *= np.linspace(1, 0, int(.03 * SR)); y[:, :200] *= np.linspace(0, 1, 200)
    s.put(y, t0, 0, -.12, send, 1, 0, [(t0, g0), (t0 + (t1 - t0) * .6, g0 + (g1 - g0) * .42), (t1, g1)], 'prc')
def snroll(s, t0, t1, g0, g1, semis=0.):
    for f, p, o in (('Percussion/Snare2-rollSN_v5_rr1_Sum.wav', .25, .4), ('Percussion/Snare2-rollSN_v5_rr1_Sum.wav', -.45, 3.1)):
        x, off = shifted(f, 'perc', semis - (0 if p > 0 else .7), t1 - t0 + o + .3); a = off + int(o * SR); n = int((t1 - t0) * SR); y = x[:, a:a + n].copy(); y[:, -int(.02 * SR):] *= np.linspace(1, 0, int(.02 * SR)); y[:, :400] *= np.linspace(0, 1, 400)
        s.put(y, t0, 0, p, -8, 1, 0, [(t0, g0), (t0 + (t1 - t0) * .65, g0 + (g1 - g0) * .45), (t1, g1)], 'prc')
def cymbal(s, t, g=0., sec=2.6, k=0, semis=0.):
    s.perc(CR[k % 4], t, g - 1, semis, -.45, -9, sec, sec * .7, width=1.3, hp=250, bus='cym'); s.perc(CR[(k + 1) % 4], t + .004, g - 2.5, semis - 1, .5, -9, sec, sec * .7, width=1.3, hp=250, bus='cym')
def gong(s, t, g=0., sec=3.2, semis=-3.): s.perc(GONG[0], t, g, semis, .2, -8, sec, sec * .6, kind='sus', bus='cym'); s.perc(GONG[2], t, g - 2, semis - 1, -.25, -8, sec, sec * .6, bus='cym')
def revcym(s, t1, sec, g=0., k=2, semis=0., send=-10.):
    """シンバルを逆回しにして、t1 でいちばん大きくなる吸いこみ"""
    x, off = shifted(CR[k], 'perc', semis, sec + .2); y = x[:, off:off + int(sec * SR)][:, ::-1].copy(); f = int(sec * .35 * SR); y[:, :f] *= np.linspace(0, 1, f) ** 2; y[:, -160:] *= np.linspace(1, 0, 160); s.put(highpass(y, 220), t1 - y.shape[1] / SR, g, 0, send, 1.3, bus='cym')
def cymroll(s, t1, g=0., short=True):
    """マレットのシンバルを、t1 で頂点になるように"""
    p, pk = ('Percussion/susCymb1-cresc-Short_v1.wav', 1.098) if short else ('Percussion/susCymb1-cresc-Median_v1.wav', 2.941); x = raw(p); a = int(SCAN[p]['on'] / 1000 * SR); y = x[:, a:a + int((pk + 1.8) * SR)]; y = y / np.sqrt((y[:, int((pk - .1) * SR):int((pk + .1) * SR)] ** 2).mean()) * .1
    y = fadeout(y, 1.5); i = int(pk * SR); st = t1 - pk
    if st < 0: y = y[:, int(-st * SR):].copy(); n = int(.05 * SR); y[:, :n] *= np.linspace(0, 1, n); st = 0
    s.put(highpass(y, 200), st, g, .1, -9, 1.3, bus='cym')
def sub(s, t, g=0., f0=92., f1=41., sec=1.3, drive=2.2):
    """腹に来る低音。倍音を足してスマホでも分かるように"""
    n = int(sec * SR); q = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-q / .055); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-q / (sec * .3)) * np.minimum(1, q / .003); y = sat(np.vstack([y, y]), drive); y = fadeout(y, sec * .4)
    s.put(y * .32, t, g, 0, -16, bus='sub')

# ───────── 声と、足りない高さの助け（FluidR3）─────────
def gmlay(s, prog, notes, t, g=0., send=-5., pan=0., width=1.2, curve=None, vel=112, rel=.35, det=7., lp=None, hp=None, atk=0.):
    """notes＝((高さ,始まり,長さ),…)。少しずらした2枚を左右に重ねて、人数と広がりを出す"""
    end = max(a + d for _, a, d in notes); x = gm(prog, tuple(notes), end, vel, rel + .3); x = x / (np.sqrt((x[:, int(.1 * SR):int(max(.3, end) * SR)] ** 2).mean()) + 1e-9) * .1
    n = x.shape[1]; q = np.arange(n) / SR
    for k, (dt, dl, p) in enumerate(((det, 0, -.45), (-det, .011, .45))):
        pos = np.arange(n) * 2 ** (dt / 1200); y = np.vstack([np.interp(pos, np.arange(n), x[c]) for c in (0, 1)])
        if lp: y = lowpass(y, lp)
        if hp: y = highpass(y, hp)
        if atk: a = int(atk * SR); y[:, :a] *= np.linspace(0, 1, a) ** 1.5
        s.put(y, t + dl, g - 3, pan + p, send, width, 0, curve, 'cho' if prog == 52 else 'str' if prog == 48 else 'brs')
def choir(s, notes, t, g=0., curve=None, **k): gmlay(s, 52, notes, t, g, -3.5, 0, 1.3, curve, **{'hp': 160, **k})

# ───────── 雑音から作る風・火花・石 ─────────
def sweep(sec, path, wid=.9, env=None, seed=1, tilt=0.):
    """中心の高さが動く風の音。path＝((割合,Hz),…)、env＝((割合,強さ),…)"""
    r = np.random.default_rng(seed); n = int(sec * SR); N = 1024; h = 256; out = []; T = n // h + 5
    q = np.linspace(0, 1, T); fc = np.exp(np.interp(q, [p[0] for p in path], [np.log(p[1]) for p in path])); e = np.interp(q, [p[0] for p in env], [p[1] for p in env]) if env else np.ones(T)
    F = np.maximum(np.fft.rfftfreq(N, 1 / SR), 20); G = np.exp(-.5 * ((np.log2(F)[:, None] - np.log2(fc)[None]) / wid) ** 2) * e[None] * (F[:, None] / 1000) ** tilt; co = r.standard_normal((N // 2 + 1, T)) + 1j * r.standard_normal((N // 2 + 1, T))
    for c in (0, 1):
        z = (co * .5 + (r.standard_normal((N // 2 + 1, T)) + 1j * r.standard_normal((N // 2 + 1, T))) * .86) * G; _, y = sg.istft(z, SR, nperseg=N, noverlap=N - h); out.append(np.pad(y, (0, max(0, n - len(y))))[:n])
    y = np.array(out); y[:, :64] *= np.linspace(0, 1, 64); y[:, -200:] *= np.linspace(1, 0, 200); w = int(.05 * SR); return y / np.sqrt(uniform_filter1d((y ** 2).mean(0), w).max()) * .1
def blade(sec=.9, f=1., seed=1, bright=1.):
    """刃の鳴り：わずかにうなる金属の倍音"""
    r = np.random.default_rng(seed); q = np.arange(int(sec * SR)) / SR; y = np.zeros((2, len(q)))
    for k, (p, a, d) in enumerate(((1870, .5, .5), (2790, .9, .42), (3910, 1., .36), (5230, .85, .3), (6740, .7, .22), (8410, .5, .16), (10350, .35, .11))):
        for j in (0, 1):
            ph = r.uniform(0, 6.28, 2); w = p * f * (1 + (j * 2 - 1) * r.uniform(.0008, .0022)); g = a * bright ** (k * .5) * np.exp(-q / (d * sec)); y[0] += g * np.sin(2 * np.pi * w * q + ph[0]); y[1] += g * np.sin(2 * np.pi * w * q + ph[1])
    y *= np.minimum(1, q / .002); y = fadeout(y, sec * .3); return y / np.sqrt((y[:, :int(.09 * SR)] ** 2).mean()) * .1
def rubble(sec, dens=70, seed=1, lo=260, hi=2600, tau=.35):
    """石がくずれる音：大小の粒が、だんだんまばらに落ちる"""
    r = np.random.default_rng(seed); n = int(sec * SR); y = np.zeros((2, n + SR)); t = 0.
    while t < sec:
        t += r.exponential(1 / (dens * np.exp(-t / tau) + 5)); i = int(t * SR); big = r.random() ** 2.5
        if i >= n: break
        L = int((.012 + .07 * big) * SR); f = np.exp(r.uniform(np.log(lo), np.log(hi))) * (1.2 - .75 * big); x = r.standard_normal(L) * np.exp(-np.arange(L) / (L * .22)); x = sg.sosfilt(sg.butter(2, [f * .7, min(f * 1.5, 16000)], 'band', fs=SR, output='sos'), x); a = (.25 + big) * np.exp(-t / (tau * 1.6)); p = r.uniform(0, 1)
        y[0, i:i + L] += x * a * np.sqrt(1 - p); y[1, i:i + L] += x * a * np.sqrt(p)
    y = y[:, :n]; return y / np.sqrt(uniform_filter1d((y ** 2).mean(0), int(.09 * SR)).max()) * .1
def thunder(sec, seed=1):
    r = np.random.default_rng(seed); n = int(sec * SR); q = np.arange(n) / SR; y = np.zeros((2, n))
    for k in range(9):   # ばりばりと裂ける部分
        a = 0 if k == 0 else r.uniform(0, .2); i = int(a * SR); L = min(n - i, int(r.uniform(.03, .1) * SR)); x = r.standard_normal((2, L)) * np.exp(-np.arange(L) / (L * .2)) * (1 if k == 0 else r.uniform(.3, .8)); y[:, i:i + L] += x
    crack = highpass(y, 700, 1) + lowpass(y, 2500, 1); rum = lowpass(r.standard_normal((2, n)), 190, 2); mod = np.interp(q, np.linspace(0, sec, 14), r.uniform(.35, 1, 14)); rum = rum / np.sqrt((rum ** 2).mean()) * mod * np.exp(-q / (sec * .4)) * np.minimum(1, q / .02)
    crack /= np.sqrt((crack[:, :int(.09 * SR)] ** 2).mean()); return fadeout((crack * .1 + rum * .085), sec * .35)

# ───────── 楽団のまとまり ─────────
def brass(s, tp=(), hn=(), tb=(), tu=(), t=0., d=.3, g=0., curve=None, big=1, short=True, rel=.25):
    """金管の和音。短い音の鋭い出だしと、伸ばす音の太さを重ねる"""
    for m in tp:
        s.note('tp', m, t, d, g, n=2 + big, rel=rel, curve=curve); s.note('tpv', m, t, d, g - 5, n=1, rel=rel, curve=curve)
        if short: s.note('tps', m, t, .3, g - 1, n=2)
    for m in hn:
        if m <= 63: s.note('hn', m, t, d, g, n=2 + big, rel=rel + .05, curve=curve)
        gmlay(s, 60, ((m, 0, d),), t, g - (5 if m <= 63 else 1), -5, -.34, 1, curve, rel=rel)
        if short: s.note('hns', m, t, .35, g - 1, n=2)
    for m in tb:
        s.note('tb', m, t, d, g, n=2, rel=rel, curve=curve); s.note('otb', m, t, d, g - 1, n=1 + big, rel=rel, curve=curve)
        if short: s.note('tbs', m, t, .35, g, n=2)
    for m in tu:
        s.note('tu', m, t, d, g, n=1 + big, rel=rel, curve=curve)
        if short: s.note('tus', m, t, .4, g, n=2)
def braam(s, notes, t, sec, g=0., drive=3., curve=None, cut=2600):
    """低い金管をゆがませた「ブォーン」"""
    q = Score(sec + .5, 5)
    for m in notes:
        for i in ('tb', 'otb'):
            if m >= 34: q.note(i, m, .02, sec, 0, n=2, rel=.45, spread=9)
        if m <= 52: q.note('tu', m, .02, sec, 0, n=2, rel=.45, spread=9)
        if 26 <= m <= 50: q.note('cb', m, .02, sec, -2, n=2, rel=.45)
    x = q.dry; x = x / np.sqrt((x[:, int(.15 * SR):int(sec * .6 * SR)] ** 2).mean()) * .2; y = sat(x, drive) * .55 + x * .45; y = lowpass(y, cut, 1); y = y / np.sqrt((y[:, int(.15 * SR):int(sec * .6 * SR)] ** 2).mean()) * .1; s.put(y, t, g, 0, -7, 1.2, int(.02 * SR), curve, 'low')
def tutti(s, chord, t, d, g=0., low=None, curve=None, trem=False, rel=.5):
    """弦の和音（上から下まで）"""
    for m in chord:
        v = 'vn' if m >= 67 else 'va' if m >= 55 else 'vc'; s.note(v + ('t' if trem else ''), m, t, d, g, n=3, rel=rel, curve=curve)
        gmlay(s, 48, ((m, 0, d),), t, g - 6, -6, 0, 1.3, curve, rel=rel)
    if low: s.note('cb', low, t, d, g + 1, n=2, rel=rel, curve=curve); s.note('vc', low + 12, t, d, g, n=3, rel=rel, curve=curve)
def spicc(s, m, t, g=0.):
    v = 'vns' if m >= 62 else 'vas' if m >= 55 else 'vcs'; s.note(v, m, t, .16, g, n=3, late=.008, rel=.18)
    if 50 <= m <= 74: s.note('vas', m, t, .16, g - 2, n=2, late=.008, rel=.18)

