"""원본 헤드와 미세조정 헤드의 가중치를 섞는 비율(alpha)을 정한다 (WiSE-FT). 합성 val과 실사진 dev 글줄을 함께 본다.
  python blend.py ml/runs/rec_head/best.pt [--save 0.6 out.pt]"""
import glob, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(3)
import cv2, numpy as np, torch
from PIL import Image, ImageOps
from cache_features import backbone_session, bucket, prep
from train_head import dec, ed, evaluate, load
from transformers.models.pp_ocrv5_mobile_rec.modeling_pp_ocrv5_mobile_rec import PPOCRV5MobileRecForTextRecognition as M
from safetensors.torch import load_file
def real():
    c = pathlib.Path("data/raw/ocr_feat/real_lines_dev.npz"); L = json.load(open("data/eval/real_lines_dev.json", encoding="utf8"))
    if not c.exists():
        S = backbone_session(3); im = {}; o = {}
        for i, l in enumerate(L):
            if l["photo"] not in im: im[l["photo"]] = np.array(ImageOps.exif_transpose(Image.open(f"data/raw/menu_real/candidates/{l['photo']}.jpg").convert("RGB")))[..., ::-1]
            q = np.float32(l["quad"]); w = int(max(np.linalg.norm(q[0] - q[1]), np.linalg.norm(q[3] - q[2]))); h = int(max(np.linalg.norm(q[0] - q[3]), np.linalg.norm(q[1] - q[2])))
            a = cv2.warpPerspective(im[l["photo"]], cv2.getPerspectiveTransform(q, np.float32([[0, 0], [w, 0], [w, h], [0, h]])), (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); W = max(bucket(a), int(np.ceil(w * 48 / h / 8) * 8)); o[str(i)] = S.run(None, {S.get_inputs()[0].name: prep(a, W)[None]})[1][0, :, 0]
        np.savez(c, **o)
    z = np.load(c); return [(z[str(i)], l["text"]) for i, l in enumerate(L)]
# 띄어쓰기, 원화 기호, 천 단위 구분점(8.000 = 8,000)은 앱에서도 같은 값으로 다루므로 오답으로 세지 않는다
N = lambda s: re.sub(r"(?<=\d)[.,](?=\d{3})", ",", s.lower().replace(" ", "").lstrip("₩w#").replace("₩", ""))
def eval_real(h, R):
    e = L = k = 0
    with torch.inference_mode():
        for f, g in R: d = N(dec(h(torch.from_numpy(f.astype(np.float32))[None, :, None]).last_hidden_state[0].argmax(-1).tolist())); g = N(g); e += ed(d, g); L += len(g); k += d == g
    return dict(real_exact=round(k / len(R), 4), real_cer=round(e / L, 4))
if __name__ == "__main__":
    S = "data/raw/ocr_models/korean_PP-OCRv5_mobile_rec_safetensors"; h = M.from_pretrained(S).head.eval(); base = {k: v.clone() for k, v in h.state_dict().items()}; ft = torch.load(sys.argv[1])
    mix = lambda a: {k: (base[k] * (1 - a) + ft[k] * a) if base[k].is_floating_point() else base[k] for k in base}
    if "--save" in sys.argv: i = sys.argv.index("--save"); torch.save(mix(float(sys.argv[i + 1])), sys.argv[i + 2]); sys.exit()
    R = real(); va = load("val"); out = []
    for a in (0, .2, .4, .6, .8, 1):
        h.load_state_dict(mix(a)); s = evaluate(h, va); r = dict(alpha=a, synth_exact=round(s["exact"], 4), synth_cer=round(s["cer"], 4), synth_ko=round(s["exact_ko"], 4), **eval_real(h, R)); out.append(r); print(json.dumps(r), flush=True)
    pathlib.Path("ml/results").mkdir(exist_ok=True); json.dump(dict(checkpoint=sys.argv[1], real_lines=len(R), rows=out), open("ml/results/ocr_blend.json", "w"), indent=1)
