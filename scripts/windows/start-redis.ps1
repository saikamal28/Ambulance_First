# Makes sure Redis is running on localhost:6379 for live driver GPS (Windows PowerShell).
# Uses whichever you have: Memurai (Redis for Windows, runs as a service) or Docker Desktop (container "af-redis").
# Without Redis the API still works: every GPS fix is then written to PostgreSQL instead.
$ErrorActionPreference = 'Continue'

function Test-Redis {
    try {
        $c = New-Object System.Net.Sockets.TcpClient
        $ok = $c.ConnectAsync('127.0.0.1', 6379).Wait(1000)
        $c.Close()
        return $ok
    } catch { return $false }
}

if (Test-Redis) { Write-Host 'Redis is running on localhost:6379.'; exit 0 }

$svc = Get-Service -Name 'Memurai*' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($svc) {
    Write-Host "Starting the $($svc.Name) service..."
    Start-Service $svc.Name -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    if (Test-Redis) { Write-Host 'Redis (Memurai) is running on localhost:6379.'; exit 0 }
    Write-Host 'Could not start Memurai. Open Services (services.msc) as administrator and start it there.'
}

if (Get-Command docker -ErrorAction SilentlyContinue) {
    $exists = docker ps -a --filter 'name=^af-redis$' --format '{{.Names}}' 2>$null
    if ($exists) { docker start af-redis | Out-Null }
    else { docker run -d --name af-redis -p 6379:6379 --restart unless-stopped redis:7 | Out-Null }
    Start-Sleep -Seconds 3
    if (Test-Redis) { Write-Host 'Redis (Docker container af-redis) is running on localhost:6379.'; exit 0 }
    Write-Host 'Docker did not start Redis. Is Docker Desktop running?'
}

Write-Host ''
Write-Host 'Redis is not running. Install one of these, then run this script again:'
Write-Host '  Memurai Developer edition: https://www.memurai.com/get-memurai'
Write-Host '  or Docker Desktop, then:   docker run -d --name af-redis -p 6379:6379 redis:7'
Write-Host 'Until then, leave AF_REDIS_URL empty in backend\.env and GPS is stored in PostgreSQL only.'
exit 1
