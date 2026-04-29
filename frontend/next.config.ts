import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  devIndicators: false,
  // 루트 모노레포 package.json 때문에 Next.js가 workspace root를 잘못 추론하는 경고 차단.
  // turbopack.root를 frontend 디렉토리로 명시 — lockfile 충돌 안내 사라짐.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // 이미지 옵티마이저 비활성 — docker compose 환경에서 옵티마이저는 SSR(frontend 컨테이너 안)
  // 측에서 src URL을 fetch하는데, localhost:3001이 컨테이너 안에서 자기 자신을 가리켜
  // backend 못 찾음 → 500. unoptimized는 브라우저가 직접 src로 fetch하므로 호스트 머신
  // backend 정상 접근. 사용자 업로드 이미지는 최적화 가치 낮고, unsplash는 이미 적정 사이즈.
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "http", hostname: "localhost" },
      { protocol: "http", hostname: "backend" },
    ],
  },
};

export default nextConfig;
