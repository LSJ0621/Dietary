FROM node:20-alpine

WORKDIR /app

# 의존성 설치 (package*.json만 먼저 복사해 레이어 캐시 활용)
COPY package*.json ./
RUN npm ci

# 소스 복사
COPY . .

# Prisma Client 사전 생성 (schema.prisma 기준)
RUN npx prisma generate

EXPOSE 3001

# dev 모드 기동
# bind mount가 빌드 타임 generated/prisma를 덮어쓰므로 매 기동 시 재생성
CMD ["sh", "-c", "npx prisma generate && npm run start:dev"]
