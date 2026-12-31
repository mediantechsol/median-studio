"""build_audio.py — يبني المزيج من ثلاثة مدخلات لكل فيديو:
  assets/audio/vo.wav (أو mp3)  ·  assets/audio/<music>.mp3  ·  قائمة SFX في JSON
عدّل أسماء الملفات في قسمي VO وMUSIC أدناه بحسب الفيديو."""
import subprocess, numpy as np, wave, json, os, re

SR = 48000
DUR = 84.16
N = int(SR * DUR)
PACK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out")

def load(path, ss=0.0, dur=None, sr=SR):
    cmd = ["ffmpeg","-v","error"]
    if ss: cmd += ["-ss", str(ss)]
    if dur: cmd += ["-t", str(dur)]
    cmd += ["-i", path, "-ac","2","-ar",str(sr),"-f","f32le","-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    return x.reshape(-1, 2).copy()

def rms_db(x):
    m = np.sqrt((x.astype(np.float64)**2).mean())
    return 20*np.log10(m+1e-12)

def active_rms_db(x, floor_db=-45.0):
    """RMS over the sounding part only - the right loudness proxy for one-shots."""
    m = np.abs(x).max(axis=1)
    act = x[m > 10**(floor_db/20)]
    if len(act) < 64: return rms_db(x)
    return 20*np.log10(np.sqrt((act.astype(np.float64)**2).mean())+1e-12)

def fit(x):
    if len(x) >= N: return x[:N]
    return np.vstack([x, np.zeros((N-len(x),2),dtype=np.float32)])

def fade(x, in_s=0.0, out_s=0.0):
    x = x.copy()
    if in_s: 
        k = int(in_s*SR); r = np.linspace(0,1,k)[:,None]; x[:k] *= r
    if out_s:
        k = int(out_s*SR); r = np.linspace(1,0,k)[:,None]; x[-k:] *= r
    return x

# ---------- VO ----------
vo_raw = load(f"{PACK}/audio/malio-vo.wav")
vo = fade(fit(vo_raw), 0.0, 0.06)
vo_db = rms_db(vo)
vo_peak_db = 20*np.log10(np.abs(vo).max()+1e-12)

# ---------- SFX ----------
CFG = json.load(open(os.environ.get("SFX_CUES", "/tmp/sfx_cues.json")))
sfx_bus = np.zeros((N,2), dtype=np.float32)
report = []
for i, c in enumerate(CFG):
    src = f"{PACK}/sfx/{c['file']}"
    x = load(src, dur=c.get("cut", 3.0))
    x = fade(x, 0.004, 0.25 if len(x)/SR > 0.5 else 0.02)
    xdb = active_rms_db(x)
    gain_db = (vo_db + c["db"]) - xdb
    # never let a one-shot poke above the voice: cap its peak 6 dB under the VO peak
    pk_after = 20*np.log10(np.abs(x).max()+1e-12) + gain_db
    cap = vo_peak_db - 6.0
    if pk_after > cap:
        gain_db -= (pk_after - cap)
    g = 10 ** (gain_db/20)
    start = int(c["at"]*SR)
    seg = x*g
    end = min(N, start+len(seg))
    sfx_bus[start:end] += seg[:end-start]
    report.append({"file": c["file"], "at": c["at"], "rms_db": round(float(xdb),1),
                   "gain_db": round(float(gain_db),1), "offset_vs_vo": c["db"]})
sfx_db = rms_db(sfx_bus[sfx_bus.any(axis=1)]) if sfx_bus.any() else -99

# ---------- MUSIC (ducked) ----------
mus = load(f"{PACK}/audio/mixkit-ramp-it-up.mp3", ss=32.0, dur=DUR)
mus = fade(fit(mus), 0.25, 0.55)
mus_raw_db = rms_db(mus)
bed_db = vo_db - 13.0                     # bed target, 20 dB under VO
mus = mus * (10 ** ((bed_db - mus_raw_db)/20))

# envelope ducking: follow VO, duck music up to -6 dB while VO speaks
env_win = int(0.05*SR)
vo_mono = np.abs(vo).mean(axis=1)
env = np.convolve(vo_mono, np.ones(env_win)/env_win, mode="same")
env = np.convolve(env, np.ones(env_win*4)/(env_win*4), mode="same")   # ~200ms smoothing
thr = np.percentile(env[env>0], 35)
duck = np.clip(env/(thr+1e-9), 0, 1)
duck_gain = 10 ** ((-6.0*duck)/20)          # up to 6 dB of ducking
mus *= duck_gain[:,None]
# the sheet's deliberate silences stay silent: the bed is muted, not just ducked
SIL = [(12.33,13.34),(44.22,44.71),(83.74,DUR)]
for a,b in SIL:
    i0,i1 = int(a*SR), int(b*SR)
    mus[i0:i1] = 0.0
    k = int(0.06*SR)
    if i0-k>0: mus[i0-k:i0] *= np.linspace(1,0,k)[:,None]
    if i1+k<N: mus[i1:i1+k] *= np.linspace(0,1,k)[:,None]
mus_db = rms_db(mus)

# ---------- MIX ----------
mix = vo + sfx_bus + mus
peak = np.abs(mix).max()
mix = mix / max(1.0, peak/0.98)

def write_wav(path, x):
    y = np.clip(x, -1, 1)
    pcm = (y*32767).astype(np.int16)
    with wave.open(path,"wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

os.makedirs(OUT, exist_ok=True)
write_wav(f"{OUT}/vo.wav", vo)
write_wav(f"{OUT}/sfx.wav", sfx_bus)
write_wav(f"{OUT}/music.wav", mus)
write_wav(f"{OUT}/mix_raw.wav", mix)

print(json.dumps({"vo_rms_db": round(float(vo_db),2), "sfx_bus_rms_db": round(float(sfx_db),2),
   "music_bed_rms_db": round(float(mus_db),2), "vo_minus_sfx_db": round(float(vo_db-sfx_db),1),
   "vo_minus_music_db": round(float(vo_db-mus_db),1), "cues": report}, ensure_ascii=False, indent=1))
