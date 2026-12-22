"use client"

import { useState } from "react"
import MainScreen from "@/components/main-screen"
import SelectionScreen from "@/components/selection-screen"
import LoadingScreen from "@/components/loading-screen"
import ResultScreen from "@/components/result-screen"
import StorageScreen from "@/components/storage-screen"
import CustomInputScreen from "@/components/custom-input-screen"

export type CombinationType = "sweet" | "decaf" | "low-cal" | "custom" | null

export interface DessertItem {
  name: string
  description?: string
}

export interface RecommendationResult {
  desserts: DessertItem[]
  reasoning: string
}

export interface SavedCombination {
  type: Exclude<CombinationType, null>
  name: string
  beverage: string
  recommendation: RecommendationResult | null
}

export default function Home() {
  const [screen, setScreen] = useState<"main" | "selection" | "loading" | "result" | "storage" | "custom">("main")
  const [selectedCombination, setSelectedCombination] = useState<CombinationType>(null)
  const [uploadedImage, setUploadedImage] = useState<string | null>(null)
  const [savedCombinations, setSavedCombinations] = useState<SavedCombination[]>([])
  const [beverage, setBeverage] = useState<string>("")
  const [dessertMenu, setDessertMenu] = useState<DessertItem[]>([])
  const [recommendation, setRecommendation] = useState<RecommendationResult | null>(null)

  const handlePhotoUpload = async (imageFile: File) => {
    const url = URL.createObjectURL(imageFile)
    setUploadedImage(url)

    setScreen("loading")
    try {
      const formData = new FormData()
      formData.append("image", imageFile)

      const response = await fetch("/api/analyze-menu", {
        method: "POST",
        body: formData,
      })

      const data = await response.json()
      setDessertMenu(data.desserts || [])
      setScreen("selection")
    } catch (error) {
      console.error("Failed to analyze menu:", error)
      setScreen("selection")
    }
  }

  const handleSelectCombination = async (type: CombinationType) => {
    setSelectedCombination(type)
    if (type === "custom") {
      setScreen("custom")
    } else {
      setScreen("loading")
      try {
        const response = await fetch("/api/recommend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            beverage,
            combinationType: type,
            dessertMenu,
          }),
        })

        const data = await response.json()
        setRecommendation(data)
        setScreen("result")
      } catch (error) {
        console.error("Failed to get recommendation:", error)
        setScreen("result")
      }
    }
  }

  const handleSaveCombination = (customName: string) => {
    if (!selectedCombination) return

    const name = customName.trim().length > 0 ? customName.trim() : "나만의 조합"

    setSavedCombinations([
      ...savedCombinations,
      {
        type: selectedCombination as Exclude<CombinationType, null>,
        name,
        beverage,
        recommendation,
      },
    ])
  }

  const handleGoToStorage = () => {
    setScreen("storage")
  }

  const handleOpenSavedCombination = (index: number) => {
    const saved = savedCombinations[index]
    if (!saved) return

    setSelectedCombination(saved.type)
    setBeverage(saved.beverage)
    setRecommendation(saved.recommendation)
    setScreen("result")
  }

  const handleBackToMain = () => {
    setScreen("main")
    setSelectedCombination(null)
    setUploadedImage(null)
    setBeverage("")
    setDessertMenu([])
    setRecommendation(null)
  }

  const handleCustomSubmit = async (customBeverage: string) => {
    setBeverage(customBeverage)
    setScreen("loading")
    try {
      const response = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          beverage: customBeverage,
          combinationType: "custom",
          dessertMenu,
        }),
      })

      const data = await response.json()
      setRecommendation(data)
      setScreen("result")
    } catch (error) {
      console.error("Failed to get recommendation:", error)
      setScreen("result")
    }
  }

  return (
    <div className="min-h-screen">
      {screen === "main" && (
        <MainScreen
          onPhotoUpload={handlePhotoUpload}
          onGoToStorage={handleGoToStorage}
          beverage={beverage}
          onBeverageChange={setBeverage}
        />
      )}
      {screen === "selection" && <SelectionScreen onSelectCombination={handleSelectCombination} />}
      {screen === "loading" && <LoadingScreen />}
      {screen === "result" && (
        <ResultScreen
          combination={selectedCombination}
          recommendation={recommendation}
          beverage={beverage}
          onExploreOther={() => setScreen("selection")}
          onExit={handleBackToMain}
          onSave={handleSaveCombination}
        />
      )}
      {screen === "storage" && (
        <StorageScreen
          savedCombinations={savedCombinations}
          onBack={handleBackToMain}
          onSelect={handleOpenSavedCombination}
        />
      )}
      {screen === "custom" && <CustomInputScreen onSubmit={handleCustomSubmit} />}
    </div>
  )
}
