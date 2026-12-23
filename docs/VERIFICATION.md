# 검증 기록

2026-12-23, Windows 11, Node 20.19.5, Chromium(Playwright)에서 확인했습니다.
**PASS**는 직접 실행해 확인한 것, **부분**은 일부만 확인한 것, **NOT RUN**은 하지 못한 것입니다.

## 원본 보존

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| 문어 캐릭터 6종이 원본과 같음 | PASS | SHA-256 6개 모두 일치 |
| 6개 화면의 구성과 색 유지 | PASS | 360, 390, 430, 1280px 화면을 원본과 나란히 비교. 저장소 화면은 새 화면만 따로 확인 |
| 원본 기능 유지 | PASS | 음료 입력, 메뉴판 사진, 네 가지 조합, 직접 입력, 3개 이하 추천, 저장·불러오기 |
| 팀 역할 유지, 이번 작업과 구분 | PASS | README의 팀 소개와 비교표 |

## 데이터와 모델

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| 출처, 조건, 체크섬 기록 | PASS | `data/sources.json`, `data/attribution/` |
| 공공데이터 다운로드와 DB 생성 | PASS | `fetch_nutrition.py`, `build_db.py`. 9,268개 제품 |
| 평가 데이터 분리, 중복 제거, 분할 뒤 증강 | PASS | `select_images.py`(촬영자 단위), `dataset.py`(지각 해시), `synth.py`(이름·글꼴 분리) |
| OCR 원본 모델과 비교 | PASS | `ml/results/ocr_compare.json` |
| 음식 분류 학습과 앱에서 실제 추론 | PASS | `ml/results/food_test.json`, E2E 3개 |
| 실사진과 합성 점수 구분, 실패 사례 | PASS | `docs/MODEL_CARD.md` |
| 평가 환경과 앱의 결과 일치 | PASS | `tests/parity.test.ts`. PyTorch와 앱의 1순위 답 98.2% 일치 |
| 회전된 메뉴판, 빈 사진, 음식이 아닌 사진 | PASS | E2E와 합성 회전 메뉴판 |
| 흐린 사진 | 부분 | 합성 어려움 단계로만 평가. 실제 흐린 사진은 모으지 못함 |
| 여러 음식이 함께 찍힌 사진 | 부분 | 자동으로 정하지 않는 동작만 확인. 정확도는 재지 않음 |
| 처음부터 끝까지 다시 학습 | NOT RUN | 단계별 스크립트는 모두 실행했지만, 빈 폴더에서 이어서 돌려 보지는 않음 |

## 앱

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| 키 없이 사진 → 추천 → 저장 → 새로고침 → 삭제 | PASS | E2E. 외부 요청과 POST 요청이 없는 것도 확인 |
| 네 가지 조합 | PASS | E2E, `ml/results/recommend_checks.json` 660개 조건 |
| 메뉴에 있는 것만 최대 3개 추천 | PASS | 660개 조건 모두 |
| 메뉴 수정 뒤 재추천, 지난 가격 안내 | PASS | E2E |
| 취소, 늦은 응답, 시간 초과, 중복 저장 | PASS | E2E, `tests/vision.test.ts` |
| 잘못된 파일, 모델 다운로드 실패, 오프라인 | PASS | E2E |
| 영양 값은 공공데이터에 있는 제품만 | PASS | E2E |
| 알레르기 요청 때 추천 중단 | PASS | E2E |
| 린트, 타입, 단위 테스트 105개, E2E 17개 | PASS | `npm run lint`, `typecheck`, `test`, `test:e2e`. GitHub에서 새로 받은 복제본에서 E2E를 3회 반복해 51번 모두 통과 |
| 의존성 취약점 | PASS | `npm audit` 0건 |
| 정적 배포본(하위 경로, 서버 없음)에서 실제 인식 | PASS | `scripts/check-static.mjs` |
| 공개된 웹 데모 | PASS | `scripts/check-live.mjs`. 메뉴판·음식 사진 인식, 저장, 오프라인, 외부 전송 없음 |
| GPT 선택 기능 | 부분 | 가짜 응답으로 API 테스트만 통과. 실제 키로 호출하지 않음 |
| 실제 휴대폰 | NOT RUN | 데스크톱 브라우저의 모바일 화면 크기로만 확인 |
| Safari, Firefox | NOT RUN | Chromium만 확인 |
| 사용자 만족도 | NOT RUN | 조사하지 않음 |

## 설치와 공개 준비

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| 새 폴더에서 설치·빌드·실행 | PASS | 복제본에서 `scripts/setup.ps1` 실행 후 샘플 인식, 테스트 105개 통과 |
| macOS·Linux | 부분 | Linux는 GitHub Actions에서 설치·빌드·테스트 통과. `setup.sh` 실행과 macOS는 확인하지 않음 |
| GitHub Actions (Ubuntu) | PASS | 린트, 타입, 단위 테스트, 빌드, E2E 모두 성공 |
| 비밀 정보, 원본 사진, 팀 참고 자료 제외 | PASS | 커밋할 파일과 전체 이력 검사 |
| 새 시연 영상 | NOT RUN | 화면 캡처만 만듦. 원본 영상은 공개 권한을 확인하지 못해 제외 |
