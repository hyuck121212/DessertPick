/** 앱과 같은 전처리·모델로 test 사진을 분류한다. 모델과 임계값을 val로 정한 다음 한 번만 실행한다.
 *  npx tsx ml/food/eval_app.ts <out.json> [split]   (python ml/food/score_app.py 로 채점) */
import fs from "node:fs"
import * as ort from "onnxruntime-node"
import sharp from "sharp"
import { foodInput, type FoodConfig } from "../../lib/food/classify"

const [out, split = "test"] = process.argv.slice(2)
const man = JSON.parse(fs.readFileSync("public/models/manifest.json", "utf8")) as { food: { file: string; sha256: string; config: FoodConfig } }
const c = man.food.config
const rows = (JSON.parse(fs.readFileSync("data/raw/openimages/split.json", "utf8")) as { id: string; split: string; y: number }[]).filter((r) => r.split === split)
async function main() {
  const s = await ort.InferenceSession.create("public/models/" + man.food.file, { intraOpNumThreads: 4, logSeverityLevel: 3 })
  const res = [], ms: number[] = []
  for (const r of rows) {
    const { data, info } = await sharp(`data/raw/openimages/img/${r.id}.jpg`).rotate().toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const t = performance.now()
    const o = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", foodInput({ data, width: info.width, height: info.height } as never, c), [1, 3, c.size, c.size]) })
    ms.push(performance.now() - t)
    res.push({ ...r, logits: Array.from(o[s.outputNames[0]].data as Float32Array, (v) => +v.toFixed(4)) })
  }
  ms.sort((a, b) => a - b)
  fs.writeFileSync(out, JSON.stringify({ sha256: man.food.sha256, config: c, split, p50_ms: +ms[ms.length >> 1].toFixed(1), p95_ms: +ms[Math.floor(ms.length * 0.95)].toFixed(1), rows: res }))
  console.log(split, res.length, "p50", ms[ms.length >> 1].toFixed(1), "ms")
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
