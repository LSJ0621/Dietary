# syntax=docker/dockerfile:1.6
FROM node:20-alpine

WORKDIR /app

# 의존성 설치 (package.json 안 바뀌면 layer 캐시 100% 재사용)
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# 소스 복사
COPY . .

# 미리 빌드 — 평가관 시연 시 첫 진입부터 즉시 응답.
# dev 모드는 페이지마다 첫 요청 시 컴파일(10~17초)이라 시연 매끄러움 ↓.
# production은 빌드 1회로 모든 페이지 사전 컴파일 → 진입 0.5초 이내.
#
# BuildKit cache mount — 코드 한 줄 변경 시 fresh 컴파일 회귀 차단.
#   /app/.next/cache: Next.js incremental build (변경 안 된 청크 재사용)
#   /app/node_modules/.cache: SWC/Turbopack/Webpack 컴파일러 캐시
#   /root/.npm: npm 다운로드 캐시 (위 npm ci에도 적용)
# 코드 일부만 바뀌면 빌드 시간 50~80% 단축.
RUN --mount=type=cache,target=/app/.next/cache \
    --mount=type=cache,target=/app/node_modules/.cache \
    npm run build

EXPOSE 3000

# production 서버 기동.
# docker-compose의 익명 볼륨 /app/.next가 빌드 결과를 보호 (host mount로 덮어쓰기 차단).
CMD ["npm", "start", "--", "-H", "0.0.0.0"]
