# Lance la passerelle FastAPI (port 8000) et le Dashboard React/3D (port 5173)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"

Write-Host "Démarrage Passerelle FastAPI (http://127.0.0.1:8000)..." -ForegroundColor Cyan
$be = Start-Process -FilePath (Join-Path $backend ".venv\Scripts\python.exe") -ArgumentList "main.py" -WorkingDirectory $backend -PassThru

try {
  Write-Host "Démarrage Dashboard SURGISUTURE AI (http://localhost:5173)..." -ForegroundColor Green
  Set-Location $root
  npm run dev
} finally {
  if ($be -and -not $be.HasExited) {
    Stop-Process -Id $be.Id -Force -ErrorAction SilentlyContinue
  }
}
