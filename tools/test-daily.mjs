// 「今日の一椀」の検査：400日分のひびが作れるか、毎日違うか、計算の最後の桁が端末ごとに違っても同じ形になるか
import { daily } from '../js/cracks.js';
const N0 = Math.floor(Date.UTC(2026, 11, 25) / 864e5), N = 400, sig = c => c.edges.map(e => e.a + '-' + e.b + ':' + e.pts.map(p => p.map(x => x.toFixed(4))).join(' ')).join('|');
const A = [], pots = {}, min = {}; let fall = 0, ms = 0; for (let i = 0; i < N; i++) { const t = performance.now(), { v, crack } = daily(N0 + i); ms = Math.max(ms, performance.now() - t); A.push(crack); pots[v.id] = (pots[v.id] || 0) + 1; min[crack.min] = (min[crack.min] || 0) + 1; if (crack.fallback) fall++; }
console.log('器', JSON.stringify(pots), '最少の筆数', JSON.stringify(min), '予備', fall, '種類', new Set(A.map(sig)).size, '最長ms', ms | 0);
const keep = {}, B = new Float64Array(1), I = new Uint32Array(B.buffer), eps = (z, a) => { let h = z; for (const x of a) { B[0] = x; h = Math.imul(h ^ I[0], 2654435761) ^ I[1]; h ^= h >>> 15; } return ((h >>> 0) / 2 ** 32 - .5) * 6e-16; }; let z = 1;
for (const f of ['sin', 'cos', 'atan2', 'pow', 'hypot']) { keep[f] = Math[f]; Math[f] = (...a) => keep[f](...a) * (1 + eps(z, a)); } // 同じ入力には同じ誤差＝別の計算の部品を持つ端末のまね
const bad = []; for (z = 1; z <= 5; z++) for (let i = 0; i < N; i++) { const c = daily(N0 + i).crack, a = A[i]; if (c.edges.length !== a.edges.length || c.edges.some((e, j) => e.pts.length !== a.edges[j].pts.length || e.pts.some((p, k) => Math.abs(p[0] - a.edges[j].pts[k][0]) + Math.abs(p[1] - a.edges[j].pts[k][1]) > 1e-9))) bad.push(z + ':' + i); }
console.log('計算の誤差が違う5種類の端末で、形が変わった日', bad.length, '/', N * 5, bad.slice(0, 9).join()); if (bad.length || fall) process.exit(1);
