/// <reference lib="webworker" />
/** OCR과 음식 분류를 브라우저 안에서 실행한다. 사진은 이 워커 밖으로 나가지 않는다. */
import * as ort from "onnxruntime-web/wasm"
import { classifyFood, type FoodConfig, type FoodResult } from "../lib/food/classify"
import { namesWithoutPrice } from "../lib/ocr/layout"
import { runOcr, type OcrResult, type Run } from "../lib/ocr/pipeline"
import type { Raster } from "../lib/ocr/raster"
import { isDessertName, isDrinkName } from "../lib/recommend/taste"

interface ModelFile { file: string; bytes: number; sha256: string }
interface Manifest { version: string; det: ModelFile; rec: ModelFile; food: ModelFile & { config: FoodConfig }; chars: ModelFile }
export interface AnalyzeResult { ocr: Omit<OcrResult, "lines"> & { lineCount: number }; food: FoodResult; ms: { ocr: number; food: number } }
export type WorkerIn = { type: "init"; base: string } | { type: "analyze"; id: number; file: Blob }
export type WorkerOut =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "result"; id: number; result: AnalyzeResult }
  | { type: "error"; id: number; code: "decode" | "model" | "run"; message: string }

const ctx = self as unknown as DedicatedWorkerGlobalScope
const post = (m: WorkerOut) => ctx.postMessage(m)
const MAX_SIDE = 2400
let base = ""
let ready: Promise<{ det: Run; rec: Run; food: Run; chars: string[]; config: FoodConfig }> | null = null

async function fetchModel(m: ModelFile, version: string, onBytes: (n: number) => void): Promise<Uint8Array> {
  const url = `${base}/models/${m.file}?v=${version}`
  // 한 번 받은 모델은 Cache Storage에 두고 오프라인에서도 쓴다
  const cache = typeof caches === "undefined" ? null : await caches.open("dessertpick-models").catch(() => null)
  const hit = await cache?.match(url)
  if (hit) {
    const b = new Uint8Array(await hit.arrayBuffer())
    if (b.byteLength === m.bytes) return onBytes(m.bytes), b
    await cache?.delete(url)
  }
  const r = await fetch(url)
  if (!r.ok || !r.body) throw new Error(`${m.file} ${r.status}`)
  const buf = new Uint8Array(m.bytes)
  const rd = r.body.getReader()
  let o = 0
  for (;;) {
    const { done, value } = await rd.read()
    if (done) break
    if (o + value.length > m.bytes) throw new Error(`${m.file} 크기 불일치`)
    buf.set(value, o)
    o += value.length
    onBytes(value.length)
  }
  if (o !== m.bytes) throw new Error(`${m.file} 다운로드가 끊겼어요`)
  if (crypto.subtle) {
    const h = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buf)), (x) => x.toString(16).padStart(2, "0")).join("")
    if (h !== m.sha256) throw new Error(`${m.file} 체크섬 불일치`)
  }
  await cache?.put(url, new Response(buf.slice())).catch(() => {})
  return buf
}

async function init() {
  const man = (await (await fetch(`${base}/models/manifest.json`, { cache: "no-cache" }).catch(async () => (await caches.match(`${base}/models/manifest.json`)) ?? Promise.reject(new Error("offline")))).json()) as Manifest
  if (typeof caches !== "undefined") caches.open("dessertpick-models").then((c) => c.put(`${base}/models/manifest.json`, new Response(JSON.stringify(man)))).catch(() => {})
  ort.env.wasm.wasmPaths = `${base}/ort/`
  // 교차 출처 격리가 없으면 onnxruntime이 스스로 단일 스레드로 돈다
  ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 1)
  ort.env.logLevel = "error"
  const files = [man.det, man.rec, man.food, man.chars]
  const total = files.reduce((a, f) => a + f.bytes, 0)
  let loaded = 0
  const on = (n: number) => post({ type: "progress", loaded: (loaded += n), total })
  const [det, rec, food, chars] = await Promise.all(files.map((f) => fetchModel(f, man.version, on)))
  const make = async (b: Uint8Array): Promise<Run> => {
    const s = await ort.InferenceSession.create(b, { executionProviders: ["wasm"], graphOptimizationLevel: "all", logSeverityLevel: 3 })
    return async (x, dims) => {
      const t = new ort.Tensor("float32", x, dims)
      const o = (await s.run({ [s.inputNames[0]]: t }))[s.outputNames[0]]
      const r = { data: Float32Array.from(o.data as Float32Array), dims: o.dims }
      o.dispose()
      return r
    }
  }
  const m = { det: await make(det), rec: await make(rec), food: await make(food), chars: JSON.parse(new TextDecoder().decode(chars)) as string[], config: man.food.config }
  // 모델이 바뀌면 이전 판은 지워 저장 공간을 돌려준다
  if (typeof caches !== "undefined")
    caches.open("dessertpick-models").then(async (c) => {
      for (const r of await c.keys()) if (r.url.includes("?v=") && !r.url.endsWith(`?v=${man.version}`)) await c.delete(r)
    }).catch(() => {})
  post({ type: "ready" })
  return m
}
const load = () => (ready ??= init().catch((e) => { ready = null; throw e }))

async function decode(file: Blob): Promise<Raster> {
  const bm = await createImageBitmap(file, { imageOrientation: "from-image" })
  const k = Math.min(1, MAX_SIDE / Math.max(bm.width, bm.height))
  const w = Math.max(1, Math.round(bm.width * k))
  const h = Math.max(1, Math.round(bm.height * k))
  const c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!
  c.fillStyle = "#fff"
  c.fillRect(0, 0, w, h)
  c.drawImage(bm, 0, 0, w, h)
  bm.close()
  return { data: c.getImageData(0, 0, w, h).data, width: w, height: h }
}

let queue: Promise<unknown> = Promise.resolve()
ctx.onmessage = (e: MessageEvent<WorkerIn>) => {
  const d = e.data
  if (d.type === "init") {
    base = d.base
    load().catch(() => {})
    return
  }
  queue = queue.then(async () => {
    let m, img: Raster
    try { img = await decode(d.file) } catch (x) { return post({ type: "error", id: d.id, code: "decode", message: String(x) }) }
    try { m = await load() } catch (x) { return post({ type: "error", id: d.id, code: "model", message: String(x) }) }
    try {
      const t0 = performance.now()
      const food = await classifyFood(img, m.food, m.config)
      const t1 = performance.now()
      const { lines, entries, ...rest } = await runOcr(img, m)
      const used = new Set(entries.map((x) => x.name.replace(/\s/g, "")))
      const extra = namesWithoutPrice(lines, (s) => isDessertName(s) || isDrinkName(s), used)
      post({ type: "result", id: d.id, result: { ocr: { ...rest, entries: [...entries, ...extra], lineCount: lines.filter((l) => l.confidence > 0.6 && l.text.length > 1).length }, food, ms: { food: t1 - t0, ocr: performance.now() - t1 } } })
    } catch (x) { post({ type: "error", id: d.id, code: "run", message: String(x) }) }
  })
}
