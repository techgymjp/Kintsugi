// 音はすべて audio/ のファイル。はじめるボタンが押せるようになる前に、読み込みと展開を終える。
const NAMES = ['crack', 'brush', 'powder', 'blow', 'puff', 'gold', 'tap', 'music'];
const LOOPS = { brush: 1.6, powder: 1.6, music: 40 };
let ctx, master, buf = {}, loops = {}, muted = false;
try { muted = localStorage.getItem('kintsugi.mute') === '1'; } catch {}
export const isMuted = () => muted;

export async function loadAudio(onProgress) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
  let n = 0;
  await Promise.all(NAMES.map(async k => {
    try {
      const r = await fetch(new URL(`../audio/${k}.mp3`, import.meta.url));
      if (!r.ok) throw new Error(r.status);
      const a = await r.arrayBuffer();
      buf[k] = await new Promise((ok, ng) => ctx.decodeAudioData(a, ok, ng));
    } catch (e) { console.warn('audio', k, e); } // 1つ欠けても遊べる
    onProgress(++n / NAMES.length);
  }));
}
export function unlock() {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume();
  if (loops.music) return;
  for (const k in LOOPS) if (buf[k]) {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf[k]; s.loop = true; s.loopStart = .1; s.loopEnd = .1 + LOOPS[k];
    g.gain.value = 0; s.connect(g).connect(master); s.start(0, .1); loops[k] = { s, g, v: 0 };
  }
  level('music', .32, 1.5);
}
export function play(k, vol = 1, rate = 1) {
  if (!ctx || !buf[k] || muted) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[k]; s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g).connect(master); s.start();
}
export function level(k, v, tc = .06, rate) {
  const l = loops[k]; if (!l) return;
  if (Math.abs(l.v - v) > .01 || (v === 0 && l.v !== 0)) { l.v = v; l.g.gain.setTargetAtTime(v, ctx.currentTime, tc); }
  if (rate) l.s.playbackRate.value = rate;
}
export function setMuted(m) {
  muted = m; try { localStorage.setItem('kintsugi.mute', m ? '1' : '0'); } catch {}
  if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, .03);
}
export function pause(p) { if (ctx && loops.music) p ? ctx.suspend() : ctx.resume(); }
