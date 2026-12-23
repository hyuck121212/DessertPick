import fs from "node:fs"
import { describe, expect, it } from "vitest"
import { FOOD_LABELS } from "../lib/food/labels"
import { softmax } from "../lib/food/classify"
import { closestName, formatPrices, indexNames, parsePrices } from "../lib/menu"
import { buildMenu, cleanName, parsePriceToken, sectionOf, splitPrices, type TextLine } from "../lib/ocr/layout"
import { ctcDecode } from "../lib/ocr/recognize"
import type { Pt } from "../lib/ocr/raster"

const L = (text: string, x: number, y: number, w = text.length * 20, h = 24): TextLine => ({ text, confidence: 0.95, quad: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as Pt[] })
const get = (l: TextLine[]) => buildMenu(l).map((e) => [e.name, e.prices])

describe("가격", () => {
  it.each([["4,500", 4500], ["4500", 4500], ["4.5", 4500], ["12.000", 12000], ["4,5OO", 4500], ["2024", null], ["4,550", null], ["99", null], ["350000", null]])("%s → %s", (a, b) => expect(parsePriceToken(a)).toBe(b))
  it("한 줄에서 떼어 낸다", () => expect(splitPrices("아메리카노 4,000 4,500원")).toEqual({ rest: "아메리카노", prices: [4000, 4500] }))
  it("용량은 가격이 아니다", () => expect(splitPrices("콜라 500ml").prices).toEqual([]))
  it("입력칸", () => {
    expect(parsePrices("4,500원/5,000")).toEqual([4500, 5000])
    expect(parsePrices("")).toEqual([])
    expect(parsePrices("abc")).toBeNull()
    expect(parsePrices("-100")).toBeNull()
    expect(formatPrices([4500, 5000])).toBe("4,500/5,000")
  })
})
describe("메뉴 구성", () => {
  it("이름과 가격이 떨어져 있는 한 단", () => expect(get([L("DESSERT", 0, 0), L("티라미수", 0, 50), L("6,800", 300, 50), L("소금빵", 0, 100), L("3,500", 300, 100)])).toEqual([["티라미수", [6800]], ["소금빵", [3500]]]))
  it("두 단이 섞이지 않는다", () => expect(get([L("라떼", 0, 50), L("4,500", 200, 50), L("마카롱", 500, 50), L("2,500", 700, 50)]).sort()).toEqual([["라떼", [4500]], ["마카롱", [2500]]].sort()))
  it("HOT/ICE 두 가격", () => expect(get([L("라떼", 0, 50), L("4,500", 200, 50), L("5,000", 330, 50)])).toEqual([["라떼", [4500, 5000]]]))
  it("이름 아래 가격", () => expect(get([L("치즈케이크", 0, 50), L("6,500", 0, 85)])).toEqual([["치즈케이크", [6500]]]))
  it("섹션을 물려받는다", () => expect(buildMenu([L("DESSERT", 0, 0), L("오늘의 메뉴 6,000", 0, 40)])[0].section).toBe("dessert"))
  it("품절 표시", () => expect(buildMenu([L("마카롱 2,500 품절", 0, 0)])[0]).toMatchObject({ name: "마카롱", soldOut: true }))
  it("기운 글줄도 잇는다", () => expect(get([L("티라미수", 0, 50), { text: "6,800", confidence: 0.9, quad: [[300, 65], [400, 70], [399, 94], [299, 89]] }, { text: "바스크 치즈케이크", confidence: 0.9, quad: [[0, 100], [250, 113], [249, 137], [0, 124]] }])).toEqual([["티라미수", [6800]]]))
  it("낮은 확신 글줄은 버린다", () => expect(buildMenu([{ ...L("티라미수 6,800", 0, 0), confidence: 0.3 }])).toEqual([]))
  it("이름 정리", () => expect([cleanName("· 마카롱 ...."), cleanName("라떼 (HOT)")]).toEqual(["마카롱", "라떼"]))
  it("섹션 이름", () => expect([sectionOf("DESSERT"), sectionOf("커피"), sectionOf("커피 케이크")]).toEqual(["dessert", "drink", undefined]))
})
describe("이름 제안", () => {
  const ix = indexNames(["말차 갸또", "바닐라 라떼", "카라멜 라떼", "초코 라떼", "치즈케이크"])
  it.each([["말차 가또", "말차 갸또"], ["바닐라라떼", null], ["전혀 다른 이름", null], ["치즈케미크", "치즈케이크"], ["라떼", null]])("%s → %s", (a, b) => expect(closestName(a, ix)).toBe(b))
  it("후보가 여럿이면 제안하지 않는다", () => expect(closestName("딸기 라테", indexNames(["딸기 라떼", "딸기 라페"]))).toBeNull())
})
describe("모델 후처리", () => {
  it("CTC: 반복과 공백 기호를 정리한다", () => {
    const seq = [1, 1, 0, 1, 2, 0], C = 3, d = new Float32Array(seq.length * C)
    seq.forEach((c, t) => (d[t * C + c] = 0.9))
    expect(ctcDecode(d, [1, seq.length, C], ["<blank>", "가", "나"])[0].text).toBe("가가나")
  })
  it("softmax 합은 1", () => expect(softmax([1000, 999, -5], 1.3).reduce((a, b) => a + b)).toBeCloseTo(1))
  it("분류 이름 순서가 학습 코드와 같다", () => {
    const src = fs.readFileSync("ml/food/classes.py", "utf8")
    const ids = [...src.slice(src.indexOf("CLASSES"), src.indexOf("OTHER")).matchAll(/^\s*"([a-z_]+)"\s*:/gm)].map((x) => x[1])
    expect(FOOD_LABELS.map((l) => l.id)).toEqual([...ids, "other"])
  })
})
