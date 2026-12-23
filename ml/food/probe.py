"""고정 특징 위에 선형 분류기를 학습해 백본을 비교한다. 규제 세기는 val로 고르고, 여기서는 test를 보지 않는다.
  python probe.py  → ml/results/food_probe.json"""
import json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(3)
import numpy as np, torch, torch.nn.functional as F
D = pathlib.Path("data/raw/openimages"); m = np.load(D / "meta.npz"); y, s = torch.tensor(m["y"]), m["split"]; K = int(y.max()) + 1
def f1(p, t):
    f = []
    for c in range(K):
        tp = ((p == c) & (t == c)).sum().item(); d = (p == c).sum().item() + (t == c).sum().item(); f.append(2 * tp / d if d else 0)
    return sum(f) / K
def report(lo, t): p = lo.argmax(1); return dict(top1=round((p == t).float().mean().item(), 4), top3=round((lo.topk(3, 1)[1] == t[:, None]).any(1).float().mean().item(), 4), macro_f1=round(f1(p, t), 4))
def fit(X, l2, w):
    torch.manual_seed(0); L = torch.nn.Linear(X.shape[1], K); torch.nn.init.zeros_(L.weight); o = torch.optim.LBFGS(L.parameters(), max_iter=120, history_size=10, line_search_fn="strong_wolfe")
    def step(): o.zero_grad(); q = F.cross_entropy(L(X), Y, weight=w) + l2 * L.weight.square().sum(); q.backward(); return q
    o.step(step); return L
if __name__ == "__main__":
    tr, va = torch.tensor(s == "train"), torch.tensor(s == "val"); Y = y[tr]; n = torch.bincount(Y, minlength=K).float(); w = (n.mean() / n).sqrt(); out = {}   # 적은 클래스에 약한 가중치
    for p in sorted((D / "feat").glob("*.npy")):
        if p.name.endswith(".text.npy"): continue
        X = torch.from_numpy(np.load(p)); r = {}; t0 = time.time()
        tx = p.with_name(p.stem + ".text.npy")
        if tx.exists(): r["zero_shot_val"] = report(X[va] @ torch.from_numpy(np.load(tx)).T, y[va])
        mu, sd = X[tr].mean(0), X[tr].std(0) + 1e-6; Z = (X - mu) / sd; best = None
        for l2 in (1e-4, 3e-4, 1e-3, 3e-3, 1e-2):
            with torch.no_grad(): pass
            L = fit(Z[tr], l2, w); q = report(L(Z[va]).detach(), y[va])
            if best is None or q["macro_f1"] > best["macro_f1"]: best = dict(q, l2=l2); torch.save(dict(w=L.weight.data, b=L.bias.data, mu=mu, sd=sd), D / "feat" / (p.stem + ".head.pt"))
        r["linear_probe_val"] = best; r["dim"] = X.shape[1]; r["sec"] = round(time.time() - t0); out[p.stem] = r; print(p.stem, json.dumps(r), flush=True)
    pathlib.Path("ml/results").mkdir(exist_ok=True); json.dump(out, open("ml/results/food_probe.json", "w"), indent=1)
