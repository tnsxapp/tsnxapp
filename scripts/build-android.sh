#!/usr/bin/env bash
# Compile l'APK Android signé de tsnx.
#   1. build web (interface partagée)  →  web/dist
#   2. publication .NET MAUI Release (ARM64, élagué, AOT)  →  release/tsnx-<version>.apk
#
# Prérequis : Node 20+, .NET 10 SDK + workload maui-android, SDK Android (plateforme 36), JDK 17/21.
# Variables optionnelles : ANDROID_HOME, JAVA_HOME.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "▸ Interface web"
(cd web && { [ -d node_modules ] || npm ci; } && npm run build)

SIGN="$ROOT/android/signing"
if [ ! -f "$SIGN/tsnx-release.keystore" ]; then
  echo "▸ Génération d'une clé de signature (à conserver : voir android/signing/README.md)"
  mkdir -p "$SIGN"
  head -c 21 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' > "$SIGN/keystore.password"
  chmod 600 "$SIGN/keystore.password"
  keytool -genkeypair -keystore "$SIGN/tsnx-release.keystore" -storetype PKCS12 -alias tsnx -keyalg RSA -keysize 4096 \
    -validity 10000 -storepass:file "$SIGN/keystore.password" -keypass:file "$SIGN/keystore.password" \
    -dname "CN=tsnx, OU=Personnel, O=tsnx, C=FR"
fi
# apksigner lit chaque mot de passe dans son propre fichier (PKCS12 : clé et magasin ont le même).
[ -f "$SIGN/key.password" ] || { cp "$SIGN/keystore.password" "$SIGN/key.password"; chmod 600 "$SIGN/key.password"; }

echo "▸ Application Android (.NET MAUI)"
ANDROID_HOME="${ANDROID_HOME:-$HOME/android-sdk}"
dotnet publish android/Tsnx.App/Tsnx.App.csproj -f net10.0-android -c Release \
  -p:AndroidSdkDirectory="$ANDROID_HOME" ${JAVA_HOME:+-p:JavaSdkDirectory="$JAVA_HOME"}

VERSION="$(sed -n 's:.*<ApplicationDisplayVersion>\(.*\)</ApplicationDisplayVersion>.*:\1:p' android/Tsnx.App/Tsnx.App.csproj)"
APK="$(find android/Tsnx.App/bin/Release/net10.0-android/android-arm64/publish -name '*-Signed.apk' | head -1)"
mkdir -p release
cp "$APK" "release/tsnx-$VERSION.apk"
echo "✔ APK : release/tsnx-$VERSION.apk ($(du -h "release/tsnx-$VERSION.apk" | cut -f1))"
