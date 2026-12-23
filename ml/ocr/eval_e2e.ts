/** 앱과 같은 코드(lib/ocr)로 메뉴판 전체를 평가한다.
 *  npx tsx ml/ocr/eval_e2e.ts --set real|synth --split dev|test --det <onnx> --rec <onnx> [--out json] [--verbose] */
import fs from "node:fs"
import path from "node:path"
import sharp from "sharp"
import * as ort from "onnxruntime-node" // 평가 속도용. 앱의 WASM 결과와 일치하는지는 tests/parity.test.ts에서 확인한다
import { buildMenu } from "../../lib/ocr/layout"
import { runOcr, type OcrModels, type Run } from "../../lib/ocr/pipeline"
import { scoreMenus, type Gold } from "./score"

const arg = (k: string, d = "") => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : (process.argv[i + 1] ?? "") }
const M = "data/raw/ocr_models"
const det = arg("det", `${M}/PP-OCRv5_mobile_det_onnx/inference.onnx`)
const rec = arg("rec", `${M}/korean_PP-OCRv5_mobile_rec_onnx/inference.onnx`)
const threads = +arg("threads", "3")

async function load(p: string): Promise<Run> {
  const s = await ort.InferenceSession.create(p, { intraOpNumThreads: threads, logSeverityLevel: 3 })
  return async (x, d) => { const o = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, d) }); const t = o[s.outputNames[0]]; return { data: t.data as Float32Array, dims: t.dims } }
}
/** 난이도별 점수 (합성 메뉴판만 난이도 표시가 있다) */
function levels(g: Gold[], p: ReturnType<typeof buildMenu>[]) {
  const L = [...new Set(g.map((x) => (x as Gold & { level?: string }).level).filter(Boolean))] as string[]
  return Object.fromEntries(L.map((l) => { const i = g.flatMap((x, k) => ((x as Gold & { level?: string }).level === l ? [k] : [])); return [l, scoreMenus(i.map((k) => g[k]), i.map((k) => p[k]))] }))
}
async function main() {
  const set = arg("set", "real"), split = arg("split", "dev")
  const chars = JSON.parse(fs.readFileSync("data/raw/ocr_models/chars.json", "utf8")) as string[]
  const cached = arg("lines-cache") && fs.existsSync(arg("lines-cache"))
  // 다른 엔진의 결과 파일이 아직 없을 때 PP-OCR 결과로 대신 채우지 않도록 막는다
  if (process.argv.includes("--cached-only") && !cached) throw new Error("글줄 파일이 없습니다: " + arg("lines-cache"))
  const models: OcrModels = cached ? (null as never) : { det: await load(det), rec: await load(rec), chars }
  const golds = (JSON.parse(fs.readFileSync(set === "real" ? "data/eval/real_menus.json" : "data/raw/menu_synth/gold.json", "utf8")) as Gold[]).filter((g) => g.split === split)
  const dir = set === "real" ? "data/raw/menu_real/candidates" : "data/raw/menu_synth"
  const preds = [], ms: number[] = []
  // --lines-cache: 인식 결과를 저장해 두고 레이아웃만 다시 평가한다
  const cache = arg("lines-cache")
  if (cache && fs.existsSync(cache)) {
    const L = JSON.parse(fs.readFileSync(cache, "utf8"))
    const P = golds.map((g) => buildMenu(L[g.id]))
    if (process.argv.includes("--verbose")) golds.forEach((g, i) => console.log("##", g.desc ?? g.id, "\n" + P[i].map((e) => `${e.name}=${e.prices.join("/")}`).join("; ")))
    const o = { set, split, n: golds.length, ...scoreMenus(golds, P), by_level: levels(golds, P) }
    console.log(JSON.stringify(o)); if (arg("out")) fs.writeFileSync(arg("out"), JSON.stringify(o, null, 1))
    return
  }
  const dump: Record<string, unknown> = {}
  for (const g of golds) {
    const { data, info } = await sharp(path.join(dir, g.id + ".jpg")).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const t = performance.now()
    const r = await runOcr({ data, width: info.width, height: info.height }, models, { ...(arg("side") ? { maxSide: +arg("side") } : {}), ...(arg("thresh") ? { thresh: +arg("thresh"), boxThresh: +arg("box", "0.6") } : {}), ...(arg("unclip") ? { unclip: +arg("unclip") } : {}) })
    ms.push(performance.now() - t); preds.push(r.entries); dump[g.id] = r.lines
    if (process.argv.includes("--verbose")) { console.log("##", g.desc ?? g.id, "turns", r.turns, "conf", r.meanConfidence.toFixed(2), r.quality.issues.join()); console.log(r.entries.map((e) => `${e.name}=${e.prices.join("/")}`).join("; ")); if (process.argv.includes("--lines")) console.log("   L:", r.lines.map((l) => `${l.text}(${l.confidence.toFixed(2)})`).join(" | ")) }
  }
  if (cache) fs.writeFileSync(cache, JSON.stringify(dump))
  const s = scoreMenus(golds, preds); ms.sort((a, b) => a - b)
  const out = { set, split, n: golds.length, det: path.basename(path.dirname(det)), rec: rec.replace(/\\/g, "/"), ...s, by_level: levels(golds, preds), p50_ms: Math.round(ms[ms.length >> 1]), p95_ms: Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))]) }
  console.log(JSON.stringify(out)); if (arg("out")) fs.writeFileSync(arg("out"), JSON.stringify(out, null, 1))
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
