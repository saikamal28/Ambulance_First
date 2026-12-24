# Starts Redis when installed (live GPS), then opens three windows: the API (:8000), the dashboards (:5173) and the mobile apps in Chrome (:5500).
$here = $PSScriptRoot
& (Join-Path $here 'start-redis.ps1')
foreach ($script in 'start-backend.ps1', 'start-dashboard.ps1', 'start-mobile-web.ps1') {
    Start-Process powershell -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $here $script)
    Start-Sleep -Seconds 2
}
Write-Host 'Started. Dashboards: http://localhost:5173/staff/sign-in   Mobile apps: http://localhost:5500'
