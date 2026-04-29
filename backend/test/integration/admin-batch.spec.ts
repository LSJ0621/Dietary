import './setup';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';
import { buildOrder } from '../fixtures/order.factory';
import { AdminService } from '../../src/admin/admin.service';
import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Admin batch 통합 테스트 — docs/api/06-admin.md §5.
 *
 * 의도:
 *  - 단위 mock 으로는 "실패 건의 원래 상태가 보존되는가" · "snapshot 이 mutation 되지 않는가"
 *    같은 DB 진실을 확정 불가. 통합 레이어에서 실제 row 변화를 검증.
 *  - 부분 성공 정책(트랜잭션 X) — 한 건이 실패해도 나머지는 정상 전이.
 *  - ADR-0005 — 상태 전이 후에도 snapshot 컬럼 mutation X.
 */
describe('integration: AdminService — startProcessingBatch', () => {
  // PrismaClient 와 PrismaService 는 구조적으로 호환 — 캐스팅으로 service 생성
  const adminService = new AdminService(
    integrationPrisma as unknown as PrismaService,
  );

  /** 4슬롯 고정 키 + 이미지 없음(null) 인 최소 snapshot */
  function makeSnapshot() {
    return {
      orderMetadata: {
        createdAt: '2026-04-25T01:00:00.000Z',
        projectId: 'cuid_p1',
        projectName: '통합 테스트',
        projectPeriod: { startDate: '2026-02-01', endDate: '2026-04-30' },
        orderRange: { startDate: '2026-02-01', endDate: '2026-04-30' },
      },
      bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
      cover: {
        title: '통합 테스트',
        period: '2026.02.01 ~ 2026.04.30',
        coverSourcePath: null,
        startWeight: null,
        endWeight: null,
      },
      dailyPages: [],
      summary: {
        totalRecordedDays: 0,
        averageCalories: 0,
        averageMacros: { carbs: 0, protein: 0, fat: 0 },
        weightChange: 0,
        weightSeries: [],
      },
    };
  }

  describe('부분 성공 — DB 진실 검증', () => {
    it('pending+cancelled+없음 섞임 → pending 만 processing 으로 전이, 나머지는 원래 상태 보존', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject({ name: '통합 테스트' }),
      });

      const pendingOrder = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'pending',
          snapshot: makeSnapshot(),
        }),
      });
      const cancelledOrder = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'cancelled',
          snapshot: makeSnapshot(),
        }),
      });

      const res = await adminService.startProcessingBatch([
        pendingOrder.id,
        cancelledOrder.id,
        'cuid_does_not_exist',
      ]);

      // 응답 분리 — 성공 1건, 실패 2건
      expect(res.success).toHaveLength(1);
      expect(res.success[0].id).toBe(pendingOrder.id);
      expect(res.success[0].status).toBe('processing');
      expect(res.failed).toHaveLength(2);

      // DB 진실 — pending 건은 processing 으로, cancelled 건은 그대로
      const pendingAfter = await integrationPrisma.order.findUnique({
        where: { id: pendingOrder.id },
      });
      const cancelledAfter = await integrationPrisma.order.findUnique({
        where: { id: cancelledOrder.id },
      });
      expect(pendingAfter?.status).toBe('processing');
      expect(pendingAfter?.processingAt).not.toBeNull();
      expect(cancelledAfter?.status).toBe('cancelled');
      expect(cancelledAfter?.processingAt).toBeNull();
    });

    it('snapshot 불변(ADR-0005) — 상태 전이 후에도 snapshot 컬럼은 그대로', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });
      const original = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'pending',
          snapshot: makeSnapshot(),
        }),
      });

      await adminService.startProcessingBatch([original.id]);

      const after = await integrationPrisma.order.findUnique({
        where: { id: original.id },
      });
      // snapshot 객체가 통째로 동일한지 — JSON 비교
      expect(after?.snapshot).toEqual(original.snapshot);
    });

    it('soft delete 된 주문은 ORDER_NOT_FOUND 로 failed', async () => {
      const project = await integrationPrisma.project.create({
        data: buildProject(),
      });
      const deleted = await integrationPrisma.order.create({
        data: buildOrder({
          projectId: project.id,
          status: 'pending',
          snapshot: makeSnapshot(),
        }),
      });
      await integrationPrisma.order.update({
        where: { id: deleted.id },
        data: { deletedAt: new Date() },
      });

      const res = await adminService.startProcessingBatch([deleted.id]);
      expect(res.success).toEqual([]);
      expect(res.failed).toHaveLength(1);
      expect(res.failed[0].errorCode).toBe('ORDER_NOT_FOUND');
    });
  });
});
