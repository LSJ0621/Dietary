import './setup';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';

/**
 * Project 통합 테스트 — DB 진실 검증.
 * docs/erd/01-project.md §5.2 활성 부분 유니크 인덱스가 실제 DB 레벨로 강제되는지 확인.
 *
 * service mock 으로는 P2002 폴백을 흉내냈지만, "마이그레이션이 빠졌다" 같은 회귀는
 * 통합 레이어에서만 잡을 수 있다 (test-strategy.md §2 통합 책임 영역).
 *
 * 실행은 lead 가 일괄 처리 (docker-compose --profile test).
 */
describe('integration: Project — 활성 부분 유니크 인덱스', () => {
  it('활성 프로젝트 2건 직접 insert 시 두 번째는 P2002 발생', async () => {
    await integrationPrisma.project.create({
      data: buildProject({ name: '첫째' }),
    });

    await expect(
      integrationPrisma.project.create({
        data: buildProject({ name: '둘째' }),
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('첫 활성 프로젝트를 completed 로 전이하면 두 번째 활성 생성이 가능', async () => {
    const first = await integrationPrisma.project.create({
      data: buildProject({ name: '첫째' }),
    });
    await integrationPrisma.project.update({
      where: { id: first.id },
      data: { status: 'completed' },
    });

    // 부분 인덱스(WHERE status='active') 라 completed 는 제약에서 빠짐
    const second = await integrationPrisma.project.create({
      data: buildProject({ name: '둘째' }),
    });
    expect(second.status).toBe('active');
  });
});
