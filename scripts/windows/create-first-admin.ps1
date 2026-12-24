# One time, after the migrations: creates the first admin (prints a one-time password),
# Ambulance First's own fleet and the Operations desk contact. Safe to run again.
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location (Join-Path $root 'backend')
$email = Read-Host 'Admin e-mail'
$name = Read-Host 'Admin full name'
$phone = Read-Host 'Operations desk phone (Enter to skip)'
$args_list = @('-m', 'scripts.bootstrap', '--admin-email', $email, '--admin-name', $name)
if ($phone) { $args_list += @('--ops-phone', $phone) }
& (Join-Path (Get-Location) '.venv\Scripts\python.exe') @args_list
