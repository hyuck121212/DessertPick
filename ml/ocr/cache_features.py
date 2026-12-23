"""합성 글줄을 만들고 고정된 PP-OCRv5 백본의 출력을 캐시한다 (헤드만 학습하기 위한 준비).
  python cache_features.py <split> <count> <seed> <out_dir>"""
import json, pathlib, random, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import cv2, numpy as np, onnx, onnxruntime as ort, yaml, synth
R = pathlib.Path("data/raw/ocr_models/korean_PP-OCRv5_mobile_rec_onnx")

def chars():
    y = yaml.safe_load(open(R / "inference.yml", encoding="utf8")); return ["<blank>"] + [str(c) for c in y["PostProcess"]["character_dict"]] + [" "]

def backbone_session(threads=2):
    """원본 ONNX에서 백본 평균 풀링 출력(N,480,1,W/8)을 추가 출력으로 노출한다."""
    p = R / "with_feat.onnx"
    if not p.exists():
        m = onnx.load(R / "inference.onnx"); pools = [n for n in m.graph.node if n.op_type == "AveragePool"]
        assert pools, "AveragePool 노드를 찾지 못함"
        m.graph.output.append(onnx.helper.make_empty_tensor_value_info(pools[-1].output[0])); onnx.save(m, p)
    so = ort.SessionOptions(); so.intra_op_num_threads = threads; so.log_severity_level = 3; return ort.InferenceSession(str(p), so)

def prep(img, width):
    h, w = img.shape[:2]; nw = min(width, max(8, round(w * 48 / h))); x = cv2.resize(img, (nw, 48)); t = np.zeros((3, 48, width), np.float32); t[:, :, :nw] = x.transpose(2, 0, 1) / 127.5 - 1; return t

def bucket(img): w = img.shape[1] * 48 / img.shape[0]; return next((b for b in (160, 240, 320, 480, 640) if w <= b), 800)

if __name__ == "__main__":
    split, N, seed, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), pathlib.Path(sys.argv[4]); out.mkdir(parents=True, exist_ok=True)
    r = random.Random(seed); S = backbone_session(); ch = chars(); idx = {c: i for i, c in enumerate(ch)}; t0 = time.time(); B = {}
    for _ in range(N):
        im, t = synth.render_line(r, split); lab = [idx[c] for c in t if c in idx]
        if len(lab) == len(t): B.setdefault(bucket(im), []).append((im, t, lab))
    res = {}; base = []
    for b, L in B.items():
        F = []
        for i in range(0, len(L), 16):
            x = np.stack([prep(im, b) for im, _, _ in L[i:i + 16]]); y, f = S.run(None, {S.get_inputs()[0].name: x}); F.append(f[:, :, 0].astype(np.float16)); base += [(k, t) for k, (_, t, _) in zip(y.argmax(-1).tolist(), L[i:i + 16])]
        res[f"f{b}"] = np.concatenate(F)
    np.savez(out / f"{split}_{seed}.npz", **res); json.dump({str(b): [t for _, t, _ in L] for b, L in B.items()}, open(out / f"{split}_{seed}.json", "w", encoding="utf8"), ensure_ascii=False)
    def dec(k): return "".join(ch[c] for i, c in enumerate(k) if c and (i == 0 or c != k[i - 1])).strip()
    print(split, seed, "baseline exact", np.mean([dec(k).replace(" ", "") == t.replace(" ", "") for k, t in base]), len(base), f"{time.time()-t0:.0f}s")
