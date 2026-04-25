import './setup';
import { integrationPrisma } from './setup';

// 테스트 인프라 자체 검증 — Phase 0 종료 판정용.
// 도메인 작업 시작되면 별도 통합 spec으로 대체되거나 유지될 수 있음.
describe('integration: 인프라 동작 확인', () => {
  it('테스트 DB에 SELECT 1 가능', async () => {
    const result = await integrationPrisma.$queryRaw<Array<{ one: number }>>`SELECT 1 as one`;
    expect(result).toEqual([{ one: 1 }]);
  });

  it('TRUNCATE 후 Project 0건', async () => {
    const count = await integrationPrisma.project.count();
    expect(count).toBe(0);
  });
});
