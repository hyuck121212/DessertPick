"""앱에서 쓸 모델을 public/models 로 모으고 manifest.json(크기·SHA-256)을 만든다.
  python publish_models.py --det <onnx> --rec <onnx> --food <onnx> --food-config <json>"""
import argparse, hashlib, json, pathlib, shutil
A = argparse.ArgumentParser(); [A.add_argument(f"--{k}", required=True) for k in ("det", "rec", "food", "food-config")]; a = A.parse_args()
D = pathlib.Path("public/models"); D.mkdir(parents=True, exist_ok=True)
def put(src, name):
    b = pathlib.Path(src).read_bytes(); h = hashlib.sha256(b).hexdigest(); (D / name).write_bytes(b); return dict(file=name, bytes=len(b), sha256=h)
m = dict(det=put(a.det, "menu-det.onnx"), rec=put(a.rec, "menu-rec-ko.onnx"), food=put(a.food, "food-cls.onnx"), chars=put("data/raw/ocr_models/chars.json", "chars.json"))
m["food"]["config"] = json.load(open(a.food_config, encoding="utf8")); v = hashlib.sha256("".join(m[k]["sha256"] for k in m).encode()).hexdigest()[:12]
json.dump(dict(version=v, **m), open(D / "manifest.json", "w", encoding="utf8", newline="\n"), indent=1); print(v, {k: m[k]["bytes"] for k in m})
