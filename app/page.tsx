"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import CustomInputScreen from "@/components/custom-input-screen"
import LoadingScreen from "@/components/loading-screen"
import MainScreen from "@/components/main-screen"
import MenuPanel from "@/components/menu-panel"
import ResultScreen from "@/components/result-screen"
import SelectionScreen from "@/components/selection-screen"
import StorageScreen from "@/components/storage-screen"
import { asset, IS_STATIC } from "@/lib/base-path"
import { loadCatalog, type CatalogIndex } from "@/lib/client/catalog"
import * as db from "@/lib/client/store"
import { analyzePhoto, VisionError, warmUp, type PhotoError } from "@/lib/client/vision"
import type { FoodResult } from "@/lib/food/classify"
import { entriesToMenu, foodName } from "@/lib/menu"
import { recommend } from "@/lib/recommend/engine"
import type { CombinationType, MenuItem, Mode, RecommendationResult, SavedCombination } from "@/lib/types"

type Screen = "main" | "selection" | "loading" | "result" | "storage" | "custom"

const PHOTO_MESSAGE: Record<Exclude<PhotoError, "aborted">, string> = {
  type: "사진 파일만 읽을 수 있어요. JPG, PNG, WebP 사진을 골라 주세요.",
  size: "사진이 비어 있거나 25MB보다 커요. 다른 사진을 골라 주세요.",
  decode: "이 사진을 열 수 없어요. 다른 형식으로 저장한 뒤 다시 시도해 주세요.",
  model: "인식 모델을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도하거나 메뉴를 직접 입력해 주세요.",
  run: "사진을 읽는 중 문제가 생겼어요. 다시 시도하거나 메뉴를 직접 입력해 주세요.",
  timeout: "사진을 읽는 데 너무 오래 걸려 멈췄어요. 메뉴판이 크게 나오게 찍거나 직접 입력해 주세요.",
}
const QUALITY = { dark: "사진이 어두워요", bright: "사진이 너무 밝아요", blurry: "사진이 흐려요", small: "사진이 작아요" } as const
const NONE: never[] = []
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function Home() {
  const [screen, setScreen] = useState<Screen>("main")
  const [combination, setCombination] = useState<CombinationType>(null)
  const [beverage, setBeverage] = useState("")
  const [notes, setNotes] = useState("")
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [store, setStore] = useState("")
  const [food, setFood] = useState<FoodResult | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  const [recommendation, setRecommendation] = useState<RecommendationResult | null>(null)

  const [saved, setSaved] = useState<SavedCombination[]>([])
  const [menus, setMenus] = useState<db.SavedMenu[]>([])
  const [feedback, setFeedback] = useState<db.Feedback[]>([])
  const [catalog, setCatalog] = useState<CatalogIndex | null>(null)
  const [gpt, setGpt] = useState(false)

  // 늦게 끝난 이전 요청이 새 화면을 덮어쓰지 않도록 번호와 취소 신호를 함께 쓴다
  const job = useRef(0)
  const abort = useRef<AbortController | null>(null)
  const [photo, setPhoto] = useState<File | null>(null)
  const begin = () => {
    abort.current?.abort()
    abort.current = new AbortController()
    return { id: ++job.current, signal: abort.current.signal }
  }
  const live = (id: number) => job.current === id

  const refresh = useCallback(
    () =>
      Promise.all([db.all("combos"), db.all("menus"), db.all("feedback")]).then(([c, m, f]) => {
        setSaved(c.sort((a, b) => b.savedAt.localeCompare(a.savedAt)))
        setMenus(m.sort((a, b) => b.savedAt.localeCompare(a.savedAt)))
        setFeedback(f)
      }),
    [],
  )

  useEffect(() => {
    refresh().catch(() => setMessage("저장소를 열지 못했어요. 이번에는 저장이 남지 않을 수 있어요."))
    if (IS_STATIC) return
    fetch("/api/analyze-menu").then((r) => r.json()).then((r) => setGpt(r.enabled === true)).catch(() => {})
  }, [refresh])
  useEffect(() => {
    if (screen === "selection") loadCatalog().then(setCatalog)
    window.scrollTo(0, 0)
  }, [screen])

  const readPhoto = async (file: File, source: "ocr" | "sample") => {
    const { id, signal } = begin()
    setPhoto(file)
    setMessage(null)
    setFood(null)
    setLoading("인식 모델을 준비하고 있어요")
    setScreen("loading")
    try {
      const r = await analyzePhoto(file, signal, (p) => live(id) && setLoading(p < 1 ? `인식 모델을 받고 있어요 ${Math.round(p * 100)}%` : "사진을 읽고 있어요"))
      if (!live(id)) return
      const items = entriesToMenu(r.ocr.entries, source)
      const issue = r.ocr.quality.issues[0]
      const hint = issue ? `${QUALITY[issue]}. 빠진 메뉴가 있는지 확인해 주세요.` : null
      setMenu(items)
      setFood(items.length ? null : r.food)
      if (items.some((m) => m.kind === "dessert")) setMessage(source === "sample" ? "가상 카페의 샘플 메뉴판이에요." : hint)
      else if (items.length) setMessage("음료는 읽었지만 디저트를 찾지 못했어요. 분류를 바꾸거나 메뉴를 추가해 주세요.")
      else if (r.food.top[0].kind === "other") setMessage(`사진에서 메뉴를 찾지 못했어요.${issue ? ` ${QUALITY[issue]}.` : ""}\n다시 찍거나 메뉴를 직접 입력해 주세요.`)
      setScreen("selection")
    } catch (e) {
      if (!live(id)) return
      const code = e instanceof VisionError ? e.code : "run"
      if (code !== "aborted") setMessage(PHOTO_MESSAGE[code])
      setScreen("main")
    }
  }

  const readSample = async () => {
    const { id, signal } = begin()
    setLoading("샘플 메뉴판을 가져오고 있어요")
    setScreen("loading")
    try {
      const r = await fetch(asset("/samples/menu.jpg"), { signal })
      if (!r.ok) throw new Error()
      const b = await r.blob()
      if (live(id)) await readPhoto(new File([b], "menu.jpg", { type: "image/jpeg" }), "sample")
    } catch {
      if (!live(id)) return
      setMessage("샘플 메뉴판을 가져오지 못했어요. 인터넷 연결을 확인해 주세요.")
      setScreen("main")
    }
  }

  /** 서버에 키가 있을 때만 보이는 선택 기능. 버튼 문구로 전송 사실을 알린 뒤 눌러야 실행된다. */
  const readWithGpt = async () => {
    if (!photo) return
    const { id, signal } = begin()
    setLoading("GPT가 메뉴판을 읽고 있어요")
    setScreen("loading")
    try {
      const body = new FormData()
      body.append("image", photo)
      body.append("consent", "yes")
      const r = await fetch("/api/analyze-menu", { method: "POST", body, signal })
      const d = await r.json()
      if (!live(id)) return
      if (r.ok && d.items.length) {
        setMenu(d.items)
        setFood(null)
        setMessage("GPT가 읽은 결과예요. 가격과 이름을 확인해 주세요.")
      } else setMessage(r.ok ? "GPT도 메뉴를 찾지 못했어요. 기존 결과를 그대로 둘게요." : `${d.message ?? "GPT로 읽지 못했어요."} 기존 결과를 그대로 둘게요.`)
    } catch {
      if (!live(id)) return
      setMessage("GPT로 읽지 못했어요. 기존 결과를 그대로 둘게요.")
    }
    setScreen("selection")
  }

  const run = async (mode: Mode, drink: string, request = "", allergyConfirmed = false) => {
    const { id } = begin()
    setCombination(mode)
    setLoading(null)
    setScreen("loading")
    const items = menu.map((m) => ({ ...m, name: m.name.trim() })).filter((m) => m.name)
    const [cat] = await Promise.all([mode === "low-cal" && store.trim() ? loadCatalog() : null, sleep(500)])
    if (!live(id)) return
    setRecommendation(
      recommend({
        beverage: drink.trim(),
        mode,
        menu: items,
        notes: request,
        allergyConfirmed,
        preference: { liked: feedback.filter((f) => f.value > 0).map((f) => f.name), disliked: feedback.filter((f) => f.value < 0).map((f) => f.name) },
        nutritionOf: cat ? (name) => cat.lookup(store, name) : undefined,
      }),
    )
    setScreen("result")
    if (store.trim() && items.length) {
      const key = store.trim()
      const last = menus.find((m) => m.store === key)
      const same = last && JSON.stringify(last.items.map((x) => [x.name, x.prices])) === JSON.stringify(items.map((x) => [x.name, x.prices]))
      if (!same) await db.put("menus", { id: `${key}|${new Date().toISOString()}`, store: key, items, savedAt: new Date().toISOString() }).then(refresh).catch(() => {})
    }
  }

  const handleSelect = (type: Mode) => {
    if (type === "custom") return setScreen("custom")
    setNotes("")
    run(type, beverage)
  }

  const handleSave = async (name: string): Promise<string> => {
    if (!combination || !recommendation) return "저장할 추천이 없어요."
    try {
      const r = await db.saveCombo({ type: combination, name: name.trim() || "나만의 조합", beverage, recommendation, store: store.trim() || undefined })
      await refresh()
      return !db.persistent ? "이 브라우저에서는 창을 닫으면 저장이 사라져요." : r === "updated" ? "같은 조합이 있어서 이름을 바꿔 저장했어요." : "저장했어요."
    } catch {
      return "저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요."
    }
  }

  const handleFeedback = async (name: string, value: 1 | -1) => {
    const had = feedback.find((f) => f.name === name)?.value === value
    await (had ? db.remove("feedback", name) : db.put("feedback", { name, value, at: new Date().toISOString() })).catch(() => {})
    await refresh()
  }

  const reset = () => {
    abort.current?.abort()
    job.current++
    setPhoto(null)
    setScreen("main")
    setCombination(null)
    setBeverage("")
    setNotes("")
    setMenu([])
    setStore("")
    setFood(null)
    setMessage(null)
    setRecommendation(null)
  }

  const pickFood = (id: string) => {
    const g = food?.top.find((x) => x.id === id)
    if (!g) return
    const name = foodName(g)
    if (g.kind === "drink") setBeverage(name)
    else if (!menu.some((m) => m.name === name)) setMenu([...menu, { id: `photo${id}`, name, kind: "dessert", prices: [], source: "photo" }])
    setMessage(g.kind === "drink" ? `음료를 ${name}(으)로 적었어요.` : `${name} 메뉴를 추가했어요.`)
  }

  const previous = useMemo(() => db.previousPrices(menus, store, menu), [menus, store, menu])
  const recentMenus = useMemo(() => menus.filter((m, i) => menus.findIndex((x) => x.store === m.store) === i), [menus])
  const openMenu = (m: db.SavedMenu) => {
    setMenu(m.items)
    setStore(m.store)
    setFood(null)
    setMessage(`${m.savedAt.slice(0, 10)}에 저장한 메뉴판이에요. 가격이 바뀌었을 수 있어요.`)
    setScreen("selection")
  }

  return (
    <main className="min-h-screen">
      {screen === "main" && (
        <MainScreen
          onPhotoUpload={(f) => readPhoto(f, "ocr")}
          onGoToStorage={() => setScreen("storage")}
          onManual={() => {
            setMessage(null)
            setScreen("selection")
          }}
          onSample={readSample}
          onReady={warmUp}
          beverage={beverage}
          onBeverageChange={setBeverage}
          message={message}
        />
      )}
      {screen === "selection" && (
        <SelectionScreen
          onSelectCombination={handleSelect}
          onBack={() => {
            setMessage(null)
            setScreen("main")
          }}
          beverage={beverage}
          onBeverageChange={setBeverage}
          drinks={menu.filter((m) => m.kind === "drink" && m.name).map((m) => m.name)}
        >
          <MenuPanel
            menu={menu}
            onChange={setMenu}
            store={store}
            onStoreChange={setStore}
            brands={catalog?.brands ?? NONE}
            names={catalog?.names ?? NONE}
            previous={previous}
            recentMenus={recentMenus}
            onUseMenu={openMenu}
            food={food}
            onUseFood={pickFood}
            message={message}
            onGptRead={gpt && photo ? readWithGpt : undefined}
          />
        </SelectionScreen>
      )}
      {screen === "loading" && (
        <LoadingScreen
          detail={loading}
          isPrivate={!loading?.startsWith("GPT")}
          onCancel={
            loading
              ? () => {
                  abort.current?.abort()
                  job.current++
                  setScreen(menu.length ? "selection" : "main")
                }
              : undefined
          }
        />
      )}
      {screen === "result" && (
        <ResultScreen
          combination={combination}
          recommendation={recommendation}
          beverage={beverage}
          feedback={feedback}
          onFeedback={handleFeedback}
          onAllergyConfirm={() => combination && run(combination, beverage, notes, true)}
          onExploreOther={() => setScreen("selection")}
          onExit={reset}
          onSave={handleSave}
        />
      )}
      {screen === "storage" && (
        <StorageScreen
          savedCombinations={saved}
          menus={recentMenus}
          onBack={reset}
          onSelect={(i) => {
            const s = saved[i]
            if (!s) return
            setCombination(s.type)
            setBeverage(s.beverage)
            setStore(s.store ?? "")
            setRecommendation(s.recommendation)
            setScreen("result")
          }}
          onOpenMenu={openMenu}
          onDelete={async (id) => {
            await db.remove("combos", id)
            await refresh()
          }}
          onExport={async () => {
            const url = URL.createObjectURL(new Blob([await db.exportAll()], { type: "application/json" }))
            const a = Object.assign(document.createElement("a"), { href: url, download: "dessertpick-backup.json" })
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          }}
          onClear={async () => {
            await db.clearAll()
            await refresh()
          }}
        />
      )}
      {screen === "custom" && (
        <CustomInputScreen
          initialBeverage={beverage}
          onBack={() => setScreen("selection")}
          onSubmit={(drink, request) => {
            setBeverage(drink)
            setNotes(request)
            run("custom", drink, request)
          }}
        />
      )}
    </main>
  )
}
