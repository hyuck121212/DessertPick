"use client"

import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ArrowLeft } from "lucide-react"
import type { SavedCombination } from "@/app/page"

interface StorageScreenProps {
  savedCombinations: SavedCombination[]
  onBack: () => void
  onSelect: (index: number) => void
}

// 이미지 기반 조합 데이터
const combinationData = {
  sweet: { title: "달달구리 조합", icon: "/octopus_pan.webp" },
  decaf: { title: "디카페인 조합", icon: "/octopus_cup.webp" },
  "low-cal": { title: "저칼로리 조합", icon: "/octopus_ice.webp" },
  custom: { title: "나만의 조합", icon: "/octopus_cake.webp" },
}

export default function StorageScreen({ savedCombinations, onBack, onSelect }: StorageScreenProps) {
  return (
    <div className="min-h-screen flex flex-col p-6 relative overflow-hidden">
      {/* Sprinkles decoration */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(30)].map((_, i) => (
          <div
            key={i}
            className="absolute w-2 h-2 rounded-full opacity-20"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              backgroundColor: ["#FFB6D9", "#E5D4FF", "#FFE5D4", "#D4F0FF", "#FFD4E5"][Math.floor(Math.random() * 5)],
            }}
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-2xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button onClick={onBack} variant="ghost" size="icon" className="rounded-full">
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
                      <Image src="/octopus_makalong.webp" width={80} height={80} alt="빈 문어" />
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
                  key={index}
                  className="p-6 border-2 cursor-pointer hover:shadow-lg transition-all"
                  onClick={() => onSelect(index)}
                >
                  <div className="flex flex-col items-center gap-4">
                    <div className="relative">
                      {/* 중앙 문어 이미지 */}
                      <Image
                        src={data?.icon || "/octopus_makalong.webp"}
                        width={80}
                        height={80}
                        alt={combo.name}
                      />
                    </div>

                    <p className="text-lg font-bold">{combo.name}</p>
                  </div>
                </Card>
              )
            })
          )}
        </div>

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
