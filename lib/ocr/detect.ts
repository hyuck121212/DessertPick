import { type Pt, type Raster, resize } from "./raster"

export interface TextBox {
  quad: Pt[] // 좌상, 우상, 우하, 좌하 (원본 좌표)
  score: number
}
export interface DetConfig {
  maxSide: number
  minSide: number
  thresh: number
  boxThresh: number
  unclip: number
}
export const DET_CONFIG: DetConfig = { maxSide: 1280, minSide: 736, thresh: 0.2, boxThresh: 0.45, unclip: 1.4 }

const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

/** 긴 변을 제한하고 32의 배수로 맞춘 뒤 BGR 순서로 정규화한다 (PP-OCR 검출기 입력 규격). */
export function detInput(src: Raster, c: DetConfig) {
  let k = Math.min(1, c.maxSide / Math.max(src.width, src.height))
  if (Math.min(src.width, src.height) * k < c.minSide) k = Math.min(c.minSide / Math.min(src.width, src.height), c.maxSide / Math.max(src.width, src.height))
  const w = Math.max(32, Math.round((src.width * k) / 32) * 32)
  const h = Math.max(32, Math.round((src.height * k) / 32) * 32)
  const r = resize(src, w, h)
  const n = w * h
  const t = new Float32Array(n * 3)
  for (let i = 0; i < n; i++)
    for (let ch = 0; ch < 3; ch++) t[ch * n + i] = (r.data[i * 4 + 2 - ch] / 255 - MEAN[ch]) / STD[ch]
  return { tensor: t, width: w, height: h }
}

/** DB 확률맵 → 연결 요소 → 최소 외접 회전 사각형 → 확장(unclip) */
export function detBoxes(prob: Float32Array, w: number, h: number, srcW: number, srcH: number, c: DetConfig): TextBox[] {
  const seen = new Uint8Array(w * h)
  const stack = new Int32Array(w * h)
  const out: TextBox[] = []
  const sx = srcW / w
  const sy = srcH / h
  for (let i0 = 0; i0 < w * h; i0++) {
    if (seen[i0] || prob[i0] <= c.thresh) continue
    let sp = 0
    stack[sp++] = i0
    seen[i0] = 1
    let sum = 0
    let n = 0
    const left = new Map<number, number>()
    const right = new Map<number, number>()
    while (sp) {
      const i = stack[--sp]
      const x = i % w
      const y = (i / w) | 0
      sum += prob[i]
      n++
      if (!(left.get(y)! <= x)) left.set(y, x)
      if (!(right.get(y)! >= x)) right.set(y, x)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx
          const Y = y + dy
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue
          const j = Y * w + X
          if (!seen[j] && prob[j] > c.thresh) {
            seen[j] = 1
            stack[sp++] = j
          }
        }
    }
    if (n < 12 || sum / n < c.boxThresh) continue
    const pts: Pt[] = []
    left.forEach((x, y) => pts.push([x, y], [x, y + 1]))
    right.forEach((x, y) => pts.push([x + 1, y], [x + 1, y + 1]))
    const r = minAreaRect(pts)
    if (Math.min(r.w, r.h) < 3) continue
    const d = (r.w * r.h * c.unclip) / (2 * (r.w + r.h))
    const q = rectQuad(r.cx, r.cy, r.w + 2 * d, r.h + 2 * d, r.angle).map(([x, y]): Pt => [x * sx, y * sy])
    out.push({ quad: q, score: sum / n })
  }
  return out
}

function hull(p: Pt[]): Pt[] {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (ps: Pt[]) => {
    const r: Pt[] = []
    for (const q of ps) {
      while (r.length > 1 && cross(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop()
      r.push(q)
    }
    r.pop()
    return r
  }
  return half(p).concat(half([...p].reverse()))
}

/** 반환 각도는 글줄 방향이며 (-45°, 135°] 중 가로로 긴 쪽을 고른다. */
export function minAreaRect(p: Pt[]) {
  const hl = hull(p)
  let best = { area: Infinity, cx: 0, cy: 0, w: 0, h: 0, angle: 0 }
  for (let i = 0; i < hl.length; i++) {
    const a = hl[i]
    const b = hl[(i + 1) % hl.length]
    const t = Math.atan2(b[1] - a[1], b[0] - a[0])
    const co = Math.cos(t)
    const si = Math.sin(t)
    let u0 = Infinity
    let u1 = -Infinity
    let v0 = Infinity
    let v1 = -Infinity
    for (const [x, y] of hl) {
      const u = x * co + y * si
      const v = -x * si + y * co
      if (u < u0) u0 = u
      if (u > u1) u1 = u
      if (v < v0) v0 = v
      if (v > v1) v1 = v
    }
    const w = u1 - u0
    const h = v1 - v0
    if (w * h < best.area - 1e-6) {
      const cu = (u0 + u1) / 2
      const cv = (v0 + v1) / 2
      best = { area: w * h, cx: cu * co - cv * si, cy: cu * si + cv * co, w, h, angle: t }
    }
  }
  // 가로 방향(-45°~45°)으로 정규화하고, 세로로 많이 길면 세로 글줄로 둔다
  let { w, h, angle } = best
  while (angle > Math.PI / 4) (angle -= Math.PI / 2), ([w, h] = [h, w])
  while (angle <= -Math.PI / 4) (angle += Math.PI / 2), ([w, h] = [h, w])
  return { cx: best.cx, cy: best.cy, w, h, angle }
}

export function rectQuad(cx: number, cy: number, w: number, h: number, a: number): Pt[] {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Pt[]).map(([i, j]): Pt => [cx + (i * w * c) / 2 - (j * h * s) / 2, cy + (i * w * s) / 2 + (j * h * c) / 2])
}
