import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GET, POST as analyze } from "../app/api/analyze-menu/route.server"
import { POST as recommend } from "../app/api/recommend/route.server"

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
let ip = 0
const req = (bytes: Uint8Array | null = JPG, consent = "yes", headers: Record<string, string> = {}) => {
  const f = new FormData()
  if (bytes) f.append("image", new File([bytes as BlobPart], "a.jpg", { type: "image/jpeg" }))
  f.append("consent", consent)
  return new Request("http://localhost/api/analyze-menu", { method: "POST", body: f, headers: { "x-forwarded-for": `10.0.0.${++ip}`, ...headers } })
}
const reply = (body: unknown, status = 200) => vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify(body), { status }))
const text = (o: unknown) => ({ output: [{ content: [{ type: "output_text", text: JSON.stringify(o) }] }] })

beforeEach(() => { vi.stubEnv("OPENAI_API_KEY", "test-key"); vi.stubEnv("OPENAI_MODEL", "test-model") })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe("선택 기능 GPT (모의 응답)", () => {
  it("키가 없으면 꺼져 있고 외부로 보내지 않는다", async () => {
    vi.stubEnv("OPENAI_API_KEY", "")
    const f = reply({}); vi.stubGlobal("fetch", f)
    expect(await GET().json()).toEqual({ enabled: false })
    expect((await analyze(req())).status).toBe(503)
    expect(f).not.toHaveBeenCalled()
  })
  it("정상 응답을 메뉴로 바꾸고 키는 돌려주지 않는다", async () => {
    const f = reply(text({ items: [{ name: "티라미수", kind: "dessert", prices: [6800], sold_out: false }] })); vi.stubGlobal("fetch", f)
    const r = await analyze(req()); const s = await r.text()
    expect(JSON.parse(s).items).toEqual([{ id: "gpt0", name: "티라미수", kind: "dessert", prices: [6800], source: "gpt" }])
    expect(s).not.toContain("test-key")
    const sent = JSON.parse(f.mock.calls[0][1].body as string)
    expect(sent).toMatchObject({ model: "test-model", store: false })
  })
  it("동의가 없으면 보내지 않는다", async () => {
    const f = reply({}); vi.stubGlobal("fetch", f)
    expect((await analyze(req(JPG, "no"))).status).toBe(400)
    expect(f).not.toHaveBeenCalled()
  })
  it.each([[null, 400], [new Uint8Array([60, 104, 116, 109, 108]), 415]])("잘못된 파일", async (b, s) => expect((await analyze(req(b))).status).toBe(s))
  it("8MB 초과", async () => { const b = new Uint8Array(8 * 1024 * 1024 + 1); b.set(JPG); expect((await analyze(req(b))).status).toBe(413) })
  it("다른 출처", async () => expect((await analyze(req(JPG, "yes", { origin: "https://evil.example", host: "localhost" }))).status).toBe(403))
  it.each([[{ output: [{ content: [{ type: "refusal", refusal: "no" }] }] }, 200, 422], [text({ items: [{ name: "x" }] }), 200, 502], [{ error: "secret detail" }, 500, 502]])("외부 오류를 구분한다", async (b, s, want) => {
    vi.stubGlobal("fetch", reply(b, s)); const r = await analyze(req())
    expect(r.status).toBe(want); expect(await r.text()).not.toContain("secret")
  })
  it("응답이 늦으면 504", async () => {
    vi.stubEnv("OPENAI_TIMEOUT_MS", "30")
    vi.stubGlobal("fetch", (_: string, i: RequestInit) => new Promise((_ok, no) => i.signal!.addEventListener("abort", () => no(new Error("aborted")))))
    expect((await analyze(req())).status).toBe(504)
  })
  it("너무 자주 부르면 429", async () => {
    vi.stubGlobal("fetch", reply(text({ items: [] })))
    const s = []; for (let i = 0; i < 11; i++) s.push((await analyze(req(JPG, "yes", { "x-forwarded-for": "9.9.9.9" }))).status)
    expect(s.slice(0, 10).every((x) => x === 200)).toBe(true); expect(s[10]).toBe(429)
  })
})
describe("추천 API", () => {
  const post = (b: unknown) => recommend(new Request("http://localhost/api/recommend", { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b) }))
  it("정상", async () => { const r = await (await post({ beverage: "라떼", mode: "sweet", menu: [{ id: "a", name: "소금빵", kind: "dessert" }] })).json(); expect(r.desserts[0].id).toBe("a") })
  it.each(["{", {}, { beverage: "", mode: "sweet", menu: [] }, { beverage: "a", mode: "bad", menu: [] }, { beverage: "a", mode: "sweet", menu: [{ id: "a", name: "b", kind: "dessert", prices: [-1] }] }])("잘못된 입력은 400", async (b) => expect((await post(b)).status).toBe(400))
  it("너무 큰 입력은 413", async () => expect((await post("x".repeat(200_001))).status).toBe(413))
})
