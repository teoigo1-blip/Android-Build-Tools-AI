#!/usr/bin/env bash
set -euo pipefail
API_LEVEL="${ANDROID_API_LEVEL:-36}"
BUILD_TOOLS="${ANDROID_BUILD_TOOLS:-36.0.0}"
command -v sdkmanager >/dev/null || { echo "Android sdkmanager not installed"; exit 1; }
sdkmanager --install "platform-tools" "platforms;android-${API_LEVEL}" "build-tools;${BUILD_TOOLS}"
