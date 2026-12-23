"""PP-OCRv5 한국어 인식기의 SVTR 인코더+CTC 헤드를 카페 메뉴 글줄로 미세조정한다. 백본은 고정.
  python train_head.py [--epochs 6] [--lr 5e-4]   체크포인트에서 이어서 학습한다."""
import argparse, glob, json, os, pathlib, random, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(4)
import numpy as np, torch, torch.nn.functional as F
from cache_features import chars
from transformers.models.pp_ocrv5_mobile_rec.modeling_pp_ocrv5_mobile_rec import PPOCRV5MobileRecForTextRecognition as M
A = argparse.ArgumentParser(); A.add_argument("--epochs", type=int, default=6); A.add_argument("--lr", type=float, default=5e-4); A.add_argument("--bs", type=int, default=64); A.add_argument("--seed", type=int, default=0); A.add_argument("--out", default="ml/runs/rec_head"); A.add_argument("--minutes", type=float, default=25); a = A.parse_args([] if __name__ != "__main__" else None)
torch.manual_seed(a.seed); random.seed(a.seed); np.random.seed(a.seed); out = pathlib.Path(a.out)
CH = chars(); IX = {c: i for i, c in enumerate(CH)}; D = "data/raw/ocr_feat/"
def load(split):
    """폭별 특징을 하나의 .npy로 합쳐 메모리맵으로 연다 (다른 작업과 메모리를 다투지 않도록)."""
    fs = sorted(glob.glob(f"{D}{split}_*.npz")); mm = pathlib.Path(D) / "mm"; mm.mkdir(exist_ok=True); T = {}
    for f in fs:
        for b, t in json.load(open(f.replace(".npz", ".json"), encoding="utf8")).items(): T.setdefault(int(b), []).extend(t)
    B = {}
    for b, t in T.items():
        p = mm / f"{split}_{len(fs)}_{b}.npy"
        if not p.exists():
            o = None; i = 0
            for f in fs:
                z = np.load(f)
                if f"f{b}" not in z: continue
                x = z[f"f{b}"]
                if o is None: o = np.lib.format.open_memmap(str(p) + ".tmp", "w+", np.float16, (len(t), *x.shape[1:]))
                o[i:i + len(x)] = x; i += len(x)
            assert i == len(t); o.flush(); del o; os.replace(str(p) + ".tmp", p)
        B[b] = (np.load(p, mmap_mode="r"), t)
    return B
dec = lambda k: "".join(CH[c] for i, c in enumerate(k) if c and (i == 0 or c != k[i - 1])).strip()
def ed(x, y):
    p = list(range(len(y) + 1))
    for i, c in enumerate(x, 1):
        q = [i]
        for j, d in enumerate(y, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (c != d)))
        p = q
    return p[-1]
def evaluate(h, S):
    h.eval(); ok = n = e = L = 0; P = {"price": [0, 0], "ko": [0, 0], "en": [0, 0]}
    with torch.inference_mode():
        for b, (x, t) in S.items():
            for i in range(0, len(t), 128):
                k = h(torch.from_numpy(x[i:i + 128].astype(np.float32)).unsqueeze(2)).last_hidden_state.argmax(-1).tolist()
                for q, g in zip(k, t[i:i + 128]):
                    d, g = dec(q).replace(" ", ""), g.replace(" ", ""); r = d == g; ok += r; n += 1; e += ed(d, g); L += len(g)
                    c = "ko" if any("가" <= z <= "힣" and z != "원" for z in g) else "price" if any(z.isdigit() for z in g) else "en"; P[c][0] += r; P[c][1] += 1
    return dict(exact=ok / n, cer=e / L, n=n, **{f"exact_{k}": v[0] / max(v[1], 1) for k, v in P.items()})
if __name__ == "__main__":
    out.mkdir(parents=True, exist_ok=True); m = M.from_pretrained("data/raw/ocr_models/korean_PP-OCRv5_mobile_rec_safetensors"); h = m.head; tr, va = load("train"), load("val"); N = sum(len(t) for _, t in tr.values())
    base = evaluate(h, va); print("train lines", N, "baseline", json.dumps(base), flush=True)
    enc = {b: [torch.tensor([IX[c] for c in t]) for t in ts] for b, (_, ts) in tr.items()}
    opt = torch.optim.AdamW(h.parameters(), a.lr, weight_decay=.02); total = a.epochs * (N // a.bs + len(tr)); step = 0; best = base["cer"]; ck = out / "last.pt"; start = 0; hist = [base]; t0 = time.time()
    # EMA 가중치로 평가해 작은 데이터에서의 흔들림을 줄인다
    ema = {k: v.detach().clone() for k, v in h.state_dict().items()}
    if ck.exists(): c = torch.load(ck, weights_only=False); h.load_state_dict(c["h"]); opt.load_state_dict(c["o"]); ema = c["ema"]; start, step, best, hist = c["ep"], c["step"], c["best"], c["hist"]; print("resume", start)
    for ep in range(start, a.epochs):
        h.train(); J = []
        for b, (x, t) in tr.items():
            p = np.random.permutation(len(t)); J += [(b, np.sort(p[i:i + a.bs])) for i in range(0, len(p), a.bs)]
        random.shuffle(J); ls = 0
        for b, ii in J:
            for g in opt.param_groups: g["lr"] = a.lr * min(1, (step + 1) / 60) * .5 * (1 + np.cos(np.pi * min(1, step / total)))
            f = torch.from_numpy(tr[b][0][ii].astype(np.float32)).unsqueeze(2); f = f * (1 + .05 * torch.randn_like(f))   # 특징 공간 잡음
            lp = h(f).last_hidden_state.clamp_min(1e-8).log().transpose(0, 1); y = [enc[b][i] for i in ii]
            loss = F.ctc_loss(lp, torch.cat(y), torch.full((len(ii),), lp.shape[0]), torch.tensor([len(q) for q in y]), zero_infinity=True)
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(h.parameters(), 5); opt.step(); step += 1; ls += loss.item()
            d = min(.995, (step + 1) / (step + 10))
            with torch.no_grad():
                for k, v in h.state_dict().items(): ema[k].mul_(d).add_(v, alpha=1 - d) if v.is_floating_point() else ema[k].copy_(v)
        cur = {k: v.clone() for k, v in h.state_dict().items()}; h.load_state_dict(ema); r = evaluate(h, va); r.update(epoch=ep + 1, loss=ls / len(J), sec=round(time.time() - t0)); hist.append(r); print(json.dumps(r), flush=True)
        if r["cer"] < best: best = r["cer"]; torch.save(h.state_dict(), out / "best.pt")
        h.load_state_dict(cur); torch.save(dict(h=cur, o=opt.state_dict(), ema=ema, ep=ep + 1, step=step, best=best, hist=hist), ck); json.dump(dict(args=vars(a), train_lines=N, history=hist), open(out / "log.json", "w"), indent=1)
        if (time.time() - t0) / 60 > a.minutes: print("time budget"); break
