"use client"

import Sprinkles from "@/components/sprinkles"
import { asset } from "@/lib/base-path"
import Image from "next/image"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ThumbsDown, ThumbsUp } from "lucide-react"
import type { Feedback } from "@/lib/client/store"
import { formatPrices } from "@/lib/menu"
import { josa } from "@/lib/recommend/engine"
import type { CombinationType, DessertItem, RecommendationResult } from "@/lib/types"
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
  /** 저장하고 결과 문구를 돌려준다 */
  onSave?: (name: string) => Promise<string>
  feedback: Feedback[]
  onFeedback: (name: string, value: 1 | -1) => void
  onAllergyConfirm: () => void
}

const resultData = {
  sweet: {
    title: "달달구리 조합",
    icon: asset("/octopus_pan.webp"),
    color: "from-pink-300 to-rose-300",
  },
  decaf: {
    title: "디카페인 조합",
    icon: asset("/octopus_cup.webp"),
    color: "from-purple-300 to-pink-300",
  },
  "low-cal": {
    title: "저칼로리 조합",
    icon: asset("/octopus_ice.webp"),
    color: "from-blue-300 to-cyan-300",
  },
  custom: {
    title: "나만의 조합",
    icon: asset("/octopus_cake.webp"),
    color: "from-orange-300 to-yellow-300",
  },
}

/** 근거·영양 정보·취향 표시. 기본으로는 접혀 있다. */
function DessertDetail({ dessert, value, onFeedback }: { dessert: DessertItem; value?: 1 | -1; onFeedback: (name: string, value: 1 | -1) => void }) {
  const n = dessert.nutrition ?? []
  return (
    <div className="mt-2 flex items-start justify-between gap-2">
      <details className="text-xs text-muted-foreground min-w-0 flex-1 pt-1.5">
        <summary className="cursor-pointer">{n.length ? "맛 정보와 영양 정보" : "맛 정보"}</summary>
        <p className="mt-1">
          {dessert.tags.join(" · ") || "이름으로 알 수 있는 맛 정보가 적어요"} · 궁합 점수 {dessert.score}/100
        </p>
        {n.map((x) => (
          <p key={x.code} className="mt-1">
            {[x.option, x.basis && `${x.basis} 기준`, x.kcal !== null && `${x.kcal}kcal`, x.sugar !== null && `당류 ${x.sugar}g`, x.protein !== null && `단백질 ${x.protein}g`, x.sodium !== null && `나트륨 ${x.sodium}mg`].filter(Boolean).join(" · ")}
            <br />
            출처: 식품의약품안전처 {x.brand} {x.product} ({x.recordDate})
          </p>
        ))}
      </details>
      <div className="flex shrink-0">
        {([1, -1] as const).map((v) => (
          <Button
            key={v}
            size="icon-sm"
            variant="ghost"
            className={`rounded-full ${value === v ? "text-primary" : "text-muted-foreground"}`}
            aria-pressed={value === v}
            aria-label={`${dessert.name} ${v > 0 ? "좋아요" : "별로예요"}`}
            onClick={() => onFeedback(dessert.name, v)}
          >
            {v > 0 ? <ThumbsUp /> : <ThumbsDown />}
          </Button>
        ))}
      </div>
    </div>
  )
}

export default function ResultScreen({
  combination,
  recommendation,
  beverage,
  onExploreOther,
  onExit,
  onSave,
  feedback,
  onFeedback,
  onAllergyConfirm,
}: ResultScreenProps) {
  const result = combination ? resultData[combination] : resultData.sweet

  // ❗ recommendation이 null일 때 대비
  const desserts = recommendation?.desserts ?? []
  const reasoning = recommendation?.reasoning ?? ""

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [customName, setCustomName] = useState("")
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  const handleClickSave = () => {
    setCustomName("")
    setIsDialogOpen(true)
  }

  const handleConfirmSave = async () => {
    if (!onSave) return
    const nameToSave = customName.trim() || result.title
    setIsDialogOpen(false)
    setSavedMessage(await onSave(nameToSave))
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Sprinkles decoration */}
      <Sprinkles count={40} className="opacity-30" />
      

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
          {beverage && desserts.length > 0 && (
            <p className="text-sm text-muted-foreground text-balance">
              {beverage}
              {josa(beverage, "과", "와")} 어울리는 디저트 조합이에요.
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
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-base">{dessert.name}</p>
                    {dessert.prices.length > 0 && <p className="text-sm font-medium whitespace-nowrap pt-0.5">{formatPrices(dessert.prices)}원</p>}
                  </div>
                  {dessert.description && (
                    <p className="text-sm text-muted-foreground mt-1">{dessert.description}</p>
                  )}
                  <DessertDetail dessert={dessert} value={feedback.find((f) => f.name === dessert.name)?.value} onFeedback={onFeedback} />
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

        {recommendation && desserts.length === 0 && (
          <Card className="w-full p-6 gap-4 border-2 text-center">
            <p className="text-sm text-balance">{reasoning}</p>
            {recommendation.status === "allergy-check" && (
              <Button variant="outline" className="rounded-full border-2 bg-transparent whitespace-normal h-auto py-2" onClick={onAllergyConfirm}>
                매장에 확인할게요. 나머지 메뉴 보기
              </Button>
            )}
          </Card>
        )}

        {recommendation && (recommendation.notices.length > 0 || recommendation.excluded.length > 0) && (
          <div className="w-full space-y-1.5 text-xs text-muted-foreground text-center text-balance">
            {recommendation.notices.map((n) => (
              <p key={n}>{n}</p>
            ))}
            {recommendation.excluded.length > 0 && (
              <details>
                <summary className="cursor-pointer">제외한 메뉴 {recommendation.excluded.length}개</summary>
                {recommendation.excluded.map((e, i) => (
                  <p key={i}>
                    {e.name} — {e.why}
                  </p>
                ))}
              </details>
            )}
          </div>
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

          {savedMessage && (
            <p role="status" className="text-sm text-center text-muted-foreground">
              {savedMessage}
            </p>
          )}

          {onSave && desserts.length > 0 && (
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
                maxLength={30}
                onChange={(e) => setCustomName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && handleConfirmSave()}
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
