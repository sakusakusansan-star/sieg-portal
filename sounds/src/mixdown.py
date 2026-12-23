# 群れごとの録音をまとめて、1つの音に仕上げる。MIX＝音ごとの設定
import sys, json
from kit import *
LOOP = int(round(16 * 60 / 140 * SR))
def gate(E):   # 頂点で息をのむ
    def f(x): a = int(E * SR); x = x.copy(); x[:, a:] *= np.linspace(1, 0, x.shape[1] - a) ** 3; return x
    return f
IMP = dict(curve=BOOM, thr=-9, ratio=1.8, atk=.045)
HIT = (-11, -7, -8, -7.5, -7.5, -9, -11, -16, -24)   # とどめ：スマホで聞こえる帯もしっかり
cr = lambda a=-5, d=4: (lambda y: crunch(y, a, d))
MIX = {
  **{'stab%d' % k: dict(target=-11.5, tail=.75, gain=dict(mel=1.5, prc=2, cho=0, str=-2, cym=6), wet=dict(mel=1, brs=0), curve=(-14, -7, -8, -7, -8, -9.5, -12.5, -18, -26), thr=-9, atk=.04, eq=dict(prc=cr(-7))) for k in range(6)},
  'go': dict(target=-15, tail=.03, wet=dict(cym=-2)), 'land': dict(target=-10.5, tail=1.0, gain=dict(prc=2, brs=-1, cym=6), wet=dict(prc=2), eq=dict(prc=cr(-3)), **{**IMP, 'curve': HIT}),
  'bgm': dict(target=-14.5, loop=LOOP, gain=dict(mel=3, str=0, prc=1, cho=2, brs=0, low=1, cym=5), wet=dict(str=-3, mel=-2, prc=-1)),
  'cut': dict(target=-13, tail=.02, final=gate(.975)), 'heavy': dict(target=-7.6, tail=1.6, size=1.15, gain=dict(prc=4, sub=0, brs=0, mel=1.5, cho=2, str=-3, cym=5, low=0), wet=dict(prc=3, cym=2), drive=1.3, eq=dict(prc=cr(-1, 5)), **{**IMP, 'curve': HIT, 'amount': .8}),
  'rank': dict(target=-10.8, tail=.85, gain=dict(mel=2, prc=2, cho=1, str=-2, cym=6)), 'fanfare': dict(target=-10.8, tail=1.3, gain=dict(mel=3, brs=-1, prc=3, cho=0, str=-1, low=1, cym=6), wet=dict(mel=0, str=-2, brs=-1), eq=dict(prc=cr(-6))),
  'triumph': dict(target=-10.2, tail=1.5, size=1.1, gain=dict(mel=3, brs=-1, prc=3, cho=1.5, str=-1, low=1, cym=6), wet=dict(str=-2, brs=-1), eq=dict(prc=cr(-6))), 'ok': dict(target=-12.5, tail=1.2, gain=dict(mel=2, prc=2, cho=0, str=-2, cym=6)),
  **{'crash%d' % (k + 1): dict(target=-12 + k, tail=.7, wet=dict(prc=1), eq=dict(prc=cr(-2)), gain=dict(fx=2), **{**IMP, 'curve': HIT}) for k in range(3)}, 'roll': dict(target=-12, tail=.02, final=gate(1.485)), 'bed': dict(target=-20, tail=.8, size=1.2, curve=(-10, -4, -8, -9, -12, -17, -21, -27, -33), thr=-24), 'lose': dict(target=-14, tail=1.6, size=1.1, gain=dict(mel=2, prc=2, cym=6)),
  'a-mnp': dict(target=-13.5, tail=.5, curve=None, eq=dict(fx=lambda y: peak(y, 5200, -2, .8))), 'a-fix': dict(target=-12, tail=.8, curve=(-13, -8, -8, -8, -9, -10, -11, -15, -21), amount=.5, thr=-9, atk=.03), 'a-term': dict(target=-12, tail=.45, eq=dict(prc=cr(-1)), **{**IMP, 'curve': HIT}), 'a-card': dict(target=-14, tail=.45, curve=None, eq=dict(fx=lambda y: peak(y, 6500, -2.5, .8))), 'a-new': dict(target=-13, tail=.6, curve=(-14, -8, -9, -9, -9, -9, -10, -14, -21), amount=.5), 'whoosh': dict(target=-17, tail=.3, curve=None),
}
def load(n):
    z = np.load(BASE + '/stems/%s.npz' % n); N = int(z['n']); return {k[:-2]: (z[k].astype(np.float64), z[k[:-2] + '_w'].astype(np.float64)) for k in z.files if k.endswith('_d')}, N
def make(n, report=False):
    b, N = load(n); p = dict(MIX.get(n, {})); x = mix(b, N, **p); assert np.isfinite(x).all(); sf.write(BASE + '/wav/%s.wav' % n, x.T, SR, 'PCM_24'); r = ''
    if report:
        ir = hall(p.get('size', 1.)); lv = {}
        for g, (d, w) in b.items(): y = (d + reverb(highpass(w, 130, 1), ir, N) * db(WET[g] + p.get('wet', {}).get(g, 0) + 5)) * db(p.get('gain', {}).get(g, 0)); lv[g] = (y ** 2).sum(); lv[g + '~'] = (bandpass(y, 500, 4000) ** 2).sum()
        A = sum(v for k, v in lv.items() if k[-1] != '~'); M = sum(v for k, v in lv.items() if k[-1] == '~'); r = ' '.join('%s %.0f/%.0f' % (g, 10 * np.log10(lv[g] / A + 1e-9), 10 * np.log10(lv[g + '~'] / M + 1e-9)) for g in b)
    return n, x.shape[1] / SR, float(np.abs(x).max()), short_max(x), loud(x), r
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(BASE + '/wav', exist_ok=True); rep = '-r' in sys.argv; names = [a for a in sys.argv[1:] if a != '-r'] or list(MIX)
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(make, names, [rep] * len(names)): print('%-8s %6.2fs 最大%.2f 山%6.1f 全体%6.1f %s' % r)
