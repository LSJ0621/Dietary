import './setup';
import { integrationPrisma } from './setup';
import { buildProject } from '../fixtures/project.factory';
import { buildOrder } from '../fixtures/order.factory';
import { AdminService } from '../../src/admin/admin.service';
import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Admin Dashboard 통합 테스트 — docs/api/06-admin.md §6.
 *
 * 의도:
 *  - KPI 카운트 5종(failedExportPending 포함)이 시드 데이터에 정확히 일치.
 *  - failedExportPending — pending + lastExportFailureCode NOT NULL 만 카운트.
 *  - weeklyTrend 정확히 7개 + 모양(date · pending · completed).
 *  - soft delete 가 모든 카운트에서 제외되는가.
 *  - 응답에 oldestPending 이 노출되지 않는다(none-of 회귀 검증).
 *
 * 시간대(Asia/Seoul) 정확성은 단위 헬퍼 + 본 통합 두 곳에서 모양만 보고,
 * 깊은 경계 검증은 단위 테스트에 맡긴다(통합은 DB 동작 위주).
 */
describe('integration: AdminService — getDashboard', () => {
  const adminService = new AdminService(
    integrationPrisma as unknown as PrismaService,
  );

  function makeSnapshot() {
    return {
      orderMetadata: {
        createdAt: '2026-04-25T01:00:00.000Z',
        projectId: 'cuid_p1',
        projectName: '대시보드 통합',
        projectPeriod: { startDate: '2026-02-01', endDate: '2026-04-30' },
        orderRange: { startDate: '2026-02-01', endDate: '2026-04-30' },
      },
      bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
      cover: {
        title: '대시보드 통합',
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

  it('빈 DB → kpi 5필드 모두 0 / weeklyTrend 7개 / oldestPending 미포함', async () => {
    const res = await adminService.getDashboard();

    expect(res.kpi).toEqual({
      todayPending: 0,
      totalPending: 0,
      totalProcessing: 0,
      thisWeekCompleted: 0,
      failedExportPending: 0,
    });
    expect((res as any).oldestPending).toBeUndefined(); // 응답 필드 비노출 회귀 방지
    expect(res.weeklyTrend).toHaveLength(7);
    for (const day of res.weeklyTrend) {
      expect(day.pending).toBe(0);
      expect(day.completed).toBe(0);
      expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('totalPending/totalProcessing 분리 + soft delete 제외', async () => {
    // Order partial unique 제약(pending/processing 프로젝트당 1건) 회피 — 프로젝트 4개 분리
    const projects = await Promise.all([
      integrationPrisma.project.create({
        data: buildProject({ name: 'p1', status: 'completed' }),
      }),
      integrationPrisma.project.create({
        data: buildProject({ name: 'p2', status: 'completed' }),
      }),
      integrationPrisma.project.create({
        data: buildProject({ name: 'p3', status: 'completed' }),
      }),
      integrationPrisma.project.create({
        data: buildProject({ name: 'p4', status: 'active' }),
      }),
    ]);

    // 활성 주문: pending 2건 (p1, p2), processing 1건 (p3)
    await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[0].id,
        status: 'pending',
        snapshot: makeSnapshot(),
      }),
    });
    await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[1].id,
        status: 'pending',
        snapshot: makeSnapshot(),
      }),
    });
    await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[2].id,
        status: 'processing',
        snapshot: makeSnapshot(),
      }),
    });

    // soft delete 된 pending — 카운트에서 제외돼야 함 (p4)
    const deleted = await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[3].id,
        status: 'pending',
        snapshot: makeSnapshot(),
      }),
    });
    await integrationPrisma.order.update({
      where: { id: deleted.id },
      data: { deletedAt: new Date() },
    });

    const res = await adminService.getDashboard();
    expect(res.kpi.totalPending).toBe(2);
    expect(res.kpi.totalProcessing).toBe(1);
  });

  it('failedExportPending — pending + lastExportFailureCode NOT NULL 만 카운트', async () => {
    // partial unique 제약 회피 — 각 주문마다 별개 프로젝트
    // 시드: pending 3건 (그 중 2건은 실패 마크), processing 1건 (실패 마크 있어도 pending 아니라 카운트 X)
    const projects = await Promise.all([
      integrationPrisma.project.create({
        data: buildProject({ name: 'pf1', status: 'completed' }),
      }),
      integrationPrisma.project.create({
        data: buildProject({ name: 'pf2', status: 'completed' }),
      }),
      integrationPrisma.project.create({
        data: buildProject({ name: 'pf3', status: 'completed' }),
      }),
      integrationPrisma.project.create({
        data: buildProject({ name: 'pf4', status: 'active' }),
      }),
    ]);

    // 실패 마크 있는 pending 2건
    await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[0].id,
        status: 'pending',
        snapshot: makeSnapshot(),
        lastExportFailureCode: 'EXPORT_FAILED',
        lastExportFailureAt: new Date(),
      }),
    });
    await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[1].id,
        status: 'pending',
        snapshot: makeSnapshot(),
        lastExportFailureCode: 'ORDER_NOT_FOUND',
        lastExportFailureAt: new Date(),
      }),
    });
    // 신규 pending 1건 (실패 마크 없음)
    await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[2].id,
        status: 'pending',
        snapshot: makeSnapshot(),
      }),
    });
    // processing + 실패 마크 — failedExportPending 카운트에서 제외 (status=pending 만)
    await integrationPrisma.order.create({
      data: buildOrder({
        projectId: projects[3].id,
        status: 'processing',
        snapshot: makeSnapshot(),
        lastExportFailureCode: 'EXPORT_FAILED',
        lastExportFailureAt: new Date(),
      }),
    });

    const res = await adminService.getDashboard();

    expect(res.kpi.totalPending).toBe(3);
    expect(res.kpi.failedExportPending).toBe(2); // 실패 마크 있는 pending 2건만
    expect(res.kpi.totalProcessing).toBe(1);
  });
});
