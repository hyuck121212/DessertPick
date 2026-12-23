// 앱에서 사진을 고른 뒤 조합 선택 화면이 나올 때까지의 시간. node scripts/latency.mjs <url> [사진] [횟수]
import { chromium } from "@playwright/test"
const [url, file = "public/samples/menu.jpg", n = "7"] = process.argv.slice(2)
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
await p.goto(url)
const ms = []
for (let i = 0; i <= +n; i++) {
  await p.fill("#beverage-input", "아메리카노")
  const t = Date.now()
  await p.setInputFiles("#photo-upload", file)
  await p.getByText("원하는 조합을").waitFor({ timeout: 120000 })
  ms.push(Date.now() - t)
  await p.getByRole("button", { name: "처음으로" }).click()
}
const [first, ...rest] = ms
rest.sort((a, b) => a - b)
console.log(JSON.stringify({ isolated: await p.evaluate(() => crossOriginIsolated), first_ms: first, p50_ms: rest[rest.length >> 1], max_ms: rest.at(-1), runs: rest.length }))
await b.close()
