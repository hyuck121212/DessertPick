"use client"
import Sprinkles from "@/components/sprinkles"
import { asset } from "@/lib/base-path"
import Image from "next/image"
import { Button } from "@/components/ui/button"

interface LoadingScreenProps {
  /** 사진을 읽는 동안의 진행 상황 */
  detail?: string | null
  /** 사진을 기기 밖으로 보내지 않는 작업인지 */
  isPrivate?: boolean
  onCancel?: () => void
}

export default function LoadingScreen({ detail, isPrivate = true, onCancel }: LoadingScreenProps) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden bg-gradient-to-b from-pink-100 to-purple-100">
      {/* Sprinkles decoration */}
      <Sprinkles count={50} className="opacity-40" pulse />

      <div className="relative z-10 flex flex-col items-center gap-8">
        {/* Animated Octopus */}
        <div className="relative animate-bounce">
          <Image src={asset("/octopus_loading.webp")} alt="문어 디저트" width={180} height={180} className="relative z-10" priority />
        </div>

        {/* Loading text */}
        <div className="text-center space-y-2">
          <p className="text-2xl font-bold text-foreground animate-pulse">최고의 궁합을 찾고 있어요</p>
          <div className="flex gap-1 justify-center">
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0s" }} />
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0.2s" }} />
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0.4s" }} />
          </div>
        </div>

        {detail && (
          <p role="status" className="text-sm text-muted-foreground text-center">
            {detail}
            {isPrivate && (
              <>
                <br />
                사진은 이 기기 안에서만 읽어요
              </>
            )}
          </p>
        )}
        {onCancel && (
          <Button variant="ghost" size="sm" className="rounded-full text-muted-foreground" onClick={onCancel}>
            취소
          </Button>
        )}

        {/* Credit */}
        <p className="text-sm text-muted-foreground mt-8 relative z-10">@낙지탕탕e</p>
      </div>

      {/* Wave decoration at bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-32">
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-full h-full">
          <path
            d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"
            className="fill-pink-300/50"
          />
        </svg>
      </div>
    </div>
  )
}
