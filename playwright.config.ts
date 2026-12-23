import { defineConfig } from "@playwright/test"
const port = 3210
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 150_000,
  expect: { timeout: 10_000 },
  workers: 2,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, viewport: { width: 390, height: 844 }, locale: "ko-KR" },
  webServer: { command: `npx next start -p ${port}`, url: `http://localhost:${port}`, reuseExistingServer: true, timeout: 60_000, env: { OPENAI_API_KEY: "", OPENAI_MODEL: "" } },
})
