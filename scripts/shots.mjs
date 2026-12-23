// 화면 비교용 스크린샷. node scripts/shots.mjs <baseURL> <outDir>
import { chromium } from "@playwright/test"
import fs from "node:fs"
const [, , base, out] = process.argv
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch()
await Promise.all([[360, 780], [390, 844], [430, 932], [1280, 860]].map(async ([w, h]) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", locale: "ko-KR" })).newPage()
  const shot = (n) => p.screenshot({ path: `${out}/${w}-${n}.png`, fullPage: n !== "loading" })
  await p.goto(base); await p.waitForTimeout(800); await shot("main")
  await p.fill("#beverage-input", "아메리카노")
  await p.setInputFiles("#photo-upload", "public/samples/menu.jpg")
  await p.getByText("사진을 읽고 있어요").waitFor({ timeout: 90000 }); await shot("loading")
  await p.getByText("달달구리 조합").waitFor({ timeout: 90000 }); await p.waitForTimeout(400); await shot("selection")
  await p.getByText(/디저트 \d+개 · 음료/).click(); await p.waitForTimeout(300); await shot("selection-edit"); await p.getByText(/디저트 \d+개 · 음료/).click()
  await p.getByText("달달구리 조합").click(); await p.getByText("추천 디저트").waitFor(); await p.waitForTimeout(400); await shot("result")
  await p.getByRole("button", { name: "저장하기" }).click(); await p.getByPlaceholder("원하는 조합 이름").fill("오늘의 카페 세트"); await p.getByRole("button", { name: "저장", exact: true }).click(); await p.getByText("저장했어요").waitFor()
  await p.getByRole("button", { name: /다른 조합/ }).click(); await p.getByText("직접 입력").click(); await p.waitForTimeout(400); await shot("custom")
  await p.goto(base); await p.getByRole("button", { name: "저장소" }).click(); await p.getByText("오늘의 카페 세트").waitFor(); await p.waitForTimeout(400); await shot("storage")
}))
await b.close()
