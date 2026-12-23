// 서버 없이 올릴 수 있는 정적 파일을 out/ 에 만든다. 예: NEXT_PUBLIC_BASE_PATH=/DessertPick npm run build:static
import { spawnSync } from "node:child_process"
import fs from "node:fs"
const env = { ...process.env, NEXT_PUBLIC_STATIC: "1" }
// 정적 빌드도 .next를 쓰므로, 있던 서버 빌드를 옮겨 두었다가 되돌린다 (npm start가 깨지지 않도록)
const KEEP = ".next-server"
if (fs.existsSync(KEEP)) {
  // 지난번에 중간에 끊긴 경우
  fs.rmSync(".next", { recursive: true, force: true })
  fs.renameSync(KEEP, ".next")
}
if (fs.existsSync(".next")) {
  try {
    fs.renameSync(".next", KEEP)
  } catch {
    console.error("실행 중인 앱이 .next 폴더를 쓰고 있어요. npm start나 npm run dev를 끄고 다시 실행해 주세요.")
    process.exit(1)
  }
}
const r = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { stdio: "inherit", env })
if (r.status === 0) fs.writeFileSync("out/.nojekyll", "")
fs.rmSync(".next", { recursive: true, force: true })
if (fs.existsSync(KEEP)) fs.renameSync(KEEP, ".next")
process.exit(r.status ?? 1)
