#!/usr/bin/env bash
# 모아북 iOS 빌드 → App Store용 .ipa 생성 (인증서/서명 설정은 1회 완료됨, 클라우드 배포 서명 사용)
# 사용: bash scripts/ios-build.sh   → ~/Desktop 에 .ipa 생성 → Transporter로 업로드
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

echo "▸ 1/5 웹 빌드"; npm run build
echo "▸ 2/5 네이티브 동기화"; npx cap sync ios
echo "▸ 3/5 빌드 번호 +1"; ( cd ios/App && xcrun agvtool next-version -all >/dev/null && echo "  build = $(xcrun agvtool what-version -terse)" )
echo "▸ 4/5 아카이브"; ( cd ios/App && xcodebuild -project App.xcodeproj -scheme App -configuration Release -sdk iphoneos \
   -archivePath /tmp/moabook.xcarchive archive -allowProvisioningUpdates -quiet )
echo "▸ 5/5 App Store용 export"; ( cd ios/App && xcodebuild -exportArchive -archivePath /tmp/moabook.xcarchive \
   -exportOptionsPlist "$ROOT/scripts/exportOptions.plist" -exportPath /tmp/moabook-export -allowProvisioningUpdates -quiet )

OUT="$HOME/Desktop/moabook-$(cd ios/App && xcrun agvtool what-version -terse).ipa"
cp /tmp/moabook-export/App.ipa "$OUT"
echo "✅ 완료: $OUT"
echo "   → Transporter 앱에 이 파일을 올리면 TestFlight로 업로드됩니다."
