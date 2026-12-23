"""Wikimedia Commons에서 한국 카페 메뉴 사진 후보를 찾는다. (라이선스 메타데이터 포함)"""
import json, urllib.request, urllib.parse, sys, pathlib, re, time
UA = {"User-Agent": "Mozilla/5.0 (compatible; dataset-fetch/1.0)"}; OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
def api(**k):
    k.update(format="json"); return json.load(urllib.request.urlopen(urllib.request.Request("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(k), headers=UA), timeout=40))
seen = {}
def add(r, q):
    for p in r.get("query", {}).get("pages", {}).values():
        for i in p.get("imageinfo", []):
            m = i.get("extmetadata", {}); g = lambda k: re.sub("<[^>]+>", "", m.get(k, {}).get("value", "")).strip()
            seen[p["title"]] = dict(id="wm%d" % p["pageid"], title=p["title"], url=i.get("thumburl") or i["url"], license=g("LicenseShortName"), license_url=g("LicenseUrl"), creator=g("Artist"), foreign_landing_url=i.get("descriptionurl"), source="wikimedia", q=q)
ii = dict(prop="imageinfo", iiprop="url|size|mime|extmetadata", iiurlwidth=1280)
for c in ["Menus of South Korea", "Menus in South Korea", "Korean-language menus", "Restaurant menus in South Korea", "Coffeehouses in South Korea", "Coffeehouses in Seoul", "Cafés in South Korea", "Bakeries in South Korea", "Menu boards", "Paris Baguette", "Ediya Coffee", "Mega Coffee", "Paik's Coffee", "A Twosome Place", "Tous Les Jours"]:
    try: add(api(action="query", generator="categorymembers", gcmtitle="Category:" + c, gcmtype="file", gcmlimit=60, **ii), c)
    except Exception as e: print(c, e)
for q in ["메뉴판", "카페 메뉴", "메뉴 커피", "Seoul cafe menu", "Korea coffee menu", "Korean bakery price", "Korea cafe counter", "Busan cafe", "Jeju cafe menu", "아메리카노", "빵 가격"]:
    try: add(api(action="query", generator="search", gsrsearch=q, gsrnamespace=6, gsrlimit=30, **ii), "s:" + q)
    except Exception as e: print(q, e)
L = [x for x in seen.values() if re.search("CC|Public|PD", x["license"])]; ok = 0
for x in L[:120]:
    p = OUT / (x["id"] + ".jpg")
    try:
        if not p.exists(): p.write_bytes(urllib.request.urlopen(urllib.request.Request(x["url"], headers=UA), timeout=40).read()); time.sleep(.15)
        ok += 1
    except Exception as e: print("dl", x["title"][:50], e)
json.dump(L[:120], open(OUT / "candidates.json", "w", encoding="utf8"), ensure_ascii=False, indent=1); print(len(L), ok)
