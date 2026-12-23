import fs from "node:fs"
import { beforeAll, describe, expect, it } from "vitest"
import * as native from "onnxruntime-node"
import * as wasm from "onnxruntime-web/wasm"
import sharp from "sharp"
import { classifyFood, foodInput, type FoodConfig, type FoodResult } from "../lib/food/classify"
import { runOcr, type OcrResult, type Run } from "../lib/ocr/pipeline"
import type { Raster } from "../lib/ocr/raster"

/** 평가(onnxruntime-node)와 앱(WASM)이 같은 답을 내는지, 전처리가 학습(Python)과 같은지 확인한다. */
const man = JSON.parse(fs.readFileSync("public/models/manifest.json", "utf8")) as { det: { file: string }; rec: { file: string }; food: { file: string; config: FoodConfig }; chars: { file: string } }
const file = (k: "det" | "rec" | "food" | "chars") => "public/models/" + man[k].file
type Session = { inputNames: readonly string[]; outputNames: readonly string[]; run: (f: never) => Promise<Record<string, { data: unknown; dims: readonly number[] }>> }
const runner = (s: Session, T: typeof native.Tensor | typeof wasm.Tensor): Run => async (x, d) => {
  const o = (await s.run({ [s.inputNames[0]]: new T("float32", x, d) } as never))[s.outputNames[0]]
  return { data: Float32Array.from(o.data as Float32Array), dims: o.dims }
}
const out: Record<string, { food: FoodResult; ocr: OcrResult; logits: Float32Array }> = {}
let img: Raster

beforeAll(async () => {
  const { data, info } = await sharp("public/samples/menu.jpg").ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  img = { data, width: info.width, height: info.height } as unknown as Raster
  wasm.env.wasm.numThreads = 1
  wasm.env.logLevel = "error"
  const chars = JSON.parse(fs.readFileSync(file("chars"), "utf8")) as string[]
  for (const [k, make] of [
    ["node", async (f: string) => runner((await native.InferenceSession.create(f, { intraOpNumThreads: 2, logSeverityLevel: 3 })) as unknown as Session, native.Tensor)],
    ["wasm", async (f: string) => runner((await wasm.InferenceSession.create(new Uint8Array(fs.readFileSync(f)), { executionProviders: ["wasm"], logSeverityLevel: 3 })) as unknown as Session, wasm.Tensor)],
  ] as const) {
    const [det, rec, food] = [await make(file("det")), await make(file("rec")), await make(file("food"))]
    const c = man.food.config
    out[k] = { food: await classifyFood(img, food, c), ocr: await runOcr(img, { det, rec, chars }), logits: (await food(foodInput(img, c), [1, 3, c.size, c.size])).data as Float32Array }
  }
}, 240_000)

describe("평가 환경과 앱 환경의 일치", () => {
  it("음식 분류 로짓 차이가 작다", () => {
    const a = out.node.logits, b = out.wasm.logits
    expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeLessThan(0.02)
    expect(out.wasm.food.top.map((t) => t.id)).toEqual(out.node.food.top.map((t) => t.id))
  })
  it("같은 메뉴와 가격을 읽는다", () => {
    const f = (r: OcrResult) => r.entries.map((e) => [e.name, e.prices])
    expect(f(out.wasm.ocr)).toEqual(f(out.node.ocr))
    expect(out.wasm.ocr.entries.length).toBeGreaterThan(5)
  })
})
