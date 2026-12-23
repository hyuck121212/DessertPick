// NEXT_PUBLIC_STATIC=1 이면 서버 없이 올릴 수 있는 정적 파일(out/)로 빌드한다. API 라우트(*.server.ts)는 빠진다.
const isStatic = process.env.NEXT_PUBLIC_STATIC === "1"
const isDev = process.env.NODE_ENV === "development"

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self'" + (isDev ? " ws:" : ""),
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  pageExtensions: isStatic ? ["tsx"] : ["tsx", "server.ts"],
  ...(isStatic
    ? { output: "export" }
    : {
        headers: async () => [
          {
            source: "/:path*",
            headers: [
              { key: "Content-Security-Policy", value: csp },
              { key: "X-Content-Type-Options", value: "nosniff" },
              { key: "Referrer-Policy", value: "same-origin" },
              // 두 헤더가 있어야 브라우저가 WASM 멀티스레드를 허용한다
              { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
              { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
            ],
          },
        ],
      }),
}

export default nextConfig
