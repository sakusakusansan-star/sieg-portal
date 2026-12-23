# 音程のある録音：名前の音名から、本当の高さ（MIDI番号）と、調律のずれ（セント）を出す
import json,re,sys,numpy as np,soundfile as sf,os
from concurrent.futures import ProcessPoolExecutor
WORK=os.environ.get('SND_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')); ROOT=WORK+'/src/vsco'; R=json.load(open(WORK+'/scan.json'))
N={'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
SETS={'Brass/':1,'Strings/':1}
def dev(p):
    m=re.search(r'_([A-G]#?)(-?\d)_',p.rsplit('/',1)[1]) or re.search(r'^(?:susvib|spic|trem)_([A-G]#?)(-?\d)_',p.rsplit('/',1)[1])
    if not m: return p,None
    x,sr=sf.read(os.path.join(ROOT,p),always_2d=True,dtype='float32'); x=x.mean(1); on=int(R[p]['on']/1000*sr)
    short=bool(re.search('stac|spic|Spic|Short',p)); a=on+int(sr*(.03 if short else .35)); b=a+int(sr*(.35 if short else 1.6)); y=x[a:b]
    if len(y)<2000: y=x[on:on+int(sr*.3)]
    NF=1<<18; S=np.abs(np.fft.rfft(y*np.hanning(len(y)),NF)); df=sr/NF; best=None
    for octv in (2,):   # C1 と書いてあるのが、MIDI で 24 か 36 か
        midi=N[m[1]]+12*(int(m[2])+octv); f=440*2**((midi-69)/12); num=den=0; tot=0
        for h in range(1,13):
            fc=f*h
            if fc>6000: break
            lo,hi=int(fc*2**(-60/1200)/df),int(fc*2**(60/1200)/df)+1
            seg=S[lo:hi+1]; k=int(np.argmax(seg)); pk=seg[k]; c=1200*np.log2((lo+k)*df/fc); w=pk/h**.3; num+=c*w; den+=w; tot+=pk
        # 奇数倍音も強ければ、その高さが本物（1オクターブ下と見まちがえない）
        odd=sum(S[int(f*h*2**(-60/1200)/df):int(f*h*2**(60/1200)/df)+2].max() for h in (1,3,5) if f*h<6000)
        if best is None or tot>best[3]*1.02: best=(midi,num/den,odd,tot)
    return p,(best[0],round(best[1],1),m[1]+m[2])
P=[p for p in R if p.startswith(('Brass/','Strings/'))]
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: T=dict(ex.map(dev,P,chunksize=8))
    json.dump(T,open(WORK+'/tune.json','w')); import collections
    g=collections.defaultdict(list)
    for p,t in T.items():
        if t: g[p.rsplit('/',1)[0]].append((t[0]-(N[re.match(r'[A-G]#?',t[2])[0]]+12*int(re.search(r'-?\d$',t[2])[0])),t[1],p.rsplit('/',1)[1]))
        else: print('名前から読めない',p)
    for d in sorted(g):
        a=g[d]; oc=collections.Counter(x[0]//12 for x in a); c=[x[1] for x in a]; print(d,'| オクターブ',dict(oc),'| ずれ まん中',round(float(np.median(c)),1),'幅',round(min(c)),'〜',round(max(c)),'| 大きいもの',[(n,round(v)) for _,v,n in a if abs(v-np.median(c))>18][:5])
