<#
.SYNOPSIS
  Chạy toàn bộ quy trình kiểm định MindOS End-to-End bằng một lệnh duy nhất.
.EXAMPLE
  .\mindos-eval\run_eval.ps1 -Mode dryrun
  .\mindos-eval\run_eval.ps1 -Mode live
  .\mindos-eval\run_eval.ps1 -Mode draft100
#>
param(
  [ValidateSet('dryrun', 'live', 'draft100')]
  [string]$Mode = 'dryrun',
  [string]$Dataset = 'data/golden_dataset_sample20.json',
  [int]$BatchSize = 20
)

$ErrorActionPreference = 'Stop'
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = $utf8NoBom
$OutputEncoding = $utf8NoBom
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'

$EvalDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location $EvalDir

function Find-RealPython {
  # 1. py launcher (Windows)
  $pyCmd = Get-Command py -ErrorAction SilentlyContinue
  if ($pyCmd) {
    try {
      $exe = & py -3 -c "import sys; print(sys.executable)" 2>$null
      if ($LASTEXITCODE -eq 0 -and $exe -and (Test-Path $exe.Trim())) {
        return $exe.Trim()
      }
    } catch {}
  }
  # 2. LocalAppData Python installs
  $localPy = Get-ChildItem -Path "$env:LOCALAPPDATA\Programs\Python\Python*\python.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
  if ($localPy) { return $localPy.FullName }
  # 3. python on PATH excluding Microsoft Store stub
  $onPath = Get-Command python -ErrorAction SilentlyContinue
  if ($onPath -and $onPath.Source -notmatch 'WindowsApps') {
    return $onPath.Source
  }
  throw 'Không tìm thấy Python 3 hợp lệ. Vui lòng cài Python 3 từ python.org và thử lại.'
}

function Load-DotEnv([string]$Path) {
  if (-not (Test-Path $Path)) { return }
  foreach ($line in (Get-Content -Path $Path -Encoding UTF8)) {
    $t = $line.Trim()
    if (-not $t -or $t.StartsWith('#')) { continue }
    $eq = $t.IndexOf('=')
    if ($eq -lt 1) { continue }
    $k = $t.Substring(0, $eq).Trim()
    $v = $t.Substring($eq + 1).Trim().Trim('"').Trim("'")
    if ($k) { Set-Item -Path "Env:$k" -Value $v }
  }
}

try {
  $VenvDir = Join-Path $EvalDir '.venv'
  $VenvPy = Join-Path $VenvDir 'Scripts\python.exe'

  if (-not (Test-Path $VenvPy)) {
    $SysPy = Find-RealPython
    Write-Host "[mindos-eval] Tạo môi trường ảo .venv bằng $SysPy ..." -ForegroundColor Cyan
    & $SysPy -m venv $VenvDir
    if ($LASTEXITCODE -ne 0) { throw 'Không tạo được .venv.' }
  }

  # Install requirements only if missing
  $needInstall = $false
  try {
    & $VenvPy -c "import google.genai, dotenv" 2>$null
    if ($LASTEXITCODE -ne 0) { $needInstall = $true }
  } catch { $needInstall = $true }

  if ($needInstall) {
    Write-Host '[mindos-eval] Cài đặt dependencies từ requirements.txt ...' -ForegroundColor Cyan
    & $VenvPy -m pip install --disable-pip-version-check -r (Join-Path $EvalDir 'requirements.txt')
    if ($LASTEXITCODE -ne 0) { throw 'Cài đặt requirements.txt thất bại.' }
  }

  $LocalEnv = Join-Path $EvalDir '.env'
  $FallbackEnv = Join-Path $EvalDir '..\..\mindos-eval\.env'
  if (Test-Path $LocalEnv) {
    Load-DotEnv $LocalEnv
  } elseif (Test-Path $FallbackEnv) {
    Load-DotEnv $FallbackEnv
  }

  if ($Mode -eq 'draft100') {
    Write-Host "[mindos-eval] Soạn thảo Golden Dataset 100 câu nháp từ $Dataset ..." -ForegroundColor Cyan
    & $VenvPy scale_dataset_draft.py --input $Dataset --output 'data/golden_dataset_draft100.json' --target 100
    if ($LASTEXITCODE -ne 0) { throw 'scale_dataset_draft.py thất bại.' }
    Write-Host '[mindos-eval] Hoàn tất bản nháp 100 câu!' -ForegroundColor Green
    exit 0
  }

  if ($Mode -eq 'live') {
    $rawKeys = [string]$env:GEMINI_API_KEYS
    if (-not $rawKeys -or $rawKeys -match '^key1,key2$' -or $rawKeys.Trim() -eq '') {
      Write-Host ''
      Write-Host '[mindos-eval] THIẾU GEMINI_API_KEYS cho chế độ live!' -ForegroundColor Red
      Write-Host 'Hãy làm 2 bước sau rồi chạy lại:' -ForegroundColor Yellow
      Write-Host '  1. Copy-Item mindos-eval\.env.example mindos-eval\.env'
      Write-Host '  2. Mở mindos-eval\.env và thay key1,key2 bằng Gemini API key thật của bạn.'
      exit 1
    }
  }

  $JudgeMode = if ($Mode -eq 'live') { 'live' } else { 'mock' }
  $BaseRun = "baseline_$Mode"
  $MindosRun = "mindos_v2_$Mode"

  Write-Host "[1/4] Chạy bridge MindOS V2 thật (mode=$Mode, batch-size=$BatchSize)..." -ForegroundColor Cyan
  & node bridge_mindos_sut.mjs --dataset $Dataset --output 'data/preds_mindos_v2.json' --mode $Mode --batch-size $BatchSize
  if ($LASTEXITCODE -ne 0) { throw 'bridge_mindos_sut.mjs thất bại.' }

  Write-Host "[2/4] Sinh baseline LLM thuần (mode=$Mode, batch-size=$BatchSize)..." -ForegroundColor Cyan
  & $VenvPy generate_baseline_llm.py --dataset $Dataset --output 'data/preds_pure_llm.json' --mode $Mode --batch-size $BatchSize
  if ($LASTEXITCODE -ne 0) { throw 'generate_baseline_llm.py thất bại.' }

  Write-Host "[3/4] Chấm điểm baseline ($BaseRun)..." -ForegroundColor Cyan
  & $VenvPy eval_runner.py --dataset $Dataset --preds 'data/preds_pure_llm.json' --run-name $BaseRun --judge-mode $JudgeMode
  if ($LASTEXITCODE -ne 0) { throw 'eval_runner.py (baseline) thất bại.' }

  Write-Host "[4/4] Chấm điểm MindOS V2 ($MindosRun) & đồng bộ Model Card vào web app..." -ForegroundColor Cyan
  & $VenvPy eval_runner.py --dataset $Dataset --preds 'data/preds_mindos_v2.json' --run-name $MindosRun --judge-mode $JudgeMode --baseline "reports/eval_results_$BaseRun.json" --sync-web
  if ($LASTEXITCODE -ne 0) { throw 'eval_runner.py (MindOS V2) thất bại.' }

  Write-Host ''
  Write-Host '[mindos-eval] HOÀN TẤT KIỂM ĐỊNH!' -ForegroundColor Green
  Write-Host "  - Báo cáo JSON : $EvalDir\reports\eval_results_$MindosRun.json"
  Write-Host "  - Model Card   : $EvalDir\reports\MODEL_CARD_$MindosRun.md"
  Write-Host "  - Human Audit  : $EvalDir\reports\human_audit_20pct_$MindosRun.csv"
  Write-Host '  - Đồng bộ Web  : mindos\src\data\eval_model_card.json & mindos\public\eval_model_card.json'
} finally {
  Pop-Location
}
