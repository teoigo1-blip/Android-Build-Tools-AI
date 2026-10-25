# Setup and reuse

This repository holds reusable GitHub Actions workflows and scripts, **not** the Android SDK binaries. SDK tools are downloaded from the official Android repositories on each runner.

## Using from another private repository
1. In Android-Build-Tools-AI: Settings > Actions > General > Access, allow access from repositories owned by the same account (if offered).
2. Copy examples/calling-project-workflow.yml into the Android app repository as .github/workflows/android.yml.
3. Ensure that repository contains a valid Gradle Android project and gradlew wrapper.
4. Run Actions > Build Android APK > Run workflow.
5. Download the APK from the workflow's Artifacts section.

## Compatibility
Java 17, Android API 36 and Build Tools 36.0.0 are defaults, not mandatory versions. Gradle, AGP, Kotlin and NDK versions should be selected for each app. Android SDK/NDK, CMake, emulator images, FFmpeg and other dependencies are installed only when required.

## Signing
Debug APKs are automatically signed with a debug key. Production signing requires secure project-specific secrets and explicit Gradle configuration. Never commit keystores or passwords.

## Limits
This workflow compiles existing Android source projects; it does not create a functional Android app by itself. The TikTok CNC app and its LIVE integration still require implementation and testing.
