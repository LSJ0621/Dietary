import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // mock 데이터에서 Unsplash 외부 이미지를 사용 (docs/screens 결정).
  // 다운로드 없이 외부 URL을 next/image로 직접 띄우기 위함.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
};

export default nextConfig;
