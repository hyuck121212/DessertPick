"""합성 메뉴판 생성기 (줄 단위 학습 이미지 + 전체 메뉴판 평가 이미지).

- 메뉴 이름은 식약처 음식 영양 DB에 있는 실제 카페 제품명만 쓴다. 가격은 합성값이며 실제 판매가가 아니다.
- 이름·폰트·레이아웃 모두 학습(train)과 평가(val/test)가 겹치지 않는다.
"""
import hashlib, json, pathlib, random, re
import cv2, numpy as np
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parents[2]
FONTS = ROOT / "data/raw/fonts"
CAFE = re.compile("카페|커피|이디야|투썸|요거프레소|파스쿠찌|더리터|바나프레소|팔공티|더벤티|공차|스타벅스|빽다방|할리스|드롭탑|띠아모|롤링핀|블루샥|토프레소|메가|매머드|탐앤탐스|디저트39|청자다방|엔제리너스|던킨|파리바게뜨|뚜레쥬르|아임일리터|달콤|따삐오|배스킨|스무디킹|베러댄")
DESSERT_LV4 = "빵 및 과자류|유제품류 및 빙과류"

@lru_cache(None)
def vocab():
    """{split: {"dessert": [...], "drink": [...]}}. 정규화한 이름의 해시로 나눈다."""
    rec = json.loads((ROOT / "data/raw/nutrition/food_nutrition.json").read_text("utf8"))["records"]
    v = {s: {"dessert": {}, "drink": {}} for s in ("train", "val", "test")}
    for r in rec:
        if not CAFE.search(r["REST_NM"]) or r["FOOD_NM"].startswith("피자"): continue
        n = r["FOOD_NM"].split("_", 1)[-1]
        n = re.sub(r"\s*(핫\(HOT\)|아이스\(ICED\)|\((?:[A-Z]{1,3}|Grande|Venti|Tall|Regular|Large|[^)]{1,8})\))", "", n)
        n = re.sub(r"\s+", " ", n).strip()
        if not 2 <= len(n) <= 18 or not re.fullmatch(r"[가-힣A-Za-z0-9 &%\-./+']+", n): continue
        k = "dessert" if re.search(DESSERT_LV4, r["FOOD_LV3_NM"]) else "drink" if "음료" in r["FOOD_LV3_NM"] else None
        if not k: continue
        h = int(hashlib.sha1(re.sub(r"\s", "", n).encode()).hexdigest(), 16) % 100
        v["train" if h < 80 else "val" if h < 88 else "test"][k][n] = 1
    return {s: {k: sorted(d) for k, d in x.items()} for s, x in v.items()}

EN = "Americano,Cafe Latte,Vanilla Latte,Cappuccino,Espresso,Cold Brew,Einspanner,Matcha Latte,Earl Grey,Chamomile,Lemonade,Grapefruit Ade,Cheesecake,Tiramisu,Brownie,Scone,Croissant,Macaron,Financier,Madeleine,Carrot Cake,Waffle,Butter Bar,Pound Cake,Basque Cheesecake,Hot Chocolate,Smoothie,Affogato,Mocha,Caramel Macchiato".split(",")
HEAD = {"drink": ["COFFEE", "커피", "BEVERAGE", "음료", "TEA", "티", "ADE", "NON COFFEE", "논커피", "DRINK", "에이드"], "dessert": ["DESSERT", "디저트", "BAKERY", "베이커리", "CAKE", "케이크", "BREAD", "COOKIE"]}

@lru_cache(None)
def fonts(split):
    sp = "train" if split == "train" else "test"
    fs = sorted(str(p) for p in (FONTS / sp).rglob("*.ttf"))
    # val과 test도 폰트가 겹치지 않게 나눈다
    if split != "train":
        fam = sorted({pathlib.Path(f).parent.name for f in fs}); keep = set(fam[:3]) if split == "val" else set(fam[3:])
        fs = [f for f in fs if pathlib.Path(f).parent.name in keep]
    return fs

@lru_cache(512)
def font(path, size): return ImageFont.truetype(path, size)

def price_text(r, v=None):
    v = v or r.choice([r.randrange(15, 95) * 100, r.randrange(3, 14) * 500, r.randrange(20, 140) * 100])
    t = r.choices([f"{v:,}", f"{v:,}원", str(v), f"{v/1000:.1f}", f"₩{v:,}", f"{v}원"], [40, 18, 12, 18, 6, 6])[0]
    return v, t

def supported(f, t):
    m0 = f.getmask("\uFFFF").getbbox()
    for c in set(t):
        if c != " " and (b := f.getmask(c).getbbox()) is None: return False
    return True

def line_text(r, split):
    v = vocab()[split]; k = r.random()
    if k < .50: t = r.choice(v[r.choice(["dessert", "drink"])])
    elif k < .62: t = r.choice(EN); t = t.upper() if r.random() < .4 else t
    elif k < .86: t = price_text(r)[1]
    elif k < .90: t = r.choice(HEAD[r.choice(["drink", "dessert"])])
    else: t = r.choice(v[r.choice(["dessert", "drink"])]) + r.choice(["  ", " ", " .... ", "   "]) + price_text(r)[1]
    if r.random() < .06: t += r.choice([" (HOT)", " (ICE)", " HOT/ICE", " +500", " (디카페인)", " 품절"])
    return t

PALETTE = [((255, 255, 255), (30, 30, 30)), ((250, 244, 232), (70, 45, 30)), ((34, 36, 38), (240, 240, 235)), ((40, 60, 50), (245, 240, 220)), ((245, 220, 226), (90, 40, 60)), ((196, 164, 124), (50, 32, 20)), ((20, 20, 20), (240, 200, 90)), ((225, 235, 240), (30, 50, 90)), ((120, 60, 40), (255, 245, 225))]

def degrade(img, r, lvl):
    """조명 기울기 → 흐림 → 노이즈 → JPEG. lvl 0~1."""
    h, w = img.shape[:2]; x = img.astype(np.float32)
    if r.random() < .3 + .6 * lvl:
        a, b = r.uniform(1 - .5 * lvl, 1), r.uniform(1 - .5 * lvl, 1.1); g = np.linspace(a, b, w)[None, :, None] * np.linspace(r.uniform(1 - .3 * lvl, 1), 1, h)[:, None, None]; x = x * g
    if r.random() < .35 * lvl:   # 반사광
        cx, cy, s = r.uniform(0, w), r.uniform(0, h), max(h, w) * r.uniform(.08, .25); yy, xx = np.mgrid[:h, :w]; x += 110 * lvl * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * s * s))[..., None]
    x = np.clip(x, 0, 255).astype(np.uint8)
    if r.random() < .25 + .5 * lvl: x = cv2.GaussianBlur(x, (0, 0), r.uniform(.3, .4 + 1.3 * lvl))
    if r.random() < .2 * lvl:
        k = r.choice([3, 5]); m = np.zeros((k, k), np.float32); m[k // 2] = 1 / k; x = cv2.filter2D(x, -1, m)
    if r.random() < .5: x = np.clip(x + np.random.default_rng(r.getrandbits(32)).normal(0, r.uniform(1, 2 + 9 * lvl), x.shape), 0, 255).astype(np.uint8)
    q = r.randint(int(92 - 55 * lvl), 95); return cv2.imdecode(cv2.imencode(".jpg", x, [1, q])[1], 1)

def render_line(r, split):
    """(BGR 줄 이미지, 정답)"""
    fp = r.choice(fonts(split))
    for _ in range(20):
        t = line_text(r, split); f = font(fp, r.choice([26, 32, 40, 48, 60]))
        if supported(f, t): break
    bg, fg = r.choice(PALETTE); j = lambda c: tuple(max(0, min(255, v + r.randint(-18, 18))) for v in c); bg, fg = j(bg), j(fg)
    l, tp, rr, b = f.getbbox(t); px, pt, pb = r.randint(1, 14), r.randint(0, 9), r.randint(0, 9)
    im = Image.new("RGB", (rr - l + 2 * px, b - tp + pt + pb), bg); ImageDraw.Draw(im).text((px - l, pt - tp), t, font=f, fill=fg)
    a = np.array(im)[..., ::-1].copy(); h, w = a.shape[:2]
    if r.random() < .5:
        d = h * .12; src = np.float32([[0, 0], [w, 0], [w, h], [0, h]]); dst = src + np.float32([[r.uniform(-d, d), r.uniform(-d, d)] for _ in range(4)]); a = cv2.warpPerspective(a, cv2.getPerspectiveTransform(src, dst), (w, h), borderValue=bg[::-1])
    s = r.uniform(14, 48) / h if r.random() < .5 else 48 / h   # 작은 글씨의 저해상도 재현
    if s < 1: a = cv2.resize(a, (max(8, int(w * s)), max(8, int(h * s))), interpolation=cv2.INTER_AREA)
    return degrade(a, r, r.random()), re.sub(r"\s+", " ", t)
