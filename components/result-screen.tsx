"use client"

import Image from "next/image"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { CombinationType, RecommendationResult } from "@/app/page"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

interface ResultScreenProps {
  combination: CombinationType
  recommendation: RecommendationResult | null
  beverage?: string
  onExploreOther: () => void
  onExit: () => void
  onSave?: (name: string) => void
}

const resultData = {
  sweet: {
    title: "달달구리 조합",
    icon: "/octopus_pan.webp",
    color: "from-pink-300 to-rose-300",
  },
  decaf: {
    title: "디카페인 조합",
    icon: "/octopus_cup.webp",
    color: "from-purple-300 to-pink-300",
  },
  "low-cal": {
    title: "저칼로리 조합",
    icon: "/octopus_ice.webp",
    color: "from-blue-300 to-cyan-300",
  },
  custom: {
    title: "나만의 조합",
    icon: "/octopus_cake.webp",
    color: "from-orange-300 to-yellow-300",
  },
}

export default function ResultScreen({
  combination,
  recommendation,
  beverage,
  onExploreOther,
  onExit,
  onSave,
}: ResultScreenProps) {
  const result = combination ? resultData[combination] : resultData.sweet

  // ❗ recommendation이 null일 때 대비
  const desserts = recommendation?.desserts ?? []
  const reasoning = recommendation?.reasoning ?? ""

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [customName, setCustomName] = useState("")

  const handleClickSave = () => {
    setCustomName("")
    setIsDialogOpen(true)
  }

  const handleConfirmSave = () => {
    if (!onSave) return
    const nameToSave = customName.trim() || result.title
    onSave(nameToSave)
    setIsDialogOpen(false)
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden">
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
      

      <div className="relative z-10 flex flex-col items-center gap-8 max-w-md w-full">
        {/* Title Badge */}
        <div className="bg-primary/80 text-primary-foreground px-8 py-3 rounded-full text-xl font-bold">
          {result.title}
        </div>

        {/* Character Result */}
        <div className="relative flex flex-col items-center">
          {/* Glow background */}
          <div
            className={`absolute inset-0 bg-gradient-to-br ${result.color} rounded-full blur-3xl opacity-40 animate-pulse scale-150`}
          />

          {/* 조합별 큰 문어 */}
          <Image
            src={result.icon}
            alt="조합 캐릭터"
            width={220}
            height={220}
            className="relative z-10"
          />

          {/* 위쪽 작은 아이콘 */}
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 p-2">
            {/*<Image
              src={result.icon}
              alt="조합 아이콘"
              width={70}
              height={70}
            />*/}
          </div>
        </div>

        {/* Message */}
        <div className="text-center space-y-2">
          <p className="text-2xl font-bold text-balance">{result.title}을 선택하셨군요!</p>
          {beverage && (
            <p className="text-sm text-muted-foreground text-balance">
              {beverage}와 어울리는 디저트 조합이에요.
            </p>
          )}
        </div>

        {/* Recommendation Display */}
        {desserts.length > 0 && (
          <Card className="w-full p-6 space-y-4 border-2">
            <h3 className="text-lg font-bold text-center">추천 디저트</h3>

            <div className="space-y-3">
              {desserts.map((dessert, index) => (
                <div key={index} className="bg-accent/50 rounded-xl p-4">
                  <p className="font-semibold text-base">{dessert.name}</p>
                  {dessert.description && (
                    <p className="text-sm text-muted-foreground mt-1">{dessert.description}</p>
                  )}
                </div>
              ))}
            </div>

            {reasoning && (
              <div className="pt-3 border-t">
                <p className="text-sm text-muted-foreground">{reasoning}</p>
              </div>
            )}
          </Card>
        )}

        {/* Buttons */}
        <div className="flex flex-col gap-3 w-full mt-4">
          <Button
            onClick={onExploreOther}
            size="lg"
            variant="outline"
            className="w-full h-12 text-base font-semibold rounded-[2rem] border-2 bg-transparent"
          >
            다른 조합 알아보러가기
          </Button>

          {onSave && (
            <Button
              onClick={handleClickSave}
              size="lg"
              className="w-full h-12 text-base font-semibold bg-secondary hover:bg-secondary/90 text-secondary-foreground rounded-[2rem]"
            >
              저장하기
            </Button>
          )}

          <Button
            onClick={onExit}
            size="lg"
            className="w-full h-12 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-[2rem]"
          >
            종료하기
          </Button>
        </div>

        {/* Credit */}
        <p className="text-sm text-muted-foreground mt-4">@낙지탕탕e</p>
      </div>

      {/* Wave decoration */}
      <div className="absolute bottom-0 left-0 right-0 h-24">
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-full h-full">
          <path
            d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"
            className="fill-pink-300/30"
          />
        </svg>
      </div>

      {/* 조합 이름 입력 모달 */}
      {onSave && (
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>조합 이름을 입력해 주세요</DialogTitle>
              <DialogDescription>
                저장소에 보여질 이름이에요. 예: 오늘의 카페 데이트 세트, 시험 끝난 기념 세트 등
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 mt-2">
              <Input
                autoFocus
                placeholder="원하는 조합 이름을 입력하세요"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                취소
              </Button>
              <Button onClick={handleConfirmSave}>저장</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
