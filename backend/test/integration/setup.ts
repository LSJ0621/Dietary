// 통합 테스트 공통 셋업.
// 매 integration spec은 첫 줄에 `import './setup'` 또는 같은 파일에서 픽스처와 함께 import 하여
// beforeAll/afterAll/beforeEach 훅을 자동 등록한다.
//
// DATABASE_URL 우선순위: .env.test (5433, sweetbook_test) > .env (5432, sweetbook)
// 호스트에서 직접 `npm run test:integration` 시에는 .env.test가 가리키는 DB가 떠 있어야 한다.
// docker-compose --profile test 실행 시에는 컨테이너 환경변수로 직접 주입된다.

import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../../.env.test'), override: true });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

// dotenv 로드 후 PrismaClient import (DATABASE_URL 확정 시점)
import { PrismaClient } from '@prisma/client';

// 안전장치 — DATABASE_URL이 테스트 DB가 아니면 즉시 종료.
// 과거 .env.test 누락으로 .env(운영)에 fallback되어 TRUNCATE이 운영 데이터를 비우는 사고가 있었다.
// 테스트 DB는 이름에 `_test`가 들어가거나(`sweetbook_test`), compose 네트워크의 `postgres-test` 호스트로 식별.
const dbUrl = process.env.DATABASE_URL ?? '';
const isTestDb =
  /\/[\w-]+_test(\?|$)/.test(dbUrl) || /@postgres-test:/.test(dbUrl);
if (!isTestDb) {
  throw new Error(
    `[integration setup] DATABASE_URL이 테스트 DB가 아닙니다: "${dbUrl}". ` +
      `루트에 .env.test를 두거나(예: cp .env.test.example .env.test) ` +
      `docker-compose --profile test로 실행하세요.`,
  );
}

export const integrationPrisma = new PrismaClient();

beforeAll(async () => {
  await integrationPrisma.$connect();
});

afterAll(async () => {
  await integrationPrisma.$disconnect();
});

// 매 테스트 케이스 전 모든 테이블 비움. RESTART IDENTITY는 시퀀스 초기화 (cuid라 영향 X지만 안전).
beforeEach(async () => {
  await integrationPrisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Order", "Meal", "DailyEntry", "Project" RESTART IDENTITY CASCADE;',
  );
});
