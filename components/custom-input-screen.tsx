"use client"

import Sprinkles from "@/components/sprinkles"
import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

interface CustomInputScreenProps {
  initialBeverage: string
  onBack: () => void
  onSubmit: (beverage: string, notes: string) => void
}

export default function CustomInputScreen({ initialBeverage, onBack, onSubmit }: CustomInputScreenProps) {
  const [customBeverage, setCustomBeverage] = useState(initialBeverage)
  const [notes, setNotes] = useState("")

  const handleSubmit = () => {
    if (customBeverage.trim()) {
      onSubmit(customBeverage, notes)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden bg-gradient-to-b from-orange-100 to-yellow-100">
      {/* Sprinkles decoration */}
      <Sprinkles count={50} className="opacity-40" />

      <Button onClick={onBack} variant="ghost" size="icon" className="absolute left-6 top-6 z-10 rounded-full" aria-label="뒤로">
        <ArrowLeft className="h-5 w-5" />
      </Button>

      <div className="relative z-10 flex flex-col items-center gap-8 max-w-md w-full">
        {/* Title Badge */}
        <div className="bg-primary/80 text-primary-foreground px-8 py-3 rounded-full text-xl font-bold">직접 입력</div>

        <div className="w-full space-y-6 bg-background/80 backdrop-blur-sm p-6 rounded-3xl border-2">
          <div className="space-y-2">
            <label htmlFor="custom-beverage" className="text-sm font-medium text-foreground block">
              어떤 음료를 드시나요?
            </label>
            <Input
              id="custom-beverage"
              type="text"
              placeholder="예: 바닐라 라떼, 딸기 스무디..."
              value={customBeverage}
              maxLength={40}
              onChange={(e) => setCustomBeverage(e.target.value)}
              className="h-12 text-base rounded-2xl border-2"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="notes" className="text-sm font-medium text-foreground block">
              추가 요청사항 (선택)
            </label>
            <Textarea
              id="notes"
              placeholder="알레르기, 선호하는 맛 등을 입력해주세요..."
              value={notes}
              maxLength={300}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-[100px] text-base rounded-2xl border-2 resize-none"
            />
          </div>

          <Button
            onClick={handleSubmit}
            disabled={!customBeverage.trim()}
            size="lg"
            className="w-full h-12 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-[2rem] disabled:opacity-50"
          >
            추천받기
          </Button>
        </div>

        {/* Credit */}
        <p className="text-sm text-muted-foreground mt-8">@낙지탕탕e</p>
      </div>

      {/* Wave decoration */}
      <div className="absolute bottom-0 left-0 right-0 h-32">
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-full h-full">
          <path
            d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"
            className="fill-pink-300/50"
          />
        </svg>
      </div>

      {/* Droplets decoration */}
      <div className="absolute bottom-40 left-12">
        <div className="text-3xl opacity-30">💧</div>
      </div>
      <div className="absolute bottom-52 right-20">
        <div className="text-4xl opacity-30">💧</div>
      </div>
      <div className="absolute bottom-36 right-40">
        <div className="text-2xl opacity-30">💧</div>
      </div>
    </div>
  )
}
