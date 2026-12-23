/** 한 프로세스 안에서만 세는 간단한 제한. 여러 서버로 늘리면 공용 저장소가 필요하다. */
const hits = new Map<string, number[]>()
export function allow(key: string, max: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  const ok = recent.length < max
  if (ok) recent.push(now)
  hits.set(key, recent)
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k)
  return ok
}
export const clientKey = (r: Request) => r.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"
