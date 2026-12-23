"""평가용 합성 메뉴판. 이름·폰트가 학습 줄 이미지와 겹치지 않는다(val/test 전용).
  python synth_menu.py                      → data/raw/menu_synth/*.jpg + gold.json (난도별 easy/mid/hard)
  python synth_menu.py --sample public/samples/menu.jpg   → 앱 체험용 가상 카페 메뉴판"""
import json, pathlib, random, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cv2, numpy as np
from PIL import Image, ImageDraw
import synth as S
def page(r, split, cols, n, size, fp, title="CAFE MENU", vocab=None, style=None, fmt=None, pal=None):
    """(BGR 이미지, items). 한 단은 섹션 제목 + 이름…가격 행으로 이루어진다."""
    v = vocab or S.vocab()[split]; bg, fg = pal or r.choice(S.PALETTE); f = S.font(fp, size); hf = S.font(fp, int(size * 1.35)); tf = S.font(fp, int(size * 1.9)); style = style or r.choice(["leader", "gap", "gap", "below"]); fmt = fmt or r.choice(["comma", "won", "k", "plain"])
    pr = {"comma": lambda x: f"{x:,}", "won": lambda x: f"{x:,}원", "k": lambda x: f"{x/1000:.1f}", "plain": lambda x: str(x)}[fmt]; two = r.random() < .3 and style != "below" and vocab is None
    cw = int(size * (15 if two else 12.5)); rh = int(size * (3.3 if style == "below" else r.uniform(1.75, 2.3))); m = int(size * 1.6); H = m + int(size * 3) + int(size * 2.4) * (2 if len(v) > 1 and cols == 1 else 1) + rh * n + m; W = m * 2 + cw * cols + size * 3 * (cols - 1)
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im); d.text((W / 2, m), title, font=tf, fill=fg, anchor="ma"); items = []; used = set(); kinds = ["drink", "dessert"]
    for c in range(cols):
        x = m + c * (cw + size * 3); y = m + int(size * 3); groups = [kinds[c % 2]] if cols > 1 else kinds; per = n // len(groups)
        for k in groups:
            d.text((x, y), r.choice(S.HEAD[k][:3]) if vocab is None else S.HEAD[k][0], font=hf, fill=fg); 
            if two: d.text((x + cw - size * 5.2, y + size * .4), "HOT", font=f, fill=fg, anchor="ma"); d.text((x + cw - size * 1.4, y + size * .4), "ICE", font=f, fill=fg, anchor="ma")
            y += int(size * 2.4); pool = v[k] if vocab else r.sample(v[k], min(len(v[k]), per * 6)); j = 0
            for t in pool:
                if j >= per: break
                nm, fixed = t if isinstance(t, tuple) else (t, None); mx = cw - size * (8 if two else 4.6)
                if style == "below": mx = cw
                if nm in used or not S.supported(f, nm) or f.getlength(nm) > mx: continue
                used.add(nm); p = fixed or r.randrange(25, 95) * 100; ps = [p, p + 500] if two else [p]; d.text((x, y), nm, font=f, fill=fg)
                if style == "below": d.text((x, y + size * 1.35), pr(p), font=f, fill=fg)
                else:
                    if two: d.text((x + cw - size * 5.2, y), pr(p), font=f, fill=fg, anchor="ma"); d.text((x + cw - size * 1.4, y), pr(p + 500), font=f, fill=fg, anchor="ma")
                    else: d.text((x + cw, y), pr(p), font=f, fill=fg, anchor="ra")
                    if style == "leader" and not two:
                        a, b = x + f.getlength(nm) + size * .5, x + cw - f.getlength(pr(p)) - size * .5
                        for q in np.arange(a, b, size * .45): d.ellipse((q, y + size * .75, q + 2, y + size * .75 + 2), fill=fg)
                items.append(dict(name=nm, prices=ps)); y += rh; j += 1
    return np.array(im)[..., ::-1].copy(), items
def shoot(a, r, lvl):
    """책상/벽 배경 위에서 비스듬히 찍은 것처럼 만든다."""
    h, w = a.shape[:2]; p = int(max(h, w) * (.03 + .06 * lvl)); W, H = w + 2 * p, h + 2 * p; bgc = [r.randint(60, 210) for _ in range(3)]; d = lvl * .09
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]]); dst = src + p + np.float32([[r.uniform(-d, d) * w * .5, r.uniform(-d, d) * h * .5] for _ in range(4)]); ang = np.deg2rad(r.uniform(-6, 6) * lvl); c = np.float32([W / 2, H / 2]); R = np.float32([[np.cos(ang), -np.sin(ang)], [np.sin(ang), np.cos(ang)]]); dst = (dst - c) @ R.T + c
    o = cv2.warpPerspective(a, cv2.getPerspectiveTransform(src, np.float32(dst)), (W, H), borderValue=bgc, flags=cv2.INTER_AREA); s = r.uniform(1500, 2200) / max(W, H) * (1 - .35 * lvl)
    if s < 1: o = cv2.resize(o, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return S.degrade(o, r, lvl)
SAMPLE = {"drink": [("아메리카노", 4000), ("카페라떼", 4500), ("바닐라라떼", 5000), ("디카페인 라떼", 5000), ("얼그레이 티", 4800), ("자몽에이드", 5500)], "dessert": [("바스크 치즈케이크", 6500), ("티라미수", 6800), ("말차 갸또", 6500), ("레몬 마들렌", 3200), ("소금빵", 3500), ("딸기 생크림 케이크", 7200)]}
if __name__ == "__main__":
    if "--sample" in sys.argv:
        p = pathlib.Path(sys.argv[-1]); p.parent.mkdir(parents=True, exist_ok=True); r = random.Random(5); f = str(next((S.FONTS / "train/gowundodum").glob("*.ttf"))); a, it = page(r, "train", 2, 6, 46, f, "샘플 카페 (가상)", SAMPLE, "gap", "comma", ((250, 244, 232), (70, 45, 30))); cv2.imwrite(str(p), a, [1, 88]); print(a.shape, it); sys.exit()
    out = S.ROOT / "data/raw/menu_synth"; out.mkdir(parents=True, exist_ok=True); G = []
    for split, base, k in (("val", 9000, 8), ("test", 9500, 12)):
        for li, (lv, lo, hi) in enumerate((("easy", 0, .15), ("mid", .35, .6), ("hard", .75, 1))):
            for i in range(k):
                r = random.Random(base + li * 100 + i); a, it = page(r, split, r.choice([1, 1, 2, 2, 3]), r.choice([6, 8, 10]), r.choice([34, 40, 48]), r.choice(S.fonts(split))); b = shoot(a, r, r.uniform(lo, hi)); g = f"{split}_{lv}_{i}"
                if li == 1 and i % 6 == 5: b = np.rot90(b, r.choice([1, 3])).copy(); lv2 = "rotated"
                else: lv2 = lv
                cv2.imwrite(str(out / f"{g}.jpg"), b, [1, 92]); G.append(dict(id=g, split=split, level=lv2, items=it))
    json.dump(G, open(out / "gold.json", "w", encoding="utf8"), ensure_ascii=False, indent=1); print(len(G), "images", sum(len(g["items"]) for g in G), "items")
