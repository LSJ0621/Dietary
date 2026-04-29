import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // 외부 이미지 호스트 — next/image가 거절하지 않게 등록.
  //  - Unsplash: 시드의 끼니·표지 이미지
  //  - localhost: backend가 /static/ 으로 서빙하는 사용자 업로드 (docker 호스트 포트)
  //  - backend: docker compose 네트워크 내부 접근 (SSR 측)
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "http", hostname: "localhost" },
      { protocol: "http", hostname: "backend" },
    ],
  },
};

export default nextConfig;
