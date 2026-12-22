"use client"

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
}

export default function MainScreen({
  onPhotoUpload,
  onGoToStorage,
  beverage,
  onBeverageChange,
}: MainScreenProps) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onPhotoUpload(file)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden">

      {/* Sprinkles decoration */}
      <div className="absolute inset-0 pointer-events-none">
        {[...Array(30)].map((_, i) => (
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
            src="/octopus_makalong.webp"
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
            onChange={(e) => onBeverageChange(e.target.value)}
            className="h-12 text-base rounded-[2rem] border-2 text-center"
          />
        </div>

        {/* Buttons */}
        <div className="flex flex-col gap-4 w-full">
          <label htmlFor="photo-upload" className="cursor-pointer">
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
            <input id="photo-upload" type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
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
        </div>

        <p className="text-sm text-muted-foreground mt-4">@낙지탕탕e</p>
      </div>
    </div>
  )
}
