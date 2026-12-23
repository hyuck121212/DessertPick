// out/ 정적 빌드를 GitHub Pages와 같은 조건(하위 경로, 특수 헤더 없음)으로 띄워 샘플 인식→추천까지 확인한다
import { chromium } from "@playwright/test"
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
const base = process.argv[2] ?? "/DessertPick"
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" }
const root = path.resolve("out")
const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split("?")[0])
  const f = path.join(root, u.startsWith(base) ? u.slice(base.length) || "/" : "/none", u.endsWith("/") ? "index.html" : "")
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end()
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] ?? "application/octet-stream" })
  fs.createReadStream(f).pipe(r)
}).listen(0)
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
const bad = []
p.on("response", (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`))
p.on("pageerror", (e) => bad.push(String(e)))
await p.goto(`http://localhost:${s.address().port}${base}/`)
const t = Date.now()
await p.fill("#beverage-input", "아메리카노")
await p.getByRole("button", { name: "샘플로 체험" }).click()
await p.getByText("원하는 조합을").waitFor({ timeout: 150000 })
const sec = (Date.now() - t) / 1000
await p.getByRole("button", { name: /달달구리/ }).click()
await p.getByText("추천 디저트").waitFor()
console.log("추천:", await p.locator("div.bg-accent\\/50 p.font-semibold").allTextContents(), `모델 준비+인식 ${sec.toFixed(1)}초, isolated=${await p.evaluate(() => crossOriginIsolated)}`)
await b.close(); s.close()
if (bad.length) { console.error("오류:", bad); process.exit(1) }
