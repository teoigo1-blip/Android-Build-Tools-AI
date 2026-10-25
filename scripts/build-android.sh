#!/usr/bin/env bash
set -euo pipefail
TASK="${1:-assembleDebug}"
test -f ./gradlew || { echo "Run inside an Android Gradle project"; exit 1; }
chmod +x ./gradlew
./gradlew "$TASK" --stacktrace
