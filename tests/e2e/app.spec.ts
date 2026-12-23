import { expect, test, type Page } from "@playwright/test"
import fs from "node:fs"

const MENU = "public/samples/menu.jpg"
const NAMES = ["바스크 치즈케이크", "티라미수", "말차 갸또", "레몬 마들렌", "소금빵", "딸기 생크림 케이크"]
/** 모델을 처음 받고 읽는 시간까지 기다린다 */
const SLOW = { timeout: 120_000 }

const upload = (p: Page, f: Parameters<Page["setInputFiles"]>[1]) => p.setInputFiles("#photo-upload", f)
const picked = (p: Page) => p.locator("div.bg-accent\\/50 p.font-semibold").allTextContents()
async function manual(p: Page, items: [string, string][], drink = "아메리카노") {
  await p.goto("/")
  await p.fill("#beverage-input", drink)
  await p.getByRole("button", { name: "메뉴 직접 입력" }).click()
  for (const [n, v] of items) {
    await p.getByRole("button", { name: "메뉴 추가" }).click()
    await p.getByLabel("메뉴 이름").last().fill(n)
    await p.getByPlaceholder("가격").last().fill(v)
    await p.getByPlaceholder("가격").last().blur()
  }
}
const mode = (p: Page, name: string) => p.getByRole("button", { name: new RegExp(name) }).click()

test("메뉴판 사진 → 네 가지 조합 추천 → 저장 → 새로고침 → 삭제 (키 없음)", async ({ page }) => {
  const errors: string[] = [], outside: string[] = []
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
  page.on("pageerror", (e) => errors.push(String(e)))
  page.on("request", (r) => !/^(http:\/\/localhost|blob:|data:)/.test(r.url()) && outside.push(r.url()))
  page.on("request", (r) => r.method() === "POST" && outside.push(r.url()))
  await page.goto("/")
  await page.fill("#beverage-input", "아메리카노")
  await upload(page, MENU)
  await expect(page.getByText("원하는 조합을")).toBeVisible(SLOW)
  await page.getByText(/디저트 \d+개 · 음료/).click()
  const read = await page.getByLabel("메뉴 이름").evaluateAll((l) => l.map((x) => (x as HTMLInputElement).value))
  for (const n of NAMES) expect(read.map((x) => x.replace(/\s/g, ""))).toContain(n.replace(/\s/g, ""))
  for (const m of ["달달구리", "디카페인", "저칼로리"]) {
    await mode(page, m)
    await expect(page.getByText("추천 디저트")).toBeVisible()
    const r = await picked(page)
    expect(r.length).toBeGreaterThan(0)
    expect(r.length).toBeLessThanOrEqual(3)
    for (const n of r) expect(read).toContain(n)
    await page.getByRole("button", { name: "다른 조합" }).click()
  }
  await mode(page, "직접 입력")
  await expect(page.locator("#custom-beverage")).toHaveValue("아메리카노")
  await page.fill("#notes", "초코 싫어요, 딸기 좋아해요")
  await page.getByRole("button", { name: "추천받기" }).click()
  await expect(page.getByText("추천 디저트")).toBeVisible()
  expect((await picked(page))[0]).toContain("딸기")
  for (const name of ["첫 이름", "두 번째 이름"]) {
    await page.getByRole("button", { name: "저장하기" }).click()
    await page.getByPlaceholder("원하는 조합 이름").fill(name)
    await page.getByRole("button", { name: "저장", exact: true }).click()
    await expect(page.getByText(/저장했어요/)).toBeVisible()
  }
  await expect(page.getByText("같은 조합이 있어서")).toBeVisible()
  await page.reload()
  await page.getByRole("button", { name: "저장소" }).click()
  await expect(page.getByText("두 번째 이름")).toBeVisible()
  await expect(page.getByText("첫 이름")).toHaveCount(0)
  await page.getByText("두 번째 이름").click()
  await expect(page.getByText("추천 디저트")).toBeVisible()
  await page.getByRole("button", { name: "종료하기" }).click()
  await page.getByRole("button", { name: "저장소" }).click()
  await page.getByRole("button", { name: "두 번째 이름 삭제" }).click()
  await expect(page.getByText("???조합")).toHaveCount(3)
  expect(errors).toEqual([])
  expect(outside).toEqual([])
})

test("인터넷이 끊겨도 한 번 받은 모델로 다시 읽는다", async ({ page, context }) => {
  await page.goto("/")
  await upload(page, MENU)
  await expect(page.getByText("원하는 조합을")).toBeVisible(SLOW)
  await page.getByRole("button", { name: "처음으로" }).click()
  await context.setOffline(true)
  await upload(page, "tests/e2e/fixtures/rotated.jpg")
  await expect(page.getByText(/디저트 [3-9]개/)).toBeVisible(SLOW)
})

test("모델을 받지 못하면 이유를 알리고 직접 입력으로 이어진다", async ({ page }) => {
  await page.route("**/models/*.onnx*", (r) => r.abort())
  await page.goto("/")
  await upload(page, MENU)
  await expect(page.getByText("인식 모델을 불러오지 못했어요")).toBeVisible({ timeout: 30_000 })
  await page.getByRole("button", { name: "메뉴 직접 입력" }).click()
  await expect(page.getByRole("button", { name: "메뉴 추가" })).toBeVisible()
})

test("파일 오류를 구분한다", async ({ page }) => {
  await page.goto("/")
  await upload(page, { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") })
  await expect(page.getByText("사진 파일만 읽을 수 있어요")).toBeVisible()
  await upload(page, { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(0) })
  await expect(page.getByText("사진이 비어 있거나")).toBeVisible()
  await upload(page, { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not an image") })
  await expect(page.getByText("이 사진을 열 수 없어요")).toBeVisible(SLOW)
})

test("메뉴가 없는 사진은 메뉴를 지어내지 않는다", async ({ page }) => {
  await page.goto("/")
  await upload(page, "tests/e2e/fixtures/blank.jpg")
  await expect(page.getByText("원하는 조합을")).toBeVisible(SLOW)
  await expect(page.getByLabel("메뉴 이름")).toHaveCount(0)
  await page.fill("#drink-input", "라떼")
  await mode(page, "달달구리")
  await expect(page.getByText("아직 디저트 메뉴가 없어요")).toBeVisible()
  await expect(page.getByRole("button", { name: "저장하기" })).toHaveCount(0)
})

test("취소와 늦은 응답이 새 화면을 덮어쓰지 않는다", async ({ page }) => {
  await page.goto("/")
  await upload(page, MENU)
  await page.getByRole("button", { name: "취소" }).click()
  await expect(page.locator("#beverage-input")).toBeVisible()
  await upload(page, "tests/e2e/fixtures/blank.jpg")
  await expect(page.getByText("원하는 조합을")).toBeVisible(SLOW)
  await page.waitForTimeout(3000)
  await expect(page.getByLabel("메뉴 이름")).toHaveCount(0)
})

test("메뉴를 고치면 추천과 가격에 반영되고 지난 가격을 알려 준다", async ({ page }) => {
  await manual(page, [["티라미수", "6800"], ["소금빵", "3,500"]])
  await page.getByLabel("매장 이름").fill("동네 카페")
  await mode(page, "달달구리")
  await expect(page.getByText("6,800원")).toBeVisible()
  await page.getByRole("button", { name: "다른 조합" }).click()
  await page.getByText(/디저트 2개/).click()
  await page.getByPlaceholder("가격").first().fill("7200")
  await page.getByPlaceholder("가격").first().blur()
  await expect(page.getByText(/지난번 6,800원/)).toBeVisible()
  await page.getByLabel("소금빵 삭제").click()
  await mode(page, "달달구리")
  await expect(page.getByText("7,200원")).toBeVisible()
  expect(await picked(page)).toEqual(["티라미수"])
})

test("알레르기는 확인을 누르기 전에 추천하지 않는다", async ({ page }) => {
  await manual(page, [["땅콩 쿠키", "3000"], ["레몬 마들렌", "3200"]])
  await mode(page, "직접 입력")
  await page.fill("#notes", "땅콩 알레르기 있어요")
  await page.getByRole("button", { name: "추천받기" }).click()
  await expect(page.getByText("추천을 멈췄어요")).toBeVisible()
  expect(await picked(page)).toEqual([])
  await page.getByRole("button", { name: /매장에 확인할게요/ }).click()
  await expect(page.getByText("추천 디저트")).toBeVisible()
  expect(await picked(page)).toEqual(["레몬 마들렌"])
})

test("저칼로리: 공공데이터에 있는 제품만 영양 값을 보여 준다", async ({ page }) => {
  const c = JSON.parse(fs.readFileSync("public/data/catalog.json", "utf8"))
  const row = c.products.find((p: unknown[]) => p[4] === 0 || (p[3] as string)?.startsWith("dessert") ) ?? c.products.find((p: unknown[]) => /치즈케이크/.test(p[1] as string))
  const cake = c.products.find((p: unknown[]) => /치즈케이크$/.test(p[1] as string)) ?? row
  await manual(page, [[cake[1], "5000"], ["우리집 특제 쿠키", "3000"]])
  await page.getByLabel("매장 이름").fill(c.brands[cake[0] - 1])
  await mode(page, "저칼로리")
  await page.getByText("맛 정보와 영양 정보").click()
  await expect(page.getByText(new RegExp(`${cake[6]}kcal`)).first()).toBeVisible()
  await expect(page.getByText("맛 정보와 영양 정보")).toHaveCount(1)
})

test("음료를 안 적으면 먼저 물어본다", async ({ page }) => {
  await manual(page, [["티라미수", ""]], "")
  await mode(page, "달달구리")
  await expect(page.getByText("음료를 먼저 알려 주세요")).toBeVisible()
  await page.fill("#drink-input", "카페라떼")
  await page.getByRole("button", { name: /달달구리/ }).press("Enter")
  await expect(page.getByText("카페라떼와 어울리는")).toBeVisible()
})

for (const w of [360, 390, 430, 1280])
  test(`가로 넘침 없음 ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 860 })
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    await manual(page, [["아주아주 긴 이름의 딸기 생크림 얼그레이 케이크", "12,500/13,500"]])
    expect(await fits()).toBe(true)
    await mode(page, "달달구리")
    await expect(page.getByText("추천 디저트")).toBeVisible()
    expect(await fits()).toBe(true)
  })

const F = "tests/e2e/fixtures/"
test("디저트 사진 → 후보를 눌러 확인 → 추천", async ({ page }) => {
  await page.goto("/")
  await page.fill("#beverage-input", "아메리카노")
  await upload(page, F + "macaron.jpg")
  await page.getByRole("button", { name: /^마카롱 \d+%/ }).click(SLOW)
  await expect(page.getByText("마카롱 메뉴를 추가했어요")).toBeVisible()
  await mode(page, "달달구리")
  await expect(page.getByText("추천 디저트")).toBeVisible()
  expect(await picked(page)).toEqual(["마카롱"])
})
test("음료와 디저트가 함께 찍힌 사진은 자동으로 정하지 않고 후보만 보여 준다", async ({ page }) => {
  await page.goto("/")
  await page.fill("#beverage-input", "아메리카노")
  await upload(page, F + "mixed.jpg")
  await expect(page.getByRole("button", { name: /\d+%$/ }).first()).toBeVisible(SLOW)
  await expect(page.getByText("메뉴 직접 입력하기")).toBeVisible()
})
test("음식이 아닌 사진은 메뉴 후보를 내지 않는다", async ({ page }) => {
  await page.goto("/")
  await page.fill("#beverage-input", "아메리카노")
  await upload(page, F + "bird.jpg")
  await expect(page.getByText(/메뉴를 찾지 못했어요/)).toBeVisible(SLOW)
  await expect(page.getByRole("button", { name: /\d+%$/ })).toHaveCount(0)
})
