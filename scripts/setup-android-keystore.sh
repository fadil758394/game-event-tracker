#!/usr/bin/env bash
set -euo pipefail

KEYSTORE_PATH="${1:-android-twa/android.keystore}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-game-event-tracker}"

if ! command -v keytool >/dev/null 2>&1; then
  echo "Error: 'keytool' tidak ditemukan. Pastikan JDK (Java 17+) sudah terinstall." >&2
  exit 1
fi

if [ -f "$KEYSTORE_PATH" ]; then
  echo "Keystore sudah ada di: $KEYSTORE_PATH"
  read -r -s -p "Masukkan keystore password: " STORE_PASS
  echo ""
else
  read -r -s -p "Buat keystore password baru (min. 6 karakter): " STORE_PASS
  echo ""
  read -r -s -p "Konfirmasi keystore password: " STORE_PASS_CONFIRM
  echo ""
  if [ "$STORE_PASS" != "$STORE_PASS_CONFIRM" ]; then
    echo "Error: Password tidak cocok." >&2
    exit 1
  fi

  mkdir -p "$(dirname "$KEYSTORE_PATH")"
  keytool -genkeypair \
    -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$STORE_PASS" \
    -keypass "$STORE_PASS" \
    -dname "CN=Game Event Tracker, OU=Mobile, O=Fadil, L=Jakarta, S=DKI Jakarta, C=ID"
  echo "Keystore berhasil dibuat di: $KEYSTORE_PATH"
fi

SHA256_FINGERPRINT=$(keytool -list -v -keystore "$KEYSTORE_PATH" -alias "$KEY_ALIAS" -storepass "$STORE_PASS" \
  | awk '/SHA256:/ {print $2; exit}')

echo ""
echo "============================================================"
echo "1. SHA-256 Fingerprint (tempel ke public/.well-known/assetlinks.json):"
echo "   $SHA256_FINGERPRINT"
echo ""
echo "2. GitHub Repository Secrets yang perlu ditambahkan:"
echo "   - ANDROID_KEY_ALIAS       = $KEY_ALIAS"
echo "   - ANDROID_KEYSTORE_PASSWORD = <password yang tadi dimasukkan>"
echo "   - ANDROID_KEY_PASSWORD      = <password yang tadi dimasukkan>"
echo "   - ANDROID_KEYSTORE_BASE64   = (salin hasil base64 di bawah)"
echo "============================================================"
echo ""
base64 -w 0 "$KEYSTORE_PATH" 2>/dev/null || base64 "$KEYSTORE_PATH" | tr -d '\n'
echo ""
