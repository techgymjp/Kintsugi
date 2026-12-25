"""効果音と音楽をすべて計算で作る。使い方: python3 tools/make_audio.py （numpy と ffmpeg が必要）"""
import numpy as np, subprocess, wave, os, tempfile
SR = 44100
rng = np.random.default_rng(7)
OUT = os.path.join(os.path.dirname(__file__), '..', 'audio')

def t(d): return np.arange(int(SR * d)) / SR
def band(x, lo, hi, order=2, circular=False):
    """周波数領域の帯域フィルタ。circular=True なら継ぎ目なしのまま"""
    n = len(x) if circular else len(x) * 2
    X = np.fft.rfft(x, n); f = np.fft.rfftfreq(n, 1 / SR) + 1e-6
    H = 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(X * H, n)[:len(x)]
def norm(x, p): return x / np.max(np.abs(x)) * p
def reverb(x, d=1.8, mix=.25):
    ir = rng.standard_normal(int(SR * d)) * np.exp(-t(d) * 5 / d)
    ir = band(ir, 200, 5000); ir /= np.sqrt(np.sum(ir ** 2))
    n = len(x) + len(ir); wet = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
    dry = np.zeros(n); dry[:len(x)] = x
    return dry + wet * mix
def save(name, x, kbps=80):
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f: p = f.name
    with wave.open(p, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-b:a', f'{kbps}k', os.path.join(OUT, name + '.mp3')], check=True)
    os.unlink(p)
def save_loop(name, x, kbps=64):
    """前後0.2秒を重ねて書く。再生側は loopStart=0.1, loopEnd=0.1+長さ で継ぎ目が消える"""
    k = int(.2 * SR); save(name, np.concatenate([x[-k // 2:], x, x[:k]]), kbps)

# ひびが走る音
d = 1.1; T = t(d); x = np.zeros_like(T)
for at, g in [(0, 1), (.05, .5), (.11, .7), (.19, .35), (.27, .5), (.36, .22), (.5, .15)]:
    i = int(at * SR); u = T[:len(T) - i]
    x[i:] += g * band(rng.standard_normal(len(u)) * np.exp(-u * 160), 900, 9000) * 1.4
    for f in rng.uniform(1700, 6200, 5): x[i:] += g * .16 * np.sin(2 * np.pi * f * u) * np.exp(-u * rng.uniform(28, 60))
x += .5 * np.sin(2 * np.pi * 190 * T) * np.exp(-T * 45)
save('crack', norm(reverb(x, .7, .2), .85))

# 筆（ループ）
n = int(SR * 1.6); T = np.arange(n) / SR
x = band(rng.standard_normal(n), 500, 3200, 1, True)
m = band(rng.standard_normal(n), 1, 14, 1, True); m = .7 + .3 * m / np.max(np.abs(m))
save_loop('brush', norm(x * m, .55))

# 粉（ループ）：細かい粒の集まり
x = np.zeros(n); idx = rng.integers(0, n, 2600); x[idx] = rng.standard_normal(2600) * rng.random(2600) ** 2
x = band(x, 3500, 12000, 1, True) + .25 * band(rng.standard_normal(n), 4000, 11000, 1, True) * .06
save_loop('powder', norm(x, .6))

# 息
d = 1.7; T = t(d); e = np.minimum(T / .1, 1) * np.exp(-np.maximum(T - .25, 0) * 3.2)
a = band(rng.standard_normal(len(T)), 250, 900, 1); b = band(rng.standard_normal(len(T)), 900, 4500, 1)
save('blow', norm((a * 1.0 + b * .8 * np.exp(-T * 2)) * e, .9))
save('puff', norm(((a + .4 * b) * np.minimum(T / .03, 1) * np.exp(-T * 14))[:int(.5 * SR)], .5))

# 金が現れる音：りんと細かいきらめき
d = 4.2; T = t(d); x = np.zeros_like(T)
for f, g, dec in [(587.33, 1, 1.1), (587.33 * 2.76, .35, 2.2), (587.33 * 5.4, .12, 4), (880, .5, 1.3), (1174.66, .35, 1.6)]:
    x += g * np.sin(2 * np.pi * f * T + .003 * f * 0) * np.exp(-T * dec) * np.minimum(T / .006, 1)
for k in range(26):
    i = int((.15 + 1.7 * (k / 26) ** 1.2) * SR); f = rng.choice([1760, 2349.3, 2637, 3136, 3520, 4698.6]); u = T[:len(T) - i]
    x[i:] += .10 * np.sin(2 * np.pi * f * u) * np.exp(-u * 9) * np.minimum(u / .002, 1)
save('gold', norm(reverb(x, 2.2, .35), .8), 96)

# 道具を置く／ボタン
T = t(.25); x = np.sin(2 * np.pi * 420 * T * (1 - T * .3)) * np.exp(-T * 60) + .6 * np.sin(2 * np.pi * 1130 * T) * np.exp(-T * 90)
save('tap', norm(x + .2 * band(rng.standard_normal(len(T)) * np.exp(-T * 200), 800, 6000), .55))

# 音楽：静かな弦のつまびき（40秒でひと回り）
def pluck(f, d=5.0, bright=.5):
    T = t(d); y = np.zeros_like(T)
    for h in range(1, 13):
        if f * h > 9000: break
        y += np.sin(np.pi * h * .23) / h ** (1.7 - bright * .5) * np.sin(2 * np.pi * f * h * np.sqrt(1 + 3e-5 * h * h) * T) * np.exp(-T * (.7 + .33 * h))
    return y * np.minimum(T / .003, 1)
L = 40.0; n = int(SR * L); mus = np.zeros(n)
def put(at, y, g):
    i = (int(at * SR) + np.arange(len(y))) % n; np.add.at(mus, i, y * g)
N = lambda m: 440 * 2 ** ((m - 69) / 12)
notes = [(0,50),(0,57),(1.25,62),(2.5,65),(3.75,69),(5,67),(6.9,65),(10,46),(10,53),(11.25,62),(12.5,65),(13.75,70),(15,69),(17.5,62),
         (20,43),(20,55),(21.25,62),(22.5,67),(23.75,70),(25,69),(26.9,65),(28.1,62),(30,45),(30,57),(31.25,64),(32.5,69),(33.75,74),(35,72),(36.9,69),(38.1,64)]
for at, m in notes: put(at, reverb(pluck(N(m), 5, .5 if m > 58 else .2), 3, .5), .5 if m > 58 else .6)
T = np.arange(n) / SR
for m, a in [(38, .05), (45, .035)]:
    f = round(N(m) * L) / L; mus += a * np.sin(2 * np.pi * f * T) * (1 + .3 * np.sin(2 * np.pi * T * 4 / L))
save_loop('music', norm(mus, .7), 72)
