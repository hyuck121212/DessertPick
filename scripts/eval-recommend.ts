/** 추천 엔진 점검: 하드 제약, 결정성, 설명 일관성, 다양성을 조건표 전체에서 센다. npx tsx scripts/eval-recommend.ts */
import fs from "node:fs"
import { recommend } from "../lib/recommend/engine"
import { ingredientPattern, parseNotes } from "../lib/recommend/notes"
import { caffeineHint, dessertTaste } from "../lib/recommend/taste"
import type { MenuItem, Mode } from "../lib/types"

const C = JSON.parse(fs.readFileSync("data/eval/recommend_cases.json", "utf8")) as { menus: Record<string, string[]>; beverages: string[]; notes: string[] }
const n = { cases: 0, in_menu: 0, at_most_3: 0, no_duplicate: 0, deterministic: 0, has_reason: 0, avoid_respected: 0, avoid_cases: 0, decaf_filter: 0, decaf_cases: 0, no_invented_nutrition: 0 }
const sweet: number[] = [], base: number[] = [], light: number[] = []
const avg = (l: number[]) => Math.round((l.reduce((a, b) => a + b, 0) / Math.max(l.length, 1)) * 100) / 100
const types: number[] = [], top = new Map<string, number>(), ms: number[] = []
for (const [k, names] of Object.entries(C.menus)) {
  const menu: MenuItem[] = names.map((name, i) => ({ id: `${k}${i}`, name, kind: "dessert", prices: [], source: "manual" }))
  base.push(...names.map((x) => dessertTaste(x).v[0]))
  for (const beverage of C.beverages)
    for (const mode of ["sweet", "decaf", "low-cal", "custom"] as Mode[])
      for (const notes of mode === "custom" ? C.notes : [""]) {
        const q = { beverage, mode, menu, notes }, t = performance.now(), r = recommend(q)
        ms.push(performance.now() - t)
        n.cases++
        const d = r.desserts
        if (d.every((x) => menu.some((m) => m.id === x.id && m.name === x.name))) n.in_menu++
        if (d.length <= 3) n.at_most_3++
        if (new Set(d.map((x) => x.id)).size === d.length) n.no_duplicate++
        if (JSON.stringify(recommend(q)) === JSON.stringify(r)) n.deterministic++
        if (d.every((x) => x.reasons.length > 0)) n.has_reason++
        if (!/kcal/.test(JSON.stringify(r))) n.no_invented_nutrition++
        const av = parseNotes(notes).avoid
        if (av.length) { n.avoid_cases++; if (d.every((x) => av.every((a) => !ingredientPattern(a).test(x.name)))) n.avoid_respected++ }
        if (mode === "decaf") { n.decaf_cases++; if (d.every((x) => !caffeineHint(x.name))) n.decaf_filter++ }
        if (mode === "sweet") sweet.push(...d.map((x) => dessertTaste(x.name).v[0]))
        if (mode === "low-cal") light.push(...d.map((x) => dessertTaste(x.name).v[0]))
        if (d.length > 1) types.push(new Set(d.map((x) => dessertTaste(x.name).type)).size / d.length)
        if (d[0]) top.set(d[0].name, (top.get(d[0].name) ?? 0) + 1)
      }
}
const out = { ...n, avg_sweetness: { menu: avg(base), sweet_mode: avg(sweet), low_cal_mode: avg(light) }, distinct_type_ratio: avg(types), distinct_top1: top.size, avg_ms: avg(ms), note: "규칙 준수와 의도 방향만 확인한 값이며 사람의 만족도를 측정한 값이 아니다." }
fs.mkdirSync("ml/results", { recursive: true })
fs.writeFileSync("ml/results/recommend_checks.json", JSON.stringify(out, null, 1) + "\n")
console.log(out)
