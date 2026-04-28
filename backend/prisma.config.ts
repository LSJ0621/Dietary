import { defineConfig } from "prisma/config";
import { config } from "dotenv";
import { resolve } from "path";

// 루트 .env를 단일 환경변수 소스로 사용
// Docker 환경에선 env_file로 이미 주입되어 있으며, dotenv는 기존 환경변수를 덮어쓰지 않음
config({ path: resolve(__dirname, "../.env") });

// schema.prisma의 datasource에서 env("DATABASE_URL")로 읽으므로
// 여기서는 스키마·마이그레이션 경로만 지정.
// seed는 ts-node로 prisma/seed.ts 실행 — tsconfig가 nodenext이므로 commonjs 강제 필요.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "ts-node --compiler-options {\"module\":\"commonjs\",\"moduleResolution\":\"node\"} prisma/seed.ts",
  },
});
