"""백본의 앞부분은 고정하고 마지막 단계만 미세조정한다. 고정 구간의 출력을 메모리맵으로 캐시해 CPU에서도 여러 에폭을 돌린다.
  python finetune.py cache <timm 이름>            중앙 / 좌우반전+무작위 자르기 두 가지 보기를 저장
  python finetune.py train <timm 이름> [--epochs 12 --minutes 30 --teacher <특징 이름>]
val macro-F1이 가장 높은 EMA 가중치를 ml/runs/food_<이름>/best.pt 로 저장한다. test는 읽지 않는다."""
import argparse, json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(4)
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F, timm, dataset
from probe import report
from export import Net
def split_model(name, head):
    """(고정 앞부분, 학습할 뒷부분, 전체 Net)"""
    n = Net(name, head); b = n.b
    if hasattr(b, "conv_stem"):   # EfficientNet / MobileNet 계열
        k = len(b.blocks) - 2 if len(b.blocks) > 5 else len(b.blocks) - 1; act = getattr(b, "act1", nn.Identity())
        front = nn.Sequential(b.conv_stem, b.bn1, act, *b.blocks[:k])
        class Back(nn.Module):
            def __init__(s): super().__init__(); s.blocks = b.blocks[k:]; s.l = n.l; s.n = [b]
            def forward(s, x):
                for q in s.blocks: x = q(x)
                m = s.n[0]
                if hasattr(m, "bn2") and hasattr(m, "conv_head") and not hasattr(m, "norm_head") and type(m).__name__ == "EfficientNet": x = m.global_pool(m.bn2(m.conv_head(x)))
                else: x = m.forward_head(x, pre_logits=True) if type(m).__name__ != "EfficientNet" else x
                return s.l(x)
        extra = [m for a in ("conv_head", "bn2", "norm_head", "act2") if isinstance(m := getattr(b, a, None), nn.Module)]
    else:   # ConvNeXt
        front = nn.Sequential(b.stem, *b.stages[:-1])
        class Back(nn.Module):
            def __init__(s): super().__init__(); s.blocks = b.stages[-1]; s.l = n.l; s.n = [b]
            def forward(s, x): return s.l(s.n[0].forward_head(s.n[0].norm_pre(s.blocks(x)), pre_logits=True))
        extra = [b.head]
    return front, Back(), n, extra
def views(X, i, seed, size):
    """학습용 두 번째 보기: 무작위 자르기, 좌우 반전, 밝기/색 변화"""
    r = np.random.default_rng(seed + i); s = int(r.uniform(.62, 1) * 256); a, b = r.integers(0, 257 - s, 2); x = torch.from_numpy(np.ascontiguousarray(X[a:a + s, b:b + s])).permute(2, 0, 1).float()[None] / 255
    x = F.interpolate(x, size=(size, size), mode="bilinear", antialias=True, align_corners=False)[0]; x = x.flip(2) if r.random() < .5 else x; x = x * torch.tensor(r.uniform(.8, 1.2, 3) * r.uniform(.75, 1.25), dtype=torch.float32)[:, None, None]; return x.clamp(0, 1)
if __name__ == "__main__":
    A = argparse.ArgumentParser(); A.add_argument("mode"); A.add_argument("name"); A.add_argument("--epochs", type=int, default=12); A.add_argument("--minutes", type=float, default=30); A.add_argument("--lr", type=float, default=4e-4); A.add_argument("--bs", type=int, default=48); A.add_argument("--teacher"); A.add_argument("--views", type=int, default=2); a = A.parse_args(); torch.manual_seed(0); np.random.seed(0)
    X, y, s, _ = dataset.load(); D = pathlib.Path("data/raw/openimages/feat"); key = a.name.replace("/", "_"); head = torch.load(D / f"{key}.head.pt"); front, back, net, extra = split_model(a.name, head); size = 224; c = timm.get_pretrained_cfg(a.name); mean, std = torch.tensor(c.mean).view(3, 1, 1), torch.tensor(c.std).view(3, 1, 1); net.eval(); tr = np.where(s == "train")[0]; va = np.where(s == "val")[0]; C = pathlib.Path("data/raw/openimages/mid"); C.mkdir(exist_ok=True)
    if a.mode == "cache":
        jobs = [("val", va, 0)] + [(f"train{v}", tr, v) for v in range(a.views)]; t0 = time.time()
        for nm, ix, v in jobs:
            p = C / f"{key}.{nm}.npy"
            if p.exists(): continue
            o = None
            with torch.inference_mode():
                for i in range(0, len(ix), 32):
                    b = torch.stack([views(X[k], int(k), v * 100003, size) if v else torch.from_numpy(np.ascontiguousarray(X[k, 16:240, 16:240])).permute(2, 0, 1).float() / 255 for k in ix[i:i + 32]]); f = front((b - mean) / std).numpy().astype(np.float16)
                    if o is None: o = np.lib.format.open_memmap(str(p) + ".tmp.npy", "w+", np.float16, (len(ix), *f.shape[1:])); print(nm, o.shape, flush=True)
                    o[i:i + 32] = f
                    if i % 1600 == 0: print(nm, i, f"{time.time()-t0:.0f}s", flush=True)
            o.flush(); del o; pathlib.Path(str(p) + ".tmp.npy").rename(p)
        sys.exit()
    out = pathlib.Path("ml/runs/food_" + key.split(".")[0]); out.mkdir(parents=True, exist_ok=True); T = torch.tensor(y); K = len(dataset.NAMES)
    V = np.load(C / f"{key}.val.npy", mmap_mode="r"); R = [np.load(p, mmap_mode="r") for p in sorted(C.glob(f"{key}.train*.npy"))]; n = torch.bincount(T[tr], minlength=K).float(); w = (n.mean() / n).sqrt(); soft = None
    if a.teacher: z = torch.load(D / f"{a.teacher}.head.pt"); soft = ((((torch.from_numpy(np.load(D / f"{a.teacher}.npy")) - z["mu"]) / z["sd"]) @ z["w"].T + z["b"]) / 2).softmax(1)
    def logits(Z):
        back.eval()
        with torch.inference_mode(): return torch.cat([back(torch.from_numpy(Z[i:i + 64].astype(np.float32))) for i in range(0, len(Z), 64)])
    P = [p for m in [back.blocks, back.l, *extra] for p in m.parameters()]; opt = torch.optim.AdamW([dict(params=[p for p in P if p.ndim > 1], weight_decay=.05), dict(params=[p for p in P if p.ndim <= 1], weight_decay=0)], a.lr); b0 = report(logits(V), T[va]); print("start", b0, flush=True); H = [dict(epoch=0, **b0)]; best = b0["macro_f1"]; total = a.epochs * (len(tr) // a.bs + 1); st = 0; t0 = time.time(); ema = {k: v.clone() for k, v in net.state_dict().items()}; torch.save(dict(net=ema, val_logits=logits(V), size=size), out / "best.pt")
    for ep in range(1, a.epochs + 1):
        back.train(); [m.eval() for m in back.modules() if isinstance(m, nn.BatchNorm2d)]; ls = 0; pm = np.random.permutation(len(tr))   # BN 통계는 고정
        for i in range(0, len(pm), a.bs):
            j = np.sort(pm[i:i + a.bs]); f = torch.from_numpy(R[(ep + i // a.bs) % len(R)][j].astype(np.float32)); t = T[tr[j]]; l = np.random.beta(.2, .2); q = torch.randperm(len(j)); lo = back(f * l + f[q] * (1 - l))
            for g in opt.param_groups: g["lr"] = a.lr * min(1, (st + 1) / 80) * .5 * (1 + np.cos(np.pi * min(1, st / total)))
            ce = lambda t: F.cross_entropy(lo, t, weight=w, label_smoothing=.1); loss = l * ce(t) + (1 - l) * ce(t[q])
            if soft is not None: tt = soft[tr[j]]; loss = .4 * loss + .6 * 4 * F.kl_div((lo / 2).log_softmax(1), l * tt + (1 - l) * tt[q], reduction="batchmean")
            opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(P, 2); opt.step(); st += 1; ls += loss.item(); d = min(.998, (st + 1) / (st + 10))
            with torch.no_grad():
                for k, v in net.state_dict().items():
                    if v.is_floating_point(): ema[k].mul_(d).add_(v, alpha=1 - d)
        cur = {k: v.clone() for k, v in net.state_dict().items()}; net.load_state_dict(ema); lo = logits(V); r = report(lo, T[va]); H.append(dict(epoch=ep, loss=round(ls / (len(pm) / a.bs), 3), sec=round(time.time() - t0), **r)); print(H[-1], flush=True)
        if r["macro_f1"] > best: best = r["macro_f1"]; torch.save(dict(net={k: v.clone() for k, v in ema.items()}, val_logits=lo, size=size), out / "best.pt")
        net.load_state_dict(cur); json.dump(dict(args=vars(a), history=H), open(out / "log.json", "w"), indent=1)
        if (time.time() - t0) / 60 > a.minutes: print("time budget"); break
