import type { Pt } from "./raster"
import { quadSize } from "./recognize"

export interface TextLine {
  text: string
  confidence: number
  quad: Pt[]
}
export interface MenuEntry {
  name: string
  /** 원 단위. 여러 가격(HOT/ICE, 大/小 등)이 있으면 읽힌 순서대로 모두 담는다. 못 읽으면 빈 배열. */
  prices: number[]
  confidence: number
  section?: string
  soldOut?: boolean
  quad: Pt[]
}

const DIGITLIKE: Record<string, string> = { O: "0", o: "0", D: "0", Q: "0", l: "1", I: "1", "|": "1", i: "1", S: "5", s: "5", B: "8", Z: "2", z: "2" }
const D = "[0-9OoDQlI|iSsBZz]"
// 4,500 / 4.500 / 4500 / 4.5 (천 원 단위) / ₩ / 원
const PRICE = new RegExp(`(?<![0-9A-Za-z])[₩\\\\Ww￦#*]{0,2}\\s?(${D}{1,3}\\s?[,.]\\s?${D}{3}|${D}{4,6}|[0-9]{1,2}\\.[0-9])\\s*(원|won|₩)?(?![0-9A-Za-z])`, "g")

export function parsePriceToken(raw: string): number | null {
  const s = raw.replace(/\s/g, "").replace(/[OoDQlI|iSsBZz]/g, (c) => DIGITLIKE[c])
  if (/^\d{1,2}\.\d$/.test(s)) {
    const v = Math.round(parseFloat(s) * 1000)
    return v >= 500 && v <= 60000 ? v : null
  }
  if (!/^\d{1,3}[,.]\d{3}$|^\d{4,6}$/.test(s)) return null
  const v = parseInt(s.replace(/[,.]/g, ""), 10)
  // 국내 메뉴 가격은 100원 단위이다. 연도·전화번호·용량을 걸러낸다.
  return v >= 500 && v <= 300000 && v % 100 === 0 ? v : null
}

/** 한 글줄에서 가격을 떼어 내고 남은 글자를 돌려준다. */
export function splitPrices(text: string): { rest: string; prices: number[] } {
  const prices: number[] = []
  // 숫자가 하나도 없는 토큰(예: "OOOO")은 가격으로 보지 않는다
  const rest = text.replace(PRICE, (m, tok: string) => {
    if ((tok.match(/\d/g) ?? []).length < 2) return m
    const v = parsePriceToken(tok)
    if (v === null) return m
    prices.push(v)
    return " \u0001 "
  })
  return { rest: rest.split("\u0001").join(" ").replace(/\s+/g, " ").trim(), prices }
}

const NOISE = /^(원|won|krw|대|소|중|大|小|中|hot|ice|iced|h|i|r|l|s|m|tall|grande|venti|regular|large|small|1인|곱|[^\w가-힣]|_)*$/i
const SOLD = /(품절|sold\s*out|판매\s*(중단|종료))/i
const SECTION: [RegExp, string][] = [
  [/^(dessert|desserts|디저트|bakery|베이커리|cake|cakes|케이크|케익|bread|브레드|빵|cookie|쿠키|side\s*(dish|menu)?|사이드\s*메뉴?|bingsu|빙수|waffle|와플)$/i, "dessert"],
  [/^(coffee|커피|beverages?|음료|tea|티|차|herb\s*tea|ades?|에이드|non[\s-]*coffee|논\s*커피|drinks?|latte|라떼|juice|주스|쥬스|smoothie|스무디|espresso(\s*variation)?|hand\s*drip|핸드\s*드립|decaf|디카페인)$/i, "drink"],
]
export const sectionOf = (t: string) => SECTION.find(([r]) => r.test(t.replace(/[^\w가-힣\s-]/g, "").trim()))?.[1]

export function cleanName(t: string) {
  return t
    .replace(SOLD, " ")
    .replace(/[(（]\s*(hot|ice|iced|h|i)\s*[/,]?\s*(hot|ice|iced|h|i)?\s*[)）]/gi, " ")
    .replace(/[.·•…_~\-–—=]{2,}/g, " ")
    .replace(/^[\s.,·•*※○●◎▶▷\-–—:;|/\\'"`~]+|[\s.,·•*:;|/\\'"`~\-–—₩]+$/g, "")
    .replace(/\s+(大|小|中)$/u, "")
    .replace(/\s+/g, " ")
    .trim()
}

interface Node {
  i: number
  cx: number
  cy: number
  w: number
  h: number
  ang: number
  l: Pt
  r: Pt
  rest: string
  prices: number[]
  conf: number
  quad: Pt[]
  sold: boolean
}

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
/** 용량·도수·인분·수량처럼 이름 옆에 붙는 보조 글줄 */
const DESCRIPTOR = /^[(（]?\s*\d+([.,]\d+)?\s*(인|잔|개|ea|p|pcs|ml|m[lLP2f€eé]?|㎖|l|g|kg|oz|cm|호|시|번|층|도|%|월|년)(?![가-힣])/i
const nameLike = (s: string) => {
  const c = cleanName(s)
  if (NOISE.test(c) || NOISE.test(c.replace(/[()（）\s]/g, "")) || DESCRIPTOR.test(c)) return false
  return (c.match(/[가-힣]/g)?.length ?? 0) >= 1 ? c.replace(/\s/g, "").length >= 2 : /[A-Za-z]{3}/.test(c)
}

/**
 * 글줄 → 메뉴 항목.
 * 원근이 심하면 행 전체가 한 직선에 놓이지 않으므로 전역 행 묶음 대신
 * "가격 글줄에서 그 줄의 기울기를 따라 왼쪽으로 가장 가까운 이름"을 찾는다.
 * 왼쪽에 이름이 없으면 (사진형 메뉴판) 같은 열의 바로 위 글줄 묶음에서 찾는다.
 */
export function buildMenu(lines: TextLine[], minConfidence = 0.5): MenuEntry[] {
  const nodes: Node[] = []
  lines.forEach((ln, i) => {
    if (ln.confidence < minConfidence || !ln.text) return
    const { w, h } = quadSize(ln.quad)
    const l = mid(ln.quad[0], ln.quad[3])
    const r = mid(ln.quad[1], ln.quad[2])
    const { rest, prices } = splitPrices(ln.text)
    nodes.push({ i, cx: (l[0] + r[0]) / 2, cy: (l[1] + r[1]) / 2, w, h, ang: Math.atan2(r[1] - l[1], r[0] - l[0]), l, r, rest, prices, conf: ln.confidence, quad: ln.quad, sold: SOLD.test(ln.text) })
  })
  mergeSpacedLetters(nodes)
  // 짧은 상자의 각도는 불안정하므로 주변의 긴 글줄로 보정한다
  const angleAt = (n: Node) => {
    let a = 0
    let s = 0
    for (const m of nodes) {
      if (m.w < m.h * 2.2) continue
      const d = Math.hypot(m.cx - n.cx, m.cy - n.cy) / Math.max(n.h, 1)
      const k = (m.w / m.h) * Math.exp(-d / 9)
      a += m.ang * k
      s += k
    }
    return s ? a / s : n.ang
  }

  const isPriceOnly = (n: Node) => n.prices.length > 0 && !nameLike(n.rest)
  const names = nodes.filter((n) => nameLike(n.rest) && (n.prices.length > 0 || !sectionOf(cleanName(n.rest))))
  const got = new Map<number, { n: Node; prices: { x: number; v: number }[]; conf: number[] }>()
  const put = (n: Node, p: Node | null) => {
    const e = got.get(n.i) ?? { n, prices: [], conf: [n.conf] }
    if (p) {
      p.prices.forEach((v, k) => e.prices.push({ x: p.l[0] + k, v }))
      if (p !== n) e.conf.push(p.conf)
    }
    got.set(n.i, e)
  }
  // 1) 한 글줄 안에 이름과 가격이 함께 있는 경우
  for (const n of names) if (n.prices.length) put(n, n)

  const pending: Node[] = []
  for (const p of nodes.filter(isPriceOnly)) {
    const a = angleAt(p)
    const ux = Math.cos(a)
    const uy = Math.sin(a)
    const row: { n: Node; d: number; dx: number }[] = []
    for (const n of nodes) {
      if (n === p) continue
      const dx = (p.l[0] - n.r[0]) * ux + (p.l[1] - n.r[1]) * uy
      // 이름 쪽 기울기로도 재어 두 추정 중 더 잘 맞는 쪽을 쓴다 (평행하지 않은 원근 대응)
      const an = angleAt(n)
      const dyP = Math.abs(-(p.l[0] - n.r[0]) * uy + (p.l[1] - n.r[1]) * ux)
      const am = (a + an) / 2
      const dyM = Math.abs(-(p.l[0] - n.r[0]) * Math.sin(am) + (p.l[1] - n.r[1]) * Math.cos(am))
      const dy = Math.min(dyP, dyM)
      const h = Math.max(p.h, n.h)
      if (dx < -0.6 * h || dy > 0.62 * h) continue
      row.push({ n, d: Math.max(dx, 0) + dy * 6, dx })
    }
    // 가격 쪽에서 왼쪽으로 훑는다. "이름 | 한자/영문/용량 | 가격"처럼 설명이 끼면 가장 왼쪽 이름을,
    // 이름을 하나라도 지난 뒤 다른 가격을 만나면 옆 단이므로 거기서 멈춘다.
    row.sort((a, b) => a.dx - b.dx)
    let best: Node | null = null
    let last = p
    for (const { n } of row) {
      const gap = Math.hypot(last.l[0] - n.r[0], last.l[1] - n.r[1])
      if (best && gap > 9 * p.h) break
      if (gap > 40 * p.h) break
      if (n.prices.length) {
        if (best || !isPriceOnly(n)) break
        last = n
        continue
      }
      if (sectionOf(cleanName(n.rest))) {
        // "라떼 …… 4,500"처럼 섹션 제목과 같은 말이 그대로 메뉴 이름일 수 있다
        if (!best && gap < 25 * p.h) best = n
        break
      }
      if (nameLike(n.rest)) {
        // 한글 이름을 이미 찾았다면 그보다 왼쪽의 비한글 글줄로 바꾸지 않는다
        if (!best || /[가-힣]/.test(n.rest)) best = n
        last = n
      }
    }
    if (best) put(best, p)
    else pending.push(p)
  }
  // 2) 가격이 이름 아래에 있는 경우
  for (const p of pending) {
    const col = names
      .filter((n) => n.cy < p.cy && !n.prices.length && Math.min(Math.abs(n.l[0] - p.l[0]), Math.abs(n.cx - p.cx)) < 2.2 * p.h)
      .sort((a, b) => b.cy - a.cy)
    const block: Node[] = []
    let y = p.cy
    for (const n of col) {
      if (y - n.cy > 2.6 * Math.max(p.h, n.h)) break
      block.push(n)
      y = n.cy
    }
    const ko = block.filter((n) => /[가-힣]{2}/.test(n.rest) && !got.get(n.i)?.prices.length)
    const best = ko.sort((a, b) => b.h * (b.conf + 0.2) - a.h * (a.conf + 0.2))[0] ?? (block.length === 1 ? block[0] : undefined)
    if (best) put(best, p)
  }

  const secs = nodes.map((n) => ({ n, s: sectionOf(cleanName(n.rest)) })).filter((x) => x.s && !got.has(x.n.i))
  const out: (MenuEntry & { y: number; x: number })[] = []
  for (const { n, prices, conf } of got.values()) {
    const name = cleanName(n.rest)
    if (!name || NOISE.test(name) || name.length > 40) continue
    // 바로 위쪽, 같은 단에 있는 섹션 제목을 물려받는다
    let sec: string | undefined
    let sd = Infinity
    for (const { n: m, s } of secs) {
      const dy = n.cy - m.cy
      if (dy <= 0 || Math.abs(m.l[0] - n.l[0]) > 8 * n.h) continue
      if (dy < sd) (sd = dy), (sec = s)
    }
    out.push({ name, prices: prices.sort((a, b) => a.x - b.x).map((p) => p.v), confidence: Math.min(...conf), section: sec, soldOut: n.sold || undefined, quad: n.quad, y: n.cy, x: n.cx })
  }
  return out.sort((a, b) => a.y - b.y).map(({ y: _y, x: _x, ...e }) => e)
}

/** "우  족  탕"처럼 넓게 띄운 낱글자 상자를 한 글줄로 잇는다. */
function mergeSpacedLetters(nodes: Node[]) {
  const single = (n: Node) => /^[가-힣]{1,2}$/.test(n.rest) && !n.prices.length
  const L = nodes.filter(single).sort((a, b) => a.cx - b.cx)
  const used = new Set<Node>()
  for (const s of L) {
    if (used.has(s)) continue
    const chain = [s]
    for (;;) {
      const t = chain[chain.length - 1]
      const nx = L.find((n) => !used.has(n) && !chain.includes(n) && n.cx > t.cx && Math.abs(n.cy - t.cy) < 0.45 * Math.max(n.h, t.h) && n.l[0] - t.r[0] < 3.2 * Math.max(n.h, t.h) && Math.max(n.h, t.h) < 1.9 * Math.min(n.h, t.h))
      if (!nx) break
      chain.push(nx)
    }
    if (chain.length < 2 || chain.every((c) => c.rest.length === 2)) continue
    const e = chain[chain.length - 1]
    chain.forEach((c) => used.add(c))
    s.rest = chain.map((c) => c.rest).join("")
    s.r = e.r
    s.quad = [s.quad[0], e.quad[1], e.quad[2], s.quad[3]]
    s.cx = (s.l[0] + s.r[0]) / 2
    s.cy = (s.l[1] + s.r[1]) / 2
    s.w = Math.hypot(s.r[0] - s.l[0], s.r[1] - s.l[1])
    s.ang = Math.atan2(s.r[1] - s.l[1], s.r[0] - s.l[0])
    s.conf = Math.min(...chain.map((c) => c.conf))
    for (const c of chain.slice(1)) nodes.splice(nodes.indexOf(c), 1)
  }
}

/** 가격은 없지만 디저트·음료 어휘가 분명한 글줄 (가격 없는 메뉴판, 진열대 이름표용) */
export function namesWithoutPrice(lines: TextLine[], isMenuWord: (s: string) => boolean, used: Set<string>): MenuEntry[] {
  return lines
    .filter((l) => l.confidence >= 0.7)
    .map((l) => ({ l, ...splitPrices(l.text) }))
    .filter(({ rest, prices }) => !prices.length && nameLike(rest) && !sectionOf(cleanName(rest)))
    .map(({ l, rest }) => ({ name: cleanName(rest), prices: [], confidence: l.confidence, soldOut: SOLD.test(l.text) || undefined, quad: l.quad }))
    .filter((e) => e.name.length <= 24 && isMenuWord(e.name) && !used.has(e.name.replace(/\s/g, "")))
}
