#!/usr/bin/env bash
set -euo pipefail
input=${1:?APK input required}
output=${2:?APK output required}
: "${ANDROID_HOME:?Android SDK required}"
: "${KEYSTORE:?Signing keystore required}"
: "${KS_PASS:?Keystore password required}"
: "${KEY_ALIAS:?Signing alias required}"
bt="$ANDROID_HOME/build-tools/35.0.0"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
"$bt/zipalign" -f -P 16 4 "$input" "$tmp/aligned.apk"
"$bt/apksigner" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" --ks-pass env:KS_PASS --out "$output" "$tmp/aligned.apk"
"$bt/apksigner" verify --verbose --print-certs "$output"
"$bt/zipalign" -c -P 16 -v 4 "$output"
"$bt/aapt" dump badging "$output"
