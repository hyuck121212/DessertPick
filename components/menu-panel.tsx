"use client"

import { useMemo, useState } from "react"
import { ChevronDown, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import type { SavedMenu } from "@/lib/client/store"
import type { FoodResult } from "@/lib/food/classify"
import { closestName, formatPrices, parsePrices, type NameIndex } from "@/lib/menu"
import type { MenuItem } from "@/lib/types"

/** 이 값보다 낮게 읽힌 항목은 확인을 부탁한다 */
const UNSURE = 0.8

interface MenuPanelProps {
  menu: MenuItem[]
  onChange: (menu: MenuItem[]) => void
  store: string
  onStoreChange: (store: string) => void
  brands: string[]
  /** 비슷한 이름을 제안할 때 쓰는 실제 제품명 */
  names: NameIndex[]
  previous: Map<string, { prices: number[]; at: string }>
  recentMenus: SavedMenu[]
  onUseMenu: (menu: SavedMenu) => void
  food: FoodResult | null
  onUseFood: (id: string) => void
  message: string | null
  onGptRead?: () => void
}

const KIND = { dessert: "디저트", drink: "음료", unknown: "미분류" } as const
const NEXT = { dessert: "drink", drink: "unknown", unknown: "dessert" } as const

function PriceInput({ item, onChange }: { item: MenuItem; onChange: (prices: number[]) => void }) {
  const [text, setText] = useState(formatPrices(item.prices))
  const [bad, setBad] = useState(false)
  return (
    <Input
      aria-label={`${item.name || "새 메뉴"} 가격`}
      aria-invalid={bad}
      inputMode="numeric"
      placeholder="가격"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const p = parsePrices(text)
        setBad(p === null)
        if (p) {
          onChange(p)
          setText(formatPrices(p))
        }
      }}
      className="h-9 w-[4.5rem] sm:w-28 shrink-0 rounded-xl text-right text-sm px-2"
    />
  )
}

export default function MenuPanel(p: MenuPanelProps) {
  const desserts = p.menu.filter((m) => m.kind === "dessert").length
  const [open, setOpen] = useState(desserts === 0)
  const edit = (id: string, patch: Partial<MenuItem>) =>
    p.onChange(p.menu.map((m) => (m.id === id ? { ...m, ...patch, source: "manual", confidence: undefined } : m)))
  const unsure = p.menu.filter((m) => m.confidence !== undefined && m.confidence < UNSURE).length

  const { menu, names } = p
  // 확신이 낮은 이름만 제안하고, 사용자가 눌러야 바뀐다
  const hints = useMemo(
    () => new Map(menu.filter((m) => m.source === "ocr" && (m.confidence ?? 1) < 0.95).slice(0, 60).map((m) => [m.id, closestName(m.name, names)])),
    [menu, names],
  )

  return (
    <div className="mb-8 -mt-2 text-sm">
      {p.message && (
        <p role="status" className="text-center text-muted-foreground mb-3 text-balance whitespace-pre-line">
          {p.message}
        </p>
      )}

      {p.food && p.food.top[0].kind !== "other" && (
        <div className="text-center mb-3">
          <p className="text-muted-foreground mb-2">{p.food.confident ? "사진 속 메뉴가 맞다면 눌러 주세요" : "사진만으로는 확실하지 않아요. 맞는 것이 있나요?"}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {p.food.top.filter((g) => g.kind !== "other").map((g) => (
              <Button key={g.id} size="sm" variant="outline" className="rounded-full border-2 bg-transparent" onClick={() => p.onUseFood(g.id)}>
                {g.ko} {Math.round(g.prob * 100)}%
              </Button>
            ))}
          </div>
        </div>
      )}

      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="mx-auto flex items-center gap-1 rounded-full px-4 py-2 font-medium text-muted-foreground hover:bg-accent/50 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          {p.menu.length ? `디저트 ${desserts}개 · 음료 ${p.menu.filter((m) => m.kind === "drink").length}개${unsure ? ` · 확인 필요 ${unsure}개` : ""}` : "메뉴 직접 입력하기"}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="mt-3 rounded-3xl border-2 bg-card p-4 space-y-3">
            <Input
              aria-label="매장 이름"
              list="brand-list"
              placeholder="매장 이름 (선택)"
              value={p.store}
              maxLength={40}
              onChange={(e) => p.onStoreChange(e.target.value)}
              className="h-9 rounded-xl text-sm"
            />
            <datalist id="brand-list">
              {p.brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>

            <ul className="space-y-2 max-h-96 overflow-y-auto" aria-label="메뉴 목록">
              {p.menu.map((m) => {
                const old = p.previous.get(m.id)
                const hint = hints.get(m.id)
                const low = m.confidence !== undefined && m.confidence < UNSURE
                return (
                  <li key={m.id}>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`${m.name || "새 메뉴"} 분류: ${KIND[m.kind]}, 눌러서 바꾸기`}
                        onClick={() => edit(m.id, { kind: NEXT[m.kind] })}
                        className={`w-14 shrink-0 rounded-full py-1.5 text-xs font-medium ${m.kind === "dessert" ? "bg-primary/20" : m.kind === "drink" ? "bg-secondary/40" : "bg-muted"}`}
                      >
                        {KIND[m.kind]}
                      </button>
                      <Input
                        aria-label="메뉴 이름"
                        value={m.name}
                        maxLength={40}
                        placeholder="메뉴 이름"
                        onChange={(e) => edit(m.id, { name: e.target.value })}
                        className={`h-9 rounded-xl text-sm px-2 ${low ? "border-primary" : ""}`}
                      />
                      <PriceInput key={m.prices.join()} item={m} onChange={(prices) => prices.join() !== m.prices.join() && edit(m.id, { prices })} />
                      <Button size="icon-sm" variant="ghost" className="rounded-full" aria-label={`${m.name || "새 메뉴"} 삭제`} onClick={() => p.onChange(p.menu.filter((x) => x.id !== m.id))}>
                        <X />
                      </Button>
                    </div>
                    {(low || old || hint || m.soldOut) && (
                      <p className="pl-16 pt-0.5 text-xs text-muted-foreground">
                        {[m.soldOut && "품절", low && "글자가 흐려요. 확인해 주세요", old && `지난번 ${formatPrices(old.prices)}원 (${old.at.slice(0, 10)})`].filter(Boolean).join(" · ")}
                        {hint && (
                          <button type="button" className="ml-1 underline underline-offset-2" onClick={() => edit(m.id, { name: hint })}>
                            혹시 {hint}인가요?
                          </button>
                        )}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>

            <Button
              variant="outline"
              size="sm"
              className="w-full rounded-full border-2 bg-transparent"
              onClick={() => p.onChange([...p.menu, { id: `m${Date.now()}`, name: "", kind: "dessert", prices: [], source: "manual" }])}
            >
              <Plus /> 메뉴 추가
            </Button>

            {!p.menu.length && p.recentMenus.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                지난 메뉴판
                {p.recentMenus.slice(0, 4).map((r) => (
                  <Button key={r.id} size="sm" variant="ghost" className="rounded-full underline underline-offset-4" onClick={() => p.onUseMenu(r)}>
                    {r.store}
                  </Button>
                ))}
              </div>
            )}
            {p.onGptRead && (
              <Button size="sm" variant="ghost" className="w-full rounded-full text-muted-foreground" onClick={p.onGptRead}>
                GPT로 다시 읽기 (사진이 OpenAI로 전송돼요)
              </Button>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}
