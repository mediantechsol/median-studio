import numpy as np, subprocess, sys
SR=48000; DUR=100.36
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.float32).astype(np.float64)
def rms(x): 
    a=np.abs(x); return float(np.sqrt(np.mean(x**2))) if len(x) else 0.0
vo=load('assets/audio/bariq-vo.mp3')
mus=load('assets/audio/mixkit-minimal-techno-01.mp3')
N=int(DUR*SR)
def fit(x):
    if len(x)<N: return np.pad(x,(0,N-len(x)))
    return x[:N]
vo=fit(vo); mus=fit(mus)
# music: loop if short, fade in/out
if len(mus)<N:
    reps=int(np.ceil(N/len(mus)))+1; mus=np.tile(mus,reps)[:N]
t=np.arange(N)/SR
fade_in=int(0.4*SR); fade_out=int(2.5*SR)
env=np.ones(N); env[:fade_in]=np.linspace(0,1,fade_in); env[-fade_out:]=np.linspace(1,0,fade_out)
mus=mus*env
# VO active RMS (voiced frames only)
frame=int(0.02*SR); e=np.array([rms(vo[i:i+frame]) for i in range(0,N-frame,frame)])
act=e[e>np.percentile(e,60)].mean()
m=rms(mus)
music_gain=(act/ (m+1e-12)) * 10**(-20/20)   # music 20 dB under VO active
mus=mus*music_gain
# SFX: soft whoosh at cuts + tick on key object beats
cuts=[0,3.70,5.42,9.72,13.92,16.54,19.82,23.34,25.92,29.94,32.88,36.08,40.00,42.60,45.16,48.10,50.00,54.00,56.34,59.98,62.36,64.58,68.26,72.28,75.12,79.46,85.10,88.88,92.50,95.68]
ticks=[6.32,10.00,17.72,21.62,24.69,30.36,44.04,51.28,55.12,61.56,66.58,73.94,77.76,83.28,91.30,98.20]
rng=np.random.default_rng(7)
sfx=np.zeros(N)
def add(x,at):
    i=int(at*SR); j=min(N,i+len(x))
    if i<N: sfx[i:j]+=x[:j-i]
for c in cuts[1:]:
    d=int(0.42*SR); tt=np.arange(d)/SR
    n=rng.standard_normal(d)
    # simple band-pass: diff + smooth
    b=np.convolve(n,np.ones(24)/24,mode='same')
    b=b-np.convolve(b,np.ones(240)/240,mode='same')
    envw=np.exp(-((tt-0.16)**2)/(2*0.055**2))
    add(b*envw, c-0.16)
for tk in ticks:
    d=int(0.10*SR); tt=np.arange(d)/SR
    add(np.sin(2*np.pi*1180*tt)*np.exp(-tt*55)*0.55, tk)
sfx=sfx/max(1e-9,np.max(np.abs(sfx)))
sfx=sfx*act*10**(-14/20)
mix=vo+mus+sfx
mix=mix/max(1e-9,np.max(np.abs(mix)))*0.89
st=np.stack([mix,mix],axis=1)
st.astype(np.float32).tofile('/tmp/mix_raw.f32')
subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','/tmp/mix_raw.f32',
  '-af','loudnorm=I=-14:TP=-1.0:LRA=11','-c:a','pcm_s16le','/tmp/mix_norm.wav'],check=True)
print('vo_active_rms_db', round(20*np.log10(act),2), 'music_rel_db', -20, 'sfx_rel_db', -14)
