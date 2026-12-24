# Starts the Customer, Driver and Provider apps in Chrome on http://localhost:5500, connected to the API on :8000.
# For a phone or emulator instead:  cd apps\mobile;  flutter run --dart-define=AF_API_BASE_URL=http://<this PC's IP>:8000
# (the Android emulator also works without it: debug builds use http://10.0.2.2:8000).
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location (Join-Path $root 'apps\mobile')
flutter pub get
Write-Host 'Mobile apps: http://localhost:5500   (API: http://127.0.0.1:8000)'
# --release opens and runs much faster than the default debug build. Remove it while editing the app (hot reload).
# --no-web-resources-cdn loads the drawing engine from this PC instead of the internet.
flutter run -d chrome --release --no-web-resources-cdn --web-port 5500 --dart-define=AF_API_BASE_URL=http://127.0.0.1:8000
