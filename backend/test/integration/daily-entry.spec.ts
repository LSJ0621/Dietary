import './setup';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';
import { buildDailyEntry } from '../fixtures/daily-entry.factory';
import { buildMeal } from '../fixtures/meal.factory';

/**
 * DailyEntry + Meal 통합 테스트 — DB 진실 검증.
 *
 * 단위 테스트는 service 분기 로직만 검증한다. 부분 유니크 인덱스(T1-3·T1-4)가
 * 실제로 마이그레이션에 반영되어 DB 가 거절하는지는 통합에서만 잡을 수 있다.
 * (test-strategy.md §2 통합 책임 영역)
 *
 * 실행은 lead 가 일괄 처리 (docker-compose --profile test).
 */
describe('integration: DailyEntry — 부분 유니크 인덱스', () => {
  // ─────────────────────────── T1-3 (projectId, date) 유니크 ───────────────────────────

  it('T1-3: 동일 (projectId, date) 활성 row 두 번 INSERT 시 두 번째는 P2002', async () => {
    const project = await integrationPrisma.project.create({
      data: buildProject(),
    });

    await integrationPrisma.dailyEntry.create({
      data: buildDailyEntry({
        projectId: project.id,
        date: new Date('2026-03-15'),
        weight: 65,
      }),
    });

    await expect(
      integrationPrisma.dailyEntry.create({
        data: buildDailyEntry({
          projectId: project.id,
          date: new Date('2026-03-15'),
          weight: 64,
        }),
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('T1-3 보강: 첫 row 를 soft delete 하면 같은 (projectId, date) 새 row 생성 가능', async () => {
    const project = await integrationPrisma.project.create({
      data: buildProject(),
    });
    const first = await integrationPrisma.dailyEntry.create({
      data: buildDailyEntry({
        projectId: project.id,
        date: new Date('2026-03-15'),
      }),
    });
    // soft delete — 부분 유니크(WHERE deletedAt IS NULL) 에서 빠짐
    await integrationPrisma.dailyEntry.update({
      where: { id: first.id },
      data: { deletedAt: new Date() },
    });

    const second = await integrationPrisma.dailyEntry.create({
      data: buildDailyEntry({
        projectId: project.id,
        date: new Date('2026-03-15'),
      }),
    });
    expect(second.id).not.toBe(first.id);
  });

  // ─────────────────────────── T1-4 (dailyEntryId, slot) 유니크 ───────────────────────────

  it('T1-4: 동일 (dailyEntryId, slot) 활성 row 두 번 INSERT 시 두 번째는 P2002', async () => {
    const project = await integrationPrisma.project.create({
      data: buildProject(),
    });
    const entry = await integrationPrisma.dailyEntry.create({
      data: buildDailyEntry({ projectId: project.id }),
    });

    await integrationPrisma.meal.create({
      data: buildMeal({ dailyEntryId: entry.id, slot: 'breakfast' }),
    });

    await expect(
      integrationPrisma.meal.create({
        data: buildMeal({
          dailyEntryId: entry.id,
          slot: 'breakfast',
          foodName: '두 번째',
        }),
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('T1-4 보강: 슬롯이 다르면 같은 dailyEntry 안에서도 공존', async () => {
    const project = await integrationPrisma.project.create({
      data: buildProject(),
    });
    const entry = await integrationPrisma.dailyEntry.create({
      data: buildDailyEntry({ projectId: project.id }),
    });

    await integrationPrisma.meal.create({
      data: buildMeal({ dailyEntryId: entry.id, slot: 'breakfast' }),
    });
    const lunch = await integrationPrisma.meal.create({
      data: buildMeal({ dailyEntryId: entry.id, slot: 'lunch' }),
    });
    expect(lunch.slot).toBe('lunch');
  });
});
