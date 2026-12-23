"""백본+분류기를 하나의 ONNX로 내보내고 val에서 온도와 임계값을 정한다.
  python export.py <timm 이름> <head.pt | 전체 가중치 .pt> <out_dir>"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(3)
import numpy as np, torch, timm, dataset
def calibrate(lo, y, other):
    """온도는 val NLL 최소, 임계값은 답한 사진의 정확도가 85% 이상이 되는 가장 낮은 확신값."""
    Ts = np.arange(.4, 3.01, .05); nll = [torch.nn.functional.cross_entropy(lo / float(t), y).item() for t in Ts]; T = float(Ts[int(np.argmin(nll))]); p, k = (lo / T).softmax(1).max(1)
    food = k != other; best = .5
    for t in np.arange(.2, .9, .01):
        m = food & (p >= t)
        if m.sum() and (k[m] == y[m]).float().mean() >= .85: best = float(t); break
    m = food & (p >= best); return round(T, 2), round(best, 2), dict(coverage=round((m.sum() / (y != other).sum()).item(), 3), accuracy=round((k[m] == y[m]).float().mean().item(), 3))
class Net(torch.nn.Module):
    def __init__(s, name, w):
        super().__init__(); s.b = timm.create_model(name, pretrained="b" in w, num_classes=0); s.l = torch.nn.Linear(s.b.num_features if w.get("w") is None else w["w"].shape[1], len(dataset.NAMES))
        if "w" in w: s.l.weight.data = w["w"] / w["sd"]; s.l.bias.data = w["b"] - (w["w"] / w["sd"]) @ w["mu"]
        else: s.load_state_dict(w["net"])
    def forward(s, x): return s.l(s.b(x))
if __name__ == "__main__":
    name, w, out = sys.argv[1], torch.load(sys.argv[2]), pathlib.Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True); n = Net(name, w).eval(); c = timm.get_pretrained_cfg(name); size = w.get("size", 224)
    torch.onnx.export(n, torch.zeros(1, 3, size, size), out / "food.onnx", input_names=["x"], output_names=["logits"], opset_version=17, dynamo=False)
    X, y, s, _ = dataset.load(); y = torch.tensor(y); f = pathlib.Path("data/raw/openimages/feat") / (name.replace("/", "_") + ".npy"); va = s == "val"
    lo = (torch.from_numpy(np.load(f)[va]) - w["mu"]) / w["sd"] @ w["w"].T + w["b"] if "w" in w else w["val_logits"]
    T, th, q = calibrate(lo, y[torch.tensor(va)], len(dataset.NAMES) - 1); cfg = dict(size=size, mean=list(c.mean), std=list(c.std), temperature=T, threshold=th); json.dump(cfg, open(out / "config.json", "w")); print(cfg, q, (out / "food.onnx").stat().st_size)
