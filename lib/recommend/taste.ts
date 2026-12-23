import data from "./taste-data.json"

type V = [number, number, number, number, number] // sweet, bitter, sour, rich, crisp
export interface Taste {
  type: string | null
  ko: string
  v: V
  aroma: string[]
  texture?: string
  modifiers: string[]
}
const comp = <T extends { kw: string }>(l: T[]) => l.map((t) => ({ ...t, re: new RegExp(t.kw, "i") }))
const DESSERT = comp(data.dessert)
const DRINK = comp(data.drink)
const MOD = comp(data.modifier)
const PAIR = new Map<string, number>()
for (const [a, b, w] of data.aromaPairs as [string, string, number][]) PAIR.set(`${a}|${b}`, w).set(`${b}|${a}`, w)
export const aromaAffinity = (a: string, b: string) => PAIR.get(`${a}|${b}`) ?? 0

const clamp = (x: number) => Math.min(5, Math.max(0, x))
export const AROMA_KO: Record<string, string> = { coffee: "커피 향", cocoa: "초콜릿 풍미", dairy: "우유 풍미", cheese: "치즈 풍미", vanilla: "바닐라 향", nut: "고소한 견과 향", butter: "버터 풍미", caramel: "캐러멜 향", grain: "곡물의 고소함", citrus: "감귤 향", fruit: "과일 향", honey: "꿀 향", greentea: "말차 향", tea: "홍차 향", herb: "허브 향", salt: "짭짤한 맛", redbean: "팥의 단맛", spice: "향신료 향" }

function build(name: string, list: { id: string; ko: string; v: number[]; aroma: string[]; texture?: string; re: RegExp }[], fallback: Taste): Taste {
  const t = list.find((x) => x.re.test(name))
  const base: Taste = t ? { type: t.id, ko: t.ko, v: [...t.v] as V, aroma: [...t.aroma], texture: t.texture, modifiers: [] } : { ...fallback, v: [...fallback.v] as V, aroma: [...fallback.aroma], modifiers: [] }
  for (const m of MOD) {
    // 종류 자체가 이미 담고 있는 맛은 두 번 더하지 않는다 (예: 치즈케이크의 치즈)
    if (!m.re.test(name) || m.aroma.every((a) => base.aroma.includes(a))) continue
    base.v = base.v.map((x, i) => clamp(x + m.d[i])) as V
    base.aroma = [...new Set([...m.aroma, ...base.aroma])]
    base.modifiers.push(m.ko)
  }
  return base
}

export const dessertTaste = (name: string) => build(name, DESSERT, { type: null, ko: "디저트", v: [3, 0, 0.3, 2.8, 1.5], aroma: [], modifiers: [] })
export const drinkTaste = (name: string) => build(name, DRINK, { type: null, ko: "음료", v: [2, 1, 1, 1.5, 0], aroma: [], modifiers: [] })
export const isDessertName = (n: string) => DESSERT.some((t) => t.re.test(n))
export const isDrinkName = (n: string) => DRINK.some((t) => t.re.test(n))

/** 이름과 섹션으로 디저트/음료를 가른다. 둘 다 해당하면(예: 치즈케이크 라떼) 이름 끝말을 우선한다. */
export function classifyKind(name: string, section?: string): "dessert" | "drink" | "unknown" {
  const tail = /(라떼|에이드|스무디|쉐이크|셰이크|프라페|주스|쥬스|커피|아메리카노|티|차|모카|마[끼키]아[또토]|에스프레소|카푸치노|밀크|소다|스파클링|드립|브루|latte|ade|tea|coffee|juice|smoothie|shake|americano|mocha)\s*$/i
  const des = isDessertName(name)
  if (tail.test(name) && !/(티라미|파티)/.test(name.slice(-3))) return "drink"
  if (des) return "dessert"
  // "말차 ○○"처럼 재료만 음료 쪽인 이름은 메뉴판의 섹션 제목을 더 믿는다
  if (isDrinkName(name)) return section === "dessert" ? "dessert" : "drink"
  if (section === "dessert" || section === "drink") return section
  return "unknown"
}

/** 이름에 카페인이 들어 있을 수 있는 재료(커피·차·초콜릿)가 보이는지. 함량 판단이 아니다. */
export function caffeineHint(name: string): string | null {
  if (/디카페인|decaf/i.test(name)) return null
  const m: [RegExp, string][] = [
    [/커피|모카|에스프레소|티라미[수슈]|아포가토|coffee|mocha|tiramisu|affogato|espresso/i, "커피"],
    [/말차|녹차|홍차|얼그레이|밀크\s*티|우롱|matcha|earl|green\s*tea|black\s*tea/i, "차"],
    [/초코|초콜릿|쇼콜라|가나슈|카카오|브라우니|오레오|choco|cacao|brownie|퐁당/i, "초콜릿"],
  ]
  return m.find(([r]) => r.test(name))?.[1] ?? null
}
export const isDecafLabeled = (n: string) => /디카페인|decaf/i.test(n)
