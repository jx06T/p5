"""Four original procedural scores. Python 3 + numpy + scipy; ffmpeg optional for MP3.
Run: python generate_music.py. Parameters and cue times are in each score function.
"""
import numpy as np
from scipy.io.wavfile import write
from scipy.signal import butter, sosfilt
from pathlib import Path
import subprocess
SR=44100
OUT=Path(__file__).resolve().parent
rng=np.random.default_rng(20261214)
TAU=2*np.pi

def midi(n): return 440*2**((n-69)/12)
def blank(d): return np.zeros((round(d*SR),2),dtype=np.float32)
def lp(x,f): return sosfilt(butter(2,f,fs=SR,output='sos'),x)
def hp(x,f): return sosfilt(butter(2,f,fs=SR,btype='highpass',output='sos'),x)
def env(t,a,r,d): return np.minimum(1,t/max(a,1e-5))*np.clip((d-t)/max(r,1e-5),0,1)
def put(b,x,start,amp=1,pan=0):
    k=round(start*SR); i=max(0,k); j=min(len(b),k+len(x));
    if j<=i:return
    x=x[i-k:j-k]*amp
    b[i:j,0]+=x*np.sqrt((1-pan)/2); b[i:j,1]+=x*np.sqrt((1+pan)/2)
def tone(b,start,n,d=1,amp=.1,pan=0,kind='glass'):
    t=np.arange(round(d*SR))/SR; f=midi(n); w=TAU*f*t
    if kind=='glass':
        x=(np.sin(w)+.27*np.sin(2.003*w)*np.exp(-t*4)+.12*np.sin(3.01*w)*np.exp(-t*7))*np.exp(-t*2.0)*env(t,.008,.14,d)
    elif kind=='wood':
        x=(np.sin(w)+.5*np.sin(1.57*w)*np.exp(-t*20)+.2*np.sin(2.75*w)*np.exp(-t*28))*np.exp(-t*11)*env(t,.004,.05,d)
    elif kind=='piano':
        x=(np.sin(w)+.35*np.sin(2.001*w)*np.exp(-t*3)+.13*np.sin(3.005*w)*np.exp(-t*5)+.06*np.sin(4.01*w))*np.exp(-t*1.8)*env(t,.012,.2,d)
    elif kind=='flat':
        x=(np.sin(w)+.14*np.sin(3*w))*np.exp(-t*7)*env(t,.005,.035,d)
    else:
        x=(np.sin(w+.14*np.sin(TAU*.26*t))+ .35*np.sin(w*1.003)+.09*np.sin(2*w))*env(t,.9,1.5,d)
    put(b,x,start,amp,pan)
def texture(b,start,d,amp,pan=0,cut=1800):
    t=np.arange(round(d*SR))/SR
    x=lp(hp(rng.normal(0,1,len(t)),350),cut)
    x=x/(np.std(x)+1e-8)*env(t,min(.14,d*.3),min(.35,d*.5),d)
    put(b,x,start,amp,pan)
def room(b,wet=.22):
    out=b.copy()
    for k,(delay,gain) in enumerate([(0.11,.17),(.23,.15),(.39,.12),(.61,.10),(.89,.08),(1.23,.06),(1.73,.04)]):
        n=round(delay*SR); out[n:]+=b[:-n,::-1 if k%2==0 else 1]*gain*wet/.22
    return out

def popularity():
    d=26.566667;b=blank(d); t=.24; idx=0
    notes=[62,65,69,72,74,77,81]
    # New notes and varied timbres yield to one identical repeated cell.
    while t<25.95:
        u=min(1,t/22); p=(1-u)**1.7
        fresh=rng.random()<p or t<3
        n=int(rng.choice(notes)) if fresh else 65
        kind=str(rng.choice(['glass','wood','piano'])) if fresh else 'flat'
        pan=float(rng.uniform(-.8,.8))*((1-u) if not fresh else 1)
        tone(b,t,n,.72 if fresh else .22,.115 if fresh else .095,pan,kind)
        if fresh and idx%3==1:tone(b,t+.09,n+7,.7,.043,-pan,'glass')
        if t<17 and idx%3==0:texture(b,t,.12,.009,pan,2200)
        t+=.64-(.64-.17)*u**1.4;idx+=1
    tone(b,9,38,16,.028,0,'pad'); tone(b,15,50,10,.02,0,'pad')
    return room(b,.15)

def scale():
    d=13.933333;b=blank(d)
    # Exponentially increasing event density (independent of pitch).
    count=33; ratio=24; end=12.25; first=.45
    for j in range(count):
        u=j/(count-1); t=first+(end-first)*np.log1p((ratio-1)*u)/np.log(ratio)
        n=[62,69,65,72,69,74,65,69][j%8]
        tone(b,t,n,min(1.55,d-t),.095-.045*u,.32*np.sin(j*1.2),'piano')
        if j%5==0:tone(b,t,n-12,min(1.8,d-t),.038,0,'piano')
    tone(b,5.5,38,7,.025,0,'pad'); tone(b,8,57,4.5,.022,-.2,'pad')
    return room(b,.30)

def sea():
    d=19.766667;b=blank(d)
    # Individual pitched voices stop returning, but their echoes remain.
    voices=[(50,11.7,-.5),(57,15.8,.45),(62,9.5,-.2),(64,7.1,.7),(69,4.7,-.65),(72,3.0,.2)]
    for i,(n,end,pan) in enumerate(voices):
        t=.2+i*.24
        while t<end:
            tone(b,t,n,min(3.2,d-t),.065,pan,'glass')
            t+=2.4+i*.15
    tone(b,0,38,17.7,.045,0,'pad'); tone(b,0,45,14,.022,.3,'pad'); tone(b,1,50,10,.017,-.4,'pad')
    texture(b,0,18,.007,0,950)
    return room(b,.48)

def nowhere():
    d=95.966667;b=blank(d)
    # A repeated work gesture, recurring fragments, and a persistent hidden layer.
    period=2.1; t=.4; j=0
    while t<d-.4:
        pan=.55*(-1)**j
        tone(b,t,43 if j%2==0 else 45,.44,.105,pan,'wood')
        texture(b,t+.10,.62,.014,pan,2300)
        tone(b,t+.74,60,.23,.042,-pan,'wood')
        if j%3==0:tone(b,t+1.42,55,.28,.025,-pan,'wood')
        t+=period;j+=1
    # Underlying accumulation does not reset on camera rotation.
    for t in np.arange(4,d-2,2.8):
        u=t/d
        tone(b,float(t),int(rng.choice([38,43,45,50,52])),min(3.5,d-t),.012+.027*u,float(rng.uniform(-.8,.8)),'wood')
        if t>30:texture(b,float(t+.3),.5,.006+.008*u,float(rng.uniform(-.7,.7)),1300)
    for t in [15,25,44,60,78]:
        tone(b,t,38,min(10,d-t),.042,0,'pad');tone(b,t+.45,45,min(7,d-t-.45),.024,.2,'pad')
    return room(b,.22)

for name,fn in [('01-shape-of-popularity',popularity),('02-scale-of-time',scale),('03-one-centimeter',sea),('04-nowhere-away',nowhere)]:
    b=fn(); d=len(b)/SR
    # Short global fades avoid clicks. Normalize modestly, preserving dynamics.
    a=int(.10*SR); z=int(.65*SR); b[:a]*=np.linspace(0,1,a)[:,None]; b[-z:]*=np.linspace(1,0,z)[:,None]
    b*=.68/max(np.max(np.abs(b)),1e-8)
    wav=OUT/(name+'.wav'); mp3=OUT/(name+'.mp3')
    write(wav,SR,(np.clip(b,-1,1)*32767).astype(np.int16))
    try: subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(wav),'-b:a','192k',str(mp3)],check=True)
    except (FileNotFoundError,subprocess.CalledProcessError): pass
    print(name,round(d,2))
