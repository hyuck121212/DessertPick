import { type Pt, type Raster, warpQuad } from "./raster"

export interface RecText {
  text: string
  confidence: number
}
const H = 48

export const quadSize = (q: Pt[]) => ({
  w: (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2,
  h: (Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) + Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) / 2,
})

/** 글줄을 높이 48로 펴고, 폭이 비슷한 것끼리 묶어 배치를 만든다. */
export function recBatches(src: Raster, quads: Pt[][], maxBatch = 8) {
  const crops = quads.map((q, i) => {
    const { w, h } = quadSize(q)
    return { i, q, w: Math.min(1600, Math.max(16, Math.round((w / Math.max(h, 1)) * H))) }
  })
  crops.sort((a, b) => a.w - b.w)
  const out: { index: number[]; tensor: Float32Array; width: number; n: number }[] = []
  for (let s = 0; s < crops.length; ) {
    let e = s + 1
    while (e < crops.length && e - s < maxBatch && crops[e].w <= crops[s].w * 1.35 + 32) e++
    const g = crops.slice(s, e)
    const width = Math.max(160, Math.ceil(g[g.length - 1].w / 16) * 16)
    const plane = H * width
    const t = new Float32Array(g.length * 3 * plane)
    g.forEach((c, b) => {
      const r = warpQuad(src, c.q, c.w, H)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < c.w; x++) {
          const p = (y * c.w + x) * 4
          const o = b * 3 * plane + y * width + x
          for (let k = 0; k < 3; k++) t[o + k * plane] = r.data[p + 2 - k] / 127.5 - 1
        }
    })
    out.push({ index: g.map((c) => c.i), tensor: t, width, n: g.length })
    s = e
  }
  return out
}

/** CTC 탐욕 디코딩. 신뢰도는 선택된 글자 확률의 평균. chars[0]은 blank. */
export function ctcDecode(prob: Float32Array, dims: readonly number[], chars: string[]): RecText[] {
  const [N, T, C] = dims
  const out: RecText[] = []
  for (let n = 0; n < N; n++) {
    let prev = 0
    let text = ""
    let sum = 0
    let cnt = 0
    for (let t = 0; t < T; t++) {
      const o = (n * T + t) * C
      let k = 0
      let m = prob[o]
      for (let c = 1; c < C; c++) if (prob[o + c] > m) (m = prob[o + c]), (k = c)
      if (k && k !== prev) {
        text += chars[k] ?? ""
        sum += m
        cnt++
      }
      prev = k
    }
    out.push({ text: text.replace(/\s+/g, " ").trim(), confidence: cnt ? sum / cnt : 0 })
  }
  return out
}
