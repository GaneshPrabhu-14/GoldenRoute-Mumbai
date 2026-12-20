$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$python = Join-Path $root 'ml\.venv\Scripts\python.exe'
$serverDir = Join-Path $root 'server'
$clientDir = Join-Path $root 'client'
$busyPorts = foreach ($port in @(5050, 5173, 8050)) {
  if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
    $port
  }
}
if ($busyPorts.Count -gt 0) {
  throw "GoldenRoute ports already in use: $($busyPorts -join ', '). Stop existing service windows first."
}

if (-not (Test-Path $python)) {
  throw "ML virtual environment not found at $python. Create it and install ml\api\requirements.txt first."
}
if (-not (Test-Path (Join-Path $serverDir 'node_modules'))) {
  throw 'Server dependencies are missing. Run npm install in the server folder.'
}
if (-not (Test-Path (Join-Path $clientDir 'node_modules'))) {
  throw 'Client dependencies are missing. Run npm install in the client folder.'
}

$mlCommand = "Set-Location '$root'; & '$python' -m uvicorn ml.api.app:app --host 127.0.0.1 --port 8050"
$apiCommand = "Set-Location '$serverDir'; npm start"
$webCommand = "Set-Location '$clientDir'; npm run dev -- --host 127.0.0.1"

Start-Process powershell.exe -ArgumentList '-NoExit', '-Command', $mlCommand
Start-Process powershell.exe -ArgumentList '-NoExit', '-Command', $apiCommand
Start-Process powershell.exe -ArgumentList '-NoExit', '-Command', $webCommand

Write-Host 'Started ML (8050), backend (5050), and Vite frontend (5173) in separate PowerShell windows.'
Write-Host 'Open http://localhost:5173/login to use the authenticated role-based portal.'
Write-Host 'Close each service window or press Ctrl+C in it to stop that service.'
