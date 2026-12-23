"""비교용: EasyOCR(ko+en) 글줄을 eval_e2e.ts의 --lines-cache 형식으로 저장한다. 레이아웃 코드는 모든 모델이 같은 것을 쓴다.
  python baseline_easyocr.py real dev out.json"""
import json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parents[1])); import common; common.polite(3)
import cv2, easyocr, numpy as np
st, sp, out = sys.argv[1:4]; G = json.load(open("data/eval/real_menus.json" if st == "real" else "data/raw/menu_synth/gold.json", encoding="utf8")); d = pathlib.Path("data/raw/menu_real/candidates" if st == "real" else "data/raw/menu_synth")
R = easyocr.Reader(["ko", "en"], gpu=False, verbose=False); o = {}; ms = []
for g in G:
    if g["split"] != sp: continue
    im = cv2.imread(str(d / f"{g['id']}.jpg")); k = min(1, 1600 / max(im.shape[:2])); im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); t = time.time()
    o[g["id"]] = [dict(text=x, confidence=float(max(c, .51)), quad=[[float(a), float(b)] for a, b in q]) for q, x, c in R.readtext(im)]; ms.append(time.time() - t)   # 신뢰도 척도가 달라 문턱값에서 버려지지 않게 한다
json.dump(o, open(out, "w", encoding="utf8"), ensure_ascii=False); print("easyocr", st, sp, len(o), "p50 sec", round(float(np.median(ms)), 1))
