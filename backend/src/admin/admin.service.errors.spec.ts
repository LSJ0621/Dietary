import { Test } from '@nestjs/testing';
import { OrderStatus } from '@prisma/client';
import { AdminService } from './admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';

/**
 * Admin 서비스 2차 패스 spec — ErrorCode 별 예외 시나리오 (test-strategy §5).
 *
 * 1차 패스(*.service.spec.ts) 가 happy + 매트릭스를 cover 하므로 본 파일은
 * 일괄 처리(부분 성공) 의 에러 분리 동작과 단건 ErrorCode 누락 케이스만 보강한다.
 *
 *  - startProcessingBatch:
 *      pending(성공) + cancelled(409) + 없음(404) + 이미 processing(409) 섞인 입력
 *      → success / failed 두 배열로 정확히 분리되어야 한다.
 */
describe('unit: AdminService — errors', () => {
  let service: AdminService;
  let prisma: any;

  const makeFullSnapshot = () => ({
    orderMetadata: {
      createdAt: '2026-04-25T01:00:00.000Z',
      projectId: 'cuid_p1',
      projectName: 'X',
      projectPeriod: { startDate: '2026-02-01', endDate: '2026-04-30' },
      orderRange: { startDate: '2026-02-01', endDate: '2026-04-30' },
    },
    bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
    cover: {
      title: 'X',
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
  });

  const buildOrderRow = (overrides: Partial<any> = {}) => ({
    id: 'cuid_o1',
    projectId: 'cuid_p1',
    rangeStart: new Date('2026-02-01T00:00:00.000Z'),
    rangeEnd: new Date('2026-04-30T00:00:00.000Z'),
    status: OrderStatus.pending,
    processingAt: null,
    completedAt: null,
    cancelledAt: null,
    snapshot: makeFullSnapshot(),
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
        groupBy: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest
        .fn()
        .mockImplementation((queries: Promise<unknown>[]) => Promise.all(queries)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [AdminService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = moduleRef.get(AdminService);
  });

  describe('startProcessingBatch — 부분 성공', () => {
    it('pending+cancelled+없음+processing 섞임 → success / failed 분리', async () => {
      // id 별로 다른 상태를 반환하도록 분기
      prisma.order.findFirst.mockImplementation(async ({ where }: any) => {
        if (where.id === 'p_ok') {
          return buildOrderRow({ id: 'p_ok', status: 'pending' });
        }
        if (where.id === 'c_cancel') {
          return buildOrderRow({ id: 'c_cancel', status: 'cancelled' });
        }
        if (where.id === 'p_proc') {
          return buildOrderRow({ id: 'p_proc', status: 'processing' });
        }
        // 'm_miss' 는 미존재 — soft delete 동등
        return null;
      });
      prisma.order.update.mockImplementation(async ({ where, data }: any) =>
        buildOrderRow({
          id: where.id,
          status: 'processing',
          processingAt: data.processingAt,
        }),
      );

      const res = await service.startProcessingBatch([
        'p_ok',
        'c_cancel',
        'm_miss',
        'p_proc',
      ]);

      // 성공: pending 한 건만
      expect(res.success).toHaveLength(1);
      expect(res.success[0].id).toBe('p_ok');
      expect(res.success[0].status).toBe('processing');

      // 실패: 3건. 각각 단건 호출이었다면 throw 됐을 ErrorCode
      expect(res.failed).toHaveLength(3);
      const failedById = new Map(res.failed.map((f) => [f.id, f]));
      expect(failedById.get('c_cancel')!.errorCode).toBe(
        ErrorCode.INVALID_STATUS_TRANSITION,
      );
      expect(failedById.get('m_miss')!.errorCode).toBe(
        ErrorCode.ORDER_NOT_FOUND,
      );
      expect(failedById.get('p_proc')!.errorCode).toBe(
        ErrorCode.INVALID_STATUS_TRANSITION,
      );
      // message 는 BusinessException.message 그대로 — 모달에 노출 가능한 한국어
      for (const f of res.failed) {
        expect(typeof f.message).toBe('string');
        expect(f.message.length).toBeGreaterThan(0);
      }
    });

    it('모두 실패해도 응답 자체는 200 — throw 하지 않음', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      const res = await service.startProcessingBatch(['x1', 'x2']);
      expect(res.success).toEqual([]);
      expect(res.failed).toHaveLength(2);
      for (const f of res.failed) {
        expect(f.errorCode).toBe(ErrorCode.ORDER_NOT_FOUND);
      }
    });

    it('알 수 없는 예외(Prisma 등)는 그대로 throw — 부분 성공이 운영 에러를 가리지 않음', async () => {
      prisma.order.findFirst.mockRejectedValue(new Error('DB connection lost'));

      await expect(service.startProcessingBatch(['x1'])).rejects.toThrow(
        'DB connection lost',
      );
    });
  });
});
