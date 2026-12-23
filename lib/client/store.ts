"use client"
/** 저장소: IndexedDB. 로그인 없이 이 기기에만 남는다. 쓸 수 없는 환경이면 메모리로 동작하고 그 사실을 알린다. */
import type { MenuItem, SavedCombination } from "@/lib/types"

export interface SavedMenu { id: string; store: string; items: MenuItem[]; savedAt: string }
export interface Feedback { name: string; value: 1 | -1; at: string }
type Stores = { combos: SavedCombination; menus: SavedMenu; feedback: Feedback }
const KEYS: Record<keyof Stores, string> = { combos: "id", menus: "id", feedback: "name" }
const mem: { [K in keyof Stores]: Map<string, Stores[K]> } = { combos: new Map(), menus: new Map(), feedback: new Map() }
export let persistent = true
let db: Promise<IDBDatabase | null> | null = null

const open = () =>
  (db ??= new Promise((ok) => {
    const fail = () => { persistent = false; ok(null) }
    try {
      const r = indexedDB.open("dessertpick", 1)
      r.onupgradeneeded = () => (Object.keys(KEYS) as (keyof Stores)[]).forEach((s) => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s, { keyPath: KEYS[s] }))
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null }; ok(r.result) }
      r.onerror = r.onblocked = fail
    } catch { fail() }
  }))

async function tx<T>(s: keyof Stores, mode: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const d = await open()
  if (!d) return undefined
  return new Promise((ok, no) => {
    const t = d.transaction(s, mode)
    const r = f(t.objectStore(s))
    t.oncomplete = () => ok(r.result)
    t.onerror = t.onabort = () => no(t.error ?? new Error("저장 실패"))
  })
}
export async function all<K extends keyof Stores>(s: K): Promise<Stores[K][]> {
  const r = await tx(s, "readonly", (o) => o.getAll())
  return (r as Stores[K][] | undefined) ?? [...mem[s].values()]
}
export async function put<K extends keyof Stores>(s: K, v: Stores[K]) {
  if (!(await open())) return void mem[s].set((v as unknown as Record<string, string>)[KEYS[s]], v)
  await tx(s, "readwrite", (o) => o.put(v))
}
export async function remove(s: keyof Stores, key: string) {
  if (!(await open())) return void mem[s].delete(key)
  await tx(s, "readwrite", (o) => o.delete(key))
}
export async function clearAll() {
  for (const s of Object.keys(KEYS) as (keyof Stores)[]) { mem[s].clear(); await tx(s, "readwrite", (o) => o.clear()) }
}

/** 같은 조합(종류·음료·추천 디저트)을 다시 저장하면 새로 쌓지 않고 이름과 시각만 바꾼다. */
export const comboKey = (c: Pick<SavedCombination, "type" | "beverage" | "recommendation">) =>
  [c.type, c.beverage.replace(/\s/g, "").toLowerCase(), ...c.recommendation.desserts.map((d) => d.name.replace(/\s/g, "")).sort()].join("|")
export async function saveCombo(c: Omit<SavedCombination, "id" | "savedAt">): Promise<"saved" | "updated"> {
  const id = comboKey(c)
  const had = (await all("combos")).some((x) => x.id === id)
  await put("combos", { ...c, id, savedAt: new Date().toISOString() })
  return had ? "updated" : "saved"
}

/** 같은 매장의 지난 메뉴판에서 가격이 달라진 항목을 찾는다. */
export function previousPrices(menus: SavedMenu[], store: string, items: MenuItem[]) {
  const k = (s: string) => s.replace(/\s/g, "").toLowerCase()
  const out = new Map<string, { prices: number[]; at: string }>()
  if (!store.trim()) return out
  const past = menus.filter((m) => k(m.store) === k(store)).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  for (const it of items)
    for (const m of past) {
      const o = m.items.find((x) => k(x.name) === k(it.name) && x.prices.length)
      if (!o) continue
      if (it.prices.length && o.prices.join() !== it.prices.join()) out.set(it.id, { prices: o.prices, at: m.savedAt })
      break
    }
  return out
}

export async function exportAll() {
  const [combos, menus, feedback] = await Promise.all([all("combos"), all("menus"), all("feedback")])
  return JSON.stringify({ app: "DessertPick", version: 1, exportedAt: new Date().toISOString(), combos, menus, feedback }, null, 2)
}
