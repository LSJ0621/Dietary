FROM node:20-alpine

WORKDIR /app

# 의존성 설치
COPY package*.json ./
RUN npm ci

# 소스 복사
COPY . .

# 미리 빌드 — 평가관 시연 시 첫 진입부터 즉시 응답.
# dev 모드는 페이지마다 첫 요청 시 컴파일(10~17초)이라 시연 매끄러움 ↓.
# production은 빌드 1회로 모든 페이지 사전 컴파일 → 진입 0.5초 이내.
RUN npm run build

EXPOSE 3000

# production 서버 기동.
# docker-compose의 익명 볼륨 /app/.next가 빌드 결과를 보호 (host mount로 덮어쓰기 차단).
CMD ["npm", "start", "--", "-H", "0.0.0.0"]
