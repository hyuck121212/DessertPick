"""미세조정한 헤드 가중치를 공식 ONNX 그래프의 같은 자리에 넣는다. 구조와 크기는 원본과 같다.
  python export_rec.py ml/runs/rec_head/best.pt ml/runs/rec_onnx/rec.onnx
torch 원본 가중치와 ONNX 초기값을 값으로 짝지어 1:1 대응을 확인한 다음 바꾸고, torch 헤드와 출력을 비교한다."""
import glob, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(3)
import numpy as np, onnx, onnxruntime as ort, torch
from onnx import numpy_helper as N
from safetensors.torch import load_file
from transformers.models.pp_ocrv5_mobile_rec.modeling_pp_ocrv5_mobile_rec import PPOCRV5MobileRecForTextRecognition as M
S = "data/raw/ocr_models/korean_PP-OCRv5_mobile_rec_safetensors"; R = pathlib.Path("data/raw/ocr_models/korean_PP-OCRv5_mobile_rec_onnx")
base = {k[5:]: v.numpy() for k, v in load_file(glob.glob(S + "/*.safetensors")[0]).items() if k.startswith("head.")}; new = torch.load(sys.argv[1])
m = onnx.load(R / "inference.onnx"); C = {n.output[0]: a for n in m.graph.node if n.op_type == "Constant" for a in n.attribute if a.name == "value"}; used = set()
for k, v in base.items():
    hit = []
    for name, a in C.items():
        x = N.to_array(a.t)
        if x.size != v.size or name in used: continue
        if x.shape == v.shape and np.allclose(x, v, atol=1e-6): hit.append((name, False))
        elif v.ndim == 2 and x.shape == v.T.shape and np.allclose(x, v.T, atol=1e-6): hit.append((name, True))
    assert len(hit) == 1, (k, hit); name, tr = hit[0]; used.add(name); w = new[k].numpy().astype(np.float32); C[name].t.CopyFrom(N.from_array(np.ascontiguousarray(w.T if tr else w), C[name].t.name))
out = pathlib.Path(sys.argv[2]); out.parent.mkdir(parents=True, exist_ok=True); onnx.save(m, out)
so = ort.SessionOptions(); so.log_severity_level = 3; so.intra_op_num_threads = 3; F = ort.InferenceSession(str(R / "with_feat.onnx"), so); Q = ort.InferenceSession(str(out), so)
h = M.from_pretrained(S).head; h.load_state_dict(new); h.eval(); d = {}
for n, wd in ((1, 160), (3, 480), (1, 800)):
    x = np.clip(np.random.default_rng(wd).normal(0, .5, (n, 3, 48, wd)), -1, 1).astype(np.float32); f = F.run(None, {F.get_inputs()[0].name: x})[1]
    with torch.no_grad(): t = h(torch.from_numpy(f)).last_hidden_state.numpy()
    d[f"{n}x{wd}"] = float(np.abs(Q.run(None, {Q.get_inputs()[0].name: x})[0] - t).max())
print(json.dumps(dict(replaced=len(used), max_abs_diff=d, bytes=out.stat().st_size)))
