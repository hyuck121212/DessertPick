"use client"
import type { AnalyzeResult, WorkerOut } from "@/workers/vision.worker"
import { BASE_PATH } from "@/lib/base-path"

export type PhotoError = "type" | "size" | "decode" | "model" | "run" | "aborted" | "timeout"
export class VisionError extends Error {
  constructor(public code: PhotoError, message = "") { super(message || code) }
}
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024
const OK_TYPES = /^image\/(jpeg|png|webp|avif|bmp|gif|heic|heif)$/i

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, { ok: (r: AnalyzeResult) => void; no: (e: VisionError) => void }>()
let ready = false
let onProgress: ((p: number) => void) | null = null

function drop() {
  worker?.terminate()
  worker = null
  ready = false
}
function get() {
  if (worker) return worker
  const w = new Worker(new URL("../../workers/vision.worker.ts", import.meta.url), { type: "module" })
  w.onmessage = (e: MessageEvent<WorkerOut>) => {
    const d = e.data
    if (d.type === "progress") return onProgress?.(d.loaded / d.total)
    if (d.type === "ready") {
      ready = true
      return onProgress?.(1)
    }
    const p = waiting.get(d.id)
    waiting.delete(d.id)
    if (d.type === "result") p?.ok(d.result)
    else p?.no(new VisionError(d.code, d.message))
  }
  w.onerror = () => {
    waiting.forEach((p) => p.no(new VisionError("model")))
    waiting.clear()
    drop()
  }
  w.postMessage({ type: "init", base: location.origin + BASE_PATH })
  return (worker = w)
}
/** 첫 사진을 고르기 전에 모델을 미리 받아 둔다. */
export const warmUp = () => void get()

export function checkPhoto(f: File) {
  if (f.type ? !OK_TYPES.test(f.type) : !/\.(jpe?g|png|webp|avif|bmp|gif|hei[cf])$/i.test(f.name)) throw new VisionError("type")
  if (!f.size || f.size > MAX_PHOTO_BYTES) throw new VisionError("size")
}

export function analyzePhoto(file: File, signal: AbortSignal, progress?: (p: number) => void, timeoutMs = 180_000): Promise<AnalyzeResult> {
  checkPhoto(file)
  onProgress = progress ?? null
  const id = ++seq
  return new Promise((ok, no) => {
    const end = <T,>(f: (x: T) => void) => (x: T) => { clearTimeout(t); signal.removeEventListener("abort", stop); f(x) }
    const halt = (code: PhotoError) => {
      waiting.delete(id)
      // 진행 중인 추론은 중간에 멈출 수 없으므로 워커를 새로 띄운다 (모델은 캐시에 남아 있다)
      drop()
      end(no)(new VisionError(code))
    }
    const stop = () => halt("aborted")
    const t = setTimeout(() => halt("timeout"), timeoutMs)
    if (signal.aborted) return stop()
    signal.addEventListener("abort", stop, { once: true })
    waiting.set(id, { ok: end(ok), no: end(no) })
    get().postMessage({ type: "analyze", id, file })
    if (ready) progress?.(1)
  })
}
