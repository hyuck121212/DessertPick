import { NextResponse } from "next/server"
import { z } from "zod"
import { recommend } from "@/lib/recommend/engine"

const names = z.array(z.string().max(60)).max(300).default([])
const Body = z.object({
  beverage: z.string().trim().min(1).max(40),
  mode: z.enum(["sweet", "decaf", "low-cal", "custom"]),
  menu: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        name: z.string().trim().min(1).max(60),
        kind: z.enum(["dessert", "drink", "unknown"]),
        prices: z.array(z.number().int().positive().max(1_000_000)).max(4).default([]),
        source: z.enum(["ocr", "manual", "sample", "photo", "gpt"]).default("manual"),
        soldOut: z.boolean().optional(),
      }),
    )
    .max(300),
  notes: z.string().max(300).default(""),
  allergyConfirmed: z.boolean().default(false),
  preference: z.object({ liked: names, disliked: names }).optional(),
})

/** 화면과 같은 추천 엔진을 다른 프로그램에서도 쓸 수 있게 연 주소. 외부 AI를 부르지 않고 입력을 저장하지 않는다. */
export async function POST(request: Request) {
  const text = await request.text()
  if (text.length > 200_000) return NextResponse.json({ error: "size", message: "요청이 너무 커요." }, { status: 413 })
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return NextResponse.json({ error: "json", message: "JSON 형식이 올바르지 않아요." }, { status: 400 })
  }
  const body = Body.safeParse(json)
  if (!body.success) return NextResponse.json({ error: "input", message: "입력값을 확인해 주세요.", fields: body.error.issues.map((i) => i.path.join(".")) }, { status: 400 })
  return NextResponse.json(recommend(body.data))
}
