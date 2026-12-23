import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
/** 워커를 흉내 내어 취소·시간 초과·오류 처리를 확인한다 */
class FakeWorker {
  static all: FakeWorker[] = []
  onmessage?: (e: { data: unknown }) => void
  onerror?: () => void
  dead = false
  sent: { type: string; id?: number }[] = []
  constructor() { FakeWorker.all.push(this) }
  postMessage(m: { type: string; id?: number }) { this.sent.push(m) }
  terminate() { this.dead = true }
  say(data: unknown) { this.onmessage?.({ data }) }
}
const file = new File(["x"], "a.jpg", { type: "image/jpeg" })
let v: typeof import("../lib/client/vision")
beforeEach(async () => { FakeWorker.all = []; vi.stubGlobal("Worker", FakeWorker); vi.stubGlobal("location", { origin: "http://x" }); vi.resetModules(); v = await import("../lib/client/vision") })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const code = (p: Promise<unknown>) => p.then(() => "ok", (e) => e.code)

describe("사진 분석 요청", () => {
  it("시간 초과는 취소와 구분된다", async () => {
    vi.useFakeTimers()
    const r = code(v.analyzePhoto(file, new AbortController().signal, undefined, 1000))
    vi.advanceTimersByTime(1001)
    expect(await r).toBe("timeout")
    expect(FakeWorker.all[0].dead).toBe(true)
  })
  it("취소하면 워커를 새로 띄운다", async () => {
    const a = new AbortController(), r = code(v.analyzePhoto(file, a.signal))
    a.abort()
    expect(await r).toBe("aborted")
    v.warmUp()
    expect(FakeWorker.all).toHaveLength(2)
  })
  it("이미 준비된 모델이면 바로 알린다", async () => {
    v.warmUp()
    FakeWorker.all[0].say({ type: "ready" })
    const p = vi.fn(), r = v.analyzePhoto(file, new AbortController().signal, p)
    expect(p).toHaveBeenCalledWith(1)
    FakeWorker.all[0].say({ type: "result", id: 1, result: { ok: 1 } })
    expect(await r).toEqual({ ok: 1 })
  })
  it("워커 오류 뒤에도 다시 쓸 수 있다", async () => {
    const r = code(v.analyzePhoto(file, new AbortController().signal))
    FakeWorker.all[0].onerror!()
    expect(await r).toBe("model")
    v.warmUp()
    expect(FakeWorker.all).toHaveLength(2)
  })
  it.each([[new File(["x"], "a.txt", { type: "text/plain" }), "type"], [new File([], "a.jpg", { type: "image/jpeg" }), "size"], [new File(["x"], "a.heic"), null]])("파일 확인", (f, want) => {
    try { v.checkPhoto(f); expect(want).toBeNull() } catch (e) { expect((e as { code: string }).code).toBe(want) }
  })
})
