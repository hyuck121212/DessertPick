import type { MenuEntry } from "../../lib/ocr/layout"
export interface Gold { id: string; split: string; desc?: string; level?: string; items: { name: string; prices: number[] }[] }
const norm = (s: string) => s.toLowerCase().replace(/[\s()（）.,·'"/\-]/g, "")
export function editDistance(a: string, b: string) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c }
  return p[b.length]
}
/** 이름 유사도 0.6 이상끼리 1:1로 짝지은 뒤 이름/가격 정확도를 센다. */
export function scoreMenus(golds: Gold[], preds: MenuEntry[][]) {
  let gold = 0, pred = 0, exact = 0, near = 0, price = 0, pair = 0, ed = 0, len = 0
  golds.forEach((g, i) => {
    const P = preds[i]; gold += g.items.length; pred += P.length
    const c: [number, number, number][] = []
    g.items.forEach((x, a) => P.forEach((y, b) => { const n = norm(x.name), m = norm(y.name); const s = 1 - editDistance(n, m) / Math.max(n.length, m.length, 1); if (s >= 0.6) c.push([s + (x.prices.some((v) => y.prices.includes(v)) ? 0.05 : 0), a, b]) }))
    c.sort((x, y) => y[0] - x[0]); const A = new Set<number>(), B = new Set<number>()
    for (const [, a, b] of c) {
      if (A.has(a) || B.has(b)) continue
      A.add(a); B.add(b); const x = g.items[a], y = P[b], n = norm(x.name), m = norm(y.name), d = editDistance(n, m)
      near++; ed += d; len += n.length; const e = d === 0; if (e) exact++
      const ok = x.prices.length === y.prices.length && x.prices.every((v, k) => v === y.prices[k]); if (ok) price++; if (ok && e) pair++
    }
  })
  const r = (x: number) => Math.round(x * 1000) / 1000, f = (t: number) => r((2 * t) / Math.max(gold + pred, 1))
  return { gold, pred, detect_recall: r(near / gold), name_precision: r(exact / Math.max(pred, 1)), name_recall: r(exact / gold), name_f1: f(exact), price_exact: r(price / gold), item_f1: f(pair), matched_name_cer: r(ed / Math.max(len, 1)) }
}
