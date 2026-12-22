#!/usr/bin/env bash
set -euo pipefail

# Builds ChessReview.apk from android/ + chess-review.html + version.json using the Android SDK CLI tools.
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SDK_DIR="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/opt/android-sdk}}"
BUILD_TOOLS="${SDK_DIR}/build-tools/35.0.0"
ANDROID_JAR="${SDK_DIR}/platforms/android-34/android.jar"

if [[ ! -d "$BUILD_TOOLS" ]]; then
  echo "Android build-tools 35.0.0 not found at $BUILD_TOOLS" >&2
  exit 1
fi
if [[ ! -f "$ANDROID_JAR" ]]; then
  echo "Android platform android-34 not found at $ANDROID_JAR" >&2
  exit 1
fi
if [[ ! -f "$ROOT_DIR/chess-review.html" ]]; then
  echo "chess-review.html not found — run 'npm run build:standalone' first" >&2
  exit 1
fi
if [[ ! -f "$ROOT_DIR/version.json" ]]; then
  echo "version.json not found — run 'npm run build:standalone' first" >&2
  exit 1
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

mkdir -p "$WORK_DIR/assets" "$WORK_DIR/classes" "$WORK_DIR/dex" "$WORK_DIR/gen" "$WORK_DIR/compiled_res"

# Bundle latest standalone HTML and version manifest into assets/
cp "$ROOT_DIR/chess-review.html" "$WORK_DIR/assets/chess-review.html"
cp "$ROOT_DIR/version.json" "$WORK_DIR/assets/version.json"

# 1. Compile Android resources
"$BUILD_TOOLS/aapt2" compile --dir "$ROOT_DIR/android/res" -o "$WORK_DIR/compiled_res"

# 2. Link resources, manifest, and assets into unsigned base APK
"$BUILD_TOOLS/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT_DIR/android/AndroidManifest.xml" \
  --java "$WORK_DIR/gen" \
  -A "$WORK_DIR/assets" \
  -o "$WORK_DIR/unsigned.apk" \
  "$WORK_DIR"/compiled_res/*.flat

# 3. Compile Java sources
find "$ROOT_DIR/android/src" "$WORK_DIR/gen" -name '*.java' > "$WORK_DIR/sources.txt"
javac --release 11 \
  -cp "$ANDROID_JAR" \
  -d "$WORK_DIR/classes" \
  @"$WORK_DIR/sources.txt"

# 4. Convert bytecode to classes.dex
CLASS_FILES="$(find "$WORK_DIR/classes" -name '*.class')"
"$BUILD_TOOLS/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$WORK_DIR/dex" $CLASS_FILES

# 5. Add classes.dex to APK
zip -j -q "$WORK_DIR/unsigned.apk" "$WORK_DIR/dex/classes.dex"

# 6. Align APK
"$BUILD_TOOLS/zipalign" -f -p 4 "$WORK_DIR/unsigned.apk" "$WORK_DIR/aligned.apk"

# 7. Sign APK (reuse existing keystore if provided via ANDROID_KEYSTORE, else local gitignored keystore)
KEYSTORE="${ANDROID_KEYSTORE:-$ROOT_DIR/android/chessreview.keystore}"
KS_PASS="${ANDROID_KEYSTORE_PASS:-chessreview}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-chessreview}"
KEY_PASS="${ANDROID_KEY_PASS:-$KS_PASS}"

if [[ ! -f "$KEYSTORE" ]]; then
  echo "Generating local signing keystore at $KEYSTORE (gitignored)..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass "$KS_PASS" \
    -alias "$KEY_ALIAS" \
    -keypass "$KEY_PASS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Chess Review" >/dev/null 2>&1
fi

"$BUILD_TOOLS/apksigner" sign \
  --v4-signing-enabled false \
  --ks "$KEYSTORE" \
  --ks-pass "pass:$KS_PASS" \
  --ks-key-alias "$KEY_ALIAS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$ROOT_DIR/ChessReview.apk" \
  "$WORK_DIR/aligned.apk"

"$BUILD_TOOLS/apksigner" verify --print-certs "$ROOT_DIR/ChessReview.apk" | head -n 5
echo "Built signed APK: $ROOT_DIR/ChessReview.apk ($(du -h "$ROOT_DIR/ChessReview.apk" | cut -f1))"
