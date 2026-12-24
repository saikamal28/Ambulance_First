# Builds the Operations and Admin dashboards and serves them on http://localhost:5173, connected to the API on :8000.
# The built version opens much faster than the development server. After changing the dashboard code, run this again,
# or use -Dev while you are editing it (changes show at once, but pages open slower):
#   powershell -ExecutionPolicy Bypass -File scripts\windows\start-dashboard.ps1 -Dev
param([switch]$Dev)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location (Join-Path $root 'apps\dashboard')
if (-not (Test-Path 'node_modules')) { npm install }
Write-Host 'Dashboards: http://localhost:5173/staff/sign-in   (API: http://127.0.0.1:8000)'
if ($Dev) {
    npm run dev
    exit $LASTEXITCODE
}
# A build does not read .env.development, so the API address is given here (a value you set yourself wins).
if (-not $env:VITE_AF_API_BASE_URL -and -not (Test-Path '.env.local')) { $env:VITE_AF_API_BASE_URL = 'http://127.0.0.1:8000' }
Write-Host 'Building the dashboards (under a minute)...'
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host 'The build failed (see the message above). Fix it, or start with -Dev.'
    exit 1
}
npm start -- --port 5173 --strictPort
