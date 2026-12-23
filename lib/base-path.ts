/** GitHub Pages처럼 하위 경로에 배포할 때를 위한 접두어 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ""
/** 서버 없이 정적 파일로만 배포한 빌드 (선택 기능인 GPT API가 없다) */
export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC === "1"
export const asset = (p: string) => `${BASE_PATH}${p}`
