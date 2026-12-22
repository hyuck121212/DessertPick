import { NextResponse } from "next/server"
import { generateObject } from "ai"
import { openai } from "@ai-sdk/openai"
import { z } from "zod"

const combinationDescriptions = {
  sweet: "달달하고 기분전환이 되는 디저트 조합",
  decaf: "카페인이 없거나 적은 부드러운 디저트 조합",
  "low-cal": "칼로리가 낮고 건강한 디저트 조합",
  custom: "사용자가 직접 선택한 특별한 조합",
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { beverage, combinationType, dessertMenu } = body

    if (!beverage || !combinationType) {
      return NextResponse.json({ error: "Beverage and combination type are required" }, { status: 400 })
    }

    const combinationDesc = combinationDescriptions[combinationType as keyof typeof combinationDescriptions]

    const menuContext =
      dessertMenu && dessertMenu.length > 0
        ? `다음은 카페에서 제공하는 디저트 메뉴입니다:\n${dessertMenu
            .map(
              (d: { name: string; description?: string }) => `- ${d.name}${d.description ? `: ${d.description}` : ""}`,
            )
            .join("\n")}`
        : "메뉴판 정보가 없습니다. 일반적인 카페 디저트를 기준으로 추천해주세요."

    const result = await generateObject({
      model: openai("gpt-4o", {
        apiKey: process.env.OPENAI_API_KEY,
      }),
      messages: [
        {
          role: "system",
          content: "당신은 카페 디저트 추천 전문가입니다. 고객의 음료와 선호도에 맞는 최적의 디저트를 추천해주세요.",
        },
        {
          role: "user",
          content: `
고객이 "${beverage}"를 주문했습니다.
고객이 원하는 조합: ${combinationDesc}

${menuContext}

위 메뉴에서 이 음료와 가장 잘 어울리는 디저트를 2-3개 추천해주세요.
각 디저트가 왜 이 음료와 잘 어울리는지 간단한 설명도 포함해주세요.
`,
        },
      ],
      schema: z.object({
        desserts: z
          .array(
            z.object({
              name: z.string().describe("추천 디저트 이름"),
              description: z.string().describe("이 디저트를 추천하는 이유"),
            }),
          )
          .min(1)
          .max(3),
        reasoning: z.string().describe("전체적인 추천 이유를 한 문장으로 요약"),
      }),
    })

    return NextResponse.json(result.object)
  } catch (error) {
    console.error("Error generating recommendation:", error)
    return NextResponse.json(
      {
        error: "Failed to generate recommendation",
        desserts: [],
        reasoning: "추천을 생성하는 중 오류가 발생했습니다.",
      },
      { status: 500 },
    )
  }
}
