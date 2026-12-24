#!/usr/bin/env bash
# Creates the Google Play UPLOAD key for Ambulance First, once, on your own computer.
# Needs Java (keytool comes with Android Studio). Keep the .jks file and both passwords safe and backed up:
# with Play App Signing, Google holds the real app key and you can reset a lost upload key, but it takes days.
#
#   bash scripts/make_upload_key.sh ~/keys/ambulance-first-upload.jks
set -euo pipefail
OUT="${1:?give the path for the new .jks file, outside this project folder}"
case "$OUT" in "$(cd "$(dirname "$0")/.." && pwd)"*) echo "Keep the key outside the project folder." >&2; exit 1;; esac
mkdir -p "$(dirname "$OUT")"
keytool -genkeypair -v -keystore "$OUT" -storetype JKS -keyalg RSA -keysize 2048 -validity 10000 -alias upload
cat <<MSG

Done. Now create android/key.properties (see android/key.properties.example) with:
  storeFile=$OUT
  keyAlias=upload
  storePassword / keyPassword = the passwords you just typed
Then build the Play bundle:  flutter build appbundle --release
MSG
