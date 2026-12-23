# 録音の一覧：長さ・音の高さ（名前と実測）・立ち上がりの位置・大きさ
import soundfile as sf, numpy as np, os, sys, json, re
from concurrent.futures import ProcessPoolExecutor
WORK=os.environ.get('SND_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')); ROOT=WORK+'/src/vsco'
def f0(x,sr,lo=25,hi=1500):
    n=min(len(x),int(sr*1.0)); 
    if n<sr*.12: return 0
    y=x[:n]*np.hanning(n); N=1<<int(np.ceil(np.log2(2*n))); X=np.abs(np.fft.rfft(y,N))**2; ac=np.fft.irfft(X)[:int(sr/lo)+2]
    # 倍音の和で高さを出す
    F=np.fft.rfftfreq(N,1/sr); S=np.sqrt(X); best=(0,0)
    c=np.geomspace(lo,hi,int(np.log2(hi/lo)*120)); sc=np.zeros(len(c))
    for h in range(1,9):
        idx=np.minimum((c*h/F[1]).round().astype(int),len(S)-1); sc+=S[idx]*(.86**(h-1))
    sc-=0
    return float(c[int(np.argmax(sc))])
def one(p):
    try:
        x,sr=sf.read(os.path.join(ROOT,p),always_2d=True,dtype='float32')
    except Exception as e: return p,{'err':str(e)[:60]}
    m=x.mean(1); pk=float(np.abs(x).max()); 
    if pk<=0: return p,{'err':'無音'}
    e=np.abs(m)/max(1e-9,np.abs(m).max()); on=int(np.argmax(e>.05)); w=int(sr*.05); r=np.sqrt(np.convolve(m**2,np.ones(w)/w,'same')); top=int(np.argmax(r))
    mid=m[on+int(sr*.12):on+int(sr*1.12)]
    return p,dict(sr=sr,ch=x.shape[1],sec=round(len(x)/sr,2),pk=round(pk,3),on=round(on/sr*1000,1),top=round(top/sr*1000),rms=round(float(20*np.log10(r.max()+1e-9)),1),f0=round(f0(mid,sr),1))
fs=[os.path.relpath(os.path.join(d,f),ROOT) for d,_,ff in os.walk(ROOT) for f in ff if f.lower().endswith('.wav')]
with ProcessPoolExecutor(4) as ex: R=dict(ex.map(one,sorted(fs),chunksize=16))
json.dump(R,open(WORK+'/scan.json','w'),ensure_ascii=False,indent=0); print(len(R),'件', sum(1 for v in R.values() if 'err' in v),'件は読めない')
