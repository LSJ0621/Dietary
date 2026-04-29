import { Test } from '@nestjs/testing';
import { OrderStatus } from '@prisma/client';
import { AdminService } from './admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';

/**
 * Admin 서비스 1차 패스 spec — happy path + T1-5 상태 머신 매트릭스(Admin 절반).
 *
 * Admin 책임 (docs/api/06-admin.md · ERD §5.2):
 *  - GET /admin/orders          — 목록 (status·sort·limit·offset)
 *  - GET /admin/orders/:id      — 상세 (snapshot 전체 노출)
 *  - PATCH .../start-processing — pending → processing, processingAt = now()
 *  - PATCH .../complete         — processing → completed, completedAt = now()
 *
 * 사용자 시점(05)의 cancel 은 OrderService 가 책임. Admin 은 손대지 않는다.
 *
 * Prisma mock 전략: 도메인이 사용하는 메서드만 jest.fn 으로 노출.
 */
describe('unit: AdminService', () => {
  let service: AdminService;
  let prisma: any;

  // ─────────────────── 픽스처 ───────────────────

  // snapshot 전체 노출 검증용 — orderMetadata · cover · dailyPages · summary 모두 포함
  const fullSnapshot = {
    orderMetadata: {
      createdAt: '2026-04-25T01:00:00.000Z',
      projectId: 'cuid_p1',
      projectName: '2026 봄 다이어트',
      projectPeriod: { startDate: '2026-02-01', endDate: '2026-04-30' },
      orderRange: { startDate: '2026-02-01', endDate: '2026-04-30' },
    },
    bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
    cover: {
      title: '2026 봄 다이어트',
      period: '2026.02.01 ~ 2026.04.30',
      coverSourcePath: null,
      startWeight: 70,
      endWeight: 65.2,
    },
    dailyPages: [
      {
        date: '2026-02-01',
        weight: 70,
        reflection: '시작!',
        meals: {
          breakfast: {
            photoSourcePath: 'data/images/abc.jpg',
            description: '김치볶음밥',
            carbs: 60,
            protein: 20,
            fat: 12.5,
            calories: 480,
          },
          lunch: null,
          dinner: null,
          snack: null,
        },
      },
    ],
    summary: {
      totalRecordedDays: 1,
      averageCalories: 480,
      averageMacros: { carbs: 60, protein: 20, fat: 12.5 },
      weightChange: -4.8,
      weightSeries: [{ date: '2026-02-01', weight: 70 }],
    },
  };

  const buildOrderRow = (overrides: Partial<any> = {}) => ({
    id: 'cuid_o1',
    projectId: 'cuid_p1',
    rangeStart: new Date('2026-02-01T00:00:00.000Z'),
    rangeEnd: new Date('2026-04-30T00:00:00.000Z'),
    quantity: 1,
    status: OrderStatus.pending,
    processingAt: null,
    completedAt: null,
    cancelledAt: null,
    snapshot: fullSnapshot,
    createdAt: new Date('2026-04-25T01:00:00.000Z'),
    updatedAt: new Date('2026-04-25T01:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  });

  beforeEach(async () => {
    prisma = {
      order: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        // BE-AD1 — status별 카운트 집계용
        groupBy: jest.fn().mockResolvedValue([]),
      },
      // findAll 의 $transaction([count, findMany]) 호출 형태를 단순 Promise.all 로 대체
      $transaction: jest
        .fn()
        .mockImplementation((queries: Promise<unknown>[]) => Promise.all(queries)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(AdminService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ─────────────────────────── findAll — happy ───────────────────────────

  describe('findAll — happy path', () => {
    it('total/items/counts 형태 + projectName join + cover/summary 제외', async () => {
      const orderWithProject = {
        ...buildOrderRow(),
        project: { name: '2026 봄 다이어트' },
      };
      prisma.order.count.mockResolvedValue(1);
      prisma.order.findMany.mockResolvedValue([orderWithProject]);
      // BE-AD1 — status별 집계 (사용자 시점 BE-OU1과 동일 패턴)
      prisma.order.groupBy.mockResolvedValue([
        { status: 'pending', _count: { _all: 1 } },
      ]);

      const res = await service.findAll({ limit: 20, offset: 0 });

      expect(res.total).toBe(1);
      expect(res.items[0]).toEqual({
        id: 'cuid_o1',
        projectId: 'cuid_p1',
        projectName: '2026 봄 다이어트',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
        quantity: 1,
        status: 'pending',
        createdAt: '2026-04-25T01:00:00.000Z',
        lastExportFailureCode: null,
        lastExportFailureAt: null,
      });
      // 목록은 snapshot/cover/summary/*At 제외 (docs §1)
      expect(res.items[0]).not.toHaveProperty('snapshot');
      expect(res.items[0]).not.toHaveProperty('cover');
      expect(res.items[0]).not.toHaveProperty('processingAt');
      // BE-AD1 — counts 객체 (4종 모두 채움, 누락 시 0)
      expect(res.counts).toEqual({
        pending: 1,
        processing: 0,
        completed: 0,
        cancelled: 0,
      });
    });

    it('counts — groupBy 결과를 4종 키로 정규화 (없는 상태는 0)', async () => {
      prisma.order.count.mockResolvedValue(8);
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.groupBy.mockResolvedValue([
        { status: 'pending', _count: { _all: 3 } },
        { status: 'processing', _count: { _all: 2 } },
        { status: 'completed', _count: { _all: 2 } },
        { status: 'cancelled', _count: { _all: 1 } },
      ]);

      const res = await service.findAll({ limit: 20, offset: 0 });
      expect(res.counts).toEqual({
        pending: 3,
        processing: 2,
        completed: 2,
        cancelled: 1,
      });
    });

    it('counts 집계는 status 필터 무관 — 항상 baseWhere(deletedAt만)에서 산출', async () => {
      prisma.order.count.mockResolvedValue(0);
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.groupBy.mockResolvedValue([]);

      await service.findAll({
        status: OrderStatus.processing,
        limit: 20,
        offset: 0,
      });

      // BE-AD1 — counts는 칩 라벨에 4종 모두 보여야 하므로 status 필터를 제외한 baseWhere에서 집계
      expect(prisma.order.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          by: ['status'],
          where: { deletedAt: null },
        }),
      );
    });

    it('status 필터 적용 + 기본 정렬 createdAt desc', async () => {
      prisma.order.count.mockResolvedValue(0);
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.groupBy.mockResolvedValue([]);

      await service.findAll({
        status: OrderStatus.processing,
        limit: 20,
        offset: 0,
      });

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: null, status: 'processing' },
          orderBy: { createdAt: 'desc' },
        }),
      );
    });

    it('sort=createdAt:asc 지정 시 orderBy 가 asc', async () => {
      prisma.order.count.mockResolvedValue(0);
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.groupBy.mockResolvedValue([]);

      await service.findAll({
        sort: 'createdAt:asc',
        limit: 20,
        offset: 0,
      });

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { createdAt: 'asc' } }),
      );
    });
  });

  // ─────────────────────────── findOne — happy/404 ───────────────────────────

  describe('findOne', () => {
    it('happy — Order 본체 + snapshot 전체 노출 (orderMetadata 포함)', async () => {
      prisma.order.findFirst.mockResolvedValue(buildOrderRow());

      const res = await service.findOne('cuid_o1');

      // Order 본체 평면화 필드
      expect(res.id).toBe('cuid_o1');
      expect(res.projectId).toBe('cuid_p1');
      expect(res.rangeStart).toBe('2026-02-01');
      expect(res.rangeEnd).toBe('2026-04-30');
      expect(res.quantity).toBe(1);
      expect(res.status).toBe('pending');
      expect(res.processingAt).toBeNull();
      expect(res.completedAt).toBeNull();
      expect(res.cancelledAt).toBeNull();
      expect(res.createdAt).toBe('2026-04-25T01:00:00.000Z');

      // snapshot 전체 노출 — 사용자 시점과의 결정적 차이
      expect(res.snapshot).toEqual(fullSnapshot);
      expect(res.snapshot.orderMetadata.projectName).toBe('2026 봄 다이어트');
      expect(res.snapshot.dailyPages).toHaveLength(1);
      expect(res.snapshot.summary.weightSeries).toHaveLength(1);

      // 사용자 시점처럼 cover/summary 를 top-level 로 따로 끌어내지 않는다 (docs §2)
      expect(res).not.toHaveProperty('cover');
      expect(res).not.toHaveProperty('summary');
    });

    it('ORDER_NOT_FOUND(404) — id 매치 실패', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toMatchObject({
        code: ErrorCode.ORDER_NOT_FOUND,
      });
    });

    it('soft delete 된 주문은 조회되지 않음 (deletedAt: null where 절)', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await service.findOne('cuid_o1').catch(() => {});

      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: { id: 'cuid_o1', deletedAt: null },
      });
    });
  });

  // ─────────────────────────── T1-5 startProcessing 상태 머신 ───────────────────────────

  describe('T1-5 — startProcessing 상태 머신', () => {
    it('happy — pending → processing, processingAt = now()', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T05:00:00.000Z'));

      prisma.order.findFirst.mockResolvedValue(buildOrderRow({ status: 'pending' }));
      prisma.order.update.mockImplementation(async ({ data }: any) =>
        buildOrderRow({
          status: 'processing',
          processingAt: data.processingAt,
        }),
      );

      const res = await service.startProcessing('cuid_o1');

      expect(res.status).toBe('processing');
      expect(res.processingAt).toBe('2026-04-25T05:00:00.000Z');
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'cuid_o1' },
        data: {
          status: 'processing',
          processingAt: new Date('2026-04-25T05:00:00.000Z'),
        },
      });
      // snapshot 은 손대지 않는다 (ADR-0005 불변성)
      expect(prisma.order.update.mock.calls[0][0].data).not.toHaveProperty('snapshot');
    });

    it.each(['processing', 'completed', 'cancelled'] as const)(
      '%s 상태에서 startProcessing 호출 시 INVALID_STATUS_TRANSITION(409)',
      async (status) => {
        prisma.order.findFirst.mockResolvedValue(buildOrderRow({ status }));

        await expect(service.startProcessing('cuid_o1')).rejects.toMatchObject({
          code: ErrorCode.INVALID_STATUS_TRANSITION,
        });
        expect(prisma.order.update).not.toHaveBeenCalled();
      },
    );

    it('startProcessing — ORDER_NOT_FOUND(404)', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(service.startProcessing('missing')).rejects.toMatchObject({
        code: ErrorCode.ORDER_NOT_FOUND,
      });
    });
  });

  // ─────────────────────────── T1-5 complete 상태 머신 ───────────────────────────

  describe('T1-5 — complete 상태 머신', () => {
    it('happy — processing → completed, completedAt = now()', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-26T09:00:00.000Z'));

      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({
          status: 'processing',
          processingAt: new Date('2026-04-25T05:00:00.000Z'),
        }),
      );
      prisma.order.update.mockImplementation(async ({ data }: any) =>
        buildOrderRow({
          status: 'completed',
          processingAt: new Date('2026-04-25T05:00:00.000Z'),
          completedAt: data.completedAt,
        }),
      );

      const res = await service.complete('cuid_o1');

      expect(res.status).toBe('completed');
      expect(res.completedAt).toBe('2026-04-26T09:00:00.000Z');
      expect(res.processingAt).toBe('2026-04-25T05:00:00.000Z');
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'cuid_o1' },
        data: {
          status: 'completed',
          completedAt: new Date('2026-04-26T09:00:00.000Z'),
        },
      });
      // snapshot 은 손대지 않는다 (ADR-0005)
      expect(prisma.order.update.mock.calls[0][0].data).not.toHaveProperty('snapshot');
    });

    it.each(['pending', 'completed', 'cancelled'] as const)(
      '%s 상태에서 complete 호출 시 INVALID_STATUS_TRANSITION(409)',
      async (status) => {
        prisma.order.findFirst.mockResolvedValue(buildOrderRow({ status }));

        await expect(service.complete('cuid_o1')).rejects.toMatchObject({
          code: ErrorCode.INVALID_STATUS_TRANSITION,
        });
        expect(prisma.order.update).not.toHaveBeenCalled();
      },
    );

    it('complete — ORDER_NOT_FOUND(404)', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(service.complete('missing')).rejects.toMatchObject({
        code: ErrorCode.ORDER_NOT_FOUND,
      });
    });

    it('snapshot 응답 노출 — 상태 전이 후에도 snapshot 전체가 응답에 포함', async () => {
      prisma.order.findFirst.mockResolvedValue(buildOrderRow({ status: 'processing' }));
      prisma.order.update.mockResolvedValue(
        buildOrderRow({
          status: 'completed',
          completedAt: new Date('2026-04-26T09:00:00.000Z'),
        }),
      );

      const res = await service.complete('cuid_o1');

      // Admin 시점 — PATCH 응답도 snapshot 전체 노출 (docs §4 응답 예시)
      expect(res.snapshot).toEqual(fullSnapshot);
      expect(res.snapshot.dailyPages[0].meals.breakfast?.photoSourcePath).toBe(
        'data/images/abc.jpg',
      );
    });
  });

  // ─────────────────────────── §5 startProcessingBatch happy ───────────────────────────

  describe('startProcessingBatch — happy path', () => {
    it('3건 모두 pending → success 3 / failed 0', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T05:00:00.000Z'));

      // findFirst 가 호출될 때마다 pending 주문을 id 별로 반환
      prisma.order.findFirst.mockImplementation(async ({ where }: any) =>
        buildOrderRow({ id: where.id, status: 'pending' }),
      );
      prisma.order.update.mockImplementation(async ({ where, data }: any) =>
        buildOrderRow({
          id: where.id,
          status: 'processing',
          processingAt: data.processingAt,
        }),
      );

      const res = await service.startProcessingBatch(['o1', 'o2', 'o3']);

      expect(res.success).toHaveLength(3);
      expect(res.failed).toEqual([]);
      // 모든 항목이 processing 상태로 응답
      for (const item of res.success) {
        expect(item.status).toBe('processing');
        expect(item.processingAt).toBe('2026-04-25T05:00:00.000Z');
      }
      // 트랜잭션으로 묶지 않음(부분 성공 정책) — $transaction 호출 X
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── §6 getDashboard happy ───────────────────────────

  describe('getDashboard — happy path', () => {
    it('kpi 5필드(failedExportPending 포함) + weeklyTrend(정확히 7개), oldestPending 미포함', async () => {
      // 단일 $transaction 안 7개 쿼리: count×5, findMany(created), findMany(completed)
      prisma.$transaction.mockResolvedValueOnce([
        2, // todayPending
        12, // totalPending
        5, // totalProcessing
        8, // thisWeekCompleted
        2, // failedExportPending
        [], // createdRows
        [], // completedRows
      ]);

      const res = await service.getDashboard();

      expect(res.kpi).toEqual({
        todayPending: 2,
        totalPending: 12,
        totalProcessing: 5,
        thisWeekCompleted: 8,
        failedExportPending: 2,
      });
      // oldestPending 응답 필드 비노출 회귀 방지
      expect((res as any).oldestPending).toBeUndefined();

      // weeklyTrend 정확히 7개, 각 항목 0/0 으로 채움
      expect(res.weeklyTrend).toHaveLength(7);
      for (const item of res.weeklyTrend) {
        expect(item.pending).toBe(0);
        expect(item.completed).toBe(0);
        expect(item.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    });
  });
});
