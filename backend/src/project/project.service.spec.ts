import { Test } from '@nestjs/testing';
import { Prisma, ProjectStatus } from '@prisma/client';
import * as fs from 'fs/promises';
import { ProjectService } from './project.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';

// fs/promises 모듈 자체를 mock — 디스크 IO 차단.
// happy spec의 다른 테스트는 fs를 호출하지 않으므로 모듈 mock 영향 없음.
jest.mock('fs/promises', () => ({
  mkdir: jest.fn(),
  writeFile: jest.fn(),
}));

/**
 * Project 서비스 1차 패스 spec — happy path + T1 시나리오 (RED-first).
 * 예외 시나리오 전체는 2차 패스 *.errors.spec.ts 로 분리.
 *
 * Prisma mock 전략: 도메인이 사용하는 메서드만 jest.fn 으로 노출.
 */
describe('unit: ProjectService', () => {
  let service: ProjectService;
  let prisma: any;

  // 한 프로젝트 row 픽스처 — 응답 매퍼가 요구하는 모든 필드 포함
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

  beforeEach(async () => {
    prisma = {
      project: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      dailyEntry: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      meal: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      // findAll의 latestOrderStatus 산출용 — projectId IN (...) 한 번의 raw query.
      // 03-history.md §11 BE-Hist-1: N+1 회피를 위해 groupBy 또는 raw로 일괄 조회.
      order: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      // $transaction 두 형태 모두 처리:
      //  - 배열: findAll 의 [count, findMany] → Promise.all
      //  - 콜백: update() cascade soft delete → 콜백을 prisma 자체로 호출
      $transaction: jest.fn().mockImplementation((arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (tx: unknown) => unknown)(prisma);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ProjectService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(ProjectService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ─────────────────────────── create — happy ───────────────────────────

  describe('create — happy path', () => {
    it('활성 프로젝트가 없으면 생성 후 응답 모양(YYYY-MM-DD·deletedAt/updatedAt 제외)으로 반환', async () => {
      prisma.project.findFirst.mockResolvedValue(null);
      prisma.project.create.mockResolvedValue(baseProject);

      const res = await service.create({
        name: '2026 봄 다이어트',
        startDate: '2026-02-01',
        endDate: '2026-04-30',
      });

      expect(res).toEqual({
        id: 'cuid_p1',
        name: '2026 봄 다이어트',
        startDate: '2026-02-01',
        endDate: '2026-04-30',
        status: 'active',
        coverImagePath: null,
        createdAt: '2026-01-25T00:00:00.000Z',
      });
      // 응답에서 항상 제외하는 필드 확인 (api/README §3.2)
      expect(res).not.toHaveProperty('deletedAt');
      expect(res).not.toHaveProperty('updatedAt');
    });
  });

  // ─────────────────────────── T1-1 활성 유일성 ───────────────────────────

  describe('T1-1 — 활성 프로젝트 유일성', () => {
    it('이미 활성 프로젝트가 있으면 사전 검사로 ACTIVE_PROJECT_ALREADY_EXISTS(409)', async () => {
      prisma.project.findFirst.mockResolvedValue({ ...baseProject });

      await expect(
        service.create({
          name: '두 번째',
          startDate: '2026-05-01',
          endDate: '2026-07-31',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.ACTIVE_PROJECT_ALREADY_EXISTS,
        // BusinessException — HttpException.getStatus() 가 409 반환
      });
      // 사전 검사에서 막혔으므로 create 는 호출되지 않아야 함
      expect(prisma.project.create).not.toHaveBeenCalled();
    });

    it('Prisma P2002 경합 → ACTIVE_PROJECT_ALREADY_EXISTS 폴백', async () => {
      // 사전 검사 통과한 척
      prisma.project.findFirst.mockResolvedValue(null);
      // 실제 create 시점에 다른 트랜잭션이 먼저 활성을 박은 경우 — 부분 유니크 인덱스가 P2002 던짐
      const p2002 = new Prisma.PrismaClientKnownRequestError(
        'Unique constraint failed',
        { code: 'P2002', clientVersion: '6.17.0' },
      );
      prisma.project.create.mockRejectedValue(p2002);

      await expect(
        service.create({
          name: '경합',
          startDate: '2026-02-01',
          endDate: '2026-04-30',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.ACTIVE_PROJECT_ALREADY_EXISTS });
    });
  });

  // ─────────────────────────── T1-2 자동 종료 lazy 전이 ───────────────────────────

  describe('T1-2 — 자동 종료 lazy 전이', () => {
    beforeEach(() => {
      // "오늘"을 2026-05-01 로 고정 → endDate 2026-04-30 은 과거가 됨
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-05-01T12:34:56.000Z'));
    });

    it('GET /projects/active — endDate < today 이면 completed 로 update 후 null 반환 (200)', async () => {
      // "활성 책 없음 = 정상 상태"라 더는 throw 하지 않는다 — null + lazy 전이만 검증.
      prisma.project.findFirst.mockResolvedValue(baseProject); // active + 어제 끝남
      prisma.project.update.mockResolvedValue({
        ...baseProject,
        status: ProjectStatus.completed,
      });

      const res = await service.findActive();

      expect(res).toBeNull();
      // 실제로 lazy 전이가 일어났는지 확인
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'cuid_p1' },
        data: { status: ProjectStatus.completed },
      });
    });

    it('GET /projects/:id — 활성이지만 endDate 지난 경우 completed 로 전이된 결과 반환', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.project.update.mockResolvedValue({
        ...baseProject,
        status: ProjectStatus.completed,
      });

      const res = await service.findOne('cuid_p1');

      expect(res.status).toBe('completed');
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'cuid_p1' },
        data: { status: ProjectStatus.completed },
      });
    });

    it('GET /projects — 목록 조회 시 endDate < today 인 active 들을 일괄 completed 로 전이', async () => {
      prisma.project.updateMany.mockResolvedValue({ count: 2 });
      prisma.project.count.mockResolvedValue(0);
      prisma.project.findMany.mockResolvedValue([]);

      await service.findAll({ limit: 20, offset: 0 });

      expect(prisma.project.updateMany).toHaveBeenCalledWith({
        where: {
          status: ProjectStatus.active,
          deletedAt: null,
          // 2026-05-01 UTC 자정
          endDate: { lt: new Date(Date.UTC(2026, 4, 1)) },
        },
        data: { status: ProjectStatus.completed },
      });
    });
  });

  // ─────────────────────────── findActive — happy ───────────────────────────

  describe('findActive — happy path', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T00:00:00.000Z'));
    });

    it('활성 프로젝트가 있고 종료일 미도달이면 그대로 반환', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      const res = await service.findActive();

      // findActive 가 nullable 시그니처라 좁히기 후 검증
      expect(res).not.toBeNull();
      expect(res!.id).toBe('cuid_p1');
      expect(res!.status).toBe('active');
      // lazy 전이 트리거 안 됨
      expect(prisma.project.update).not.toHaveBeenCalled();
    });

    it('활성 프로젝트가 없으면 200 + null (콘솔 노이즈 제거 — 정상 상태)', async () => {
      // 첫 진입·종료 직후·새 책 시작 전은 "활성 없음 = 정상".
      // 더는 NO_ACTIVE_PROJECT throw 하지 않고 null 을 반환해야 한다 (RED-first).
      prisma.project.findFirst.mockResolvedValue(null);

      const res = await service.findActive();

      expect(res).toBeNull();
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── findAll — happy ───────────────────────────

  describe('findAll — happy path', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T00:00:00.000Z'));
    });

    it('total 과 items({total, items}) 형태로 반환 — 응답 직렬화 적용', async () => {
      prisma.project.updateMany.mockResolvedValue({ count: 0 });
      prisma.project.count.mockResolvedValue(1);
      prisma.project.findMany.mockResolvedValue([baseProject]);
      prisma.order.findMany.mockResolvedValue([]);

      const res = await service.findAll({ limit: 20, offset: 0 });

      expect(res.total).toBe(1);
      expect(res.items).toHaveLength(1);
      expect(res.items[0].startDate).toBe('2026-02-01'); // YYYY-MM-DD
      expect(res.items[0]).not.toHaveProperty('deletedAt');
      // BE-Hist-1 — 모든 항목에 latestOrderStatus가 부여됨(주문 없으면 null).
      expect(res.items[0].latestOrderStatus).toBeNull();
    });
  });

  // ─────────────────────────── BE-Hist-1·2 — 종료 프로젝트 목록 보강 ───────────────────────────

  /**
   * docs/screens/03-history.md §11 + README §5 D3:
   *  - BE-Hist-1: 응답 각 항목에 `latestOrderStatus`(가장 최근 주문 상태 또는 null) 추가.
   *               N+1 회피 — 한 번의 order.findMany로 projectId IN (…) 일괄 조회.
   *  - BE-Hist-2: status=completed 조회 시 정렬은 endDate desc 박제(클라이언트 sort 의존 제거).
   */
  describe('findAll — status=completed 보강 (BE-Hist-1·2)', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T00:00:00.000Z'));
    });

    const projectA = {
      ...baseProject,
      id: 'cuid_pA',
      status: ProjectStatus.completed,
      endDate: new Date('2026-04-30T00:00:00.000Z'),
    };
    const projectB = {
      ...baseProject,
      id: 'cuid_pB',
      status: ProjectStatus.completed,
      endDate: new Date('2026-03-31T00:00:00.000Z'),
    };
    const projectC = {
      ...baseProject,
      id: 'cuid_pC',
      status: ProjectStatus.completed,
      endDate: new Date('2026-02-28T00:00:00.000Z'),
    };

    it('BE-Hist-2 — status=completed 조회 시 endDate desc 정렬을 prisma 쿼리에 박제', async () => {
      prisma.project.updateMany.mockResolvedValue({ count: 0 });
      prisma.project.count.mockResolvedValue(3);
      prisma.project.findMany.mockResolvedValue([projectA, projectB, projectC]);

      await service.findAll({
        status: ProjectStatus.completed,
        limit: 12,
        offset: 0,
      });

      // findMany 호출의 orderBy가 endDate desc 인지 검증 — 클라이언트 sort 의존 제거(D3)
      expect(prisma.project.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: ProjectStatus.completed,
            deletedAt: null,
          }),
          orderBy: { endDate: 'desc' },
          take: 12,
          skip: 0,
        }),
      );
    });

    it('BE-Hist-1 — 응답 각 항목에 latestOrderStatus 부여 (없으면 null)', async () => {
      prisma.project.updateMany.mockResolvedValue({ count: 0 });
      prisma.project.count.mockResolvedValue(3);
      prisma.project.findMany.mockResolvedValue([projectA, projectB, projectC]);

      // projectA: completed 주문 1건(가장 최근). projectB: pending. projectC: 주문 0건.
      // service 구현은 한 번의 order.findMany로 projectId IN [A,B,C] 일괄 조회.
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'o_a1',
          projectId: 'cuid_pA',
          status: 'completed',
          createdAt: new Date('2026-04-20T00:00:00.000Z'),
        },
        {
          id: 'o_b1',
          projectId: 'cuid_pB',
          status: 'pending',
          createdAt: new Date('2026-04-15T00:00:00.000Z'),
        },
      ]);

      const res = await service.findAll({
        status: ProjectStatus.completed,
        limit: 12,
        offset: 0,
      });

      expect(res.items).toHaveLength(3);
      const byId = Object.fromEntries(res.items.map((p) => [p.id, p]));
      expect(byId['cuid_pA'].latestOrderStatus).toBe('completed');
      expect(byId['cuid_pB'].latestOrderStatus).toBe('pending');
      // 주문이 0건인 프로젝트는 명시적으로 null
      expect(byId['cuid_pC'].latestOrderStatus).toBeNull();
    });

    it('BE-Hist-1 — N+1 회피: 페이지 N개여도 order 조회는 1회 (projectId IN ...)', async () => {
      prisma.project.updateMany.mockResolvedValue({ count: 0 });
      prisma.project.count.mockResolvedValue(3);
      prisma.project.findMany.mockResolvedValue([projectA, projectB, projectC]);
      prisma.order.findMany.mockResolvedValue([]);

      await service.findAll({
        status: ProjectStatus.completed,
        limit: 12,
        offset: 0,
      });

      // 카드 N개여도 order 조회는 단 1회 — N+1 회귀 방지
      expect(prisma.order.findMany).toHaveBeenCalledTimes(1);
      // where절에 projectId IN (조회된 3건) 이 들어가야 함
      const call = prisma.order.findMany.mock.calls[0][0];
      expect(call.where.deletedAt).toBeNull();
      expect(call.where.projectId).toEqual({
        in: ['cuid_pA', 'cuid_pB', 'cuid_pC'],
      });
    });

    it('같은 프로젝트에 주문 여러 건이면 가장 최근 createdAt 의 status 사용', async () => {
      prisma.project.updateMany.mockResolvedValue({ count: 0 });
      prisma.project.count.mockResolvedValue(1);
      prisma.project.findMany.mockResolvedValue([projectA]);

      // 같은 projectA 에 주문 3건 — 최신은 cancelled.
      // service는 createdAt desc로 받아 첫 매칭만 사용.
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'o_new',
          projectId: 'cuid_pA',
          status: 'cancelled',
          createdAt: new Date('2026-04-25T00:00:00.000Z'),
        },
        {
          id: 'o_mid',
          projectId: 'cuid_pA',
          status: 'completed',
          createdAt: new Date('2026-04-15T00:00:00.000Z'),
        },
        {
          id: 'o_old',
          projectId: 'cuid_pA',
          status: 'pending',
          createdAt: new Date('2026-04-01T00:00:00.000Z'),
        },
      ]);

      const res = await service.findAll({
        status: ProjectStatus.completed,
        limit: 12,
        offset: 0,
      });

      expect(res.items[0].latestOrderStatus).toBe('cancelled');
    });

    it('빈 페이지(items 0건)면 order 조회를 생략 — IN ([]) 호출 회피', async () => {
      prisma.project.updateMany.mockResolvedValue({ count: 0 });
      prisma.project.count.mockResolvedValue(0);
      prisma.project.findMany.mockResolvedValue([]);

      await service.findAll({
        status: ProjectStatus.completed,
        limit: 12,
        offset: 0,
      });

      // items 0건이면 order.findMany 호출도 0회 — 불필요 쿼리 차단
      expect(prisma.order.findMany).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── findOne — happy ───────────────────────────

  describe('findOne — happy path', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T00:00:00.000Z'));
    });

    it('활성 프로젝트(종료일 미도달) 조회', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      const res = await service.findOne('cuid_p1');

      expect(res.id).toBe('cuid_p1');
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── update — happy ───────────────────────────

  describe('update — happy path', () => {
    it('이름만 갱신 (기간 미변경 시 dailyEntry 검사 생략)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.project.update.mockResolvedValue({
        ...baseProject,
        name: '봄 v2',
      });

      const res = await service.update('cuid_p1', { name: '봄 v2' });

      expect(res.name).toBe('봄 v2');
      // 기간 미변경 → 고아화 검사 건너뜀 (findMany 도 호출되면 안 됨)
      expect(prisma.dailyEntry.findFirst).not.toHaveBeenCalled();
      expect(prisma.dailyEntry.findMany).not.toHaveBeenCalled();
    });

    it('기간 축소 시 confirmShrinkDeletes=true면 고아 기록을 cascade soft delete하고 프로젝트 기간을 갱신한다', async () => {
      // 기존 프로젝트 조회
      prisma.project.findFirst.mockResolvedValue(baseProject);
      // 새 범위(2-10 ~ 4-20) 밖 고아 3건
      prisma.dailyEntry.findMany.mockResolvedValue([
        { id: 'd1', date: new Date('2026-02-03T00:00:00.000Z') },
        { id: 'd2', date: new Date('2026-02-05T00:00:00.000Z') },
        { id: 'd3', date: new Date('2026-04-25T00:00:00.000Z') },
      ]);
      prisma.meal.updateMany.mockResolvedValue({ count: 4 });
      prisma.dailyEntry.updateMany.mockResolvedValue({ count: 3 });
      prisma.project.update.mockResolvedValue({
        ...baseProject,
        startDate: new Date('2026-02-10T00:00:00.000Z'),
        endDate: new Date('2026-04-20T00:00:00.000Z'),
      });

      const res = await service.update('cuid_p1', {
        startDate: '2026-02-10',
        endDate: '2026-04-20',
        confirmShrinkDeletes: true,
      });

      // 응답 매핑 검증
      expect(res.startDate).toBe('2026-02-10');
      expect(res.endDate).toBe('2026-04-20');

      // 트랜잭션 콜백 형태로 한 번 호출됨
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(typeof prisma.$transaction.mock.calls[0][0]).toBe('function');

      // cascade 호출 검증 — meal 먼저, 그 다음 dailyEntry, 마지막에 project
      expect(prisma.meal.updateMany).toHaveBeenCalledWith({
        where: { dailyEntryId: { in: ['d1', 'd2', 'd3'] }, deletedAt: null },
        data: { deletedAt: expect.any(Date) },
      });
      expect(prisma.dailyEntry.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['d1', 'd2', 'd3'] } },
        data: { deletedAt: expect.any(Date) },
      });

      // 호출 순서 — meal → dailyEntry → project
      const mealOrder = prisma.meal.updateMany.mock.invocationCallOrder[0];
      const entryOrder = prisma.dailyEntry.updateMany.mock.invocationCallOrder[0];
      const projectOrder = prisma.project.update.mock.invocationCallOrder[0];
      expect(mealOrder).toBeLessThan(entryOrder);
      expect(entryOrder).toBeLessThan(projectOrder);

      // 부모/자식 동일 deletedAt 타임스탬프 (ERD §4.3)
      const mealDeletedAt = prisma.meal.updateMany.mock.calls[0][0].data.deletedAt;
      const entryDeletedAt =
        prisma.dailyEntry.updateMany.mock.calls[0][0].data.deletedAt;
      expect(mealDeletedAt).toBe(entryDeletedAt);
    });

    it('고아 0건이면 confirmShrinkDeletes 값 무관하게 평소대로 update한다', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      // 새 범위 밖 고아 0건
      prisma.dailyEntry.findMany.mockResolvedValue([]);
      prisma.project.update.mockResolvedValue({
        ...baseProject,
        endDate: new Date('2026-04-20T00:00:00.000Z'),
      });

      const res = await service.update('cuid_p1', {
        endDate: '2026-04-20',
        confirmShrinkDeletes: true,
      });

      expect(res.endDate).toBe('2026-04-20');
      // cascade soft delete 미호출 — 고아가 없으므로
      expect(prisma.meal.updateMany).not.toHaveBeenCalled();
      expect(prisma.dailyEntry.updateMany).not.toHaveBeenCalled();
      // 트랜잭션 콜백도 사용 안 함 (평소 update 경로)
      expect(prisma.$transaction).not.toHaveBeenCalled();
      // 평소 update 1회만
      expect(prisma.project.update).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────── close — happy ───────────────────────────

  describe('close — happy path', () => {
    it('active 프로젝트를 completed 로 전이', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.project.update.mockResolvedValue({
        ...baseProject,
        status: ProjectStatus.completed,
      });

      const res = await service.close('cuid_p1');

      expect(res.status).toBe('completed');
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'cuid_p1' },
        data: { status: ProjectStatus.completed },
      });
    });
  });

  // ─────────────────────────── saveCoverImage — happy ───────────────────────────

  /**
   * 표지 이미지 임시 업로드 — 디스크 IO는 jest.spyOn으로 격리.
   * 이 describe 블록 안에서만 fs 모킹이 활성화되어 다른 테스트에 영향을 주지 않음.
   */
  describe('saveCoverImage — happy path', () => {
    const mkdirMock = fs.mkdir as jest.Mock;
    const writeFileMock = fs.writeFile as jest.Mock;

    beforeEach(() => {
      mkdirMock.mockReset().mockResolvedValue(undefined);
      writeFileMock.mockReset().mockResolvedValue(undefined);
      // Date.now() 결과를 고정해 파일명에서 timestamp 부분을 단정 가능하게
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-04-25T00:00:00.000Z'));
    });

    const buildFile = (
      overrides: Partial<Express.Multer.File> = {},
    ): Express.Multer.File =>
      ({
        fieldname: 'file',
        originalname: 'cover.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        buffer: Buffer.from('fake-image-bytes'),
        size: 16,
        ...overrides,
        // multer 가 채우는 나머지 필드는 사용하지 않으므로 cast 로 우회
      }) as Express.Multer.File;

    it('jpg 업로드 성공 → coverImagePath 반환 + data/images/covers/ 에 저장', async () => {
      const file = buildFile();

      const res = await service.saveCoverImage(file);

      // 응답 키는 docs/api/01-project.md §7 의 `coverImagePath`
      expect(res).toEqual({
        coverImagePath: expect.stringMatching(
          /^data\/images\/covers\/\d+-[0-9a-f]{8}\.jpg$/,
        ),
      });

      // 디렉토리 자동 생성 + 새 파일명으로 저장
      expect(mkdirMock).toHaveBeenCalledWith(
        expect.stringContaining('data'),
        { recursive: true },
      );
      expect(writeFileMock).toHaveBeenCalledTimes(1);
      const writtenPath = writeFileMock.mock.calls[0][0] as string;
      expect(writtenPath).toMatch(/data[\\/]images[\\/]covers[\\/]/);
    });

    it('png/webp 도 같은 정책으로 저장 — 응답 확장자가 MIME 과 일치', async () => {
      const png = await service.saveCoverImage(
        buildFile({ mimetype: 'image/png' }),
      );
      const webp = await service.saveCoverImage(
        buildFile({ mimetype: 'image/webp' }),
      );

      expect(png.coverImagePath).toMatch(/\.png$/);
      expect(webp.coverImagePath).toMatch(/\.webp$/);
    });
  });
});
