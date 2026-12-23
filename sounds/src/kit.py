# 録音された楽器の音から、オーケストラの音を組み立てる道具
import functools, json, os, re, subprocess, struct, tempfile
import numpy as np, scipy.signal as sg, scipy.fft as sfft, soundfile as sf
from scipy.ndimage import uniform_filter1d, minimum_filter1d

SR = 44100
BASE = os.environ.get('SND_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))   # 録音の置き場と、途中のファイル（README.md の「作り直すとき」）
ROOT = BASE + '/src/vsco/'
SPI = '/usr/share/sonic-pi/samples/'
SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
SCAN = json.load(open(BASE + '/scan.json')); TUNE = json.load(open(BASE + '/tune.json'))
db = lambda v: 10 ** (v / 20)
rng = np.random.default_rng(7)

# ───────── 録音を読む・そろえる ─────────
@functools.lru_cache(None)
def raw(p):
    x, sr = sf.read(p if p.startswith('/') else ROOT + p, always_2d=True, dtype='float32')
    x = x.T.astype(np.float64)
    if x.shape[0] == 1: x = np.vstack([x, x])
    if sr != SR: x = sg.resample_poly(x, SR, sr, axis=1)
    return x[:2]

def rms_env(m, ms=10): return np.sqrt(np.maximum(uniform_filter1d(m * m, max(3, int(SR * ms / 1000))), 0))

@functools.lru_cache(None)
def prep(p, kind='sus'):
    """頭の無音を切り、立ち上がりの位置と大きさをそろえる。kind: sus / short / perc"""
    x = raw(p); r = rms_env(x.mean(0)); pk = r[:int(SR * (6 if kind == 'long' else 1.6))].max()
    k = {'sus': .4, 'short': .5, 'perc': .6, 'long': .3}[kind]
    i = int(np.argmax(r > k * pk)); lo = np.where(r[:i] < .02 * pk)[0]; a = max(0, (int(lo[-1]) if len(lo) else 0) - int(.002 * SR))
    seg = r[i + int(.08 * SR):i + int(.8 * SR)] if kind == 'sus' else r[i:i + int(.09 * SR)]
    ref = np.sqrt((seg ** 2).mean()) + 1e-9
    return x[:, a:] / ref * .1, i - a

@functools.lru_cache(4000)
def shifted(p, kind, semis, sec):
    """高さを変える（帯域を保つFFT方式）。semis＝半音"""
    x, off = prep(p, kind); r = 2 ** (semis / 12); n = min(x.shape[1], int((sec + .35) * r * SR) + off)
    y = x[:, :n]
    if abs(semis) < 1e-3: return y.copy(), off
    L = sfft.next_fast_len(n + 256, real=True); M = max(8, int(round(L / r))); M2 = sfft.next_fast_len(M, real=True)
    # 端数は長さの近い速いサイズに合わせ、ずれは 0.05 セント未満に収まるようにLも合わせる
    L2 = int(round(M2 * r));
    if L2 < n: L2, M2 = L, M
    z = sg.resample(np.pad(y, ((0, 0), (0, L2 - n))), M2, axis=1)
    return z[:, :int(n / r)], int(off / r)

SETS = {
    'hn': (r'F Horn/sus/.*_v([34])_', 'sus'), 'hns': (r'F Horn/stac/.*_v3_', 'short'),
    'tp': (r'Trumpet/sus/.*_v3_', 'sus'), 'tpv': (r'Trumpet/susvib/.*_v2_', 'sus'), 'tps': (r'Trumpet/stac/.*_v3_', 'short'),
    'tb': (r'Tenor Trombone/sus/.*_v3_', 'sus'), 'otb': (r'OldTrombone/Sustain/.*_v5_', 'sus'), 'tbs': (r'Tenor Trombone/stac/.*_v4_', 'short'),
    'tu': (r'Tuba/sus/.*_v3_', 'sus'), 'tus': (r'Tuba/stac/.*_v[23]_', 'short'),
    'vn': (r'Violin Section/susVib/', 'sus'), 'vns': (r'Violin Section/Spic/', 'short'), 'vnt': (r'Violin Section/Trem/.*_v2', 'sus'),
    'va': (r'Viola Section/susvib/', 'sus'), 'vas': (r'Viola Section/spic/', 'short'), 'vat': (r'Viola Section/trem/.*_v2', 'sus'),
    'vc': (r'Cello Section/susvib/', 'sus'), 'vcs': (r'Cello Section/spic/', 'short'), 'vct': (r'Cello Section/trem/.*_v2', 'sus'),
    'cb': (r'Contrabass/SusVib/', 'sus'), 'cbs': (r'Contrabass/Spic/', 'short'), 'cbt': (r'Contrabass/Trem/.*_v2', 'sus'),
}
@functools.lru_cache(None)
def table(s):
    pat, kind = SETS[s]; out = []
    for p, t in TUNE.items():
        if t and re.search(pat, p): out.append((t[0], t[1], p))
    if s == 'hn':   # 同じ高さに v3 と v4 があれば強いほう
        best = {}
        for m, c, p in out:
            if m not in best or '_v4_' in p: best[m] = (m, c, p)
        out = list(best.values())
    assert out, s
    return kind, sorted(out)

def pan2(x, pan, width=1.0):
    """左右の広がりを保ったまま寄せる。pan −1〜1"""
    m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2 * width; l, r = m + s, m - s; a = (pan + 1) * np.pi / 4
    return np.vstack([l * np.cos(a) * 1.414, r * np.sin(a) * 1.414])

# ───────── 置いていく譜面 ─────────
SEAT = {  # 席：左右の位置、響きへ送る量(dB)、広がり
    'hn': (-.34, -5, 1.1), 'hns': (-.34, -5, 1.1), 'tp': (.16, -8, 1.0), 'tpv': (.16, -8, 1.0), 'tps': (.16, -8, 1.0), 'tb': (.36, -7, 1.0), 'otb': (.30, -7, 1.0), 'tbs': (.36, -7, 1.0), 'tu': (.26, -8, .8), 'tus': (.26, -8, .8),
    'vn': (-.42, -6, 1.2), 'vns': (-.42, -8, 1.2), 'vnt': (-.42, -6, 1.2), 'va': (.05, -6, 1.2), 'vas': (.05, -8, 1.2), 'vat': (.05, -6, 1.2), 'vc': (.38, -7, 1.1), 'vcs': (.38, -9, 1.1), 'vct': (.38, -7, 1.1), 'cb': (.44, -9, .7), 'cbs': (.44, -10, .7), 'cbt': (.44, -9, .7),
}
class Score:
    def __init__(self, sec, seed=1):
        self.n = int(sec * SR); self.b = {}; self.cur = None; self.rng = np.random.default_rng(seed)
    @property
    def dry(self): return sum((v[0] for v in self.b.values()), np.zeros((2, self.n)))
    def on(self, name):
        """with s.on('mel'): の間に置いた音は、その群れへ入れる"""
        s = self
        class C:
            def __enter__(c): c.o, s.cur = s.cur, name
            def __exit__(c, *a): s.cur = c.o
        return C()
    def put(self, x, t, gain=0., pan=0., send=-7., width=1.0, off=0, curve=None, bus='fx'):
        """x を t 秒（off＝立ち上がりの位置）に置く。curve＝(時刻,dB) の折れ線で強弱"""
        i = int(round(t * SR)) - off; y = pan2(x, pan, width) * db(gain)
        if i < 0: y = y[:, -i:].copy(); f = min(64, y.shape[1]); y[:, :f] *= np.linspace(0, 1, f); i = 0
        n = min(y.shape[1], self.n - i)
        if n <= 0: return
        y = y[:, :n]
        if curve is not None:
            tt = (np.arange(n) + i) / SR; y = y * db(np.interp(tt, [c[0] for c in curve], [c[1] for c in curve]))
        d = self.b.setdefault(self.cur or bus, (np.zeros((2, self.n)), np.zeros((2, self.n)))); d[0][:, i:i + n] += y
        if send is not None: d[1][:, i:i + n] += y * db(send)
    def note(self, s, midi, t, dur, gain=0., n=3, rel=.28, spread=5., late=.012, pan=None, send=None, width=None, curve=None, atk=None, lp=None, bend=None):
        """1つの声部。近い高さの録音を n 本えらび、少しずつ高さと出だしをずらして重ねる（＝人数）"""
        bus = 'low' if s[:2] in ('tu', 'cb') or s[:2] == 'vc' and midi < 50 else 'str' if s[0] == 'v' else 'brs'
        kind, tb = table(s); c = sorted(tb, key=lambda z: (abs(z[0] - midi) + (0 if z[0] <= midi + .1 else .4)))[:max(n, 1)]
        seat = SEAT[s]; pan = seat[0] if pan is None else pan; send = seat[1] if send is None else send; width = seat[2] if width is None else width
        for k in range(n):
            m, cent, p = c[k % len(c)]; far = abs(m - midi)
            det = self.rng.uniform(-spread, spread); x, off = shifted(p, kind, round(midi - m - cent / 100 + det / 100, 4), round(dur + rel, 3))
            dl = 0 if k == 0 else self.rng.uniform(0, late); L = min(x.shape[1], off + int((dur + rel) * SR)); y = x[:, :L].copy()
            a = off + int(dur * SR)
            if a < L: q = np.linspace(0, 1, L - a); y[:, a:] *= np.cos(q * np.pi / 2) ** 2
            if atk: q = min(L, int(atk * SR)); y[:, :q] *= np.linspace(0, 1, q) ** 1.5
            if lp: y = lowpass(y, lp)
            self.put(y, t + dl, gain - 10 * np.log10(n) - far * .25 - (1.5 if k and len(c) < n and k >= len(c) else 0), np.clip(pan + self.rng.uniform(-.16, .16) * (n > 1), -1, 1), send, width, off, curve, bus)
    def chord(self, s, midis, t, dur, gain=0., **k):
        for m in midis: self.note(s, m, t, dur, gain, **k)
    def perc(self, p, t, gain=0., semis=0., pan=0., send=-7., sec=4., fade=None, kind='perc', width=1., curve=None, hp=None, lp=None, bus='prc'):
        x, off = shifted(p, kind, semis, sec); y = x.copy()
        L = min(y.shape[1], off + int(sec * SR)); y = y[:, :L]; f = min(L, int((fade or min(sec * .35, .8)) * SR)); y[:, L - f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
        if hp: y = highpass(y, hp)
        if lp: y = lowpass(y, lp)
        self.put(y, t, gain, pan, send, width, off, curve, bus)

def lowpass(x, f, o=2): return sg.sosfilt(sg.butter(o, min(f, SR * .45), 'low', fs=SR, output='sos'), x)
def highpass(x, f, o=2): return sg.sosfilt(sg.butter(o, f, 'high', fs=SR, output='sos'), x)
def bandpass(x, a, b, o=2): return sg.sosfilt(sg.butter(o, [a, min(b, SR * .45)], 'band', fs=SR, output='sos'), x)
def shelf(x, f, g, high=False, q=.7):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / 2 * np.sqrt((A + 1 / A) * (1 / q - 1) + 2); c = np.cos(w); s = 2 * np.sqrt(A) * al; e = -1 if high else 1
    b = [A * ((A + 1) - e * (A - 1) * c + s), e * 2 * A * ((A - 1) - e * (A + 1) * c), A * ((A + 1) - e * (A - 1) * c - s)]
    a = [(A + 1) + e * (A - 1) * c + s, -e * 2 * ((A - 1) + e * (A + 1) * c), (A + 1) + e * (A - 1) * c - s]
    return sg.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
def peak(x, f, g, q=1.):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / 2 / q; a0 = 1 + al / A
    return sg.lfilter(np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]) / a0, np.array([1, -2 * np.cos(w) / a0, (1 - al / A) / a0]), x)

# ───────── 大ホールの響き ─────────
@functools.lru_cache(None)
def hall(size=1.0, bright=1.0, seed=3, pre=.018):
    r = np.random.default_rng(seed); L = 3.6 * size; N = int(L * SR); t = np.arange(N) / SR; F = np.fft.rfftfreq(N, 1 / SR); out = np.zeros((2, N))
    edges = [0, 140, 450, 1400, 3800, 8000, 22050]; rt = [2.5 * size, 2.7 * size, 2.5 * size, 2.0 * size * bright, 1.25 * size * bright, .7 * size * bright]; lv = [.8, 1., 1., .85, .6, .32]
    g = r.standard_normal((2, N)); common = r.standard_normal(N)
    for i, T in enumerate(rt):
        a, b = edges[i], edges[i + 1]; lf = np.log2(np.maximum(F, 1)); la, lb = (np.log2(a) if a else -9), np.log2(b)
        m = np.clip((lf - la) / .5 + .5, 0, 1) * np.clip((lb - lf) / .5 + .5, 0, 1) if a else np.clip((lb - lf) / .5 + .5, 0, 1)
        mix = .75 if i == 0 else .25 if i == 1 else 0
        for ch in (0, 1): out[ch] += np.fft.irfft(np.fft.rfft(g[ch] * np.sqrt(1 - mix ** 2) + common * mix) * m, N) * 10 ** (-3 * t / T) * lv[i]
    out *= 1 - np.exp(-t / .014)
    for k in range(16):   # 壁からの早い反射
        d = int((.007 + .075 * (k / 16) ** 1.2 + r.uniform(0, .004)) * SR); a = db(-3 - k * .75) * r.choice([-1, 1]) * 9; p = r.uniform(-1, 1); out[0, d] += a * np.sqrt((1 - p) / 2); out[1, d] += a * np.sqrt((1 + p) / 2)
    out = np.pad(out, ((0, 0), (int(pre * SR), 0))); out[:, -int(.3 * SR):] *= np.linspace(1, 0, int(.3 * SR))
    return out / np.sqrt((out ** 2).sum(1).mean())

def reverb(wet, ir, n): return np.vstack([sg.fftconvolve(wet[c], ir[c])[:n] for c in (0, 1)])

# ───────── 合唱など（FluidR3・MIT）─────────
def _vlq(v):
    b = [v & 127]; v >>= 7
    while v: b.append(v & 127 | 128); v >>= 7
    return bytes(b[::-1])
@functools.lru_cache(None)
def gm(prog, notes, sec, vel=110, tail=1.0):
    """notes＝((高さ,始まり,長さ),…)。響きなしで鳴らして取り込む"""
    ev = [(0, bytes([0xC0, prog])), (0, bytes([0xB0, 7, 127])), (0, bytes([0xB0, 91, 0])), (0, bytes([0xB0, 93, 0]))]
    for m, t, d in notes: ev += [(int(t * 960), bytes([0x90, m, vel])), (int((t + d) * 960), bytes([0x80, m, 0]))]
    ev.sort(key=lambda e: (e[0], e[1][0] == 0x90)); tr = b''; now = 0
    for t, b in ev: tr += _vlq(t - now) + b; now = t
    tr += _vlq(int((sec + tail) * 960)) + b'\xff\x2f\x00'; mid = b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(tr) + 7) + b'\x00\xff\x51\x03' + (500000).to_bytes(3, 'big') + tr
    with tempfile.TemporaryDirectory() as d:
        open(d + '/a.mid', 'wb').write(mid); subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '.5', '-r', str(SR), '-T', 'wav', '-O', 's24', '-F', d + '/a.wav', SF2, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x, _ = sf.read(d + '/a.wav', always_2d=True); return x.T.copy()[:, :int((sec + tail) * SR)]

# ───────── 仕上げ ─────────
def norm_rms(x, v=.1): return x / (np.sqrt((x ** 2).mean()) + 1e-9) * v
def sat(x, drive=1.):
    """なめらかな歪み（倍音を足して、小さいスピーカーでも低い音の存在を出す）。4倍にして折り返しを防ぐ"""
    n = x.shape[-1]; y = sg.resample_poly(x, 4, 1, axis=-1); y = np.tanh(y * drive) / np.tanh(drive) if drive > 1 else np.tanh(y * drive) / drive
    return sg.resample_poly(y, 1, 4, axis=-1)[..., :n]
def follow(m, atk, rel):
    """音量の追いかけ（圧縮用）。1ms ごとに計算して補間"""
    h = SR // 1000; n = len(m) // h + 1; e = np.sqrt(np.add.reduceat(np.pad(m * m, (0, n * h - len(m))), np.arange(0, n * h, h)) / h); g = np.empty(n); s = 0.; a, r = np.exp(-1 / (atk * 1000)), np.exp(-1 / (rel * 1000))
    for i, v in enumerate(e): s = v + (s - v) * (a if v > s else r); g[i] = s
    return np.interp(np.arange(len(m)), np.arange(n) * h, g)
def comp(x, thr, ratio, atk=.012, rel=.16, knee=6.):
    e = 20 * np.log10(follow(np.abs(x).max(0), atk, rel) + 1e-9); o = e - thr; g = np.where(o <= -knee / 2, 0, np.where(o >= knee / 2, o, (o + knee / 2) ** 2 / (2 * knee))) * (1 / ratio - 1)
    return x * db(g)
def limit(x, ceil=-1., look=.003, rel=.07):
    """先読みリミッター（4倍で山を見る）"""
    c = db(ceil); pk = np.abs(sg.resample_poly(x, 4, 1, axis=1)).max(0)[:x.shape[1] * 4].reshape(-1, 4).max(1); need = np.minimum(1, c / np.maximum(pk, 1e-9)); w = int(look * SR); g = minimum_filter1d(need, 2 * w + 1)
    r = np.exp(-1 / (rel * SR)); o = np.empty_like(g); s = 1.
    for i, v in enumerate(g): s = v if v < s else v + (s - v) * r; o[i] = s
    return x * uniform_filter1d(o, w)
def loud(x):
    import pyloudnorm as ln
    y = x if x.shape[1] > SR * .45 else np.pad(x, ((0, 0), (0, int(SR * .45) - x.shape[1])))
    return ln.Meter(SR, block_size=min(.4, y.shape[1] / SR * .95)).integrated_loudness(y.T)
def short_max(x, ms=400):
    k = shelf(highpass(x, 38, 2), 1500, 4, high=True); w = int(SR * ms / 1000); p = uniform_filter1d((k ** 2).sum(0), w); return -.691 + 10 * np.log10(p.max() + 1e-12)
def fadeout(x, sec, power=2.):
    n = min(x.shape[1], int(sec * SR)); x = x.copy(); x[:, -n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** power; return x
def crunch(y, amt=-5., drive=4., lo=170, hi=6500):
    """太鼓に倍音を足す：小さいスピーカーでも「ドン」の芯が聞こえるように"""
    p = np.abs(y).max() + 1e-9; z = bandpass(sat(y / p, drive), lo, hi, 1); return y + z * np.sqrt((y ** 2).mean() / ((z ** 2).mean() + 1e-12)) * db(amt)
def tilt_match(x, target, amount=.65, lim=5., lo=0, hi=9):
    """帯域ごとの釣り合いを、お手本の曲線へ寄せる（行きすぎないよう上限つき）"""
    E = [30, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 16000]; n = x.shape[1]; X = np.fft.rfft(x, axis=1); F = np.fft.rfftfreq(n, 1 / SR); P = (np.abs(X) ** 2).sum(0)
    e = np.array([P[(F >= a) & (F < b)].sum() for a, b in zip(E, E[1:])]); e = 10 * np.log10(e / e.sum() + 1e-12); g = np.clip((np.array(target, float) - e) * amount, -lim, lim); g -= (10 ** (e / 10) * g).sum(); c = np.log2([np.sqrt(a * b) for a, b in zip(E, E[1:])])
    return np.fft.irfft(X * db(np.interp(np.log2(np.maximum(F, 1)), c, g)), n, axis=1), g
# お手本（壮大な管弦楽のゲーム曲8つ）の平均を、スマホ向けに少しだけ高い側へ寄せた曲線
EPIC = (-13, -6, -8, -7.5, -8, -10.5, -13.5, -19.5, -28); BOOM = (-9, -5, -7, -8, -9, -12, -15, -21, -29)
WET = {'mel': -5, 'brs': -5, 'str': -5, 'low': -9, 'cho': -1, 'prc': -3, 'cym': -5, 'sub': -14, 'fx': -4}
def mix(b, n, gain={}, wet={}, eq={}, target=-12., curve=EPIC, amount=.65, size=1., drive=.7, tail=.6, thr=-13., ratio=2., atk=.03, ceil=-1.2, hp=30., loop=None, final=None):
    """b＝{群れ:(直接音, 響きへ送る音)}"""
    x = np.zeros((2, n)); ir = hall(size, 1.)
    for g, (d, w) in b.items():
        y = d + reverb(highpass(w, 110 if g in ('prc', 'low', 'sub') else 160, 1), ir, n) * db(WET[g] + wet.get(g, 0) + 5)
        if g in ('mel', 'brs'): y = peak(peak(y, 950, -2.5, .8), 2600, 1.5, .9)
        if g in ('str', 'cho'): y = peak(highpass(y, 140, 1), 800, -2.5, .8)
        if g in eq: y = eq[g](y)
        x += y * db(gain.get(g, 0))
    if loop:   # くり返しの曲：余韻を先頭へ回し、3周ぶん並べてから仕上げて、まん中を取り出す
        y = x[:, :loop].copy(); y[:, :n - loop] += x[:, loop:2 * loop]; x = np.concatenate([y, y, y], axis=1)
    x = highpass(x, hp, 2)
    if curve is not None: x, _ = tilt_match(x, curve, amount)
    x = x * db(target - short_max(x)); x = comp(x, thr, ratio, atk, .14); x = x * db(target - short_max(x))
    if drive: x = sat(x, drive); x = x * db(target - short_max(x))
    x = limit(x, ceil)
    if final: x = final(x)
    return x[:, loop:2 * loop] if loop else fadeout(x, tail)
