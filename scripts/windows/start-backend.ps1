# Starts the Ambulance First API on http://localhost:8000 (Windows PowerShell).
# First run: creates backend\.venv, installs the packages and writes backend\.env (asks for your database URL).
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File scripts\windows\start-backend.ps1
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location (Join-Path $root 'backend')

if (-not (Test-Path '.venv')) {
    Write-Host 'Creating the Python environment (.venv)...'
    py -3 -m venv .venv
    if ($LASTEXITCODE -ne 0) { python -m venv .venv }
}
$python = Join-Path (Get-Location) '.venv\Scripts\python.exe'
& $python -m pip install --quiet --upgrade pip
& $python -m pip install --quiet -r requirements.txt

if (-not (Test-Path '.env')) {
    Write-Host ''
    Write-Host 'No backend\.env yet. Enter your PostgreSQL address, for example:'
    Write-Host '  postgresql+asyncpg://af_backend:<password>@127.0.0.1:5432/AMBU_FIRST_DB_RLS_TEST'
    $db = Read-Host 'AF_DATABASE_URL'
    $secret = & $python -c "import secrets; print(secrets.token_urlsafe(48))"
    $env_text = (Get-Content '.env.example' -Raw)
    $env_text = $env_text -replace '(?m)^AF_DATABASE_URL=.*$', "AF_DATABASE_URL=$db"
    $env_text = $env_text -replace '(?m)^AF_JWT_SECRET=.*$', "AF_JWT_SECRET=$secret"
    $env_text = $env_text -replace '(?m)^AF_STORAGE_DIR=.*$', 'AF_STORAGE_DIR=./storage'
    & (Join-Path $PSScriptRoot 'start-redis.ps1') | Out-Null
    if ($LASTEXITCODE -eq 0) { $env_text = $env_text -replace '(?m)^AF_REDIS_URL=.*$', 'AF_REDIS_URL=redis://127.0.0.1:6379/0' }
    Set-Content -Path '.env' -Value $env_text -Encoding UTF8
    Write-Host 'Saved backend\.env (it stays on this PC; never commit or share it).'
}

# Live driver GPS: start Redis when backend\.env uses it (or offer it when Redis is installed).
$redisLine = Select-String -Path '.env' -Pattern '^AF_REDIS_URL=(.+)$' -ErrorAction SilentlyContinue
if ($redisLine) {
    & (Join-Path $PSScriptRoot 'start-redis.ps1')
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'backend\.env has AF_REDIS_URL but Redis is not running, so the API will not start.'
        Write-Host 'Start Redis, or empty the AF_REDIS_URL line to keep GPS in PostgreSQL only.'
    }
} elseif (-not (Select-String -Path '.env' -Pattern '^AF_REDIS_URL=' -Quiet)) {
    & (Join-Path $PSScriptRoot 'start-redis.ps1') | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Add-Content -Path '.env' -Value "`nAF_REDIS_URL=redis://127.0.0.1:6379/0"
        Write-Host 'Redis found: added AF_REDIS_URL=redis://127.0.0.1:6379/0 to backend\.env (live GPS now uses Redis).'
    }
}

Write-Host ''
Write-Host 'API:  http://localhost:8000   (health: http://localhost:8000/health, docs: http://localhost:8000/docs)'
# Reload only when the API code changes (not on uploads in storage\ or when tests are replaced).
& $python -m uvicorn app.main:app --reload --reload-dir app --host 0.0.0.0 --port 8000
