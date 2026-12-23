#!/usr/bin/env sh
# 최종 OCR 비교표. 모델과 설정을 dev/val에서 모두 정한 다음 한 번만 실행한다.
#   sh ml/ocr/run_final.sh real test
O=ml/runs/ocr_eval; B=data/raw/ocr_models/korean_PP-OCRv5_mobile_rec_onnx/inference.onnx; S=$1; P=$2
PY=.venv/bin/python; [ -x "$PY" ] || PY=.venv/Scripts/python
E="npx tsx ml/ocr/eval_e2e.ts --set $S --split $P"
$E --rec "$B" --lines-cache $O/${P}_base_$S.json --out $O/score_${P}_base_$S.json
$E --rec public/models/menu-rec-ko.onnx --det public/models/menu-det.onnx --lines-cache $O/${P}_final_$S.json --out $O/score_${P}_final_$S.json
npx tsx ml/ocr/baseline_tesseract.ts $S $P $O/${P}_tess_$S.json
$E --cached-only --lines-cache $O/${P}_tess_$S.json --out $O/score_${P}_tess_$S.json
$PY -W ignore ml/ocr/baseline_easyocr.py $S $P $O/${P}_easy_$S.json
$E --cached-only --lines-cache $O/${P}_easy_$S.json --out $O/score_${P}_easy_$S.json
