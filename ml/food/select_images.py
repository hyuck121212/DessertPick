"""라벨 정리 → 다중 라벨 해소 → 클래스별 상한 → 촬영자 단위 분할(train/val/test).
같은 촬영자의 사진은 한 분할에만 들어가므로 연속 촬영본이 평가셋으로 새지 않는다."""
import io, random, hashlib, urllib.request, sys
import pandas as pd
from classes import CLASSES, OTHER, MID2CLASS
R = "data/raw/openimages/"; CAP = int(sys.argv[1]) if len(sys.argv) > 1 else 460; random.seed(20261223)
lab = pd.read_csv(R + "labels.csv"); meta = pd.read_csv(R + "meta.csv", dtype=str).drop_duplicates("ImageID")
# 하위 개념이 함께 붙은 경우 더 구체적인 쪽을 쓴다. 그 밖의 다중 라벨은 정답이 모호하므로 제외한다.
NARROW = {"cheesecake": {"cake"}, "tiramisu": {"cake"}, "brownie": {"cake"}, "roll_cake": {"cake"}, "cupcake_muffin": {"cake"}, "matcha": {"tea"}, "iced_coffee": {"milk_coffee", "black_coffee"}, "tart_pie": set(), "macaron": {"cookie"}}
def resolve(s):
    if len(s) == 1: return next(iter(s))
    for k, broad in NARROW.items():
        if k in s and s - {k} <= broad: return k
    return None
cls = lab.groupby("ImageID").cls.agg(set).map(resolve).dropna().rename("cls").reset_index()
# 음식이 아닌 사진 / 다른 음식: 검증·테스트 라벨에서 고른다
B = "https://storage.googleapis.com/openimages/"
NEG = {"/m/0663v": "pizza", "/m/0grw1": "salad", "/m/07030": "sushi", "/m/0l515": "sandwich", "/m/0cdn1": "hamburger", "/m/0mlcf": "ramen?", "/m/04yx4": "man", "/m/01g317": "person", "/m/0k4j": "car", "/m/0bt9lr": "dog", "/m/01yrx": "cat", "/m/03jm5": "house", "/m/07j7r": "tree", "/m/0c_jw": "furniture", "/m/01mzpv": "chair", "/m/04bcr3": "table", "/m/0bt_c3": "book", "/m/0cyhj_": "orange", "/m/0f4s2w": "vegetable", "/m/02wbm": "food"}
v = pd.read_csv(B + "v7/oidv7-val-annotations-human-imagelabels.csv"); v["Subset"] = "validation"
v = v[(v.Confidence == 1)]
bad = set(v[v.LabelName.isin(set(MID2CLASS) | {"/m/0270h", "/m/01dy8n", "/m/02vqfm"})].ImageID) | set(lab.ImageID)
food = v[v.LabelName.isin(["/m/0663v", "/m/0grw1", "/m/07030", "/m/0l515", "/m/0cdn1", "/m/0f4s2w"]) & ~v.ImageID.isin(bad)].ImageID.unique().tolist()
non = v[~v.ImageID.isin(bad)].ImageID.drop_duplicates().tolist(); random.shuffle(food); random.shuffle(non)
neg = list(dict.fromkeys(food[:450] + non[:900]))
vm = pd.read_csv(B + "2018_04/validation/validation-images-with-rotation.csv", dtype=str)
cls = pd.concat([cls, pd.DataFrame({"ImageID": neg, "cls": OTHER})]); meta = pd.concat([meta, vm]).drop_duplicates("ImageID")
d = cls.merge(meta[["ImageID", "Subset", "License", "Author", "AuthorProfileURL", "OriginalLandingURL", "Title"]], on="ImageID")
d = d[d.License.str.contains("creativecommons.org/licenses/by/2.0", na=False)]
# 촬영자 해시로 분할: 약 70/13/17
def split(a):
    h = int(hashlib.sha1(("dp1:" + str(a)).encode()).hexdigest(), 16) % 100
    return "train" if h < 70 else "val" if h < 83 else "test"
d["split"] = d.AuthorProfileURL.fillna(d.Author).map(split)
d = d.sample(frac=1, random_state=1).groupby(["cls", "split", "AuthorProfileURL"], dropna=False).head(6)
q = {"train": CAP, "val": 80, "test": 110}; o = {"train": 900, "val": 170, "test": 230}
d = pd.concat([g.head((o if c == OTHER else q)[s]) for (c, s), g in d.groupby(["cls", "split"])])
d.to_csv(R + "selected.csv", index=False)
print(d.groupby(["cls", "split"]).size().unstack(fill_value=0)); print(len(d))
