import type React from "react"
import type { Metadata, Viewport } from "next"
import { asset } from "@/lib/base-path"
import "./globals.css"

export const metadata: Metadata = {
  title: "디저트픽 - 나만의 디저트 조합 찾기",
  description: "메뉴판을 찍고 최고의 디저트 조합을 찾아보세요",
  icons: {
    icon: [
      {
        url: asset("/icon-light-32x32.png"),
        media: "(prefers-color-scheme: light)",
      },
      {
        url: asset("/icon-dark-32x32.png"),
        media: "(prefers-color-scheme: dark)",
      },
      {
        url: asset("/icon.svg"),
        type: "image/svg+xml",
      },
    ],
    apple: asset("/apple-icon.png"),
  },
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fdf4fb" }

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ko">
      <body className={`font-sans antialiased`}>
        {children}
      </body>
    </html>
  )
}
