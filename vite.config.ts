import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  // maplibre-gl 은 아래 alias 로 CSP 빌드(UMD, 워커는 public/ 외부 파일)를 쓴다.
  // UMD 는 사전번들(esbuild)을 거쳐야 ESM default export 가 생긴다 — 예전처럼 exclude 하면
  // dev 에서 "does not provide an export named 'default'" 로 지도뷰가 통째로 죽는다(2026-12-17).
  // (exclude 는 v6 ESM 모듈 워커 시절 대응이었고, CSP 빌드+외부 워커로 바꾸며 필요 없어졌다)
  optimizeDeps: {
    include: ["maplibre-gl", "@maplibre/maplibre-gl-leaflet"],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      // index.html에 등록 스크립트를 자동 주입하지 않는다(null). 대신 main.tsx에서 웹(!isNative)일 때만
      // 수동 등록한다 — 네이티브 웹뷰(capacitor://)는 서비스워커를 제대로 못 써서 등록 시 화면이 검게 뜬다.
      injectRegister: null,
      includeAssets: ["favicon.ico", "moa-logo.png", "moa-logo-dark.png", "icons/*.png"],
      manifest: {
        name: "MOA | 함께 읽는 책장",
        short_name: "MOA",
        description: "커뮤니티와 함께 책을 대여하고 공유하는 MOA 서비스입니다.",
        theme_color: "#F4F1EA",      // 크림 — 앱 배경과 맞춰 상태바 이질감 제거
        background_color: "#F4F1EA", // 스플래시 배경
        display: "standalone",
        orientation: "portrait",
        scope: "/",
        start_url: "/",
        lang: "ko",
        icons: [
          { src: "/icons/icon-72x72.png",   sizes: "72x72",   type: "image/png" },
          { src: "/icons/icon-96x96.png",   sizes: "96x96",   type: "image/png" },
          { src: "/icons/icon-128x128.png", sizes: "128x128", type: "image/png" },
          { src: "/icons/icon-144x144.png", sizes: "144x144", type: "image/png" },
          { src: "/icons/icon-152x152.png", sizes: "152x152", type: "image/png" },
          { src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
          { src: "/icons/icon-384x384.png", sizes: "384x384", type: "image/png" },
          { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      injectManifest: {
        // ⚠️ html 제외: index.html을 프리캐시하면 배포 직후 옛 SW가 옛 index.html(옛 청크 참조)을
        // 서빙해 흰 화면이 난다. 내비게이션은 항상 네트워크에서 최신 index.html을 받게 한다.
        // (트레이드오프: 완전 오프라인 앱 셸은 포기 — 이 앱은 어차피 네트워크가 필요)
        globPatterns: ["**/*.{js,css,ico,png,svg,woff2}"],
        // 대형 폰트는 프리캐시(설치 시 전량 다운로드)에서 제외 → PWA 설치 payload 축소.
        //  - Galmuri11(496KB): 가상공간 픽셀 라벨 전용, 대부분 유저는 안 씀
        //  - Noto Sans KR(559KB): 책등 세로 라벨용, 필요 시 네트워크에서 로드(브라우저 캐시 적용)
        globIgnores: ["**/Galmuri11*.woff2", "**/noto-sans-kr-*.woff*"],
      },
      // 이게 없으면 개발 서버에는 서비스 워커가 아예 없다.
      // 푸시는 SW 위에서만 동작하므로, 켜두지 않으면 로컬에서 알림을 한 번도 테스트할 수 없다.
      devOptions: {
        enabled: true,
        type: "module",
        navigateFallback: "index.html",
      },
    }),
  ],
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      // 'maplibre-gl' 딱 그것만 CSP 빌드로 — 워커를 별도 파일로 서빙할 수 있어 Capacitor(WKWebView)
      //  에서도 지도가 뜬다. 서브경로(css·worker)는 정규식으로 제외해 원래대로 둔다.
      {
        find: /^maplibre-gl$/,
        replacement: path.resolve(__dirname, "./node_modules/maplibre-gl/dist/maplibre-gl-csp.js"),
      },
    ],
  },
  build: {
    rollupOptions: {
      output: {
        // 공유 vendor를 안정적인 캐시 단위로 분리 → 앱 코드가 바뀌어도 vendor 캐시 유지,
        // 병렬 다운로드로 첫 파싱 부담 완화. (Phaser는 건드리지 않아 VirtualSpacePage lazy 청크 유지)
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("phaser")) return; // 동적 import 청크(가상공간)에 그대로 둔다
          if (id.includes("framer-motion")) return "motion";
          if (id.includes("@supabase")) return "supabase";
          if (id.includes("@radix-ui")) return "radix";
          if (id.includes("@tanstack")) return "query";
          if (/[\\/]react(-dom|-router-dom)?[\\/]/.test(id)) return "react";
          // 그 외(date-fns·lucide 등)는 Rollup 기본 청킹에 맡긴다(lazy 전용 lib를 eager로 끌어올리지 않도록)
        },
      },
    },
  },
});
