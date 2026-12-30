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
# Gradle does not notice a changed address, so the app's code is always bundled afresh
rm -rf app/build/generated/assets/*undleRelease* app/build/generated/assets/react
# through the environment, so the password is not in the list of running programs
S=ORG_GRADLE_PROJECT_android.injected.signing
env "$S.store.file=$KEYS/hackzy.jks" "$S.store.password=$PASS" "$S.key.alias=hackzy" "$S.key.password=$PASS" \
  JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk}" ./gradlew --no-daemon --max-workers=2 "${1:-bundleRelease}" "-PreactNativeArchitectures=${ABIS:-armeabi-v7a,arm64-v8a}"
F=app/build/outputs/bundle/release/app-release.aab
[ -f "$F" ] || exit 0
# (React Native itself carries localhost:8081)
if unzip -p "$F" base/assets/index.android.bundle | grep -aqE 'http://localhost:4[0-9]{3}' || ! unzip -p "$F" base/assets/index.android.bundle | grep -aq 'https://hackzy.in'; then
  rm "$F"; echo "This build does not talk to https://hackzy.in, so it was thrown away." >&2; exit 1
fi
ls -la "$F"
