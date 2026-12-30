#!/bin/sh
# The file for Google Play, signed with the key in ~/hackzy-keys (hackzy.jks and password.txt; HACKZY_KEYS names another folder).
# Raise versionCode in app.json before every upload. `sh app/release.sh` writes app-release.aab.
set -e
cd "$(dirname "$0")"
KEYS="${HACKZY_KEYS:-$HOME/hackzy-keys}"
PASS="$(cat "$KEYS/password.txt")"
unset EXPO_PUBLIC_SITE_URL # a release talks to https://hackzy.in
[ -n "$SKIP_PREBUILD" ] || npx expo prebuild -p android
cd android
# through the environment, so the password is not in the list of running programs
S=ORG_GRADLE_PROJECT_android.injected.signing
env "$S.store.file=$KEYS/hackzy.jks" "$S.store.password=$PASS" "$S.key.alias=hackzy" "$S.key.password=$PASS" \
  JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk}" ./gradlew --no-daemon --max-workers=2 "${1:-bundleRelease}" "-PreactNativeArchitectures=${ABIS:-armeabi-v7a,arm64-v8a}"
ls -la app/build/outputs/bundle/release/*.aab 2>/dev/null || true
