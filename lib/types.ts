export type Mode = "sweet" | "decaf" | "low-cal" | "custom"
export type CombinationType = Mode | null

/** 메뉴 한 칸. 추천은 여기 있는 id 안에서만 나온다. */
export interface MenuItem {
  id: string
  name: string
  kind: "dessert" | "drink" | "unknown"
  /** 원 단위. 확인되지 않으면 빈 배열 */
  prices: number[]
  source: "ocr" | "manual" | "sample" | "photo" | "gpt"
  /** 0~1. 직접 입력·수정한 항목은 없음 */
  confidence?: number
  soldOut?: boolean
}

export interface Nutrition {
  brand: string
  product: string
  option: string | null
  basis: string | null
  kcal: number | null
  sugar: number | null
  protein: number | null
  fat: number | null
  sodium: number | null
  size: string | null
  recordDate: string | null
  code: string
}

export interface DessertItem {
  id: string
  name: string
  description?: string
  prices: number[]
  /** 추천 순위를 매길 때 쓴 상대 점수(0~100). 맛의 객관적 품질이 아니다. */
  score: number
  reasons: string[]
  tags: string[]
  nutrition?: Nutrition[]
}

export interface RecommendationResult {
  desserts: DessertItem[]
  reasoning: string
  /** 꼭 알려야 하는 안내 (디카페인 의미, 알레르기 확인 등) */
  notices: string[]
  status: "ok" | "empty-menu" | "no-match" | "allergy-check"
  excluded: { name: string; why: string }[]
  engine: "local" | "gpt"
}

export interface SavedCombination {
  id: string
  type: Mode
  name: string
  beverage: string
  recommendation: RecommendationResult
  store?: string
  savedAt: string
}
