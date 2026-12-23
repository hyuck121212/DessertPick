"use client"

import Sprinkles from "@/components/sprinkles"
import { asset } from "@/lib/base-path"
import Image from "next/image"
import { Card } from "@/components/ui/card"
import { useRef, useState, type ReactNode } from "react"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Mode } from "@/lib/types"

interface SelectionScreenProps {
  onSelectCombination: (type: Mode) => void
  onBack: () => void
  beverage: string
  onBeverageChange: (value: string) => void
  /** 메뉴판에서 읽은 음료. 음료를 아직 안 적었을 때 바로 고를 수 있게 보여 준다. */
  drinks: string[]
  /** 인식한 메뉴 확인/수정 */
  children?: ReactNode
}

// 조합별 이미지 + 색상 매핑
const combinations = [
  {
    type: "sweet" as const,
    title: "달달구리 조합",
    icon: asset("/octopus_pan.webp"),
    question: "스트레스 해소와\n기분전환이\n필요하다면?",
    color: "from-pink-300 to-rose-300",
  },
  {
    type: "decaf" as const,
    title: "디카페인 조합",
    icon: asset("/octopus_cup.webp"),
    question: "카페인 부담없이\n즐기고 싶다면?",
    color: "from-purple-300 to-pink-300",
  },
  {
    type: "low-cal" as const,
    title: "저칼로리 조합",
    icon: asset("/octopus_ice.webp"),
    question: "다이어트 중이지만\n맛있는건 포기 못한다면?",
    color: "from-blue-300 to-cyan-300",
  },
  {
    type: "custom" as const,
    title: "직접 입력",
    icon: asset("/octopus_cake.webp"),
    question: "나만의 조합이\n있다면?",
    color: "from-orange-300 to-yellow-300",
  },
]

export default function SelectionScreen({ onSelectCombination, onBack, beverage, onBeverageChange, drinks, children }: SelectionScreenProps) {
  const drinkRef = useRef<HTMLInputElement>(null)
  // 메인에서 음료를 적지 않고 온 경우에만 입력칸을 보여 준다
  const [askDrink] = useState(!beverage.trim())
  const [warn, setWarn] = useState(false)
  const choose = (type: Mode) => {
    if (type === "custom" || beverage.trim()) return onSelectCombination(type)
    setWarn(true)
    drinkRef.current?.focus()
  }

  return (
    <div className="min-h-screen flex flex-col items-center p-6 relative overflow-hidden">
      
      {/* Sprinkles decoration */}
      <Sprinkles count={40} className="opacity-30" />

      <div className="relative z-10 w-full max-w-2xl pt-8 pb-12">
        
        <Button onClick={onBack} variant="ghost" size="icon" className="absolute left-0 top-8 rounded-full" aria-label="처음으로">
          <ArrowLeft className="h-5 w-5" />
        </Button>

        {/* Header Octopus */}
        <div className="text-center mb-8">
          <div className="inline-block relative">
            <Image
              src={asset("/octopus_makalong.webp")}
              alt="메인 캐릭터"
              width={90}
              height={90}
            />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-2xl font-bold text-center mb-8 text-balance">
          당신이 원하는 조합을
          <br />
          선택해주세요
        </h2>

        {askDrink && (
          <div className="max-w-md mx-auto mb-8 space-y-2">
            <label htmlFor="drink-input" className="text-sm font-medium block text-center">
              어떤 음료를 드시나요?
            </label>
            <Input
              id="drink-input"
              ref={drinkRef}
              placeholder="예: 아메리카노, 카페라떼..."
              value={beverage}
              maxLength={40}
              aria-invalid={warn && !beverage.trim()}
              onChange={(e) => onBeverageChange(e.target.value)}
              className="h-12 text-base rounded-[2rem] border-2 text-center"
            />
            {warn && !beverage.trim() && (
              <p role="alert" className="text-sm text-center text-destructive">
                음료를 먼저 알려 주세요
              </p>
            )}
            {drinks.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {drinks.slice(0, 6).map((d, i) => (
                  <Button key={i} size="sm" variant={d === beverage ? "secondary" : "ghost"} className="rounded-full" onClick={() => onBeverageChange(d)}>
                    {d}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {children}

        {/* Combinations Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {combinations.map((combo) => (
            <Card
              key={combo.type}
              className="p-6 cursor-pointer hover:shadow-lg transition-all duration-300 hover:scale-105 border-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              role="button"
              tabIndex={0}
              onClick={() => choose(combo.type)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return
                e.preventDefault()
                choose(combo.type)
              }}
            >
              <div className="flex flex-col items-center gap-4">

                {/* 캐릭터 이미지 + 배경 */}
                <div className="relative w-24 h-24 flex items-center justify-center">

                  {/* 뒤 배경 그라데이션 동그라미 */}
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${combo.color} rounded-full`}
                  />

                  {/* 문어 아이콘 */}
                  <Image
                    src={combo.icon}
                    alt={`${combo.title} 아이콘`}
                    width={90}
                    height={90}
                    className="relative z-10 drop-shadow-md"
                  />
                </div>

                {/* Title */}
                <h3 className="text-xl font-bold text-center bg-primary/10 px-4 py-2 rounded-full">
                  {combo.title}
                </h3>

                {/* Question bubble */}
                <div className="bg-accent/50 rounded-2xl p-4 text-center min-h-[80px] flex items-center">
                  <p className="text-sm font-medium whitespace-pre-line text-balance">
                    {combo.question}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* Credit */}
        <p className="text-sm text-muted-foreground text-center mt-8">@낙지탕탕e</p>
      </div>
    </div>
  )
}
