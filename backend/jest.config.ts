import type { Config } from 'jest';

// 3 프로젝트 분리 (test-strategy.md §2 4 레이어와 1:1 매핑)
// - unit:        Service 단위, Prisma mock
// - integration: 실제 테스트 DB, DB 진실 검증 (유니크·cascade 등)
// - e2e:         Supertest smoke (전역 Pipe·Filter·라우팅)

const tsTransform = { '^.+\\.(t|j)s$': 'ts-jest' };

const config: Config = {
  rootDir: '.',
  // 통합·e2e가 같은 테스트 DB를 공유하므로 spec 간·프로젝트 간 직렬 실행 강제.
  maxWorkers: 1,
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      moduleFileExtensions: ['js', 'json', 'ts'],
      transform: tsTransform,
      testMatch: ['<rootDir>/src/**/*.spec.ts'],
    },
    {
      displayName: 'integration',
      testEnvironment: 'node',
      moduleFileExtensions: ['js', 'json', 'ts'],
      transform: tsTransform,
      testMatch: ['<rootDir>/test/integration/**/*.spec.ts'],
      testTimeout: 15_000,
    },
    {
      displayName: 'e2e',
      testEnvironment: 'node',
      moduleFileExtensions: ['js', 'json', 'ts'],
      transform: tsTransform,
      testMatch: ['<rootDir>/test/e2e/**/*.e2e-spec.ts'],
      testTimeout: 30_000,
    },
  ],
};

export default config;
