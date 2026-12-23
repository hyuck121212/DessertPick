import { NextResponse } from "next/server"
import { GptError, gptEnabled, MAX_BYTES, readMenuWithGpt, sniffImage } from "@/lib/server/gpt"
import { allow, clientKey } from "@/lib/server/rate-limit"

export const dynamic = "force-dynamic"
const fail = (status: number, code: string, message: string) => NextResponse.json({ error: code, message }, { status })
const STATUS = { disabled: 503, timeout: 504, refused: 422, upstream: 502, invalid: 502 } as const

/** 화면이 GPT 버튼을 보여 줄지 정할 때 쓴다. 키나 모델 이름은 알려 주지 않는다. */
export function GET() {
  return NextResponse.json({ enabled: gptEnabled() })
}

/** 선택 기능. 기본 사진 인식은 브라우저 안에서 끝나며 이 주소를 부르지 않는다. */
export async function POST(request: Request) {
  if (!gptEnabled()) return fail(503, "disabled", "GPT 기능이 꺼져 있어요.")
  const origin = request.headers.get("origin")
  if (origin && new URL(origin).host !== request.headers.get("host")) return fail(403, "origin", "허용되지 않은 요청이에요.")
  if (+(request.headers.get("content-length") ?? 0) > MAX_BYTES + 10_000) return fail(413, "size", "사진이 8MB보다 커요.")
  if (!allow(`gpt:${clientKey(request)}`, 10, 60_000)) return fail(429, "rate-limit", "잠시 뒤에 다시 시도해 주세요.")
  const form = await request.formData().catch(() => null)
  const image = form?.get("image")
  if (!(image instanceof File) || !image.size) return fail(400, "no-image", "사진이 없어요.")
  if (form?.get("consent") !== "yes") return fail(400, "consent", "사진 전송에 동의해야 해요.")
  if (image.size > MAX_BYTES) return fail(413, "size", "사진이 8MB보다 커요.")
  const bytes = new Uint8Array(await image.arrayBuffer())
  const mime = sniffImage(bytes)
  if (!mime) return fail(415, "type", "JPG, PNG, WebP 사진만 보낼 수 있어요.")
  try {
    return NextResponse.json({ items: await readMenuWithGpt(bytes, mime, request.signal) })
  } catch (e) {
    if (e instanceof GptError) return fail(STATUS[e.code], e.code, e.message)
    console.error("analyze-menu:", e instanceof Error ? e.name : "unknown")
    return fail(500, "server", "서버에서 문제가 생겼어요.")
  }
}
