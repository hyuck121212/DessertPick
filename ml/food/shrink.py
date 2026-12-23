"""가중치만 float16으로 저장해 ONNX 크기를 절반으로 줄인다. 실행 때 Cast로 float32로 되돌리므로 연산은 그대로 float32다.
  python shrink.py in.onnx out.onnx"""
import sys
import numpy as np, onnx, onnxruntime as ort
from onnx import helper, numpy_helper
def main(src, dst):
    m = onnx.load(src); g = m.graph; casts = []
    for i, t in enumerate(list(g.initializer)):
        a = numpy_helper.to_array(t)
        if a.dtype != np.float32 or a.size < 1024: continue
        n = t.name; g.initializer[i].CopyFrom(numpy_helper.from_array(a.astype(np.float16), n + "_f16")); casts.append(helper.make_node("Cast", [n + "_f16"], [n], to=onnx.TensorProto.FLOAT))
    nodes = casts + list(g.node); del g.node[:]; g.node.extend(nodes); onnx.checker.check_model(m); onnx.save(m, dst)
    a, b = (ort.InferenceSession(p, providers=["CPUExecutionProvider"]) for p in (src, dst)); s = a.get_inputs()[0]; r = np.random.default_rng(0); d = 0
    for _ in range(4): x = r.normal(0, 1, s.shape).astype(np.float32); d = max(d, float(np.abs(a.run(None, {s.name: x})[0] - b.run(None, {s.name: x})[0]).max()))
    print("max logit diff", d)
main(*sys.argv[1:3])
