import './setup';
import { Test } from '@nestjs/testing';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';
import { buildDailyEntry } from '../fixtures/daily-entry.factory';
import { buildMeal } from '../fixtures/meal.factory';
import { ProjectService } from '../../src/project/project.service';
import { PrismaService } from '../../src/prisma/prisma.service';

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

/**
 * 기간 축소 + confirmShrinkDeletes=true cascade soft delete 통합 테스트.
 * - 실제 DB에 Project + DailyEntry 5건 + 자식 Meal 시드.
 * - service.update() 직접 호출 → 잘려나간 2건 DailyEntry / 자식 Meal 의 deletedAt 이 동일 타임스탬프인지 + Project.endDate 가 갱신됐는지 검증.
 */
describe('integration: Project — 기간 축소 cascade soft delete', () => {
  let projectService: ProjectService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ProjectService,
        { provide: PrismaService, useValue: integrationPrisma },
      ],
    }).compile();
    projectService = moduleRef.get(ProjectService);
  });

  it('confirmShrinkDeletes=true 면 범위 밖 DailyEntry/Meal 을 동일 타임스탬프로 soft delete + Project.endDate 갱신', async () => {
    // 1) Project 시드 — 2026-02-01 ~ 2026-02-05
    const project = await integrationPrisma.project.create({
      data: buildProject({
        name: '축소 테스트',
        startDate: new Date('2026-02-01'),
        endDate: new Date('2026-02-05'),
      }),
    });

    // 2) DailyEntry 5건 (2-01 ~ 2-05)
    const dates = [
      new Date('2026-02-01'),
      new Date('2026-02-02'),
      new Date('2026-02-03'),
      new Date('2026-02-04'),
      new Date('2026-02-05'),
    ];
    const entries = await Promise.all(
      dates.map((d) =>
        integrationPrisma.dailyEntry.create({
          data: buildDailyEntry({ projectId: project.id, date: d }),
        }),
      ),
    );

    // 3) 잘려나갈 두 entry(2-04, 2-05)에 자식 Meal 1건씩
    const orphanEntries = entries.slice(3); // 2-04, 2-05
    const meals = await Promise.all(
      orphanEntries.map((e) =>
        integrationPrisma.meal.create({
          data: buildMeal({ dailyEntryId: e.id, slot: 'breakfast' }),
        }),
      ),
    );

    // 4) endDate 를 2026-02-03 으로 단축 + 확인 플래그
    await projectService.update(project.id, {
      endDate: '2026-02-03',
      confirmShrinkDeletes: true,
    });

    // 5) DB 직접 조회 — 잘려나간 entry 2건의 deletedAt 확인
    const orphanIds = orphanEntries.map((e) => e.id);
    const deletedEntries = await integrationPrisma.dailyEntry.findMany({
      where: { id: { in: orphanIds } },
      orderBy: { date: 'asc' },
    });
    expect(deletedEntries).toHaveLength(2);
    expect(deletedEntries[0].deletedAt).not.toBeNull();
    expect(deletedEntries[1].deletedAt).not.toBeNull();
    // 부모 둘 사이 동일 타임스탬프
    expect(deletedEntries[0].deletedAt!.getTime()).toBe(
      deletedEntries[1].deletedAt!.getTime(),
    );

    // 자식 Meal 도 같은 타임스탬프
    const mealIds = meals.map((m) => m.id);
    const deletedMeals = await integrationPrisma.meal.findMany({
      where: { id: { in: mealIds } },
    });
    expect(deletedMeals).toHaveLength(2);
    for (const m of deletedMeals) {
      expect(m.deletedAt).not.toBeNull();
      expect(m.deletedAt!.getTime()).toBe(deletedEntries[0].deletedAt!.getTime());
    }

    // 6) 잘리지 않은 3건은 그대로 유지
    const survivors = await integrationPrisma.dailyEntry.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { date: 'asc' },
    });
    expect(survivors).toHaveLength(3);

    // 7) Project.endDate 갱신
    const updated = await integrationPrisma.project.findUniqueOrThrow({
      where: { id: project.id },
    });
    expect(updated.endDate.toISOString().slice(0, 10)).toBe('2026-02-03');
  });
});
