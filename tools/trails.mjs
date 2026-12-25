// ひびを最少の筆数で描く道順を実際に作る（テスト用。minStrokes の答え合わせ）
export function trails(g) {
  const deg = g.nodes.map(() => 0), E = g.edges.map((e, i) => ({ a: e.a, b: e.b, i })); g.edges.forEach(e => { deg[e.a]++; deg[e.b]++; });
  const odd = deg.map((d, i) => d % 2 ? i : -1).filter(i => i >= 0); for (let i = 0; i < odd.length; i += 2) E.push({ a: odd[i], b: odd[i + 1], i: -1 });
  const used = new Set(), st = [[odd.length ? odd[0] : g.edges[0].a, null]], out = [];
  while (st.length) { const v = st[st.length - 1][0], e = E.find(e => !used.has(e) && (e.a === v || e.b === v)); if (e) { used.add(e); st.push([e.a === v ? e.b : e.a, [e.i, e.a === v]]); } else out.push(st.pop()); }
  const steps = out.reverse().slice(1).map(o => o[1]), cut = steps.findIndex(s => s[0] < 0), ring = cut < 0 ? steps : [...steps.slice(cut + 1), ...steps.slice(0, cut + 1)];
  const res = [[]]; for (const [i, f] of ring) if (i < 0) res.push([]); else res[res.length - 1].push(...(f ? g.edges[i].pts : [...g.edges[i].pts].reverse()));
  return res.filter(t => t.length);
}
