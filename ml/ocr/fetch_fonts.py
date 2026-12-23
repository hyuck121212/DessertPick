"""Google Fonts 저장소에서 OFL 한글 폰트를 받는다. 학습용과 평가용 폰트는 서로 겹치지 않는다."""
import json, pathlib, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
OUT = pathlib.Path("data/raw/fonts"); OUT.mkdir(parents=True, exist_ok=True)
TRAIN = ["nanumgothic", "nanummyeongjo", "nanumpenscript", "dohyeon", "jua", "gowundodum", "gothica1", "notosanskr", "blackhansans", "sunflower", "gaegu", "himelody", "ibmplexsanskr", "gamjaflower", "stylish", "yeonsung", "songmyung", "kirangharang"]
TEST = ["nanumbrushscript", "hahmlet", "gowunbatang", "singleday", "poorstory", "cutefont", "dongle", "eastseadokdo", "orbit"]
def one(a):
    fam, sp = a
    try: ls = json.load(urllib.request.urlopen(f"https://api.github.com/repos/google/fonts/contents/ofl/{fam}", timeout=30))
    except Exception as e: return fam, str(e)
    n = 0
    for f in ls:
        if f["name"].endswith((".ttf", "OFL.txt")):
            d = OUT / sp / fam; d.mkdir(parents=True, exist_ok=True); p = d / f["name"]
            if not p.exists(): p.write_bytes(urllib.request.urlopen(f["download_url"].split("?")[0] if "%" in f["download_url"] else urllib.parse.quote(f["download_url"], safe=":/%"), timeout=60).read())
            n += 1
    return fam, n
with ThreadPoolExecutor(8) as ex: print(list(ex.map(one, [(f, "train") for f in TRAIN] + [(f, "test") for f in TEST])))
