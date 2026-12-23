"use client"

import Sprinkles from "@/components/sprinkles"
import { asset } from "@/lib/base-path"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useState } from "react"
import { ArrowLeft, X } from "lucide-react"
import type { SavedMenu } from "@/lib/client/store"
import type { SavedCombination } from "@/lib/types"

interface StorageScreenProps {
  savedCombinations: SavedCombination[]
  onBack: () => void
  onSelect: (index: number) => void
  menus: SavedMenu[]
  onOpenMenu: (menu: SavedMenu) => void
  onDelete: (id: string) => void
  onExport: () => void
  onClear: () => void
}

// 이미지 기반 조합 데이터
const combinationData = {
  sweet: { title: "달달구리 조합", icon: asset("/octopus_pan.webp") },
  decaf: { title: "디카페인 조합", icon: asset("/octopus_cup.webp") },
  "low-cal": { title: "저칼로리 조합", icon: asset("/octopus_ice.webp") },
  custom: { title: "나만의 조합", icon: asset("/octopus_cake.webp") },
}

export default function StorageScreen({ savedCombinations, menus, onBack, onSelect, onOpenMenu, onDelete, onExport, onClear }: StorageScreenProps) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="min-h-screen flex flex-col p-6 relative overflow-hidden">
      {/* Sprinkles decoration */}
      <Sprinkles count={30} className="opacity-20" />

      <div className="relative z-10 w-full max-w-2xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button onClick={onBack} variant="ghost" size="icon" className="rounded-full" aria-label="처음으로">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="bg-primary/80 text-primary-foreground px-6 py-2 rounded-full text-lg font-bold">저장소</div>
        </div>

        {/* Saved Combinations */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedCombinations.length === 0 ? (
            <>
              {[1, 2, 3].map((i) => (
                <Card key={i} className="p-6 border-2 border-dashed">
                  <div className="flex flex-col items-center gap-4 opacity-30">
                    <div className="relative">
                      {/* 빈 문어 */}
                      <Image src={asset("/octopus_makalong.webp")} width={80} height={80} alt="빈 문어" />
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 text-4xl">❓</div>
                    </div>
                    <p className="text-lg font-bold">???조합</p>
                  </div>
                </Card>
              ))}
            </>
          ) : (
            savedCombinations.map((combo, index) => {
              const data = combinationData[combo.type]
              return (
                <Card
                  key={combo.id}
                  role="button"
                  aria-label={`${combo.name} 열기`}
                  tabIndex={0}
                  className="relative p-6 border-2 cursor-pointer hover:shadow-lg transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  onClick={() => onSelect(index)}
                  onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && onSelect(index)}
                >
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="absolute right-3 top-3 rounded-full text-muted-foreground"
                    aria-label={`${combo.name} 삭제`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(combo.id)
                    }}
                  >
                    <X />
                  </Button>
                  <div className="flex flex-col items-center gap-4">
                    <div className="relative">
                      {/* 중앙 문어 이미지 */}
                      <Image
                        src={data?.icon || asset("/octopus_makalong.webp")}
                        width={80}
                        height={80}
                        alt={combo.name}
                      />
                    </div>

                    <div className="text-center">
                      <p className="text-lg font-bold break-all">{combo.name}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {[combo.store, combo.beverage, combo.savedAt.slice(0, 10)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                </Card>
              )
            })
          )}
        </div>

        {menus.length > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-1 text-sm text-muted-foreground">
            지난 메뉴판
            {menus.slice(0, 6).map((m) => (
              <Button key={m.id} size="sm" variant="ghost" className="rounded-full" onClick={() => onOpenMenu(m)}>
                {m.store}
              </Button>
            ))}
          </div>
        )}

        {(savedCombinations.length > 0 || menus.length > 0) && (
          <div className="mt-6 flex justify-center gap-1 text-muted-foreground">
            <Button size="sm" variant="ghost" className="rounded-full" onClick={onExport}>
              내보내기
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={`rounded-full ${confirming ? "text-destructive" : ""}`}
              onBlur={() => setConfirming(false)}
              onClick={() => {
                if (confirming) onClear()
                setConfirming(!confirming)
              }}
            >
              {confirming ? "정말 모두 지울까요?" : "모두 지우기"}
            </Button>
          </div>
        )}

        {/* Credit */}
        <p className="text-sm text-muted-foreground text-center mt-12">@낙지탕탕e</p>
      </div>

      {/* Droplets decoration */}
      <div className="absolute bottom-20 left-10 text-4xl opacity-20">💧</div>
      <div className="absolute bottom-32 right-16 text-3xl opacity-20">💧</div>
      <div className="absolute bottom-16 right-32 text-2xl opacity-20">💧</div>
    </div>
  )
}
