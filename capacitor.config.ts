import type { CapacitorConfig } from '@capacitor/cli';

/**
 * 네이티브 셸 설정 (F11).
 *
 * 지금 웹앱(Vite + React + Phaser)을 그대로 iOS/Android 셸에 담는다.
 * React Native로 옮기는 건 전면 재작성이라 해당 없다.
 */
const config: CapacitorConfig = {
  appId: 'app.moabook',
  appName: '모아북',
  webDir: 'dist',

  // 앱 안에서는 http(s)가 아니라 capacitor:// 로 페이지가 열린다.
  // Supabase는 CORS로 막지 않지만, 리다이렉트가 걸리는 흐름(이메일 인증·비밀번호 재설정)은
  // 웹 주소로 돌아오므로 딥링크로 다시 앱에 들여보내야 한다 → docs/NATIVE_APP.md 참고.
  server: {
    androidScheme: 'https',
  },

  /**
   * 'debug' = Debug 빌드에서만 로그를 남긴다(Capacitor 기본값). 스토어 배포본에는 안 나간다.
   *
   * 웹뷰의 console.log는 `xcrun simctl launch --console-pty` 에 `⚡️ [log] -` 로 나온다.
   * (아래 ios.webContentsDebuggingEnabled 와 함께 켜야 보인다)
   */
  loggingBehavior: 'debug',

  ios: {
    /**
     * Safari 웹 인스펙터로 웹뷰를 들여다볼 수 있게 한다.
     *
     * 왜 명시해야 하나: Capacitor는 Debug 빌드면 자동으로 켜는데, 그 판단이
     * `#if DEBUG`다. **Capacitor 8은 SPM xcframework로 들어와서** 그 매크로가
     * 우리 앱이 아니라 **프레임워크의 빌드 설정**을 본다 → 항상 거짓이 된다.
     * (CAPInstanceDescriptor.swift 의 else 분기 주석에 그 사정이 적혀 있다)
     * 그래서 Safari '개발자용' 메뉴에 기기가 아예 안 뜬다.
     *
     * ⚠️ **스토어 배포 전에 반드시 false로 되돌리거나 Debug 전용으로 바꾼다.**
     *    켜둔 채로 내보내면 배포본의 웹뷰를 누구나 들여다볼 수 있다.
     *    docs/STORE_RELEASE_CHECKLIST.md 에 항목으로 넣어뒀다.
     */
    // 배포본은 **반드시 false**. 켜두면 스토어에 나간 앱의 웹뷰를 누구나
    // Safari 개발자 도구로 열어볼 수 있고, 로컬스토리지의 세션 토큰까지 보인다.
    // 디버깅이 필요하면 이 줄만 잠깐 true 로 바꿨다가 되돌린다.
    webContentsDebuggingEnabled: false,

    /**
     * iOS 네이티브에 넣을 플러그인 목록. 1.0.2(24)부터 Capgo(@capgo/capacitor-updater)는 **일부러 뺐다**.
     * Capgo 계정·유료 플랜이 없어서, 넣어두면 앱 시작 때마다 Capgo 서버로 업데이트 확인 요청
     * (기기 식별값 포함)만 나간다. main.tsx 의 notifyAppReady 는 플러그인이 없으면 catch 로 조용히 넘어간다.
     * Capgo OTA를 쓰려면: 아래 목록에 '@capgo/capacitor-updater' 추가 → `npx cap sync ios` → 앱스토어 새 빌드.
     * 새 네이티브 플러그인을 npm 으로 설치하면 **여기에도 추가해야** iOS 에 들어간다.
     */
    includePlugins: [
      '@capacitor/app',
      '@capacitor/app-launcher',
      '@capacitor/browser',
      '@capacitor/camera',
      '@capacitor/keyboard',
      '@capacitor/push-notifications',
      '@capacitor/share',
      '@capacitor/splash-screen',
      '@capacitor/status-bar',
      '@capawesome/capacitor-badge',
    ],
  },

  plugins: {
    SplashScreen: {
      // 스플래시를 코드에서 직접 내린다. 자동으로 내리면 React가 첫 화면을 그리기 전에
      // 흰 화면이 잠깐 보인다 — PWA에서 이미 겪은 문제다.
      launchAutoHide: false,
      backgroundColor: '#F4F1EA',
      showSpinner: false,
    },
    Keyboard: {
      // 'native' = 키보드가 올라오면 웹뷰 자체를 키보드 위로 줄인다. 그래야 하단 입력바든
      // 모달 안 입력칸이든 키보드에 안 가리고, WKWebView가 포커스된 칸을 자동 스크롤한다.
      // 예전엔 'none'(안 밀기)이었는데, 그러면 입력칸이 키보드에 가렸다.
      // 유일한 부작용인 '하단 탭바가 키보드 위로 뜸'은 initKeyboardInsets()가
      // body.keyboard-open 으로 탭바를 숨겨 해결한다(src/lib/native.ts, index.css).
      resize: 'native',
    },
    // OTA 웹 업데이트(Capgo) — ⚠️ 현재 iOS 에는 플러그인을 넣지 않는다(위 ios.includePlugins). 다시 쓸 때 autoUpdate 를 true 로.
    // autoUpdate=true → 앱 시작 시 새 웹 번들을 확인·다운로드하고
    // 다음 백그라운드/재시작 때 적용한다. 실제 배포는 `npx @capgo/cli bundle upload` 로 올린다.
    // 웹 층(JS/CSS/React)만 갱신되고, 네이티브(플러그인·권한)는 여전히 앱스토어가 필요하다.
    CapacitorUpdater: {
      autoUpdate: false,
    },
  },
};

export default config;
