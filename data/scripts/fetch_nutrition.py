"""공공데이터포털 '전국통합식품영양성분정보(음식) 표준데이터'(15100070)를 받는다.

페이지의 파일 다운로드 버튼이 사용하는 공개 JSON 경로를 그대로 쓰며 로그인·API 키가 필요 없다.
원본 응답은 data/raw/nutrition/ 에 캐시하고, 체크섬과 조회 시점을 함께 기록한다.
"""
import argparse, datetime, hashlib, json, math, pathlib, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
PK = "15100070"; H = "https://www.data.go.kr"; UA = {"User-Agent": "Mozilla/5.0 (compatible; dataset-fetch/1.0)"}

def get(url, tries=4):
    for k in range(tries):
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
        except Exception as e:
            err = e; time.sleep(2 ** k)
    raise RuntimeError(f"요청 실패: {url[:100]} ({err})")

def main():
    a = argparse.ArgumentParser(); a.add_argument("--out", default="data/raw/nutrition"); a.add_argument("--force", action="store_true"); a = a.parse_args()
    out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True); dst = out / "food_nutrition.json"
    if dst.exists() and not a.force: print("캐시 사용:", dst); return
    h = get(f"{H}/download/columList.json?pk={PK}&ext=JSON"); per = 5000; n = math.ceil(h["totalCount"] / per)
    base = [("svcTableNm", h["tableVO"]["svcTableNm"]), ("totalCount", h["totalCount"]), ("perPage", per)]
    cols = h["tableVO"]["colNmList"]; cols = cols if isinstance(cols, list) else [cols]
    def page(p): return get(f"{H}/download/standard.json?publicDataPk={PK}&" + urllib.parse.urlencode(base + [("page", p)] + [("colNmList", c) for c in cols]))
    with ThreadPoolExecutor(3) as ex: rows = [r for rs in ex.map(page, range(1, n + 1)) for r in rs]
    names = {c["columCode"]: c["columNm"] for c in h["columList"]}
    dst.write_text(json.dumps({"columns": names, "records": rows}, ensure_ascii=False), encoding="utf8")
    meta = {"dataset": PK, "file_name": h.get("fileName"), "total": h["totalCount"], "received": len(rows), "retrieved_at": datetime.datetime.now().isoformat(timespec="seconds"), "sha256": hashlib.sha256(dst.read_bytes()).hexdigest()}
    (out / "food_nutrition.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf8"); print(meta)
if __name__ == "__main__": main()
