"""Openverse에서 CC 라이선스 한국어 메뉴판 사진 후보를 찾아 라이선스 정보와 함께 저장한다.
익명 한도를 지키기 위해 한 번에 하나씩 요청하고 429의 Retry-After를 그대로 기다린다. 중단 후 이어받기 가능."""
import json, urllib.request, urllib.parse, urllib.error, sys, pathlib, time
UA = {"User-Agent": "Mozilla/5.0 (compatible; dataset-fetch/1.0)"}
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
QS = ["메뉴판", "카페 메뉴판", "커피 메뉴", "카페 메뉴", "korean cafe menu", "아메리카노", "베이커리 카페", "커피숍 메뉴", "korea coffee menu", "디저트 메뉴"]
F = OUT / "candidates.json"; seen = {x["id"]: x for x in json.loads(F.read_text("utf8"))} if F.exists() else {}
def get(u):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40).read()
        except urllib.error.HTTPError as e:
            if e.code == 429: w = int(e.headers.get("Retry-After", 60)) + 2; print("429 대기", w, flush=True); time.sleep(w)
            else: return None
        except Exception: time.sleep(2 ** k)
for q in QS:
    for pg in (1, 2, 3):
        r = get("https://api.openverse.org/v1/images/?" + urllib.parse.urlencode(dict(q=q, license="by,by-sa,cc0,pdm", page_size=20, page=pg)))
        rs = json.loads(r)["results"] if r else []
        for x in rs:
            seen[x["id"]] = {k: x.get(k) for k in ("id", "title", "url", "license", "license_version", "license_url", "creator", "creator_url", "foreign_landing_url", "source")}
            p = OUT / (x["id"] + ".jpg")
            if not p.exists() and (b := get(x["url"])): p.write_bytes(b)
        F.write_text(json.dumps(list(seen.values()), ensure_ascii=False, indent=1), "utf8")
        print(q, pg, len(rs), len(seen), flush=True); time.sleep(4)
        if len(rs) < 20: break
print("done", len(seen))
