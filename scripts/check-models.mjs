// public/models 의 파일 크기와 SHA-256이 manifest.json과 같은지 확인한다
import { createHash } from "node:crypto"
import fs from "node:fs"
const dir = "public/models/"
const m = JSON.parse(fs.readFileSync(dir + "manifest.json", "utf8"))
let bad = 0
for (const k of ["det", "rec", "food", "chars"]) {
  const p = dir + m[k].file
  const b = fs.existsSync(p) ? fs.readFileSync(p) : null
  const ok = b && b.length === m[k].bytes && createHash("sha256").update(b).digest("hex") === m[k].sha256
  console.log(`${ok ? "OK  " : "FAIL"} ${k.padEnd(5)} ${m[k].file} ${b ? (b.length / 1e6).toFixed(1) + "MB" : "없음"}`)
  if (!ok) bad++
}
if (bad) {
  console.error("모델 파일이 없거나 손상됐습니다. git lfs가 아닌 일반 파일로 들어 있으니 저장소를 다시 받아 주세요.")
  process.exit(1)
}
