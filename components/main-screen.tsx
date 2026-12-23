"use client"

import Sprinkles from "@/components/sprinkles"
import { asset } from "@/lib/base-path"
import type React from "react"
import Image from "next/image"
import { Upload, Archive } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface MainScreenProps {
  onPhotoUpload: (file: File) => void
  onGoToStorage: () => void
  beverage: string
  onBeverageChange: (value: string) => void
  onManual: () => void
  onSample: () => void
  /** 사진을 고르려는 순간 모델을 미리 받기 시작한다 */
  onReady: () => void
  message: string | null
}

export default function MainScreen({
  onPhotoUpload,
  onGoToStorage,
  beverage,
  onBeverageChange,
  onManual,
  onSample,
  onReady,
  message,
}: MainScreenProps) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = "" // 같은 사진을 다시 골라도 동작하게 한다
    if (file) {
      onPhotoUpload(file)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden">

      {/* Sprinkles decoration */}
      <Sprinkles count={30} className="opacity-40" />

      <div className="relative z-10 flex flex-col items-center gap-8 max-w-md w-full">

        {/* Title */}
        <div className="text-center space-y-2">
          <h1 className="text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-pink-400 to-purple-400">
            디저트픽
          </h1>
          <p className="text-2xl font-medium text-foreground">메뉴판을 찍어보세요</p>
        </div>

        {/* Octopus Character */}
        <div className="relative w-48 h-48 flex items-center justify-center">

          {/* 🔆 기존 발광 효과만 유지 */}
          <div className="absolute inset-0 bg-gradient-to-br from-pink-300 to-orange-300 rounded-full blur-3xl opacity-40 animate-pulse" />

          {/* 🐙 문어 이미지 */}
          <Image
            src={asset("/octopus_makalong.webp")}
            alt="문어 디저트"
            width={180}
            height={180}
            className="relative z-10 drop-shadow-lg"
          />
        </div>

        {/* Beverage Input */}
        <div className="w-full space-y-2">
          <label htmlFor="beverage-input" className="text-sm font-medium text-foreground block text-center">
            어떤 음료를 드시나요?
          </label>
          <Input
            id="beverage-input"
            type="text"
            placeholder="예: 아메리카노, 카페라떼..."
            value={beverage}
            maxLength={40}
            onChange={(e) => onBeverageChange(e.target.value)}
            className="h-12 text-base rounded-[2rem] border-2 text-center"
          />
        </div>

        {/* Buttons */}
        <div className="flex flex-col gap-4 w-full">
          {message && (
            <p role="alert" className="text-sm text-center text-destructive text-balance">
              {message}
            </p>
          )}
          <label htmlFor="photo-upload" className="relative cursor-pointer rounded-[2rem] focus-within:ring-[3px] focus-within:ring-ring/50" onPointerEnter={onReady}>
            <Button
              asChild
              size="lg"
              className="w-full h-14 text-lg font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-[2rem]"
            >
              <div>
                <Upload className="mr-2 h-5 w-5" />
                사진 불러오기
              </div>
            </Button>
            <input id="photo-upload" type="file" accept="image/*" className="sr-only" onClick={onReady} onChange={handleFileChange} />
          </label>

          <Button
            onClick={onGoToStorage}
            size="lg"
            variant="outline"
            className="w-full h-14 text-lg font-semibold rounded-[2rem] border-2 bg-transparent"
          >
            <Archive className="mr-2 h-5 w-5" />
            저장소
          </Button>

          <div className="flex justify-center gap-1 text-muted-foreground">
            <Button variant="ghost" size="sm" className="rounded-full" onClick={onManual}>
              메뉴 직접 입력
            </Button>
            <Button variant="ghost" size="sm" className="rounded-full" onClick={onSample}>
              샘플로 체험
            </Button>
          </div>
        </div>

        <p className="text-sm text-muted-foreground mt-4">@낙지탕탕e</p>
      </div>
    </div>
  )
}
