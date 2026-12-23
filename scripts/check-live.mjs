// 공개된 웹 데모에서 사진 인식, 추천, 저장, 오프라인 동작을 확인한다. node scripts/check-live.mjs [주소]
import { chromium, devices } from "@playwright/test"
const url = process.argv[2] ?? "https://hyuck121212.github.io/DessertPick/"
const b = await chromium.launch()
let failed = false
async function run(name, options, f) {
  const c = await b.newContext({ locale: "ko-KR", ...options })
  const p = await c.newPage()
  const bad = [], outside = new Set()
  let offline = false
  p.on("response", (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`))
  p.on("pageerror", (e) => bad.push(String(e)))
  p.on("request", (r) => {
    if (!r.url().startsWith(new URL(url).origin) && !/^(blob|data):/.test(r.url())) outside.add(r.url())
    if (r.method() !== "GET") outside.add(`${r.method()} ${r.url()}`)
  })
  try {
    await p.goto(url)
    const out = await f(p, c, (v) => (offline = v))
    if (!offline && bad.length) throw new Error(bad.join("\n"))
    if (outside.size) throw new Error("외부 전송: " + [...outside].join(", "))
    console.log("통과", name, out ?? "")
  } catch (e) {
    failed = true
    console.log("실패", name, String(e).slice(0, 500))
  }
  await c.close()
}
const SLOW = { timeout: 120000 }
const picked = (p) => p.locator("div.bg-accent\\/50 p.font-semibold").allTextContents()
const drink = (p) => p.fill("#beverage-input", "아메리카노")
const phone = devices["Pixel 7"]
await Promise.all([
  run("휴대폰 크기: 메뉴판 → 추천 → 저장 → 새로고침", phone, async (p) => {
    await drink(p)
    const t = Date.now()
    await p.setInputFiles("#photo-upload", "public/samples/menu.jpg")
    await p.getByText("원하는 조합을").waitFor(SLOW)
    const s = ((Date.now() - t) / 1000).toFixed(1)
    await p.getByRole("button", { name: /달달구리/ }).click()
    await p.getByText("추천 디저트").waitFor()
    const r = await picked(p)
    if (!r.length || r.length > 3) throw new Error("추천 수 " + r.length)
    await p.getByRole("button", { name: "저장하기" }).click()
    await p.getByPlaceholder("원하는 조합 이름").fill("데모 확인")
    await p.getByRole("button", { name: "저장", exact: true }).click()
    await p.getByText(/저장했어요/).waitFor()
    await p.reload()
    await p.getByRole("button", { name: "저장소" }).click()
    await p.getByText("데모 확인").waitFor()
    return `${r.join(", ")} (모델 받기 포함 ${s}초)`
  }),
  run("PC 크기: 음식 사진 → 후보 → 추천", { viewport: { width: 1280, height: 860 } }, async (p) => {
    await drink(p)
    await p.setInputFiles("#photo-upload", "tests/e2e/fixtures/macaron.jpg")
    await p.getByRole("button", { name: /^마카롱 \d+%/ }).click(SLOW)
    await p.getByRole("button", { name: /달달구리/ }).click()
    await p.getByText("추천 디저트").waitFor()
    return (await picked(p)).join(", ")
  }),
])
await run("인터넷을 끊은 뒤 다시 읽기", phone, async (p, c, off) => {
  await drink(p)
  await p.getByRole("button", { name: "샘플로 체험" }).click()
  await p.getByText("원하는 조합을").waitFor(SLOW)
  await p.getByRole("button", { name: "처음으로" }).click()
  off(true)
  await c.setOffline(true)
  await drink(p)
  await p.setInputFiles("#photo-upload", "public/samples/menu.jpg")
  await p.getByText("원하는 조합을").waitFor(SLOW)
})
await b.close()
process.exit(failed ? 1 : 0)
