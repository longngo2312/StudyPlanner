# Starts backend (http://localhost:8000) and frontend (http://localhost:5173). Ctrl+C stops both.
$root = $PSScriptRoot
$py = "$root\.venv\Scripts\python.exe"
if (-not (Test-Path $py)) { $py = "$root\backend\.venv\Scripts\python.exe" }

$backend = Start-Process $py "-m uvicorn app.main:app --reload --port 8000" -WorkingDirectory "$root\backend" -NoNewWindow -PassThru
Push-Location "$root\frontend"
try {
    if (-not (Test-Path node_modules)) { npm install }
    npm run dev
} finally {
    Pop-Location
    taskkill /T /F /PID $backend.Id 2>$null | Out-Null  # /T also kills uvicorn's --reload worker
}
