# Windows: 설치 → 모델 확인 → 빌드 → 실행.  powershell -ExecutionPolicy Bypass -File scripts/setup.ps1
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20.9 이상이 필요합니다: https://nodejs.org" }
if ([version](node -p "process.versions.node") -lt [version]"20.9.0") { throw "Node.js를 20.9 이상으로 올려 주세요." }
foreach ($step in @(@("ci"), @("run", "check:models"), @("run", "build"))) {
  & npm.cmd @step
  if ($LASTEXITCODE -ne 0) { throw "npm $step 단계에서 멈췄습니다." }
}
Write-Host "준비가 끝났습니다. http://localhost:3000 을 열어 주세요. (종료: Ctrl+C)"
& npm.cmd start
