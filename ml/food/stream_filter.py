"""거대한 Open Images CSV를 저장하지 않고 HTTP Range로 나눠 병렬 스트리밍하며 필요한 행만 남긴다.
  python stream_filter.py labels <out.csv>
  python stream_filter.py meta <ids.txt> <out.csv>
"""
import sys, urllib.request, time
from concurrent.futures import ProcessPoolExecutor, as_completed
sys.path.insert(0, __file__.rsplit("stream_filter.py", 1)[0] or ".")
from classes import MID2CLASS
B = "https://storage.googleapis.com/openimages/"
LAB = [B + f"v7/oidv7-{s}-annotations-human-imagelabels.csv" for s in ("train", "val", "test")]
META = [B + "2018_04/image_ids_and_rotation.csv"]
CH = 48 << 20

def size(u):
    return int(urllib.request.urlopen(urllib.request.Request(u, method="HEAD")).headers["Content-Length"])

def fetch(u, a, b):
    for k in range(6):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers={"Range": f"bytes={a}-{b}"}), timeout=90).read()
        except Exception:
            time.sleep(2 ** k)
    raise RuntimeError((u, a))

_ids = None
def work(u, a, b, total, mode, idfile):
    """[a,b) 안에서 시작하는 줄을 담당한다. 경계 줄을 위해 앞 1바이트, 뒤 8KB를 더 읽는다."""
    global _ids
    s = max(a - 1, 0); raw = fetch(u, s, min(b + 8192, total) - 1)
    beg = 0 if a == 0 else raw.index(b"\n") + 1
    lim = b - s
    end = len(raw) if b >= total else raw.index(b"\n", lim - 1) + 1
    out = []
    if mode == "labels":
        want = {m.encode(): c for m, c in MID2CLASS.items()}
        for ln in raw[beg:end].split(b"\n"):
            p = ln.rstrip(b"\r").split(b",")
            if len(p) == 4 and p[2] in want and p[3] in (b"1", b"1.0"):
                out.append(p[0].decode() + "," + want[p[2]] + "," + p[2].decode() + "," + u.split("oidv7-")[1].split("-")[0])
    else:
        if _ids is None:
            _ids = {x.strip().encode() for x in open(idfile)}
        for ln in raw[beg:end].split(b"\n"):
            if ln[:16] in _ids:
                out.append(ln.rstrip(b"\r").decode("utf8", "replace"))
    return out

if __name__ == "__main__":
    mode = sys.argv[1]; idf = sys.argv[2] if mode == "meta" else None; dst = sys.argv[-1]
    jobs = []
    for u in LAB if mode == "labels" else META:
        n = size(u); jobs += [(u, a, min(a + CH, n), n, mode, idf) for a in range(0, n, CH)]
    t = time.time(); rows = []
    with ProcessPoolExecutor(6) as ex:
        fs = [ex.submit(work, *j) for j in jobs]
        for i, f in enumerate(as_completed(fs), 1):
            rows += f.result()
            if i % 10 == 0: print(i, len(jobs), len(rows), f"{time.time()-t:.0f}s", flush=True)
    rows = sorted(set(rows))
    hdr = "ImageID,cls,mid,subset" if mode == "labels" else "ImageID,Subset,OriginalURL,OriginalLandingURL,License,AuthorProfileURL,Author,Title,OriginalSize,OriginalMD5,Thumbnail300KURL,Rotation"
    open(dst, "w", encoding="utf8", newline="\n").write(hdr + "\n" + "\n".join(rows) + "\n")
    if mode == "labels":   # 다음 단계(meta)에서 찾을 사진 목록
        import pathlib; pathlib.Path(dst).with_name("ids_all.txt").write_text("\n".join(sorted({r.split(",", 1)[0] for r in rows})), encoding="utf8")
    print("done", len(rows), f"{time.time()-t:.0f}s")
