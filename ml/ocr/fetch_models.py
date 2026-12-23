"""PaddlePaddle 공식 OCR 가중치(Apache-2.0)를 실험에 쓴 판 그대로 받고 글자표를 만든다.  python fetch_models.py"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from huggingface_hub import snapshot_download
R = {"korean_PP-OCRv5_mobile_rec_onnx": "5c6f574b8e2230adf4287b33e736d71b9fabd28e",
     "korean_PP-OCRv5_mobile_rec_safetensors": "6ef525a357645ce46495c7ed1fef622c4e009e7a",
     "PP-OCRv5_mobile_det_onnx": "e6f4fa85f00e168c862bc462aebca69eef9b3d3d",
     "PP-OCRv6_small_det_onnx": "28fe5895c24fd108c19eb3e8479f4ab385fbfc62",
     "PP-OCRv6_small_rec_onnx": "b8f84f0b80c529de40b4fbb3544b84fa7233a513",
     "PP-OCRv6_tiny_det_onnx": "2ba1506c0380b8f0b03dd142459aac66d4421f6c"}
if __name__ == "__main__":
    for n, v in R.items(): print(snapshot_download("PaddlePaddle/" + n, revision=v, local_dir="data/raw/ocr_models/" + n, token=False), flush=True)
    import cache_features
    json.dump(cache_features.chars(), open("data/raw/ocr_models/chars.json", "w", encoding="utf8"), ensure_ascii=False)
