#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
: "${sdk:?Set ANDROID_SDK_ROOT or ANDROID_HOME}"
: "${JAVA_HOME:?Set JAVA_HOME to a Java 17+ JDK}"
ndk="${ANDROID_NDK_HOME:-$sdk/ndk/28.2.13676358}"
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
clang="$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin"
out="${RUTA_OUTPUT:-$root/dist}"
key="${RUTA_SIGNING_KEY:-$out/ruta-ceniza-debug.jks}"
mkdir -p "$out" "$(dirname "$key")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/engine/target}"
export CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER="$clang/aarch64-linux-android29-clang"
export CARGO_TARGET_X86_64_LINUX_ANDROID_LINKER="$clang/x86_64-linux-android29-clang"
export RUSTFLAGS="${RUSTFLAGS:-} -C link-arg=-Wl,-z,max-page-size=16384"

for triple in aarch64-linux-android x86_64-linux-android; do
    cargo build --locked --release --manifest-path "$root/engine/Cargo.toml" --target "$triple"
done

"$tools/aapt2" compile --dir "$root/android/res" -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$root/android/AndroidManifest.xml" \
    -A "$root/android/assets" -o "$work/unzipaligned.apk" "$work/res.zip"

javac -source 8 -target 8 -encoding UTF-8 -bootclasspath "$platform" -d "$work/classes" \
    "$root"/android/src/com/abolafio/rutadeceniza/*.java
jar cf "$work/classes.jar" -C "$work/classes" .
"$tools/d8" --min-api 29 --lib "$platform" --output "$work/dex" "$work/classes.jar"

python3 - "$work" "$CARGO_TARGET_DIR" <<'PY'
from pathlib import Path
from sys import argv
from zipfile import ZIP_STORED, ZipFile

work, target = map(Path, argv[1:])
with ZipFile(work / 'unzipaligned.apk', 'a', compression=ZIP_STORED) as apk:
    apk.write(work / 'dex' / 'classes.dex', 'classes.dex')
    for abi, triple in (('arm64-v8a', 'aarch64-linux-android'), ('x86_64', 'x86_64-linux-android')):
        library = target / triple / 'release' / 'libruta_ceniza.so'
        apk.write(library, f'lib/{abi}/libruta_ceniza.so')
PY

if [[ ! -f "$key" ]]; then
    keytool -genkeypair -keystore "$key" -storepass android -keypass android \
        -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
        -dname 'CN=Ruta de Ceniza Dev,O=Abolafio,C=ES'
fi

"$tools/zipalign" -P 16 -f 4 "$work/unzipaligned.apk" "$work/aligned.apk"
artifact="$out/Ruta_de_Ceniza_v0.3.0.apk"
"$tools/apksigner" sign --ks "$key" --ks-key-alias androiddebugkey \
    --ks-pass pass:android --key-pass pass:android --out "$artifact" "$work/aligned.apk"
"$tools/apksigner" verify --verbose "$artifact"
"$tools/zipalign" -c -P 16 4 "$artifact"
rm -f "$artifact.idsig"
printf '%s\n' "$artifact"
