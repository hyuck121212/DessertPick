"""eval_app.ts 결과를 채점한다: macro-F1, top-1/3, 클래스별, 음식 아님 거르기, 보정(ECE), 기권 정책, PyTorch와의 일치.
  python score_app.py <pred.json> <out.json> [timm 이름 가중치.pt]"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(4)
import numpy as np, torch, dataset
from probe import report
d = json.load(open(sys.argv[1])); L = torch.tensor([r["logits"] for r in d["rows"]]); y = torch.tensor([r["y"] for r in d["rows"]]); K = len(dataset.NAMES); O = K - 1; T, th = d["config"]["temperature"], d["config"]["threshold"]
def ece(q):
    c, k = q.max(1); ok = (k == y).float(); e = 0
    for a in np.arange(0, 1, .1):
        m = (c > a) & (c <= a + .1)
        if m.any(): e += m.float().mean().item() * abs(ok[m].mean().item() - c[m].mean().item())
    return round(e, 4)
P = (L / T).softmax(1); c, k = P.max(1); say = (k != O) & (c >= th); food = y != O
out = dict(split=d["split"], n=len(y), model_sha256=d["sha256"], temperature=T, threshold=th, **report(L, y), ece_before=ece(L.softmax(1)), ece_after=ece(P),
  abstention=dict(answered_food=round((say & food).sum().item() / food.sum().item(), 3), accuracy_when_answered=round((k[say] == y[say]).float().mean().item(), 3), non_food_wrongly_answered=round((say & ~food).sum().item() / (~food).sum().item(), 3), top3_contains_answer_on_food=round((L.topk(3, 1)[1] == y[:, None]).any(1)[food].float().mean().item(), 3)),
  p50_ms=d["p50_ms"], p95_ms=d["p95_ms"], per_class={}, confusions=[])
for i, n in enumerate(dataset.NAMES):
    tp = ((k == i) & (y == i)).sum().item(); a, b = (k == i).sum().item(), (y == i).sum().item(); out["per_class"][n] = dict(n=b, precision=round(tp / max(a, 1), 3), recall=round(tp / max(b, 1), 3), f1=round(2 * tp / max(a + b, 1), 3))
C = torch.zeros(K, K, dtype=torch.long); C.index_put_((y, k), torch.ones_like(y), accumulate=True); C.fill_diagonal_(0)
for v in C.flatten().topk(8)[1].tolist(): out["confusions"].append(dict(answer=dataset.NAMES[v // K], predicted=dataset.NAMES[v % K], count=int(C.flatten()[v])))
if len(sys.argv) > 4:   # 학습 쪽 전처리(PIL)+PyTorch와 앱 쪽(TS)+ONNX의 답이 같은 비율
    from export import Net
    import timm
    n = Net(sys.argv[3], torch.load(sys.argv[4])).eval(); X, _, s, ids = dataset.load(); ix = {v: i for i, v in enumerate(ids)}; g = timm.get_pretrained_cfg(sys.argv[3]); mean, std = torch.tensor(g.mean).view(3, 1, 1), torch.tensor(g.std).view(3, 1, 1); z = d["config"]["size"]; o = (256 - z) // 2; Q = []
    with torch.inference_mode():
        for i in range(0, len(y), 32): Q.append(n((torch.stack([torch.from_numpy(np.ascontiguousarray(X[ix[r["id"]], o:o + z, o:o + z])).permute(2, 0, 1).float() / 255 for r in d["rows"][i:i + 32]]) - mean) / std))
    Q = torch.cat(Q); out["pytorch"] = dict(report(Q, y), same_top1_as_app=round((Q.argmax(1) == k).float().mean().item(), 4))
json.dump(out, open(sys.argv[2], "w", newline="\n"), indent=1); print({a: b for a, b in out.items() if a not in ("per_class", "confusions")}); print("낮은 클래스", sorted(((v["f1"], a) for a, v in out["per_class"].items()))[:6]); print(out["confusions"])
