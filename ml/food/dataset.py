import csv, json, pathlib, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
from classes import CLASSES, OTHER
NAMES = list(CLASSES) + [OTHER]; D = pathlib.Path("data/raw/openimages"); IMG = D / "img"; S = 256
def _one(i):
    """256px 정사각(짧은 변 맞춤, 중앙) 이미지와 지각 해시. 손상 파일은 None."""
    try: im = ImageOps.exif_transpose(Image.open(IMG / f"{i}.jpg").convert("RGB"))
    except Exception: return None
    a = np.asarray(im.convert("L").resize((9, 8), Image.BILINEAR), np.int16); h = np.packbits((a[:, 1:] > a[:, :-1]).ravel()).tobytes()
    return np.asarray(ImageOps.fit(im, (S, S), Image.BICUBIC)), h
def build():
    """지각 해시가 같은 사진은 test > val > train 순서로 하나만 남겨 누수를 막고, uint8 배열로 캐시한다."""
    R = [r for r in csv.DictReader(open(D / "selected.csv", encoding="utf8")) if (IMG / f"{r['ImageID']}.jpg").exists()]
    R.sort(key=lambda r: {"test": 0, "val": 1, "train": 2}[r["split"]]); seen = set(); keep = []; bad = dup = 0
    X = np.lib.format.open_memmap(D / "x_tmp.npy", "w+", np.uint8, (len(R), S, S, 3))
    with ThreadPoolExecutor(6) as ex:
        for r, o in zip(R, ex.map(_one, [r["ImageID"] for r in R])):
            if o is None: bad += 1; continue
            if o[1] in seen: dup += 1; continue
            seen.add(o[1]); X[len(keep)] = o[0]; keep.append(r)
    X.flush(); np.savez(D / "meta.npz", n=len(keep), y=[NAMES.index(r["cls"]) for r in keep], split=[r["split"] for r in keep], id=[r["ImageID"] for r in keep])
    json.dump([dict(id=r["ImageID"], split=r["split"], y=NAMES.index(r["cls"])) for r in keep], open(D / "split.json", "w"))
    print("kept", len(keep), "broken", bad, "duplicate", dup)
def load():
    m = np.load(D / "meta.npz"); return np.load(D / "x_tmp.npy", mmap_mode="r")[:int(m["n"])], m["y"], m["split"], m["id"]
if __name__ == "__main__":
    build(); X, y, s, _ = load()
    for i, c in enumerate(NAMES): print(c, [int(((y == i) & (s == k)).sum()) for k in ("train", "val", "test")])
