"""선정한 Open Images 사진을 받아 짧은 변 288px로 줄여 저장한다. 중단 후 재실행 가능.
Flickr 640px 축소본을 먼저 시도하고, 삭제된 사진은 공식 S3 미러로 대체한다. 둘 다 없으면 제외한다."""
import csv, io, pathlib, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
src, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
rows = list(csv.DictReader(open(src, encoding="utf8")))
thumb = {r["ImageID"]: r["Thumbnail300KURL"] for r in csv.DictReader(open("data/raw/openimages/meta.csv", encoding="utf8"))}
def one(r):
    i = r["ImageID"]; p = out / f"{i}.jpg"
    if p.exists(): return "skip"
    for u in filter(None, [thumb.get(i), f"https://open-images-dataset.s3.amazonaws.com/{r['Subset']}/{i}.jpg"]):
        for k in range(2):
            try:
                with urllib.request.urlopen(u, timeout=20) as f:
                    if "unavailable" in f.geturl(): break
                    im = Image.open(io.BytesIO(f.read())).convert("RGB")
                s = 288 / min(im.size)
                if s < 1: im = im.resize((round(im.width * s), round(im.height * s)), Image.BICUBIC)
                im.save(p, quality=88); return "ok"
            except urllib.error.HTTPError as e:
                if e.code in (403, 404, 410): break
                time.sleep(2)
            except Exception: time.sleep(1)
    return "fail"
t = time.time(); c = {"ok": 0, "skip": 0, "fail": 0}
with ThreadPoolExecutor(20) as ex:
    for i, r in enumerate(ex.map(one, rows), 1):
        c[r] += 1
        if i % 1000 == 0: print(i, len(rows), c, f"{time.time()-t:.0f}s", flush=True)
print("done", c, f"{time.time()-t:.0f}s")
