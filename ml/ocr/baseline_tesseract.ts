/** 비교용: Tesseract(kor+eng) 글줄을 --lines-cache 형식으로 저장한다. npx tsx ml/ocr/baseline_tesseract.ts real dev out.json */
import fs from "node:fs"
import sharp from "sharp"
import { createWorker, PSM } from "tesseract.js"
async function main() {
  const [set, split, out] = process.argv.slice(2)
  const golds = JSON.parse(fs.readFileSync(set === "real" ? "data/eval/real_menus.json" : "data/raw/menu_synth/gold.json", "utf8")).filter((g: { split: string }) => g.split === split)
  const dir = set === "real" ? "data/raw/menu_real/candidates" : "data/raw/menu_synth"
  fs.mkdirSync("data/raw/tessdata", { recursive: true })
  const w = await createWorker(["kor", "eng"], 1, { cachePath: "data/raw/tessdata" })
  await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
  const o: Record<string, unknown> = {}, ms: number[] = []
  for (const g of golds) {
    const img = await sharp(`${dir}/${g.id}.jpg`).rotate().resize(2000, 2000, { fit: "inside", withoutEnlargement: true }).png().toBuffer()
    const t = performance.now()
    const { data } = await w.recognize(img, {}, { blocks: true })
    ms.push(performance.now() - t)
    o[g.id] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ text: l.text.trim(), confidence: Math.max(0.51, l.confidence / 100), quad: [[l.bbox.x0, l.bbox.y0], [l.bbox.x1, l.bbox.y0], [l.bbox.x1, l.bbox.y1], [l.bbox.x0, l.bbox.y1]] }))
  }
  fs.writeFileSync(out, JSON.stringify(o))
  await w.terminate()
  ms.sort((a, b) => a - b)
  console.log("tesseract", set, split, golds.length, "p50 sec", (ms[ms.length >> 1] / 1000).toFixed(1))
}
main()
