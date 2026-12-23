/** "추가 요청사항" 자유 입력에서 선호·기피·알레르기를 읽는다. 읽은 결과는 화면에 그대로 보여 준다. */
export interface NoteIntent {
  want: string[]
  avoid: string[]
  allergy: string[]
  weights: { sweet: number; sour: number; bitter: number; rich: number; crisp: number }
}
const INGREDIENT: [string, RegExp][] = [
  ["견과류", /견과|땅콩|아몬드|호두|피스타치오|헤이즐넛|피칸|캐슈|마카다미아|잣|넛츠?|nut|almond|pistachio|pecan/i],
  ["우유·유제품", /우유|유제품|유당|크림|치즈|버터|요거트|라떼|milk|cheese|dairy|cream/i],
  ["달걀", /달걀|계란|난류|에그|egg/i],
  ["밀", /밀가루|글루텐|(^|[^가-힣])밀($|[^가-힣]|\s*알)|wheat|gluten/i],
  ["복숭아", /복숭아|피치|peach/i],
  ["딸기", /딸기|strawberry/i],
  ["베리류", /베리|berry/i],
  ["초콜릿", /초코|초콜릿|쇼콜라|카카오|choco/i],
  ["말차·녹차", /말차|녹차|matcha/i],
  ["커피", /커피|모카|에스프레소|coffee/i],
  ["치즈", /치즈|cheese/i],
  ["과일", /과일|망고|사과|레몬|자몽|오렌지|유자|체리|바나나|fruit/i],
  ["캐러멜", /카라멜|캐러멜|caramel/i],
  ["팥", /팥|단팥|앙금?/i],
  ["콩", /(?<!땅)콩|대두|두유|인절미|soy/i],
  ["시나몬", /시나몬|계피|cinnamon/i],
  ["크림", /(?<!아이스)크림|(?<!ice )cream/i],
  ["빵", /빵|베이커리|bread/i],
  ["케이크", /케이?[크익]|cake/i],
  ["쿠키", /쿠키|cookie/i],
  ["아이스크림", /아이스크림|젤라또|빙수/i],
]
const RE = new Map(INGREDIENT)
export const ingredientPattern = (label: string): RegExp => RE.get(label) ?? new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")

const NEG = /싫|못\s*먹|안\s*(먹|좋아)|빼|제외|말고|없(는|이|으면)|피하|별로|안\s*들어|no\b|without/i
const ALLERGY = /알레르기|알러지|allerg|과민|두드러기|호흡\s*곤란|아나필락시스/i

export function parseNotes(text: string): NoteIntent {
  const r: NoteIntent = { want: [], avoid: [], allergy: [], weights: { sweet: 0, sour: 0, bitter: 0, rich: 0, crisp: 0 } }
  const clauses = text.slice(0, 500).split(/[,.\n;!?/]|그리고|하지만|그런데|지만|는데|인데|이고|(?<=고)\s|(?<=서)\s/).map((s) => s.trim()).filter(Boolean)
  let pending: string[] = []
  for (const c of clauses) {
    const hit = INGREDIENT.filter(([, re]) => re.test(c)).map(([k]) => k)
    const noAllergy = /알레르기\s*(는|가|은)?\s*(없|아니)/.test(c)
    if (ALLERGY.test(c) && !noAllergy) {
      // "땅콩, 우유 알레르기"처럼 쉼표로 이어진 앞 재료까지 묶는다
      const named = [...pending, ...hit]
      r.allergy.push(...named)
      r.want = r.want.filter((x) => !named.includes(x))
      if (!named.length) {
        const w = c.replace(ALLERGY, " ").match(/[가-힣A-Za-z]{1,10}(?=\s*(에|이|가|는|도)?\s*(\s|$))/)?.[0]
        r.allergy.push(w && !/^(있|저|제|나|심|약간)/.test(w) ? w : "기타")
      }
      pending = []
      continue
    }
    // 알레르기가 아닌 취향 표현에서 "치즈 빼고"를 유제품 전체로 넓히지 않는다
    if (!/우유|유제품|유당|milk|dairy/i.test(c)) hit.splice(0, hit.length, ...hit.filter((h) => h !== "우유·유제품"))
    const neg = NEG.test(c)
    if (hit.length) {
      if (neg) r.avoid.push(...hit)
      else r.want.push(...hit)
      // 서술어 없이 재료만 적힌 조각은 뒤에 "알레르기"가 나오면 함께 처리한다
      pending = c.length <= 8 && !neg ? [...pending, ...hit] : []
    } else pending = []
    const less = /덜|안\s|적(게|은)|싫|부담|낮|않|너무|말고|별로/.test(c)
    const s = less ? -1 : 1
    if (/달(달|콤|게|고|아|지|았|면|은|다)|단\s*(거|것|맛|디저트)|당\s*충전|sweet/i.test(c)) r.weights.sweet += s
    if (/상큼|새콤|시큼|신\s*맛|산미|산뜻/.test(c)) r.weights.sour += s
    if (/쌉|쓴\s*맛|씁쓸|진한|다크/.test(c)) r.weights.bitter += s
    if (/꾸덕|진한|묵직|크리미|느끼|풍부|부드러/.test(c)) r.weights.rich += s
    if (/바삭|크런치|식감/.test(c)) r.weights.crisp += s
    if (/담백|가벼운|가볍|깔끔/.test(c)) (r.weights.rich -= 1), (r.weights.sweet -= 0.5)
  }
  const u = (a: string[]) => [...new Set(a)]
  r.allergy = u(r.allergy)
  r.avoid = u(r.avoid).filter((x) => !r.allergy.includes(x))
  r.want = u(r.want).filter((x) => !r.avoid.includes(x) && !r.allergy.includes(x))
  return r
}
