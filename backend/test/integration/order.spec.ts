import './setup';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';
import { buildDailyEntry } from '../fixtures/daily-entry.factory';
import { buildMeal } from '../fixtures/meal.factory';
import { buildOrder } from '../fixtures/order.factory';

/**
 * Order 통합 테스트 — DB 진실 검증.
 *
 * 단위(mock)로는 P2002 폴백을 흉내냈지만, 부분 유니크 인덱스(T1-7)가 실제로 마이그레이션에
 * 반영되어 DB 가 거절하는지는 통합에서만 잡을 수 있다 (test-strategy.md §2 통합 책임).
 *
 * 또한 T1-6 snapshot 박제가 "원본 변경 무영향"인지도 통합에서 검증 — service mock 으로는
 * 진실을 확정할 수 없는 영역.
 *
 * 실행은 lead 가 일괄 처리 (docker-compose --profile test).
 */
describe('integration: Order', () => {
  // ─────────────────────────── T1-7 처리 미완 부분 유니크 ───────────────────────────

  describe('T1-7 — 처리 미완(pending/processing) 부분 유니크', () => {
    it('같은 projectId 에 pending 두 건 직접 INSERT 시 두 번째는 P2002', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });

      await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, status: 'pending' }),
      });

      await expect(
        integrationPrisma.order.create({
          data: buildOrder({ projectId: project.id, status: 'pending' }),
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('processing + pending 조합도 P2002', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });

      await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, status: 'processing' }),
      });

      await expect(
        integrationPrisma.order.create({
          data: buildOrder({ projectId: project.id, status: 'pending' }),
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('첫 주문을 cancelled 로 전이하면 두 번째 pending 생성 가능 (재주문 시나리오)', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });
      const first = await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, status: 'pending' }),
      });
      // 부분 인덱스(WHERE status IN (pending,processing))에서 cancelled 는 빠짐
      await integrationPrisma.order.update({
        where: { id: first.id },
        data: { status: 'cancelled', cancelledAt: new Date() },
      });

      const second = await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, status: 'pending' }),
      });
      expect(second.status).toBe('pending');
    });

    it('completed 후 새 pending 생성 가능 (선물용·재인쇄 — FR-L2-O04)', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });
      const first = await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, status: 'pending' }),
      });
      await integrationPrisma.order.update({
        where: { id: first.id },
        data: { status: 'completed', completedAt: new Date() },
      });

      const second = await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, status: 'pending' }),
      });
      expect(second.id).not.toBe(first.id);
    });
  });

  // ─────────────────────────── T1-6 snapshot 박제 — 원본 변경 무영향 ───────────────────────────

  describe('T1-6 — snapshot 박제 후 원본 변경 무영향', () => {
    it('주문 후 DailyEntry/Meal 을 update·soft delete 해도 snapshot 은 그대로', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject({
          startDate: new Date('2026-02-01'),
          endDate: new Date('2026-04-30'),
        }),
      });
      const entry = await integrationPrisma.dailyEntry.create({
        data: buildDailyEntry({
          projectId: project.id,
          date: new Date('2026-02-01'),
          weight: 70,
          reflection: '시작',
        }),
      });
      await integrationPrisma.meal.create({
        data: buildMeal({
          dailyEntryId: entry.id,
          slot: 'breakfast',
          foodName: '김치볶음밥',
          calories: 480,
        }),
      });

      // 박제 — service 를 거치지 않고 직접 snapshot 을 박제해 "DB 가 보존하는가"만 검증
      const snapshotPayload = {
        orderMetadata: { projectId: project.id, projectName: project.name },
        cover: { title: project.name, startWeight: 70, endWeight: 70 },
        dailyPages: [
          {
            date: '2026-02-01',
            weight: 70,
            reflection: '시작',
            meals: {
              breakfast: { description: '김치볶음밥', calories: 480 },
              lunch: null,
              dinner: null,
              snack: null,
            },
          },
        ],
        summary: { totalRecordedDays: 1, averageCalories: 480 },
      };
      const order = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'pending',
          snapshot: snapshotPayload,
        }),
      });

      // 원본 변경 — DailyEntry weight 갱신, Meal soft delete
      await integrationPrisma.dailyEntry.update({
        where: { id: entry.id },
        data: { weight: 99, reflection: '바뀐 회고' },
      });
      await integrationPrisma.meal.updateMany({
        where: { dailyEntryId: entry.id },
        data: { deletedAt: new Date() },
      });

      // 박제는 그대로
      const refetched = await integrationPrisma.order.findUnique({
        where: { id: order.id },
      });
      const snap = refetched!.snapshot as any;
      expect(snap.dailyPages[0].weight).toBe(70);
      expect(snap.dailyPages[0].reflection).toBe('시작');
      expect(snap.dailyPages[0].meals.breakfast.description).toBe('김치볶음밥');
      expect(snap.dailyPages[0].meals.breakfast.calories).toBe(480);
    });
  });

  // ─────────────────────────── quantity 컬럼 — 본체 저장 ───────────────────────────

  describe('quantity — 본체 컬럼이 정수로 그대로 저장', () => {
    it('quantity 미지정 시 default 1, 지정 시 그대로 저장', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });
      // 미지정 — schema default 적용
      const o1 = await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, status: 'cancelled' }),
      });
      // 지정
      const o2 = await integrationPrisma.order.create({
        data: buildOrder({ projectId: project.id, quantity: 7 }),
      });

      const refetched1 = await integrationPrisma.order.findUnique({
        where: { id: o1.id },
      });
      const refetched2 = await integrationPrisma.order.findUnique({
        where: { id: o2.id },
      });
      expect(refetched1!.quantity).toBe(1);
      expect(refetched2!.quantity).toBe(7);
    });
  });
});
