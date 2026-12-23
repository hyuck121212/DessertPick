import type { FoodGuess } from "./food/classify"
import type { MenuEntry } from "./ocr/layout"
import { classifyKind } from "./recommend/taste"
import type { MenuItem } from "./types"

export const formatPrices = (p: number[]) => p.map((v) => v.toLocaleString("ko-KR")).join("/")

/** "4,500/5,000" → [4500, 5000]. 빈 칸은 가격 모름([]), 잘못된 값은 null */
export function parsePrices(text: string): number[] | null {
  const parts = text.replace(/[원₩\s,]/g, "").split("/").filter(Boolean)
  const out = parts.map((s) => (/^\d+(\.\d)?$/.test(s) ? (s.includes(".") ? Math.round(parseFloat(s) * 1000) : parseInt(s, 10)) : NaN))
  return out.every((v) => v > 0 && v <= 1_000_000) && out.length <= 4 ? out : null
}

export function entriesToMenu(entries: MenuEntry[], source: MenuItem["source"] = "ocr"): MenuItem[] {
  const order = { dessert: 0, unknown: 1, drink: 2 }
  const items = entries.map((e, i) => ({
    id: `${source}${i}`,
    name: e.name,
    kind: classifyKind(e.name, e.section),
    prices: e.prices,
    source,
    confidence: e.confidence,
    soldOut: e.soldOut,
  }))
  // 추천에 쓰는 디저트를 먼저 보여 준다 (같은 분류 안에서는 메뉴판 순서 유지)
  return items.sort((a, b) => order[a.kind] - order[b.kind])
}

/** 분류 이름("카페라떼·카푸치노")에서 화면에 넣을 대표 이름 하나를 고른다 */
export const foodName = (g: FoodGuess) => g.ko.split("·")[0]

/** 한글을 자모로 풀어 획 하나 차이를 작은 거리로 센다 */
const jamo = (s: string) =>
  [...s.toLowerCase().replace(/[^0-9a-z가-힣]/g, "")]
    .map((c) => {
      const k = c.charCodeAt(0) - 0xac00
      return k < 0 || k > 11171 ? c : String.fromCharCode(0x1100 + Math.floor(k / 588), 0x1161 + (Math.floor(k / 28) % 21)) + (k % 28 ? String.fromCharCode(0x11a7 + (k % 28)) : "")
    })
    .join("")

export interface NameIndex { name: string; j: string }
export const indexNames = (names: string[]): NameIndex[] => [...new Set(names)].map((name) => ({ name, j: jamo(name) }))

/** 자모 거리 2 이하로 가장 가까운 실제 제품명. 이미 있는 이름이거나 비슷한 후보가 여럿이면 제안하지 않는다. */
export function closestName(name: string, index: NameIndex[]): string | null {
  const a = jamo(name)
  if (a.length < 6) return null
  let best = 3
  let hits = new Set<string>()
  let found = ""
  for (const { name: n, j: b } of index) {
    if (Math.abs(a.length - b.length) > 2) continue
    if (a === b) return null
    let p = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
      const c = [i]
      for (let k = 1; k <= b.length; k++) c[k] = Math.min(p[k] + 1, c[k - 1] + 1, p[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1))
      p = c
      if (Math.min(...c) >= 3) break
    }
    const d = p.length === b.length + 1 ? p[b.length] : 9
    if (d < best) (best = d), (hits = new Set([b])), (found = n)
    else if (d === best) hits.add(b)
  }
  return best < 3 && hits.size === 1 ? found : null
}
