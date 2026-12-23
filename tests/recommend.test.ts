import { describe, expect, it } from "vitest"
import { josa, recommend } from "../lib/recommend/engine"
import { parseNotes } from "../lib/recommend/notes"
import { caffeineHint, classifyKind, dessertTaste } from "../lib/recommend/taste"
import type { MenuItem, Mode } from "../lib/types"

const m = (name: string, kind: MenuItem["kind"] = "dessert", extra: Partial<MenuItem> = {}): MenuItem => ({ id: name, name, kind, prices: [5000], source: "ocr", ...extra })
const MENU = ["바스크 치즈케이크", "티라미수", "말차 갸또", "레몬 마들렌", "소금빵", "땅콩 쿠키", "딸기 생크림 케이크", "초코 브라우니"].map((n) => m(n)).concat(m("아메리카노", "drink"), m("디카페인 라떼", "drink"))
const names = (r: ReturnType<typeof recommend>) => r.desserts.map((d) => d.name)

describe("추천 후보", () => {
  const ids = new Set(MENU.filter((x) => x.kind === "dessert").map((x) => x.id))
  for (const mode of ["sweet", "decaf", "low-cal", "custom"] as Mode[])
    for (const beverage of ["아메리카노", "자몽에이드", "바닐라라떼", "처음 보는 음료"])
      it(`${mode}/${beverage}: 실제 메뉴에서 최대 3개`, () => {
        const r = recommend({ beverage, mode, menu: MENU })
        expect(r.status).toBe("ok")
        expect(r.desserts.length).toBeGreaterThan(0)
        expect(r.desserts.length).toBeLessThanOrEqual(3)
        for (const d of r.desserts) expect(ids.has(d.id)).toBe(true)
        expect(new Set(names(r)).size).toBe(r.desserts.length)
        for (const d of r.desserts) expect(d.prices).toEqual([5000])
      })
  it("메뉴가 비면 지어내지 않는다", () => expect(recommend({ beverage: "아메리카노", mode: "sweet", menu: [] })).toMatchObject({ status: "empty-menu", desserts: [] }))
  it("음료만 있으면 추천하지 않는다", () => expect(recommend({ beverage: "라떼", mode: "sweet", menu: [m("아메리카노", "drink")] }).status).toBe("empty-menu"))
  it("품절은 뺀다", () => expect(names(recommend({ beverage: "라떼", mode: "sweet", menu: [m("티라미수", "dessert", { soldOut: true }), m("소금빵")] }))).toEqual(["소금빵"]))
  it("같은 입력이면 같은 결과", () => expect(recommend({ beverage: "라떼", mode: "sweet", menu: MENU })).toEqual(recommend({ beverage: "라떼", mode: "sweet", menu: MENU })))
  it("이름만 다른 중복은 한 번만", () => expect(recommend({ beverage: "라떼", mode: "sweet", menu: [m("소금빵"), m("소금 빵", "dessert", { id: "x" })] }).desserts).toHaveLength(1))
})

describe("조합별 규칙", () => {
  it("디카페인: 커피·차·초콜릿이 보이는 디저트를 빼고, 무카페인이라고 하지 않는다", () => {
    const r = recommend({ beverage: "디카페인 라떼", mode: "decaf", menu: MENU })
    for (const n of names(r)) expect(caffeineHint(n)).toBeNull()
    expect(r.notices.join()).toContain("전혀 없다는 뜻은 아니에요")
  })
  it("일반 커피를 디카페인이라고 하지 않고, 표기된 메뉴만 알려 준다", () => {
    const t = recommend({ beverage: "아메리카노", mode: "decaf", menu: MENU }).notices.join()
    expect(t).toContain("카페인이 있을 수 있어요")
    expect(t).toContain("디카페인 라떼")
  })
  it("저칼로리: 확인된 값이 없으면 숫자를 만들지 않는다", () => {
    const r = recommend({ beverage: "아메리카노", mode: "low-cal", menu: MENU, nutritionOf: () => [] })
    expect(r.desserts.every((d) => !d.nutrition?.length)).toBe(true)
    expect(JSON.stringify(r)).not.toMatch(/\d+\s*kcal|살|체중|감량/)
    expect(r.notices.join()).toContain("확인된 영양 정보가 없어")
  })
  it("싫어요를 누른 메뉴는 다른 후보가 있으면 빠진다", () => {
    const top = names(recommend({ beverage: "아메리카노", mode: "sweet", menu: MENU }))[0]
    expect(names(recommend({ beverage: "아메리카노", mode: "sweet", menu: MENU, preference: { liked: [], disliked: [top] } }))).not.toContain(top)
  })
})

describe("요청사항", () => {
  it("알레르기는 확인 전까지 추천하지 않고, 확인 뒤에도 해당 재료를 뺀다", () => {
    const q = { beverage: "라떼", mode: "custom" as const, menu: MENU, notes: "땅콩 알레르기 있어요" }
    expect(recommend(q)).toMatchObject({ status: "allergy-check", desserts: [] })
    const r = recommend({ ...q, allergyConfirmed: true })
    expect(names(r)).not.toContain("땅콩 쿠키")
    expect(r.notices.join()).toContain("안전이 확인된 것은 아니")
  })
  it.each([
    ["우유, 달걀 알레르기", { allergy: ["우유·유제품", "달걀"] }],
    ["새우 알레르기 있어요", { allergy: ["새우"] }],
    ["알레르기 없어요. 딸기 좋아해요", { allergy: [], want: ["딸기"] }],
    ["초코 싫어요", { avoid: ["초콜릿"], want: [] }],
    ["치즈 빼고 과일 들어간 거", { avoid: ["치즈"], want: ["과일"] }],
  ])("%s", (t, want) => expect(parseNotes(t)).toMatchObject(want))
  it("기피 재료가 결과에 없다", () => expect(names(recommend({ beverage: "라떼", mode: "custom", menu: MENU, notes: "초코 싫어요" }))).not.toContain("초코 브라우니"))
  it("원하는 재료가 앞에 온다", () => expect(names(recommend({ beverage: "아메리카노", mode: "custom", menu: MENU, notes: "딸기 좋아해요" }))[0]).toBe("딸기 생크림 케이크"))
})

describe("분류와 조사", () => {
  it.each([["치즈케이크 라떼", "drink"], ["티라미수", "dessert"], ["아메리카노", "drink"], ["소금빵", "dessert"], ["오늘의 메뉴", "unknown"], ["까눌레", "dessert"], ["감자빵", "dessert"]])("%s → %s", (n, k) => expect(classifyKind(n)).toBe(k))
  it("섹션 제목을 참고한다", () => expect([classifyKind("말차 가또", "dessert"), classifyKind("말차 라떼", "dessert"), classifyKind("오늘의 메뉴", "drink")]).toEqual(["dessert", "drink", "drink"]))
  it("조사", () => expect(["라떼", "녹차", "밀크티", "말차 라떼", "레몬"].map((w) => josa(w, "과", "와"))).toEqual(["와", "와", "와", "와", "과"]))
})

describe("갸또는 케이크라는 뜻이다", () => {
  it.each([["말차 갸또", "cream_cake", "차"], ["딸기 갸또", "cream_cake", null], ["초코 갸또", "choco_cake", "초콜릿"], ["갸또 쇼콜라", "choco_cake", "초콜릿"]])("%s", (n, type, caf) => {
    expect(dessertTaste(n).type).toBe(type)
    expect(caffeineHint(n)).toBe(caf)
  })
})
