"""음식 분류 클래스 정의. Open Images V7 라벨(MID)을 카페 메뉴 유형으로 묶는다."""
CLASSES = {
    # 디저트
    "cake": ["/m/0fszt", "/m/079dl7"],
    "cheesecake": ["/m/02mg4z"],
    "tiramisu": ["/m/07l4g"],
    "roll_cake": ["/m/067b4q"],
    "cupcake_muffin": ["/m/03p1r4", "/m/01tcjp"],
    "brownie": ["/m/02hlnc"],
    "cookie": ["/m/021mn"],
    "macaron": ["/m/02tn68"],
    "croissant": ["/m/015wgc"],
    "scone": ["/m/01pmj8"],
    "bagel": ["/m/01fb_0"],
    "doughnut": ["/m/0jy4k"],
    "waffle": ["/m/01dwsz"],
    "pancake": ["/m/01dwwc"],
    "tart_pie": ["/m/02zvsm", "/m/0mjqn", "/m/060dm6"],
    "ice_cream": ["/m/0cxn2", "/m/02fz11"],
    "pudding": ["/m/01b7zv"],
    # 음료
    "black_coffee": ["/m/0ctfk", "/m/0271vjb"],
    "milk_coffee": ["/m/01nr56", "/m/09702", "/m/087bpd", "/m/0364jn"],
    "iced_coffee": ["/m/05kbv1", "/m/06b2xn"],
    "tea": ["/m/07clx", "/m/01mzvs"],
    "matcha": ["/m/06c60c"],
    "juice_ade": ["/m/01z1kdw", "/m/027zm8"],
    "smoothie_shake": ["/m/058hry", "/m/01k17j"],
    "hot_chocolate": ["/m/02n3dt"],
}
MID2CLASS = {m: c for c, ms in CLASSES.items() for m in ms}
OTHER = "other"
