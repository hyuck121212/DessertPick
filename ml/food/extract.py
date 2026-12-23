"""고정 백본의 특징을 뽑아 저장한다. python extract.py <timm 이름 | openclip:모델:가중치> ..."""
import pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import common; common.polite(3)
import numpy as np, torch, torch.nn.functional as F, dataset
OUT = pathlib.Path("data/raw/openimages/feat"); OUT.mkdir(exist_ok=True)
PROMPT = {"cake": "a slice of layer cake", "cheesecake": "a cheesecake", "tiramisu": "tiramisu", "roll_cake": "a swiss roll cake", "cupcake_muffin": "a cupcake or muffin", "brownie": "a chocolate brownie", "cookie": "cookies", "macaron": "macarons", "croissant": "a croissant", "scone": "a scone", "bagel": "a bagel", "doughnut": "a doughnut", "waffle": "a waffle", "pancake": "pancakes", "tart_pie": "a tart or pie", "ice_cream": "ice cream", "pudding": "pudding dessert", "black_coffee": "a cup of black espresso coffee", "milk_coffee": "a latte or cappuccino with milk foam", "iced_coffee": "iced coffee in a glass", "tea": "a cup of tea", "matcha": "green matcha tea drink", "juice_ade": "a glass of juice or lemonade", "smoothie_shake": "a smoothie or milkshake", "hot_chocolate": "hot chocolate", "other": "something that is not a dessert or a drink"}
X, y, s, _ = dataset.load()
for name in sys.argv[1:]:
    p = OUT / (name.replace(":", "_").replace("/", "_") + ".npy"); t = time.time()
    if p.exists(): continue
    if name.startswith("openclip:"):
        import open_clip; _, mn, w = name.split(":"); m, _, pre = open_clip.create_model_and_transforms(mn, pretrained=w); m.eval(); sz = m.visual.image_size[0]; mean, std = m.visual.image_mean, m.visual.image_std
        tk = open_clip.get_tokenizer(mn)
        with torch.no_grad(): tx = F.normalize(m.encode_text(tk(["a photo of " + PROMPT[c] for c in dataset.NAMES])), dim=-1)
        np.save(str(p).replace(".npy", ".text.npy"), tx.numpy()); f = lambda b: F.normalize(m.encode_image(b), dim=-1)
    else:
        import timm; m = timm.create_model(name, pretrained=True, num_classes=0).eval(); c = m.pretrained_cfg; sz = 224; mean, std = c["mean"], c["std"]; f = m
    f = f; mean = torch.tensor(mean).view(3, 1, 1); std = torch.tensor(std).view(3, 1, 1); o = (256 - sz) // 2 if sz <= 256 else 0; out = []
    with torch.inference_mode():
        for i in range(0, len(X), 32):
            b = torch.from_numpy(np.ascontiguousarray(X[i:i + 32, o:o + sz, o:o + sz])).permute(0, 3, 1, 2).float() / 255; out.append(f((b - mean) / std).numpy().astype(np.float32))
            if i % 3200 == 0: print(name, i, f"{time.time()-t:.0f}s", flush=True)
    np.save(p, np.concatenate(out)); print("saved", name, out[0].shape, f"{time.time()-t:.0f}s", flush=True)
