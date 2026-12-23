# MP3 に書き出す。頭に「目印の短いパルス」を入れておき、再生側がそれを探して正確な位置から鳴らす
# （MP3 は機種によって頭に数十ミリ秒の無音が付き、拍がずれるため）
import sys, subprocess, json; from kit import *
MARK, GAP, LEAD = int(.012 * SR), int(.060 * SR), int(.060 * SR); LOOP = int(round(16 * 60 / 140 * SR)); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
Q = {'bgm': 5, 'fanfare': 5, 'triumph': 5, 'rank': 5, 'heavy': 5}
def trim(x):   # うしろの聞こえない部分を切る
    r = rms_env(np.abs(x).max(0), 30); k = np.where(r > r.max() * db(-52))[0][-1]; n = min(x.shape[1], k + int(.05 * SR)); return fadeout(x[:, :n], .06, 1)
def one(n):
    x, _ = sf.read(BASE + f'/wav/{n}.wav', always_2d=True); x = x.T
    if n == 'bgm': body = np.concatenate([x[:, -LEAD:], x, x[:, :int(.12 * SR)]], axis=1); body[:, :256] *= np.linspace(0, 1, 256)
    else: x = trim(x); body = np.concatenate([np.zeros((2, LEAD)), x, np.zeros((2, int(.03 * SR)))], axis=1)
    y = np.concatenate([np.zeros((2, MARK + GAP)), body], axis=1); q = np.arange(-24, 25); y[:, MARK - 24:MARK + 25] += .9 * np.exp(-(q / 5.) ** 2)
    w = BASE + f'/tmp_{n}.wav'; sf.write(w, y.T, SR, 'PCM_24'); f = f'{OUT}/{n}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-c:a', 'libmp3lame', '-q:a', str(Q.get(n, 6)), '-joint_stereo', '1', '-map_metadata', '-1', '-id3v2_version', '0', f], check=True); os.remove(w)
    z = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout; z = np.frombuffer(z, 'f4').reshape(-1, 2).T.astype(float)
    m = int(np.argmax(np.abs(z[:, :int(.1 * SR)]).max(0))); a = m + GAP + LEAD; ref = x[:, :min(x.shape[1], z.shape[1] - a)]; g = z[:, a:a + ref.shape[1]]
    c = sg.correlate(g[0][:SR // 2], ref[0][:SR // 2], 'full'); lag = int(np.argmax(c)) - (min(SR // 2, ref.shape[1]) - 1); return n, os.path.getsize(f), round(ref.shape[1] / SR, 2), m, lag, round(float(np.corrcoef(g[0], ref[0])[0, 1]), 3)
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    names = sys.argv[2:] or [f[:-4] for f in sorted(os.listdir(BASE + '/wav'))]
    with ProcessPoolExecutor(4) as ex: R = list(ex.map(one, names))
    print(' / '.join(f'{n} {s/1000:.0f}KB {l}s 目印{m} ずれ{g} 一致{c}' for n, s, l, m, g, c in R)); print('合計', round(sum(r[1] for r in R) / 1000), 'KB', round(sum(r[2] for r in R), 1), '秒')
