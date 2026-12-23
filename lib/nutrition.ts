/** data/scripts/build_db.py 의 key()와 같은 정규화 */
export const nutritionKey = (s: string) => s.toLowerCase().replace(/케익/g, "케이크").replace(/쥬스/g, "주스").replace(/마끼아/g, "마키아").replace(/[^0-9a-z가-힣]/g, "")
