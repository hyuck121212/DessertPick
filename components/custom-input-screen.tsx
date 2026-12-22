"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

interface CustomInputScreenProps {
  onSubmit: (beverage: string) => void
}

export default function CustomInputScreen({ onSubmit }: CustomInputScreenProps) {
  const [customBeverage, setCustomBeverage] = useState("")
  const [notes, setNotes] = useState("")

  const handleSubmit = () => {
    if (customBeverage.trim()) {
      onSubmit(customBeverage)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden bg-gradient-to-b from-orange-100 to-yellow-100">
      {/* Sprinkles decoration */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(50)].map((_, i) => (
          <div
            key={i}
            className="absolute w-2 h-2 rounded-full opacity-40"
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
