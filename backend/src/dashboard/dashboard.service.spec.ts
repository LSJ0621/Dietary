import { Test } from '@nestjs/testing';
import { OrderStatus, ProjectStatus } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Dashboard 서비스 1차 패스 spec — 3 분기(active/completed/empty) + 자동 전이.
 * 조회 전용이라 RED-first 비즈니스 규칙은 분기 판정 + metrics 계산.
 *
 * Prisma mock: project / dailyEntry / order 메서드만 jest.fn 으로 노출.
 */
describe('unit: DashboardService', () => {
  let service: DashboardService;
  let prisma: any;

  // 활성 프로젝트 픽스처 — 2026-02-01 ~ 2026-04-30 (89일)
  const activeProject = {
    id: 'cuid_active',
    name: '2026 봄 다이어트',
    startDate: new Date('2026-02-01T00:00:00.000Z'),
    endDate: new Date('2026-04-30T00:00:00.000Z'),
    status: ProjectStatus.active,
    coverImagePath: 'data/images/cover-spring.jpg',
    createdAt: new Date('2026-01-25T00:00:00.000Z'),
    updatedAt: new Date('2026-01-25T00:00:00.000Z'),
    deletedAt: null,
  };

  const completedProject = {
    ...activeProject,
    id: 'cuid_completed',
    name: '2025 겨울 다이어트',
    startDate: new Date('2025-11-01T00:00:00.000Z'),
    endDate: new Date('2026-01-31T00:00:00.000Z'),
    status: ProjectStatus.completed,
  };

  beforeEach(async () => {
    prisma = {
      project: {
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      dailyEntry: {
        findMany: jest.fn(),
      },
      order: {
        count: jest.fn(),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(DashboardService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ─────────────────────────── 자동 종료 lazy 전이 ───────────────────────────

  describe('자동 종료 lazy — 분기 판정 전 호출', () => {
    beforeEach(() => {
      // 오늘 = 2026-05-01 → activeProject(endDate 2026-04-30) 은 만료 후보
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-05-01T12:00:00.000Z'));
    });

    it('endDate < today 인 active 들을 일괄 completed 로 전이한 뒤 분기를 판정한다', async () => {
      // 자동 전이가 끝났다고 가정하면 활성 프로젝트는 없음 → completed 로 빠질 것
      prisma.project.findFirst
        .mockResolvedValueOnce(null) // 활성 조회 — 없음
        .mockResolvedValueOnce({ ...completedProject }); // 가장 최근 종료
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      // updateMany 가 분기 판정 전에 호출되었는지 확인
      expect(prisma.project.updateMany).toHaveBeenCalledWith({
        where: {
          status: ProjectStatus.active,
          deletedAt: null,
          endDate: { lt: new Date(Date.UTC(2026, 4, 1)) },
        },
        data: { status: ProjectStatus.completed },
      });
      expect(res.state).toBe('completed');
    });
  });

  // ─────────────────────────── state = "active" ───────────────────────────

  describe('state="active" — 활성 프로젝트 존재', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T12:00:00.000Z'));
    });

    it('전체 metrics 를 계산해서 반환한다 — 체중·streak·진행률·chart + BE-H1·H2·H4', async () => {
      prisma.project.findFirst.mockResolvedValueOnce(activeProject);

      // 4일 연속(4/22~4/25) + 그 전(4/19, 4/15) 비연속 — streak = 4
      // 체중: 4/15=70, 4/19=null(체중 없음), 4/22=68.5, 4/25=65.20
      // 오늘=4/25 → 마지막 entry 와 일치 → recordedToday=true
      prisma.dailyEntry.findMany.mockResolvedValue([
        {
          date: new Date('2026-04-15T00:00:00.000Z'),
          weight: 70.0,
        },
        {
          date: new Date('2026-04-19T00:00:00.000Z'),
          weight: null,
        },
        {
          date: new Date('2026-04-22T00:00:00.000Z'),
          weight: 68.5,
        },
        {
          date: new Date('2026-04-23T00:00:00.000Z'),
          weight: null,
        },
        {
          date: new Date('2026-04-24T00:00:00.000Z'),
          weight: null,
        },
        {
          date: new Date('2026-04-25T00:00:00.000Z'),
          weight: 65.2,
        },
      ]);
      prisma.order.count.mockResolvedValue(0); // BE-H4 — 미처리 주문 없음

      const res = await service.getDashboard();

      expect(res).toEqual({
        state: 'active',
        project: {
          id: 'cuid_active',
          name: '2026 봄 다이어트',
          startDate: '2026-02-01',
          endDate: '2026-04-30',
          coverImagePath: 'data/images/cover-spring.jpg', // BE-H2
        },
        metrics: {
          currentWeight: 65.2,
          startWeight: 70.0,
          weightChange: -4.8,
          streak: 4, // 4/22~4/25 연속
          totalDays: 89, // 2026-02-01 ~ 2026-04-30
          recordedDays: 6,
          progressPercentage: 6.74, // 6/89*100 = 6.7415..
          chart: [
            { date: '2026-04-15', weight: 70.0 },
            { date: '2026-04-22', weight: 68.5 },
            { date: '2026-04-25', weight: 65.2 },
          ],
          recordedToday: true, // BE-H1
        },
        hasUnprocessedOrder: false, // BE-H4
      });
    });

    it('체중 기록이 한 번도 없으면 currentWeight·startWeight·weightChange 는 null', async () => {
      prisma.project.findFirst.mockResolvedValueOnce(activeProject);
      prisma.dailyEntry.findMany.mockResolvedValue([
        { date: new Date('2026-04-25T00:00:00.000Z'), weight: null },
      ]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      if (res.state !== 'active') throw new Error('expected active');
      expect(res.metrics.currentWeight).toBeNull();
      expect(res.metrics.startWeight).toBeNull();
      expect(res.metrics.weightChange).toBeNull();
      expect(res.metrics.chart).toEqual([]);
      expect(res.metrics.recordedDays).toBe(1);
      expect(res.metrics.streak).toBe(1);
    });

    it('기록이 0개면 streak=0, recordedDays=0, progressPercentage=0', async () => {
      prisma.project.findFirst.mockResolvedValueOnce(activeProject);
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      if (res.state !== 'active') throw new Error('expected active');
      expect(res.metrics.streak).toBe(0);
      expect(res.metrics.recordedDays).toBe(0);
      expect(res.metrics.progressPercentage).toBe(0);
      expect(res.metrics.totalDays).toBe(89);
    });

    // ─────────── BE-H1·H2·H4 — 신규 필드 단위 검증 ───────────

    it('BE-H1 — 오늘 entry 가 없으면 recordedToday=false', async () => {
      prisma.project.findFirst.mockResolvedValueOnce(activeProject);
      // 오늘=4/25 — entries 에 4/25 없음
      prisma.dailyEntry.findMany.mockResolvedValue([
        { date: new Date('2026-04-23T00:00:00.000Z'), weight: 68.0 },
        { date: new Date('2026-04-24T00:00:00.000Z'), weight: null },
      ]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      if (res.state !== 'active') throw new Error('expected active');
      expect(res.metrics.recordedToday).toBe(false);
    });

    it('BE-H2 — coverImagePath 가 null 이면 응답에서도 null', async () => {
      prisma.project.findFirst.mockResolvedValueOnce({
        ...activeProject,
        coverImagePath: null,
      });
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      if (res.state !== 'active') throw new Error('expected active');
      expect(res.project.coverImagePath).toBeNull();
    });

    it('BE-H4 — pending|processing 주문이 1개 이상이면 hasUnprocessedOrder=true', async () => {
      prisma.project.findFirst.mockResolvedValueOnce(activeProject);
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(2);

      const res = await service.getDashboard();

      if (res.state !== 'active') throw new Error('expected active');
      expect(res.hasUnprocessedOrder).toBe(true);
      // count 쿼리는 본 활성 프로젝트의 미완 상태로 한정
      expect(prisma.order.count).toHaveBeenCalledWith({
        where: {
          projectId: 'cuid_active',
          deletedAt: null,
          status: { in: [OrderStatus.pending, OrderStatus.processing] },
        },
      });
    });
  });

  // ─────────────────────────── state = "completed" ───────────────────────────

  describe('state="completed" — 활성 X, 최근 종료 프로젝트 O', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T12:00:00.000Z'));
    });

    it('처리 미완 주문이 없으면 completed 분기 — totalRecordedDays·weightChange·hasUnprocessedOrder=false', async () => {
      // 1) 활성 없음, 2) 최근 종료 1건
      prisma.project.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(completedProject);

      prisma.dailyEntry.findMany.mockResolvedValue([
        { date: new Date('2025-11-01T00:00:00.000Z'), weight: 73.2 },
        { date: new Date('2025-11-15T00:00:00.000Z'), weight: 71.5 },
        { date: new Date('2026-01-31T00:00:00.000Z'), weight: 70.0 },
      ]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      expect(res).toEqual({
        state: 'completed',
        project: {
          id: 'cuid_completed',
          name: '2025 겨울 다이어트',
          startDate: '2025-11-01',
          endDate: '2026-01-31',
          // BE-H2(case B) — completed 픽스처가 active 와 같은 coverImagePath를 상속
          coverImagePath: 'data/images/cover-spring.jpg',
          totalRecordedDays: 3,
          weightChange: -3.2,
        },
        hasUnprocessedOrder: false,
      });

      // 처리 미완 주문 카운트는 pending/processing + deletedAt:null 만 잡아야 한다
      expect(prisma.order.count).toHaveBeenCalledWith({
        where: {
          projectId: 'cuid_completed',
          deletedAt: null,
          status: { in: [OrderStatus.pending, OrderStatus.processing] },
        },
      });
    });

    it('가장 최근 종료를 endDate desc 로 1건 가져온다', async () => {
      prisma.project.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(completedProject);
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      await service.getDashboard();

      // 두 번째 findFirst 호출이 종료 프로젝트를 가져오는 호출
      expect(prisma.project.findFirst).toHaveBeenNthCalledWith(2, {
        where: { status: ProjectStatus.completed, deletedAt: null },
        orderBy: { endDate: 'desc' },
      });
    });

    it('체중 기록이 없으면 weightChange 는 null', async () => {
      prisma.project.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(completedProject);
      prisma.dailyEntry.findMany.mockResolvedValue([
        { date: new Date('2025-12-01T00:00:00.000Z'), weight: null },
      ]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      if (res.state !== 'completed') throw new Error('expected completed');
      expect(res.project.weightChange).toBeNull();
      expect(res.project.totalRecordedDays).toBe(1);
    });

    // BE-H2(case B 분기) — completed 응답에도 표지 흡수.
    // FR-L2-O02 자동 주문 제안 카드의 "지난 [책 제목]" 옆 책 표지 썸네일 노출 근거.
    it('BE-H2(case B) — coverImagePath 가 string 이면 응답에도 그대로 노출', async () => {
      prisma.project.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          ...completedProject,
          coverImagePath: 'data/images/cover-winter.jpg',
        });
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      if (res.state !== 'completed') throw new Error('expected completed');
      expect(res.project.coverImagePath).toBe('data/images/cover-winter.jpg');
    });

    it('BE-H2(case B) — coverImagePath 가 null 이면 응답에서도 null', async () => {
      prisma.project.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...completedProject, coverImagePath: null });
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      const res = await service.getDashboard();

      if (res.state !== 'completed') throw new Error('expected completed');
      expect(res.project.coverImagePath).toBeNull();
    });

    it('처리 미완 주문이 있으면 empty 로 폴백 (docs §"분기 판정 로직" 2번)', async () => {
      // 활성 없음 → 최근 종료 있음 → but 미완 주문 1건 → empty
      prisma.project.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(completedProject);
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(1);

      const res = await service.getDashboard();

      expect(res).toEqual({ state: 'empty' });
    });
  });

  // ─────────────────────────── state = "empty" ───────────────────────────

  describe('state="empty" — 프로젝트 0개', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T12:00:00.000Z'));
    });

    it('활성·종료 둘 다 없으면 { state: "empty" } 만 반환', async () => {
      prisma.project.findFirst
        .mockResolvedValueOnce(null) // active
        .mockResolvedValueOnce(null); // completed

      const res = await service.getDashboard();

      expect(res).toEqual({ state: 'empty' });
      // metrics 계산을 위해 dailyEntry 를 조회할 일이 없어야 한다
      expect(prisma.dailyEntry.findMany).not.toHaveBeenCalled();
    });
  });
});
