# Multi-stage Dockerfile
# - default(dev) target: docker-compose up backend
# - test target: docker-compose --profile test up backend-test

FROM node:20-alpine AS base
WORKDIR /app

# 의존성 설치 (캐시 활용)
COPY package*.json ./
RUN npm ci

# 소스 복사 + Prisma client 사전 생성
COPY . .
RUN npx prisma generate

EXPOSE 3001

# ====== Stage: test ======
# `docker-compose --profile test`로 호출. 모든 테스트(unit/integration/e2e) 실행 후 종료.
# DATABASE_URL은 docker-compose가 environment로 주입하므로 .env 불필요.
FROM base AS test
CMD ["sh", "-c", "npx prisma migrate deploy && npm run test:all"]

# ====== Stage: dev (default) ======
# docker-compose up backend로 NestJS dev 모드 기동.
# bind mount가 빌드 타임 generated/prisma를 덮어쓰므로 매 기동 시 재생성.
FROM base AS dev
CMD ["sh", "-c", "npx prisma generate && npm run start:dev"]
