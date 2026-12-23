import type { DessertItem, MenuItem, Mode, Nutrition, RecommendationResult } from "../types"
import { parseNotes, ingredientPattern, type NoteIntent } from "./notes"
import { AROMA_KO, aromaAffinity, caffeineHint, dessertTaste, drinkTaste, isDecafLabeled, type Taste } from "./taste"

export interface Preference {
  /** 좋아요/싫어요를 누른 디저트 이름 */
  liked: string[]
  disliked: string[]
}
export interface RecommendInput {
  beverage: string
  mode: Mode
  menu: MenuItem[]
  notes?: string
  preference?: Preference
  /** 알레르기 안내를 읽고 매장에 확인했다고 사용자가 직접 누른 경우 */
  allergyConfirmed?: boolean
  nutritionOf?: (name: string) => Nutrition[]
}

/** 요소별 가중치. data/eval/recommend_cases.json 조건표로 점검했으며 선호 데이터로 학습한 값이 아니다. */
export const WEIGHTS = { complement: 0.34, aroma: 0.26, texture: 0.08, balance: 0.2, intent: 0.3, preference: 0.2 }
/** 조합마다 사용자의 의도를 얼마나 앞세울지. 직접 입력은 요청을 음료 궁합보다 우선한다. */
export const INTENT_WEIGHT: Record<Mode, number> = { sweet: 0.3, decaf: 0.05, "low-cal": 0.55, custom: 0.6 }

const weightOf = (k: keyof typeof WEIGHTS, m: Mode) => (k === "intent" ? INTENT_WEIGHT[m] : WEIGHTS[k])

interface Part {
  key: keyof typeof WEIGHTS
  value: number
  text?: string
}
const [S, B, A, R, C] = [0, 1, 2, 3, 4]

/** 받침 유무에 맞는 조사 */
export function josa(w: string, a: string, b: string) {
  const c = w.replace(/[^가-힣A-Za-z0-9]/g, "").slice(-1)
  if (/[가-힣]/.test(c)) return (c.charCodeAt(0) - 0xac00) % 28 ? a : b
  return /[013678lmnrLMNR]/.test(c) ? a : b
}

export function scorePair(drink: Taste, d: Taste): Part[] {
  const f = drink.v
  const g = d.v
  const out: Part[] = []
  // 보완: 음료에 부족한 맛을 디저트가 채운다 (기존 팀 기획의 '보완 원리')
  const cs = [
    { v: (Math.min(f[B] + 0.5, 4) / 4) * (g[S] / 5), t: `쓴맛이 있는 음료에 ${d.ko}의 단맛이 균형을 잡아 줘요` },
    { v: (f[A] / 5) * (g[R] / 5) * 1.15, t: `새콤한 음료를 ${d.ko}의 진한 풍미가 부드럽게 받쳐 줘요` },
    { v: ((5 - f[R]) / 5) * (g[R] / 5) * 0.75, t: `가벼운 음료에 ${d.ko}의 묵직함이 더해져요` },
    { v: (f[S] / 5) * ((5 - g[S]) / 5) * 1.1, t: `음료가 달콤해서 덜 단 ${d.ko} 쪽이 물리지 않아요` },
  ].sort((a, b) => b.v - a.v)
  out.push({ key: "complement", value: Math.min(1, cs[0].v + 0.25 * cs[1].v), text: cs[0].v > 0.28 ? cs[0].t : undefined })
  // 향 조화
  let av = 0
  let at: [string, string] | null = null
  let n = 0
  for (const x of drink.aroma)
    for (const y of d.aroma) {
      const w = x === y ? 0.55 : aromaAffinity(x, y)
      n += w
      if (w > av) (av = w), (at = [x, y])
    }
  out.push({ key: "aroma", value: Math.min(1, av * 0.8 + 0.1 * Math.min(2, n - av)), text: at && av >= 0.6 ? (at[0] === at[1] ? `${AROMA_KO[at[0]]}이 서로 이어져요` : `${AROMA_KO[at[0]]}과 ${AROMA_KO[at[1]]}의 궁합이 좋아요`) : undefined })
  out.push({ key: "texture", value: (g[C] / 5) * (f[R] >= 2 ? 1 : 0.7), text: g[C] >= 3 && f[R] >= 2 ? `부드러운 음료와 ${d.texture ?? "바삭한"} 식감이 대비돼요` : undefined })
  // 균형: 둘 다 아주 달거나 둘 다 묵직하면 감점, 맛의 세기가 비슷하면 가점
  const over = Math.max(0, f[S] + g[S] - 6.2) / 3 + Math.max(0, f[R] + g[R] - 6.2) / 4 + Math.max(0, f[B] + g[B] - 5.5) / 4
  const inten = (v: number[]) => Math.max(v[S], v[B], v[A], v[R])
  out.push({ key: "balance", value: Math.max(0, 1 - over - Math.abs(inten(f) - inten(g)) / 6) })
  return out
}

function intentScore(mode: Mode, d: Taste, name: string, note: NoteIntent): Part {
  const g = d.v
  if (mode === "sweet") return { key: "intent", value: Math.min(1, g[S] / 4.5), text: g[S] >= 3 ? `달콤함이 뚜렷한 ${d.ko}${josa(d.ko, "이에요", "예요")}` : undefined }
  if (mode === "low-cal") return { key: "intent", value: 1 - (g[S] + g[R]) / 10, text: g[S] + g[R] < 4.8 ? "단맛과 묵직함이 강하지 않은 편이에요" : undefined }
  if (mode === "decaf") return { key: "intent", value: 0.5 }
  const w = note.weights
  let v = 0.5 + 0.09 * (w.sweet * (g[S] - 2.5) + w.sour * (g[A] - 0.8) * 1.4 + w.bitter * (g[B] - 0.6) * 1.4 + w.rich * (g[R] - 2.8) + w.crisp * (g[C] - 1.8))
  const hit = note.want.find((x) => ingredientPattern(x).test(name) || (x === "과일" && d.aroma.some((a) => a === "fruit" || a === "citrus")))
  if (hit) v += 0.55
  return { key: "intent", value: Math.max(0, Math.min(1.3, v)), text: hit ? `요청하신 ${hit} 취향에 맞아요` : undefined }
}

/** 좋아요/싫어요 디저트와의 맛 유사도. 기록이 적을 때는 0에 가깝게 눌러 둔다. */
export function preferenceScore(d: Taste, name: string, p?: Preference): Part {
  if (!p || !(p.liked.length + p.disliked.length)) return { key: "preference", value: 0 }
  const sim = (t: Taste) => {
    const dist = Math.hypot(...t.v.map((x, i) => x - d.v[i])) / 5
    const a = d.aroma.length && t.aroma.length ? d.aroma.filter((x) => t.aroma.includes(x)).length / Math.max(d.aroma.length, t.aroma.length) : 0
    return 0.55 * Math.max(0, 1 - dist) + 0.25 * a + (t.type && t.type === d.type ? 0.2 : 0)
  }
  const avg = (l: string[]) => (l.length ? l.reduce((s, x) => s + sim(dessertTaste(x)) ** 2, 0) / l.length : 0)
  const n = p.liked.length + p.disliked.length
  let v = (avg(p.liked) - avg(p.disliked)) * (n / (n + 3))
  if (p.disliked.includes(name)) v = Math.min(v, 0) - 0.8
  if (p.liked.includes(name)) v += 0.2
  return { key: "preference", value: Math.max(-1.5, Math.min(1, v)), text: v > 0.18 ? "좋아요를 누른 디저트와 맛이 비슷해요" : undefined }
}

const DECAF_NOTE = "디카페인은 카페인이 전혀 없다는 뜻은 아니에요. 정확한 함량은 매장에 확인해 주세요."

export function recommend(q: RecommendInput): RecommendationResult {
  const notices: string[] = []
  const excluded: { name: string; why: string }[] = []
  const base = { desserts: [], notices, excluded, engine: "local" as const }
  const note = parseNotes(q.notes ?? "")
  const seen = new Set<string>()
  let cand = q.menu.filter((m) => {
    const k = m.name.replace(/\s/g, "").toLowerCase()
    if (m.kind !== "dessert" || !k || seen.has(k)) return false
    seen.add(k)
    return true
  })
  if (!cand.length) return { ...base, status: "empty-menu", reasoning: q.menu.length ? "메뉴에서 디저트를 찾지 못했어요. 메뉴를 확인하고 디저트로 바꾸거나 직접 추가해 주세요." : "아직 디저트 메뉴가 없어요. 메뉴판을 찍거나 직접 입력해 주세요." }

  const drop = (why: string, bad: (m: MenuItem) => boolean) => {
    cand = cand.filter((m) => {
      if (!bad(m)) return true
      excluded.push({ name: m.name, why })
      return false
    })
  }
  drop("품절", (m) => !!m.soldOut)
  for (const a of note.avoid) drop(`${a} 제외 요청`, (m) => ingredientPattern(a).test(m.name))
  if (note.allergy.length) {
    for (const a of note.allergy) if (a !== "기타") drop(`${a} 알레르기 요청`, (m) => ingredientPattern(a).test(m.name))
    if (!q.allergyConfirmed)
      return { ...base, status: "allergy-check", reasoning: "이름만으로는 원재료와 교차 접촉을 알 수 없어서 추천을 멈췄어요.", notices: [`${note.allergy.join(", ")} 알레르기는 매장에 원재료와 교차 접촉 여부를 먼저 확인해 주세요. 디저트픽은 알레르기 안전을 판단하지 않아요.`] }
    notices.push(`이름에 ${note.allergy.join(", ")} 재료가 보이는 메뉴만 뺐어요. 나머지도 안전이 확인된 것은 아니니 주문 전에 꼭 확인해 주세요.`)
  }
  if (q.mode === "decaf") {
    drop("커피·차·초콜릿 재료가 이름에 보임", (m) => caffeineHint(m.name) !== null)
    const dt = drinkTaste(q.beverage)
    if (isDecafLabeled(q.beverage)) notices.push(DECAF_NOTE)
    else if (/coffee|tea|greentea|cocoa/.test(dt.aroma.join()) ) {
      const alt = q.menu.filter((m) => m.kind === "drink" && isDecafLabeled(m.name)).slice(0, 2).map((m) => m.name)
      notices.push(`${q.beverage}에는 카페인이 있을 수 있어요.` + (alt.length ? ` 이 메뉴판에는 디카페인으로 표기된 ${alt.join(", ")}${josa(alt[alt.length - 1], "이", "가")} 있어요.` : " 디카페인으로 바꿀 수 있는지 매장에 물어보세요."))
    }
    notices.push("디저트는 이름에 커피·차·초콜릿이 보이지 않는 것만 골랐고, 카페인이 없다고 확인된 것은 아니에요.")
  }
  if (!cand.length) return { ...base, status: "no-match", reasoning: "조건에 맞는 디저트가 이 메뉴에는 없어요. 다른 조합을 골라 보세요." }

  const dr = drinkTaste(q.beverage)
  const scored = cand.map((m) => {
    const t = dessertTaste(m.name)
    const parts = [...scorePair(dr, t), intentScore(q.mode, t, m.name, note), preferenceScore(t, m.name, q.preference)]
    const w = parts.map((p) => weightOf(p.key, q.mode) * p.value)
    return { m, t, parts, raw: w.reduce((a, b) => a + b, 0) }
  })
  const max = WEIGHTS.complement + WEIGHTS.aroma + WEIGHTS.texture + WEIGHTS.balance + INTENT_WEIGHT[q.mode] + WEIGHTS.preference * (q.preference?.liked.length ? 1 : 0)
  // 비슷한 디저트만 나오지 않게 다양성을 반영해 최대 3개를 고른다
  const pool = [...scored].sort((a, b) => b.raw - a.raw || a.m.name.localeCompare(b.m.name, "ko"))
  const pick: typeof scored = []
  while (pool.length && pick.length < 3) {
    let bi = 0
    let bv = -Infinity
    pool.forEach((x, i) => {
      const pen = Math.max(0, ...pick.map((y) => (y.t.type && y.t.type === x.t.type ? 0.14 : 0) + (y.t.aroma[0] && y.t.aroma[0] === x.t.aroma[0] ? 0.03 : 0)))
      if (x.raw - pen > bv) (bv = x.raw - pen), (bi = i)
    })
    pick.push(...pool.splice(bi, 1))
  }
  // 싫어요를 누른 메뉴는 다른 후보가 있으면 넣지 않는다
  const fine = pick.filter((x) => !q.preference?.disliked.includes(x.m.name))
  const final = (fine.length ? fine : pick).sort((a, b) => b.raw - a.raw)

  const desserts: DessertItem[] = final.map((x) => {
    const reasons = x.parts.filter((p) => p.text).sort((a, b) => weightOf(b.key, q.mode) * b.value - weightOf(a.key, q.mode) * a.value).slice(0, 2).map((p) => p.text!)
    if (!reasons.length) reasons.push(x.t.type ? `${x.t.texture ?? ""} ${x.t.ko}${josa(x.t.ko, "이라", "라")} 음료 맛을 크게 가리지 않아요`.trim() : "이름만으로 맛을 자세히 알기 어려워 기본 특성으로 비교했어요")
    const nutrition = q.mode === "low-cal" ? (q.nutritionOf?.(x.m.name) ?? []) : undefined
    return { id: x.m.id, name: x.m.name, prices: x.m.prices, score: Math.min(100, Math.round((Math.max(0, x.raw) / max) * 100)), description: reasons.map((r) => r + ".").join(" "), reasons, tags: [x.t.texture, ...x.t.aroma.slice(0, 2).map((a) => AROMA_KO[a])].filter((s): s is string => !!s), nutrition }
  })
  if (q.mode === "low-cal") notices.push(desserts.some((d) => d.nutrition?.length) ? "영양 정보는 식약처 공공데이터에 같은 브랜드·같은 이름으로 등록된 값이에요. 100g(ml) 기준이며 현재 판매 제품과 다를 수 있어요." : "이 메뉴의 확인된 영양 정보가 없어 칼로리는 표시하지 않았어요. 순서는 맛 특성으로 정했어요.")
  if (note.want.length || note.avoid.length) notices.push([note.want.length && `선호: ${note.want.join(", ")}`, note.avoid.length && `제외: ${note.avoid.join(", ")}`].filter(Boolean).join(" · ") + " 로 이해했어요.")
  const v = dr.v
  const top = ([["쓴맛", v[B]], ["단맛", v[S]], ["새콤함", v[A]], ["부드러움", v[R]]] as [string, number][]).sort((a, b) => b[1] - a[1])[0]
  const reasoning = dr.type ? `${q.beverage}${josa(q.beverage, "은", "는")} ${top[0]}이 두드러지는 음료라서, 그 맛과 어울리는 순서로 골랐어요.` : `${q.beverage}의 맛 정보가 없어 일반적인 음료 기준으로 골랐어요.`
  return { ...base, desserts, reasoning, status: "ok" }
}
