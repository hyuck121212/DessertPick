#!/usr/bin/env sh
# macOS/Linux: 설치 → 모델 확인 → 빌드 → 실행.  sh scripts/setup.sh
set -e
cd "$(dirname "$0")/.."
command -v node >/dev/null || { echo "Node.js 20.9 이상이 필요합니다: https://nodejs.org"; exit 1; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number);if(a<20||(a===20&&b<9)){console.error("Node.js를 20.9 이상으로 올려 주세요.");process.exit(1)}'
npm ci
npm run check:models
npm run build
echo "준비가 끝났습니다. http://localhost:3000 을 열어 주세요. (종료: Ctrl+C)"
npm start
