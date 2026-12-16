$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

$TailscaleIp = "100.74.181.15"
try {
    $Detected = (tailscale ip -4 2>$null | Select-Object -First 1).Trim()
    if ($Detected) { $TailscaleIp = $Detected }
} catch {}

$PythonExe = Join-Path $ScriptDir ".venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    $PythonExe = "python"
}

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " SURGISUTURE AI — Passerelle FastAPI + Tailscale WS" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "IP Tailscale     : $TailscaleIp"
Write-Host "Health REST      : http://$($TailscaleIp):8000/api/health" -ForegroundColor Green
Write-Host "WebSocket Robot  : ws://$($TailscaleIp):8000/ws/robot" -ForegroundColor Green
Write-Host "WebSocket Twin   : ws://$($TailscaleIp):8000/ws/twin" -ForegroundColor Green
Write-Host ""
Write-Host "Note Firewall : verifiez que le port TCP 8000 est ouvert sur Windows." -ForegroundColor Yellow
Write-Host "Commande test Mustapha :" -ForegroundColor Gray
Write-Host "  python3 mustapha_ws_client.py --url ws://$($TailscaleIp):8000/ws/robot --demo" -ForegroundColor Gray
Write-Host ""

& $PythonExe -m uvicorn surgisuture_gateway.app:app --host 0.0.0.0 --port 8000
