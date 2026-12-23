import { DET_CONFIG, detBoxes, detInput, type DetConfig } from "./detect"
import { buildMenu, type MenuEntry, type TextLine } from "./layout"
import { assessQuality, type Quality, type Raster, rotate90 } from "./raster"
import { ctcDecode, quadSize, recBatches } from "./recognize"

export interface Tensor {
  data: Float32Array
  dims: readonly number[]
}
/** onnxruntime-web / onnxruntime-node 어느 쪽이든 끼울 수 있는 실행기 */
export type Run = (input: Float32Array, dims: number[]) => Promise<Tensor>
export interface OcrModels {
  det: Run
  rec: Run
  chars: string[]
}
export interface OcrResult {
  lines: TextLine[]
  entries: MenuEntry[]
  quality: Quality
  /** 자동으로 바로 세운 회전(시계 방향 90도 단위) */
  turns: number
  meanConfidence: number
}

const mean = (l: TextLine[]) => {
  let s = 0
  let n = 0
  for (const x of l) (s += x.confidence * x.text.length), (n += x.text.length)
  return n ? s / n : 0
}

async function readLines(img: Raster, m: OcrModels, c: DetConfig, limit = Infinity) {
  const di = detInput(img, c)
  const p = await m.det(di.tensor, [1, 3, di.height, di.width])
  const boxes = detBoxes(p.data, di.width, di.height, img.width, img.height, c)
  const tall = boxes.filter((b) => { const s = quadSize(b.quad); return s.h > s.w * 1.8 }).length
  const pick = boxes.length > limit ? [...boxes].sort((a, b) => quadSize(b.quad).w - quadSize(a.quad).w).slice(0, limit) : boxes
  const lines: TextLine[] = new Array(pick.length)
  for (const b of recBatches(img, pick.map((x) => x.quad))) {
    const r = await m.rec(b.tensor, [b.n, 3, 48, b.width])
    ctcDecode(r.data, r.dims, m.chars).forEach((t, k) => (lines[b.index[k]] = { ...t, quad: pick[b.index[k]].quad }))
  }
  return { lines, tallRatio: boxes.length ? tall / boxes.length : 0 }
}

export async function runOcr(src: Raster, m: OcrModels, cfg: Partial<DetConfig> = {}): Promise<OcrResult> {
  const c = { ...DET_CONFIG, ...cfg }
  const quality = assessQuality(src)
  let best = await readLines(src, m, c)
  let turns = 0
  let img = src
  const conf0 = mean(best.lines)
  // 세로로 긴 글줄이 많으면 옆으로 누운 사진, 확신이 매우 낮으면 뒤집힌 사진일 수 있다
  const tries = best.lines.length >= 3 && best.tallRatio > 0.5 ? [1, 3] : best.lines.length >= 4 && conf0 < 0.62 ? [2] : []
  let score = conf0
  for (const t of tries) {
    const r = rotate90(src, t)
    const probe = await readLines(r, m, c, 12)
    const s = mean(probe.lines)
    if (s > score + 0.08) (score = s), (turns = t), (img = r)
  }
  if (turns) best = await readLines(img, m, c)
  return { lines: best.lines, entries: buildMenu(best.lines), quality, turns, meanConfidence: mean(best.lines) }
}
