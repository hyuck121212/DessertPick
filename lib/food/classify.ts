import { resize, type Raster } from "../ocr/raster"
import type { Run } from "../ocr/pipeline"
import { FOOD_LABELS } from "./labels"

export interface FoodConfig {
  size: number
  mean: number[]
  std: number[]
  /** 검증셋에서 맞춘 온도(확률 보정) */
  temperature: number
  /** 이 값보다 낮으면 "잘 모르겠음"으로 답한다. 검증셋에서 정했다. */
  threshold: number
}
export interface FoodGuess {
  id: string
  ko: string
  kind: "dessert" | "drink" | "other"
  prob: number
}
export interface FoodResult {
  top: FoodGuess[]
  /** 확신이 있고 음식인 경우만 true */
  confident: boolean
}

/** 학습 때와 같은 전처리: 짧은 변을 size/0.875로 맞추고 중앙을 자른다. */
export function foodInput(src: Raster, c: FoodConfig) {
  const s = Math.round(c.size / 0.875)
  const k = s / Math.min(src.width, src.height)
  const r = resize(src, Math.max(s, Math.round(src.width * k)), Math.max(s, Math.round(src.height * k)))
  const ox = (r.width - c.size) >> 1
  const oy = (r.height - c.size) >> 1
  const n = c.size * c.size
  const t = new Float32Array(3 * n)
  for (let y = 0; y < c.size; y++)
    for (let x = 0; x < c.size; x++) {
      const p = ((y + oy) * r.width + x + ox) * 4
      for (let ch = 0; ch < 3; ch++) t[ch * n + y * c.size + x] = (r.data[p + ch] / 255 - c.mean[ch]) / c.std[ch]
    }
  return t
}

export function softmax(logits: ArrayLike<number>, temperature = 1) {
  const l = Array.from(logits, (v) => v / temperature)
  const m = Math.max(...l)
  const e = l.map((v) => Math.exp(v - m))
  const s = e.reduce((a, b) => a + b, 0)
  return e.map((v) => v / s)
}

export async function classifyFood(src: Raster, run: Run, c: FoodConfig): Promise<FoodResult> {
  const o = await run(foodInput(src, c), [1, 3, c.size, c.size])
  const p = softmax(o.data, c.temperature)
  const all = p.map((prob, i) => ({ ...FOOD_LABELS[i], prob })).sort((a, b) => b.prob - a.prob)
  return { top: all.slice(0, 3), confident: all[0].kind !== "other" && all[0].prob >= c.threshold }
}
