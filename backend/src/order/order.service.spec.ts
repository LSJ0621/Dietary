import { Test } from '@nestjs/testing';
import { OrderStatus, Prisma, ProjectStatus } from '@prisma/client';
import { OrderService } from './order.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';

/**
 * Order 서비스 1차 패스 spec — happy path + T1-5/T1-6/T1-7 + 4 비즈니스 422 + 404.
 * 예외 보강은 2차 패스 *.errors.spec.ts 로 분리.
 *
 * Prisma mock 전략: 도메인이 사용하는 메서드만 jest.fn 으로 노출.
 */
describe('unit: OrderService', () => {
  let service: OrderService;
  let prisma: any;

  // ─────────────────── 픽스처 ───────────────────

  const baseProject = {
    id: 'cuid_p1',
    name: '2026 봄 다이어트',
    startDate: new Date('2026-02-01T00:00:00.000Z'),
    endDate: new Date('2026-04-30T00:00:00.000Z'),
    status: ProjectStatus.active,
    coverImagePath: null,
    createdAt: new Date('2026-01-25T00:00:00.000Z'),
    updatedAt: new Date('2026-01-25T00:00:00.000Z'),
    deletedAt: null,
  };

  const entry1 = {
    id: 'cuid_e1',
    projectId: 'cuid_p1',
    date: new Date('2026-02-01T00:00:00.000Z'),
    weight: 70,
    reflection: '시작!',
    createdAt: new Date('2026-02-01T00:00:00.000Z'),
    updatedAt: new Date('2026-02-01T00:00:00.000Z'),
    deletedAt: null,
    meals: [
      {
        id: 'cuid_m1',
        dailyEntryId: 'cuid_e1',
        slot: 'breakfast',
        foodName: '김치볶음밥',
        imagePath: 'data/images/abc.jpg',
        carbs: 60,
        protein: 20,
        fat: 12.5,
        calories: 480,
        createdAt: new Date('2026-02-01T00:00:00.000Z'),
        updatedAt: new Date('2026-02-01T00:00:00.000Z'),
        deletedAt: null,
      },
    ],
  };

  const entry2 = {
    id: 'cuid_e2',
    projectId: 'cuid_p1',
    date: new Date('2026-04-30T00:00:00.000Z'),
    weight: 65.2,
    reflection: '끝!',
    createdAt: new Date('2026-04-30T00:00:00.000Z'),
    updatedAt: new Date('2026-04-30T00:00:00.000Z'),
    deletedAt: null,
    meals: [],
  };

  // 박제 후 DB 가 돌려준 Order row 모양 (snapshot 은 service 가 동일 객체를 넘긴다고 가정)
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
    snapshot: { fromDb: true }, // snapshot 캐스팅 동작 확인용 — toOrderResponse 는 인자로 받은 snapshot 을 쓴다
    createdAt: new Date('2026-04-25T01:00:00.000Z'),
    updatedAt: new Date('2026-04-25T01:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  });

  beforeEach(async () => {
    prisma = {
      project: { findFirst: jest.fn() },
      order: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        // BE-OU1 — status별 카운트 집계용
        groupBy: jest.fn().mockResolvedValue([]),
      },
      dailyEntry: { findMany: jest.fn() },
      // findAll 의 $transaction([count, findMany]) 호출 형태를 단순 Promise.all 로 대체
      $transaction: jest
        .fn()
        .mockImplementation((queries: Promise<unknown>[]) => Promise.all(queries)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        OrderService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(OrderService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ─────────────────────────── create — happy ───────────────────────────

  describe('create — happy path', () => {
    it('snapshot 박제 + cover/summary 만 노출하는 사용자 응답 반환', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null); // 처리 미완 없음
      prisma.dailyEntry.findMany.mockResolvedValue([entry1, entry2]);

      // service 가 buildSnapshot 결과를 그대로 반환받는다고 가정 — DB 가 echo
      prisma.order.create.mockImplementation(async ({ data }: any) =>
        buildOrderRow({ snapshot: data.snapshot }),
      );

      const res = await service.create({
        projectId: 'cuid_p1',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
      });

      // 응답 스키마 — 사용자 시점은 cover + summary 만 (docs §1)
      expect(res.id).toBe('cuid_o1');
      expect(res.status).toBe('pending');
      expect(res.rangeStart).toBe('2026-02-01');
      expect(res.rangeEnd).toBe('2026-04-30');
      expect(res.cover.title).toBe('2026 봄 다이어트');
      expect(res.cover.period).toBe('2026.02.01 ~ 2026.04.30');
      expect(res.cover.startWeight).toBe(70);
      expect(res.cover.endWeight).toBe(65.2);
      expect(res.summary.totalRecordedDays).toBe(2);
      expect(res.summary.weightChange).toBe(-4.8);
      expect(res.summary.averageCalories).toBe(480);
      // 사용자 응답에는 dailyPages 미노출 (docs §"snapshot 노출 정책")
      expect(res).not.toHaveProperty('dailyPages');
      // weightSeries 미노출
      expect(res.summary).not.toHaveProperty('weightSeries');

      // create 에 넘긴 snapshot 이 docs §3 구조와 일치하는지 검증 — T1-6 핵심
      const passed = prisma.order.create.mock.calls[0][0].data.snapshot;
      expect(passed.orderMetadata.projectId).toBe('cuid_p1');
      expect(passed.orderMetadata.orderRange).toEqual({
        startDate: '2026-02-01',
        endDate: '2026-04-30',
      });
      expect(passed.bookStructure.sections).toEqual(['cover', 'dailyPages', 'summary']);
      // meals 는 4슬롯 고정 키 객체 (배열 X)
      expect(passed.dailyPages[0].meals).toMatchObject({
        breakfast: expect.objectContaining({
          photoSourcePath: 'data/images/abc.jpg',
          description: '김치볶음밥',
        }),
        lunch: null,
        dinner: null,
        snack: null,
      });
      // 상태 정보는 snapshot 에 절대 포함되지 않음 (ERD §3.1)
      expect(passed.orderMetadata).not.toHaveProperty('status');
      expect(passed.orderMetadata).not.toHaveProperty('processingAt');
      expect(passed.orderMetadata).not.toHaveProperty('completedAt');
      expect(passed.orderMetadata).not.toHaveProperty('cancelledAt');
    });
  });

  // ─────────────────────────── quantity — 본체 컬럼 ───────────────────────────

  describe('quantity — 주문 수량 본체 컬럼', () => {
    it('dto.quantity 값을 그대로 DB.create 에 전달, 응답에도 노출', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null);
      prisma.dailyEntry.findMany.mockResolvedValue([entry1]);
      prisma.order.create.mockImplementation(async ({ data }: any) =>
        buildOrderRow({ snapshot: data.snapshot, quantity: data.quantity }),
      );

      const res = await service.create({
        projectId: 'cuid_p1',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
        quantity: 5,
      });

      expect(res.quantity).toBe(5);
      const passed = prisma.order.create.mock.calls[0][0].data;
      expect(passed.quantity).toBe(5);
      // snapshot 에는 절대 quantity 박제 X — 본체 컬럼 정책(ADR-0005)
      expect(passed.snapshot).not.toHaveProperty('quantity');
      expect(passed.snapshot.orderMetadata).not.toHaveProperty('quantity');
    });

    it('dto.quantity 생략 시 1로 폴백', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null);
      prisma.dailyEntry.findMany.mockResolvedValue([entry1]);
      prisma.order.create.mockImplementation(async ({ data }: any) =>
        buildOrderRow({ snapshot: data.snapshot, quantity: data.quantity }),
      );

      const res = await service.create({
        projectId: 'cuid_p1',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
      });

      expect(res.quantity).toBe(1);
      expect(prisma.order.create.mock.calls[0][0].data.quantity).toBe(1);
    });
  });

  // ─────────────────────────── summary nullability — 산출 불가 시 null ───────────────────────────

  describe('summary nullability — 박제 시점 산출 불가 케이스', () => {
    // 08-orders-user §5.7 요약 카드: "산출 불가 시 — 표시" 의도.
    // 0 fallback 은 시연 시 거짓 정보처럼 노출되므로 박제 시점에 null 로 결정한다.

    it('체중 기록 0건 — summary.weightChange 가 null', async () => {
      // entries 는 있되 모든 weight 가 null → 시작/마지막 체중 산출 불가
      const entryNoWeight = {
        ...entry1,
        weight: null,
        meals: [], // 끼니도 없게 두면 averageCalories 도 null 검증 가능
      };
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null);
      prisma.dailyEntry.findMany.mockResolvedValue([entryNoWeight]);
      prisma.order.create.mockImplementation(async ({ data }: any) =>
        buildOrderRow({ snapshot: data.snapshot }),
      );

      const res = await service.create({
        projectId: 'cuid_p1',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
      });

      expect(res.summary.weightChange).toBeNull();
      // 박제된 snapshot 본체도 null (불변·검증 단일 출처)
      const passed = prisma.order.create.mock.calls[0][0].data.snapshot;
      expect(passed.summary.weightChange).toBeNull();
    });

    it('끼니 0건 — summary.averageCalories·averageMacros 가 null', async () => {
      const entryNoMeal = { ...entry1, meals: [] };
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null);
      prisma.dailyEntry.findMany.mockResolvedValue([entryNoMeal]);
      prisma.order.create.mockImplementation(async ({ data }: any) =>
        buildOrderRow({ snapshot: data.snapshot }),
      );

      const res = await service.create({
        projectId: 'cuid_p1',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
      });

      // 끼니 0건이면 평균 자체를 산출할 수 없으므로 객체 전체를 null
      expect(res.summary.averageCalories).toBeNull();
      expect(res.summary.averageMacros).toBeNull();
      // 박제된 snapshot 본체도 동일
      const passed = prisma.order.create.mock.calls[0][0].data.snapshot;
      expect(passed.summary.averageCalories).toBeNull();
      expect(passed.summary.averageMacros).toBeNull();
    });
  });

  // ─────────────────────────── T1-6 snapshot 박제 ───────────────────────────

  describe('T1-6 — snapshot 박제 구조', () => {
    it('orderMetadata.createdAt 만 시간 정보 허용 (예외 화이트리스트)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null);
      prisma.dailyEntry.findMany.mockResolvedValue([entry1]);
      prisma.order.create.mockImplementation(async ({ data }: any) =>
        buildOrderRow({ snapshot: data.snapshot }),
      );

      await service.create({
        projectId: 'cuid_p1',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
      });

      const passed = prisma.order.create.mock.calls[0][0].data.snapshot;
      // ISO 8601 UTC 문자열
      expect(passed.orderMetadata.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
  });

  // ─────────────────────────── T1-7 처리 미완 유일성 ───────────────────────────

  describe('T1-7 — 처리 미완 부분 유니크', () => {
    it('이미 pending/processing 주문 있으면 사전 검사로 UNFINISHED_ORDER_EXISTS(409)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      // pending 1건 존재
      prisma.order.findFirst.mockResolvedValue(buildOrderRow({ status: 'pending' }));

      await expect(
        service.create({
          projectId: 'cuid_p1',
          rangeStart: '2026-02-01',
          rangeEnd: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.UNFINISHED_ORDER_EXISTS });

      // 사전 검사에서 막혔으므로 create 는 호출되지 않아야 함
      expect(prisma.order.create).not.toHaveBeenCalled();
    });

    it('Prisma P2002 경합 → UNFINISHED_ORDER_EXISTS 폴백', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null);
      prisma.dailyEntry.findMany.mockResolvedValue([entry1]);

      const p2002 = new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        { code: 'P2002', clientVersion: '6.17.0' },
      );
      prisma.order.create.mockRejectedValue(p2002);

      await expect(
        service.create({
          projectId: 'cuid_p1',
          rangeStart: '2026-02-01',
          rangeEnd: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.UNFINISHED_ORDER_EXISTS });
    });
  });

  // ─────────────────────────── 비즈니스 422·404 ───────────────────────────

  describe('비즈니스 검증', () => {
    it('PROJECT_NOT_FOUND(404) — projectId 미존재', async () => {
      // INVALID_RANGE 검사를 먼저 통과시키기 위해 정상 범위 + null 프로젝트
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(
        service.create({
          projectId: 'missing',
          rangeStart: '2026-02-01',
          rangeEnd: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.PROJECT_NOT_FOUND });
    });

    it('INVALID_RANGE(422) — rangeEnd < rangeStart', async () => {
      await expect(
        service.create({
          projectId: 'cuid_p1',
          rangeStart: '2026-04-30',
          rangeEnd: '2026-02-01',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_RANGE });

      // INVALID_RANGE 가 가장 빠르게 떨어지므로 project.findFirst 도 호출 안 됨
      expect(prisma.project.findFirst).not.toHaveBeenCalled();
    });

    it('RANGE_OUT_OF_PROJECT(422) — 구간이 프로젝트 기간 밖', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.create({
          projectId: 'cuid_p1',
          rangeStart: '2026-01-01', // 프로젝트 시작일(02-01) 이전
          rangeEnd: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.RANGE_OUT_OF_PROJECT });
    });

    it('EMPTY_ORDER_RANGE(422) — 구간 내 활성 DailyEntry 0건', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.order.findFirst.mockResolvedValue(null);
      prisma.dailyEntry.findMany.mockResolvedValue([]); // 비어있음

      await expect(
        service.create({
          projectId: 'cuid_p1',
          rangeStart: '2026-02-01',
          rangeEnd: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.EMPTY_ORDER_RANGE });
    });
  });

  // ─────────────────────────── findAll — happy ───────────────────────────

  describe('findAll — happy path', () => {
    it('total/items({total, items, counts}) 형태로 반환 — projectName join + coverThumbnailPath 평면화 + cover/summary 제외', async () => {
      // BE-OU2 — snapshot 박제 표지를 list item으로 끌어올림. 카드별 N+1 회피.
      const snapshotWithCover = {
        cover: {
          title: '2026 봄 다이어트',
          period: '2026.02.01 ~ 2026.04.30',
          coverSourcePath: 'data/images/cover-spring.jpg',
          startWeight: 70,
          endWeight: 65.2,
        },
      };
      const orderWithProject = {
        ...buildOrderRow({ snapshot: snapshotWithCover }),
        project: { name: '2026 봄 다이어트' },
      };
      prisma.order.count.mockResolvedValue(1);
      prisma.order.findMany.mockResolvedValue([orderWithProject]);
      // BE-OU1 — status 별 카운트 (사용자 시점 4종) — 같은 응답에 집계
      prisma.order.groupBy.mockResolvedValue([
        { status: 'pending', _count: { _all: 1 } },
      ]);

      const res = await service.findAll({ limit: 20, offset: 0 });

      expect(res.total).toBe(1);
      expect(res.items[0]).toEqual({
        id: 'cuid_o1',
        projectId: 'cuid_p1',
        projectName: '2026 봄 다이어트',
        coverThumbnailPath: 'data/images/cover-spring.jpg',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
        quantity: 1,
        status: 'pending',
        createdAt: '2026-04-25T01:00:00.000Z',
      });
      // 목록은 cover/summary/*At 제외 (docs §2)
      expect(res.items[0]).not.toHaveProperty('cover');
      expect(res.items[0]).not.toHaveProperty('summary');
      expect(res.items[0]).not.toHaveProperty('processingAt');
      // BE-OU1 — counts 객체 (4종 모두 채움, 누락 시 0)
      expect(res.counts).toEqual({
        pending: 1,
        processing: 0,
        completed: 0,
        cancelled: 0,
      });
    });

    it('snapshot.cover.coverSourcePath 가 null/누락이면 coverThumbnailPath 도 null', async () => {
      const orderWithProject = {
        ...buildOrderRow({ snapshot: { cover: { coverSourcePath: null } } }),
        project: { name: '2026 봄 다이어트' },
      };
      prisma.order.count.mockResolvedValue(1);
      prisma.order.findMany.mockResolvedValue([orderWithProject]);
      prisma.order.groupBy.mockResolvedValue([]);

      const res = await service.findAll({ limit: 20, offset: 0 });
      expect(res.items[0].coverThumbnailPath).toBeNull();
    });

    it('counts — groupBy 결과를 4종 키로 정규화 (없는 상태는 0)', async () => {
      prisma.order.count.mockResolvedValue(3);
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.groupBy.mockResolvedValue([
        { status: 'pending', _count: { _all: 2 } },
        { status: 'completed', _count: { _all: 1 } },
      ]);

      const res = await service.findAll({ limit: 20, offset: 0 });
      expect(res.counts).toEqual({
        pending: 2,
        processing: 0,
        completed: 1,
        cancelled: 0,
      });
    });

    it('projectId·status 필터가 where 에 반영', async () => {
      prisma.order.count.mockResolvedValue(0);
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.groupBy.mockResolvedValue([]);

      await service.findAll({
        projectId: 'cuid_p1',
        status: OrderStatus.pending,
        limit: 20,
        offset: 0,
      });

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deletedAt: null,
            projectId: 'cuid_p1',
            status: 'pending',
          },
        }),
      );
    });

    it('counts 집계는 status 필터 무관 — 항상 같은 baseWhere(projectId만 적용)에서 산출', async () => {
      prisma.order.count.mockResolvedValue(0);
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.groupBy.mockResolvedValue([]);

      await service.findAll({
        projectId: 'cuid_p1',
        status: OrderStatus.pending, // 필터 적용 중
        limit: 20,
        offset: 0,
      });

      // BE-OU1 — counts는 칩 라벨에 4종 모두 보여야 하므로 status 필터를 제외한 baseWhere에서 집계
      expect(prisma.order.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          by: ['status'],
          where: { deletedAt: null, projectId: 'cuid_p1' },
        }),
      );
    });
  });

  // ─────────────────────────── findOne — happy/404 ───────────────────────────

  describe('findOne', () => {
    it('happy — Order 본체 + snapshot.cover + snapshot.summary 만 반환', async () => {
      const snapshot = {
        orderMetadata: {},
        bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
        cover: {
          title: '2026 봄 다이어트',
          period: '2026.02.01 ~ 2026.04.30',
          coverSourcePath: null,
          startWeight: 70,
          endWeight: 65.2,
        },
        dailyPages: [{ date: '2026-02-01', weight: 70, reflection: '시작!', meals: {} }],
        summary: {
          totalRecordedDays: 2,
          averageCalories: 480,
          averageMacros: { carbs: 60, protein: 20, fat: 12.5 },
          weightChange: -4.8,
          weightSeries: [{ date: '2026-02-01', weight: 70 }],
        },
      };
      prisma.order.findFirst.mockResolvedValue(buildOrderRow({ snapshot }));

      const res = await service.findOne('cuid_o1');

      expect(res.cover.startWeight).toBe(70);
      expect(res.summary.totalRecordedDays).toBe(2);
      // dailyPages·weightSeries 사용자 응답에서 제외
      expect(res).not.toHaveProperty('dailyPages');
      expect(res.summary).not.toHaveProperty('weightSeries');
    });

    it('ORDER_NOT_FOUND(404) — id 매치 실패', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toMatchObject({
        code: ErrorCode.ORDER_NOT_FOUND,
      });
    });
  });

  // ─────────────────────────── preview — happy ───────────────────────────

  describe('preview — happy path', () => {
    it('박제 X — DB order.create 호출 없이 cover/dailyPages/summary 반환', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findMany.mockResolvedValue([entry1, entry2]);

      const res = await service.preview({
        projectId: 'cuid_p1',
        rangeStart: '2026-02-01',
        rangeEnd: '2026-04-30',
      });

      // 미리보기는 절대 박제하지 않는다 (FR-L2-O05)
      expect(prisma.order.create).not.toHaveBeenCalled();

      expect(res.projectId).toBe('cuid_p1');
      expect(res.projectName).toBe('2026 봄 다이어트');
      expect(res.rangeStart).toBe('2026-02-01');
      expect(res.rangeEnd).toBe('2026-04-30');
      expect(res.cover.startWeight).toBe(70);
      expect(res.dailyPages).toHaveLength(2);
      // meals 4슬롯 고정 키
      expect(res.dailyPages[0].meals).toMatchObject({
        breakfast: expect.any(Object),
        lunch: null,
        dinner: null,
        snack: null,
      });
      expect(res.summary.weightSeries).toHaveLength(2);
    });

    it('preview 에서도 INVALID_RANGE(422) 거부', async () => {
      await expect(
        service.preview({
          projectId: 'cuid_p1',
          rangeStart: '2026-04-30',
          rangeEnd: '2026-02-01',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_RANGE });
    });

    it('preview — RANGE_OUT_OF_PROJECT(422)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.preview({
          projectId: 'cuid_p1',
          rangeStart: '2026-01-01',
          rangeEnd: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.RANGE_OUT_OF_PROJECT });
    });

    it('preview — PROJECT_NOT_FOUND(404)', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(
        service.preview({
          projectId: 'missing',
          rangeStart: '2026-02-01',
          rangeEnd: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.PROJECT_NOT_FOUND });
    });
  });

  // ─────────────────────────── T1-5 cancel 상태 머신 ───────────────────────────

  describe('T1-5 — cancel 상태 머신', () => {
    it('happy — pending → cancelled, cancelledAt = now()', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T05:00:00.000Z'));

      const validSnapshot = {
        orderMetadata: {},
        bookStructure: { sections: ['cover', 'dailyPages', 'summary'] },
        cover: {
          title: '2026 봄 다이어트',
          period: '2026.02.01 ~ 2026.04.30',
          coverSourcePath: null,
          startWeight: 70,
          endWeight: 65.2,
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
      prisma.order.findFirst.mockResolvedValue(
        buildOrderRow({ status: 'pending', snapshot: validSnapshot }),
      );
      prisma.order.update.mockImplementation(async ({ data }: any) =>
        buildOrderRow({
          status: 'cancelled',
          cancelledAt: data.cancelledAt,
          snapshot: validSnapshot,
        }),
      );

      const res = await service.cancel('cuid_o1');

      expect(res.status).toBe('cancelled');
      expect(res.cancelledAt).toBe('2026-04-25T05:00:00.000Z');
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'cuid_o1' },
        data: {
          status: 'cancelled',
          cancelledAt: new Date('2026-04-25T05:00:00.000Z'),
        },
      });
    });

    it.each(['processing', 'completed', 'cancelled'] as const)(
      '%s 상태에서 cancel 호출 시 INVALID_STATUS_TRANSITION(409)',
      async (status) => {
        prisma.order.findFirst.mockResolvedValue(buildOrderRow({ status }));

        await expect(service.cancel('cuid_o1')).rejects.toMatchObject({
          code: ErrorCode.INVALID_STATUS_TRANSITION,
        });
        expect(prisma.order.update).not.toHaveBeenCalled();
      },
    );

    it('cancel — ORDER_NOT_FOUND(404)', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(service.cancel('missing')).rejects.toMatchObject({
        code: ErrorCode.ORDER_NOT_FOUND,
      });
    });
  });
});
