"use client"
import type { Nutrition } from "@/lib/types"
import { asset } from "@/lib/base-path"
import { indexNames, type NameIndex } from "@/lib/menu"
import { nutritionKey } from "@/lib/nutrition"

type Row = [number, string, string | null, string, number, string | null, number | null, number | null, number | null, number | null, number | null, string | null, string | null, string]
interface Catalog { source: { name: string; url: string; provider: string; license: string; retrievedAt: string; dataDate: string }; brands: string[]; products: Row[] }
export interface CatalogIndex { source: Catalog["source"]; brands: string[]; names: NameIndex[]; lookup: (brand: string, name: string) => Nutrition[] }
let p: Promise<CatalogIndex | null> | null = null

/** 공공데이터 스냅샷. 브랜드와 제품 이름이 모두 정확히 같을 때만 영양 정보를 돌려준다. */
export function loadCatalog() {
  return (p ??= fetch(asset("/data/catalog.json"))
    .then((r) => (r.ok ? (r.json() as Promise<Catalog>) : Promise.reject(new Error(String(r.status)))))
    .then((c) => {
      const m = new Map<string, Row[]>()
      for (const r of c.products) {
        const k = `${nutritionKey(c.brands[r[0] - 1])}|${nutritionKey(r[1])}`
        m.get(k)?.push(r) ?? m.set(k, [r])
      }
      const lookup = (brand: string, name: string): Nutrition[] =>
        !brand.trim() ? [] : (m.get(`${nutritionKey(brand)}|${nutritionKey(name)}`) ?? []).slice(0, 4).map((r) => ({ brand: c.brands[r[0] - 1], product: r[1], option: r[2], basis: r[5], kcal: r[6], sugar: r[7], protein: r[8], fat: r[9], sodium: r[10], size: r[11], recordDate: r[12], code: r[13] }))
      const names = indexNames(c.products.map((r) => r[1].replace(/\s*[(（].*$/, "").trim()))
      return { source: c.source, brands: c.brands, names, lookup }
    })
    .catch(() => { p = null; return null }))
}
