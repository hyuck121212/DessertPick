# 모델 다시 만들기

앱 실행에는 필요 없습니다. 모델을 처음부터 다시 만들 때만 사용합니다. Python 3.11, 디스크 여유 15GB, 메모리 여유 4GB 정도가 필요하고 GPU는 없어도 됩니다.

```bash
python -m venv .venv
.venv/bin/pip install -r ml/requirements.txt      # Windows: .venv\Scripts\pip
```

## 데이터와 DB

```bash
python data/scripts/fetch_nutrition.py            # 식약처 공공데이터 내려받기
python data/scripts/build_db.py                   # data/dessertpick.db, public/data/catalog.json
python ml/ocr/fetch_fonts.py                      # 합성용 한글 글꼴 (OFL)
python ml/ocr/fetch_models.py                     # PP-OCR 공식 가중치
python ml/ocr/fetch_real_menus.py data/raw/menu_real/candidates    # 실제 메뉴판 사진 (평가용)

O=data/raw/openimages; mkdir -p $O                # Open Images V7: 라벨 → 고르기 → 내려받기 → 중복 제거
python ml/food/stream_filter.py labels $O/labels.csv      # ids_all.txt 도 함께 만든다
python ml/food/stream_filter.py meta $O/ids_all.txt $O/meta.csv
python ml/food/select_images.py
python ml/food/download_images.py $O/selected.csv $O/img
python ml/food/dataset.py
```

## 메뉴판 글자 읽기

```bash
python ml/ocr/synth_menu.py                       # 합성 메뉴판 (평가용)
F=data/raw/ocr_feat                               # 글줄 생성과 백본 특징 저장
python ml/ocr/cache_features.py val 600 101 $F
python ml/ocr/cache_features.py test 1000 102 $F
for s in 1 2 3 4 5 6 7 8 11 12 13 14 15 16 17 18; do python ml/ocr/cache_features.py train 1000 $s $F; done
python ml/ocr/train_head.py --epochs 2 --minutes 60
python ml/ocr/blend.py ml/runs/rec_head/best.pt   # 섞는 비율 비교
python ml/ocr/blend.py ml/runs/rec_head/best.pt --save 0.8 ml/runs/rec_head/final.pt
python ml/ocr/export_rec.py ml/runs/rec_head/final.pt ml/runs/rec_onnx/final.onnx
npx tsx ml/ocr/eval_e2e.ts --set real --split dev --rec ml/runs/rec_onnx/final.onnx
sh ml/ocr/run_final.sh real test                  # 모든 선택이 끝난 뒤 한 번만
```

## 디저트·음료 사진 분류

```bash
N=convnext_nano.in12k_ft_in1k
T=openclip:ViT-B-32-SigLIP2-256:webli
python ml/food/extract.py $N $T && python ml/food/probe.py
python ml/food/finetune.py cache $N --views 2
python ml/food/finetune.py train $N --epochs 10 --lr 2e-4 --teacher openclip_ViT-B-32-SigLIP2-256_webli
python ml/food/export.py $N ml/runs/food_convnext_nano/best.pt ml/runs/food_final
python ml/food/shrink.py ml/runs/food_final/food.onnx ml/runs/food_final/food-f16.onnx
```

## 앱에 넣고 평가

```bash
python ml/publish_models.py --det <검출 onnx> --rec ml/runs/rec_onnx/final.onnx --food ml/runs/food_final/food-f16.onnx --food-config ml/runs/food_final/config.json
npm run check:models
npx tsx ml/food/eval_app.ts ml/runs/food_test.json test
python ml/food/score_app.py ml/runs/food_test.json ml/results/food_test.json $N ml/runs/food_convnext_nano/best.pt
```

숫자는 [results](results)에, 시도한 순서와 실패 이유는 [docs/PROCESS_LOG.md](../docs/PROCESS_LOG.md)에 있습니다.
