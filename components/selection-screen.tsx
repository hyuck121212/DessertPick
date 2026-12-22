"use client"

import Image from "next/image"
import { Card } from "@/components/ui/card"
import type { CombinationType } from "@/app/page"

interface SelectionScreenProps {
  onSelectCombination: (type: CombinationType) => void
}

// 조합별 이미지 + 색상 매핑
const combinations = [
  {
    type: "sweet" as const,
    title: "달달구리 조합",
    icon: "/octopus_pan.webp",
    question: "스트레스 해소와\n기분전환이\n필요하다면?",
    color: "from-pink-300 to-rose-300",
  },
  {
    type: "decaf" as const,
    title: "디카페인 조합",
    icon: "/octopus_cup.webp",
    question: "카페인 부담없이\n즐기고 싶다면?",
    color: "from-purple-300 to-pink-300",
  },
  {
    type: "low-cal" as const,
    title: "저칼로리 조합",
    icon: "/octopus_ice.webp",
    question: "다이어트 중이지만\n맛있는건 포기 못한다면?",
    color: "from-blue-300 to-cyan-300",
  },
  {
    type: "custom" as const,
    title: "직접 입력",
    icon: "/octopus_cake.webp",
    question: "나만의 조합이\n있다면?",
    color: "from-orange-300 to-yellow-300",
  },
]

export default function SelectionScreen({ onSelectCombination }: SelectionScreenProps) {
  return (
    <div className="min-h-screen flex flex-col items-center p-6 relative overflow-hidden">
      
      {/* Sprinkles decoration */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(40)].map((_, i) => (
          <div
            key={i}
            className="absolute w-2 h-2 rounded-full opacity-30"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              backgroundColor: ["#FFB6D9", "#E5D4FF", "#FFE5D4", "#D4F0FF", "#FFD4E5"][Math.floor(Math.random() * 5)],
            }}
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-2xl pt-8 pb-12">
        
        {/* Header Octopus */}
        <div className="text-center mb-8">
          <div className="inline-block relative">
            <Image
              src="/octopus_makalong.webp"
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

        {/* Combinations Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {combinations.map((combo) => (
            <Card
              key={combo.type}
              className="p-6 cursor-pointer hover:shadow-lg transition-all duration-300 hover:scale-105 border-2"
              onClick={() => onSelectCombination(combo.type)}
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
