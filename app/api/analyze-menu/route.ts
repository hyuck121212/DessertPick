import { NextResponse } from "next/server"
import { generateObject } from "ai"
import { openai } from "@ai-sdk/openai"
import { z } from "zod"

export async function POST(request: Request) {
  try {
    const formData = await request.formData()
    const image = formData.get("image") as File

    if (!image) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 })
    }

    const bytes = await image.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const base64Image = buffer.toString("base64")
    const mimeType = image.type

    const result = await generateObject({
      model: openai("gpt-4o", {
        apiKey: process.env.OPENAI_API_KEY,
      }),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "이 이미지는 카페 메뉴판입니다. 'dessert' 또는 '디저트' 섹션에 있는 모든 디저트 메뉴 항목을 찾아서 리스트로 추출해주세요. 각 디저트의 이름과 간단한 설명을 포함해주세요.",
            },
            {
              type: "image",
              image: `data:${mimeType};base64,${base64Image}`,
            },
          ],
        },
      ],
      schema: z.object({
        desserts: z.array(
          z.object({
            name: z.string().describe("디저트 이름"),
            description: z.string().optional().describe("디저트 설명"),
          }),
        ),
      }),
    })

    return NextResponse.json(result.object)
  } catch (error) {
    console.error("Error analyzing menu:", error)
    return NextResponse.json({ error: "Failed to analyze menu", desserts: [] }, { status: 500 })
  }
}
