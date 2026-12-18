import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initNativeShell, initAndroidBackButton, initKeyboardInsets, initBadgeClear, isNative } from "./lib/native";

// 네이티브 셸에서만 도는 준비 작업(상태바·스플래시·하드웨어 뒤로가기·키보드 인셋·배지 정리).
// 웹에서는 isNative가 false라 아무 일도 하지 않는다.
if (isNative) {
  void initNativeShell();
  void initAndroidBackButton();
  void initKeyboardInsets();
  void initBadgeClear();
}

// 서비스워커는 웹에서만 등록한다. 네이티브 셸(capacitor://)은 WKWebView가 커스텀 스킴에서
// 서비스워커를 제대로 지원하지 않아, 등록하면 앱이 검은 화면으로 뜬다(같은 dist를 둘 다 쓰므로 런타임 분기).
if (!isNative) {
  // @ts-expect-error virtual:pwa-register 는 vite-plugin-pwa 가 제공하는 가상 모듈
  import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}

// YES24 `/XL`(1200px) 이미지는 문서에 없는 주소다. 막히거나 바뀌면 앱 전체의 표지·책등 <img>가
// 한꺼번에 깨지므로, 어디서 그렸든 실패한 `/XL`은 공식 `/L`(400px)로 바꿔 다시 받는다.
// error 는 버블링되지 않아 캡처 단계에서 받는다. `/L`도 실패하면 정규식에 안 걸려 반복되지 않는다.
document.addEventListener(
  "error",
  (e) => {
    const el = e.target;
    if (el instanceof HTMLImageElement && /^https?:\/\/image\.yes24\.com\/goods\/\d+(\/SIDE)?\/XL$/.test(el.src)) {
      el.src = el.src.replace(/\/XL$/, "/L");
    }
  },
  true,
);

// 새 배포로 프리로드된 옛 청크를 못 받으면(대개 홈스크린 PWA) 1회 새로고침으로 최신 앱을 받는다.
window.addEventListener("vite:preloadError", () => {
  if (!sessionStorage.getItem("moa_chunk_reloaded")) {
    sessionStorage.setItem("moa_chunk_reloaded", "1");
    window.location.reload();
  }
});

// 새 서비스워커가 열려 있던 페이지의 제어권을 넘겨받는 순간(=새 배포 활성화) 선제적으로 1회 새로고침.
// 이렇게 하면 옛 청크를 요청해 404가 나기 전에 최신 코드로 갈아타 "재배포마다 한 번씩 안 열림"을 막는다.
// hadController: 최초 방문(컨트롤러 없음→생성)에는 리로드하지 않고, 업데이트(기존→신규)에만 리로드.
// ⚠️ 네이티브 셸에서는 건너뛴다. 앱은 번들을 파일로 들고 있어서 '새 배포로 갈아타기'가
//    없고, 웹뷰의 서비스워커 지원이 불안정해 controllerchange가 엉뚱하게 떠 무한 새로고침이 될 수 있다.
if (!isNative && "serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let swReloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || swReloading) return;
    swReloading = true;
    window.location.reload();
  });
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// OTA(Capgo) — 앱이 정상 렌더된 뒤 "이 번들 문제없음"을 알린다.
// 이걸 제때 안 부르면 Capgo 가 방금 받은 새 웹 번들을 이전 것으로 자동 롤백한다(안전장치).
// 네이티브에서만 동작(웹/PWA 는 해당 없음).
if (isNative) {
  import("@capgo/capacitor-updater")
    .then(({ CapacitorUpdater }) => CapacitorUpdater.notifyAppReady())
    .catch(() => { /* 플러그인 미탑재 빌드에서도 앱이 죽지 않게 */ });
}