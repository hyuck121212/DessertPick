// onnxruntime-web의 WASM 실행 파일을 public/ort로 복사한다 (npm install, build 때 자동 실행)
import fs from "node:fs"
const from = "node_modules/onnxruntime-web/dist", to = "public/ort"
fs.mkdirSync(to, { recursive: true })
for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) fs.copyFileSync(`${from}/${f}`, `${to}/${f}`)
console.log("ONNX Runtime WASM 복사 완료")
