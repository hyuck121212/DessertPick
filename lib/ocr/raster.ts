/** DOM에 의존하지 않는 이미지 버퍼. 브라우저 워커와 Node 평가 스크립트가 함께 쓴다. */
export interface Raster {
  data: Uint8Array | Uint8ClampedArray // RGBA
  width: number
  height: number
}
export type Pt = [number, number]

/** 면적 평균에 가까운 축소를 위해 큰 배율은 절반씩 줄인 뒤 양선형 보간한다. */
export function resize(src: Raster, w: number, h: number): Raster {
  let s = src
  while (s.width >= w * 2 && s.height >= h * 2) s = halve(s)
  if (s.width === w && s.height === h) return s
  const out = new Uint8Array(w * h * 4)
  const fx = s.width / w
  const fy = s.height / h
  for (let y = 0; y < h; y++) {
    const sy = Math.min(Math.max((y + 0.5) * fy - 0.5, 0), s.height - 1)
    const y0 = sy | 0
    const y1 = Math.min(y0 + 1, s.height - 1)
    const wy = sy - y0
    for (let x = 0; x < w; x++) {
      const sx = Math.min(Math.max((x + 0.5) * fx - 0.5, 0), s.width - 1)
      const x0 = sx | 0
      const x1 = Math.min(x0 + 1, s.width - 1)
      const wx = sx - x0
      const a = (y0 * s.width + x0) * 4
      const b = (y0 * s.width + x1) * 4
      const c = (y1 * s.width + x0) * 4
      const d = (y1 * s.width + x1) * 4
      const o = (y * w + x) * 4
      for (let k = 0; k < 3; k++)
        out[o + k] = (s.data[a + k] * (1 - wx) + s.data[b + k] * wx) * (1 - wy) + (s.data[c + k] * (1 - wx) + s.data[d + k] * wx) * wy + 0.5
      out[o + 3] = 255
    }
  }
  return { data: out, width: w, height: h }
}

function halve(s: Raster): Raster {
  const w = s.width >> 1
  const h = s.height >> 1
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = (y * 2 * s.width + x * 2) * 4
      const b = a + s.width * 4
      const o = (y * w + x) * 4
      for (let k = 0; k < 3; k++) out[o + k] = (s.data[a + k] + s.data[a + 4 + k] + s.data[b + k] + s.data[b + 4 + k] + 2) >> 2
      out[o + 3] = 255
    }
  return { data: out, width: w, height: h }
}

/** 시계 방향 90도 단위 회전 */
export function rotate90(s: Raster, turns: number): Raster {
  const t = ((turns % 4) + 4) % 4
  if (t === 0) return s
  const src = new Uint32Array(s.data.buffer.slice(s.data.byteOffset, s.data.byteOffset + s.data.byteLength))
  const w = t === 2 ? s.width : s.height
  const h = t === 2 ? s.height : s.width
  const out = new Uint32Array(w * h)
  for (let y = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++) {
      const v = src[y * s.width + x]
      if (t === 1) out[x * w + (w - 1 - y)] = v
      else if (t === 2) out[(h - 1 - y) * w + (w - 1 - x)] = v
      else out[(h - 1 - x) * w + y] = v
    }
  return { data: new Uint8Array(out.buffer), width: w, height: h }
}

/** 사각형 quad(좌상, 우상, 우하, 좌하)를 w×h로 편다. 원근 변환을 풀어 표본을 뽑는다. */
export function warpQuad(s: Raster, q: Pt[], w: number, h: number): Raster {
  // 단위 정사각형 → quad 사영 변환 (Heckbert)
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const sx = x0 - x1 + x2 - x3
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const sy = y0 - y1 + y2 - y3
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9
  const g = (sx * dy2 - dx2 * sy) / det
  const hh = (dx1 * sy - sx * dy1) / det
  const a = x1 - x0 + g * x1
  const b = x3 - x0 + hh * x3
  const d = y1 - y0 + g * y1
  const e = y3 - y0 + hh * y3
  const out = new Uint8Array(w * h * 4)
  // 원본이 출력보다 크면 세로로 여러 번 표본을 뽑아 평균 낸다
  const srcH = Math.hypot(x3 - x0, y3 - y0)
  const n = Math.min(4, Math.max(1, Math.round(srcH / h)))
  const W = s.width
  const H = s.height
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0
      let gg = 0
      let bb = 0
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const u = (x + (i + 0.5) / n) / w
          const v = (y + (j + 0.5) / n) / h
          const z = g * u + hh * v + 1
          const px = Math.min(Math.max((a * u + b * v + x0) / z - 0.5, 0), W - 1)
          const py = Math.min(Math.max((d * u + e * v + y0) / z - 0.5, 0), H - 1)
          const ix = px | 0
          const iy = py | 0
          const fx = px - ix
          const fy = py - iy
          const p = (iy * W + ix) * 4
          const pr = ix + 1 < W ? 4 : 0
          const pd = iy + 1 < H ? W * 4 : 0
          const A = (1 - fx) * (1 - fy)
          const B = fx * (1 - fy)
          const C = (1 - fx) * fy
          const D = fx * fy
          r += s.data[p] * A + s.data[p + pr] * B + s.data[p + pd] * C + s.data[p + pr + pd] * D
          gg += s.data[p + 1] * A + s.data[p + pr + 1] * B + s.data[p + pd + 1] * C + s.data[p + pr + pd + 1] * D
          bb += s.data[p + 2] * A + s.data[p + pr + 2] * B + s.data[p + pd + 2] * C + s.data[p + pr + pd + 2] * D
        }
      const o = (y * w + x) * 4
      const m = n * n
      out[o] = r / m + 0.5
      out[o + 1] = gg / m + 0.5
      out[o + 2] = bb / m + 0.5
      out[o + 3] = 255
    }
  return { data: out, width: w, height: h }
}

export interface Quality {
  brightness: number
  contrast: number
  sharpness: number
  issues: ("dark" | "bright" | "blurry" | "small")[]
}

/** 촬영 상태 점검. 기준값은 data/eval 개발용 사진에서 정했다. */
export function assessQuality(src: Raster): Quality {
  const k = 640 / Math.max(src.width, src.height)
  const s = k < 1 ? resize(src, Math.round(src.width * k), Math.round(src.height * k)) : src
  const n = s.width * s.height
  const g = new Float32Array(n)
  let sum = 0
  for (let i = 0; i < n; i++) sum += g[i] = 0.299 * s.data[i * 4] + 0.587 * s.data[i * 4 + 1] + 0.114 * s.data[i * 4 + 2]
  const mean = sum / n
  let v = 0
  for (let i = 0; i < n; i++) v += (g[i] - mean) ** 2
  // 라플라시안 응답의 분산
  let l1 = 0
  let l2 = 0
  let c = 0
  for (let y = 1; y < s.height - 1; y++)
    for (let x = 1; x < s.width - 1; x++) {
      const i = y * s.width + x
      const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - s.width] - g[i + s.width]
      l1 += l
      l2 += l * l
      c++
    }
  const sharpness = c ? l2 / c - (l1 / c) ** 2 : 0
  const contrast = Math.sqrt(v / n)
  const issues: Quality["issues"] = []
  if (mean < 45) issues.push("dark")
  if (mean > 238 && contrast < 20) issues.push("bright")
  if (sharpness < 25) issues.push("blurry")
  if (Math.min(src.width, src.height) < 320) issues.push("small")
  return { brightness: mean, contrast, sharpness, issues }
}
