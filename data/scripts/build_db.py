"""SQLite 메뉴·영양 DB를 만들고 앱이 읽는 정적 스냅샷(public/data/catalog.json)으로 내보낸다.
원칙: 없는 값은 NULL, 제품끼리 영양값을 합쳐 제품 정보로 쓰지 않음, 100g/100ml 기준을 1회분으로 환산하지 않음."""
import hashlib, json, pathlib, re, sqlite3, statistics as st
ROOT = pathlib.Path(__file__).resolve().parents[2]; RAW = ROOT / "data/raw/nutrition"
SCHEMA = """
CREATE TABLE source(id INTEGER PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, provider TEXT NOT NULL, license TEXT NOT NULL, retrieved_at TEXT NOT NULL, data_date TEXT, sha256 TEXT NOT NULL);
CREATE TABLE brand(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE product(id INTEGER PRIMARY KEY, source_id INTEGER NOT NULL REFERENCES source(id), source_code TEXT NOT NULL, brand_id INTEGER NOT NULL REFERENCES brand(id),
  name TEXT NOT NULL, name_key TEXT NOT NULL, option_text TEXT, category TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN('dessert','drink')), taste_type TEXT REFERENCES taste_type(id),
  decaf_labeled INTEGER NOT NULL, basis TEXT, kcal REAL, sugar_g REAL, protein_g REAL, fat_g REAL, sodium_mg REAL, total_size TEXT, record_date TEXT, verification TEXT NOT NULL DEFAULT 'official_public_data', UNIQUE(source_id, source_code));
CREATE INDEX product_key ON product(brand_id, name_key);
CREATE TABLE taste_type(id TEXT PRIMARY KEY, kind TEXT NOT NULL, ko TEXT NOT NULL, keyword TEXT NOT NULL, sweet REAL, bitter REAL, sour REAL, rich REAL, crisp REAL, aroma TEXT NOT NULL, texture TEXT, caffeine_source INTEGER, sweet_origin TEXT NOT NULL, rich_origin TEXT NOT NULL, sample_n INTEGER NOT NULL);
"""
CAFE_EXCLUDE = re.compile("피자|버거|치킨|맘스터치|롯데리아|KFC|써브웨이|서브웨이|해당없음|맥도날드|임실N|파파존스|도미노|죽|분식|김밥|반올림|59쌀")
CAT_OK = {"빵 및 과자류", "유제품류 및 빙과류", "음료 및 차류"}; CAT_NO = {"피자", "버거", "햄버거", "샌드위치", "핫도그", "피자빵", "소세지빵", "크로켓(고로케)", "또띠아"}
OPT = re.compile(r"\s*(핫\(HOT\)|아이스\(ICED\)|\((?:EX|R|L|M|S|ML|Tall|Grande|Venti|Regular|Large|Short|1인|\d+\s*(?:oz|ml|g|호))\)|빅사이즈)", re.I)
key = lambda s: re.sub(r"[^0-9a-z가-힣]", "", s.lower().replace("케익", "케이크").replace("쥬스", "주스").replace("마끼아", "마키아"))
def num(x):
    try: return float(str(x).replace(",", ""))
    except ValueError: return None

def main():
    meta = json.loads((RAW / "food_nutrition.meta.json").read_text("utf8")); rec = json.loads((RAW / "food_nutrition.json").read_text("utf8"))["records"]
    assert hashlib.sha256((RAW / "food_nutrition.json").read_bytes()).hexdigest() == meta["sha256"], "원본 체크섬 불일치"
    cur = json.loads((ROOT / "data/curated/taste_types.json").read_text("utf8")); db = ROOT / "data/dessertpick.db"; db.unlink(missing_ok=True)
    c = sqlite3.connect(db); c.executescript(SCHEMA)
    c.execute("INSERT INTO source VALUES(1,?,?,?,?,?,?,?)", ("전국통합식품영양성분정보(음식) 표준데이터", "https://www.data.go.kr/data/15100070/standard.do", "식품의약품안전처 (공공데이터포털)", "이용허락범위 제한 없음", meta["retrieved_at"], max(r["CRTR_YMD"] for r in rec), meta["sha256"]))
    T = {k: [(t, re.compile(t["kw"], re.I)) for t in cur[k]] for k in ("dessert", "drink")}
    typ = lambda n, k: next((t["id"] for t, r in T[k] if r.search(n)), None)
    B = {}; P = []; seen = set()
    for r in rec:
        if "프랜차이즈" not in r["FOOD_ORIGIN_NM"] or CAFE_EXCLUDE.search(r["REST_NM"]) or r["FOOD_LV3_NM"] not in CAT_OK or r["FOOD_LV4_NM"] in CAT_NO: continue
        full = r["FOOD_NM"].split("_", 1)[-1]; opts = " ".join(x.strip() for x in OPT.findall(full)); name = re.sub(r"\s+", " ", OPT.sub("", full)).strip()
        k = "drink" if r["FOOD_LV3_NM"] == "음료 및 차류" else "dessert"
        if not name or r["FOOD_CD"] in seen: continue
        seen.add(r["FOOD_CD"]); b = B.setdefault(r["REST_NM"].replace(" ", ""), len(B) + 1)
        P.append((1, r["FOOD_CD"], b, name, key(name), opts or None, r["FOOD_LV4_NM"], k, typ(name, k) or typ(r["FOOD_LV4_NM"], k), int(bool(re.search("디카페인|decaf", full, re.I))), r["NUT_CON_SRTR_QUA"] or None, *[num(r[f]) for f in ("ENERC", "SUGAR", "PROT", "FATCE", "NAT")], r["FOOD_SIZE"] or None, r["CRT_YMD"] or None))
    # 디저트 종류별 당류·지방 중앙값 → 0~5 맛 축 (종류의 성향 추정에만 쓰고 제품 영양값으로 노출하지 않는다)
    raw = [(r["FOOD_NM"], num(r["SUGAR"]), num(r["FATCE"])) for r in rec if "프랜차이즈" in r["FOOD_ORIGIN_NM"] and r["FOOD_LV3_NM"] in CAT_OK and r["NUT_CON_SRTR_QUA"] == "100g"]
    types = {"dessert": [], "drink": cur["drink"]}
    for t in cur["dessert"]:
        m = [(s, f) for n, s, f in raw if re.search(t["db"], n) and s is not None and f is not None]; v = list(t["v"]); o = ["curated", "curated"]
        if len(m) >= 8:
            s, f = st.median(x[0] for x in m), st.median(x[1] for x in m); v[0] = round(min(5, max(.5, s / 8)), 2); v[3] = round(min(5, max(.5, f / 5.5)), 2); o = ["db_median", "db_median"]
        types["dessert"].append({**t, "v": v, "n": len(m), "o": o})
    for k in types:
        for t in types[k]: c.execute("INSERT INTO taste_type VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (t["id"], k, t["ko"], t["kw"], *t["v"], ",".join(t["aroma"]), t.get("texture"), None if "caffeine" not in t else int(t["caffeine"]), *t.get("o", ["curated", "curated"]), t.get("n", 0)))
    c.executemany("INSERT INTO brand VALUES(?,?)", [(i, n) for n, i in B.items()])
    c.executemany("INSERT INTO product(source_id,source_code,brand_id,name,name_key,option_text,category,kind,taste_type,decaf_labeled,basis,kcal,sugar_g,protein_g,fat_g,sodium_mg,total_size,record_date) VALUES(" + ",".join("?" * 18) + ")", P); c.commit()
    q = c.execute("SELECT brand_id,name,option_text,kind,decaf_labeled,basis,kcal,sugar_g,protein_g,fat_g,sodium_mg,total_size,record_date,source_code FROM product ORDER BY brand_id,name").fetchall()
    s = c.execute("SELECT name,url,provider,license,retrieved_at,data_date FROM source").fetchone()
    snap = dict(version=1, source=dict(zip(("name", "url", "provider", "license", "retrievedAt", "dataDate"), s)), brands=[n for n, _ in sorted(B.items(), key=lambda x: x[1])], productColumns=["brand", "name", "option", "kind", "decaf", "basis", "kcal", "sugar", "protein", "fat", "sodium", "size", "date", "code"], products=q)
    (ROOT / "public/data/catalog.json").write_text(json.dumps(snap, ensure_ascii=False, separators=(",", ":")), "utf8")
    tt = dict(axes=cur["axes"], dessert=[{k: t[k] for k in ("id", "ko", "kw", "v", "aroma", "texture", "n", "o")} for t in types["dessert"]], drink=[{k: t[k] for k in ("id", "ko", "kw", "v", "aroma", "caffeine")} for t in types["drink"]], modifier=cur["modifier"], aromaPairs=cur["aroma_pairs"])
    (ROOT / "lib/recommend/taste-data.json").write_text(json.dumps(tt, ensure_ascii=False, indent=1), "utf8")
    print("products", len(P), "brands", len(B), "decaf", sum(p[9] for p in P), "untyped", sum(p[8] is None for p in P)); print("size KB", (ROOT / "public/data/catalog.json").stat().st_size // 1024, "db KB", db.stat().st_size // 1024)
    for t in types["dessert"]: print(t["id"], t["v"], t["n"], end=" | ")
    print(); print([p[3] for p in P if p[8] is None][:60]); print(list(B)[:200])
main()
