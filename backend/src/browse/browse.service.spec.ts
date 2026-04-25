import { Test } from '@nestjs/testing';
import { BrowseService } from './browse.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';

/**
 * Browse 서비스 1차 패스 spec — happy + 핵심 예외(INVALID_MONTH_FORMAT·PROJECT_NOT_FOUND).
 * 단순 조회 도메인이라 errors.spec 분리는 생략 — 모든 분기를 본 파일에서 다룬다.
 *
 * Prisma mock: 사용하는 메서드만 jest.fn 으로 노출.
 */
describe('unit: BrowseService', () => {
  let service: BrowseService;
  let prisma: any;

  const projectRow = { id: 'cuid_p1' };

  beforeEach(async () => {
    prisma = {
      project: {
        findFirst: jest.fn(),
      },
      dailyEntry: {
        findMany: jest.fn(),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        BrowseService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(BrowseService);
  });

  // ─────────────────────────── happy path ───────────────────────────

  describe('happy path', () => {
    it('해당 월의 DailyEntry 들에서 date 만 추출해 오름차순 YYYY-MM-DD 배열로 반환', async () => {
      prisma.project.findFirst.mockResolvedValue(projectRow);
      // DB orderBy:asc 가 정렬을 책임지므로 mock 도 이미 정렬된 상태로 넘긴다
      prisma.dailyEntry.findMany.mockResolvedValue([
        { date: new Date('2026-04-01T00:00:00.000Z') },
        { date: new Date('2026-04-03T00:00:00.000Z') },
        { date: new Date('2026-04-04T00:00:00.000Z') },
        { date: new Date('2026-04-20T00:00:00.000Z') },
      ]);

      const res = await service.getCalendar('cuid_p1', '2026-04');

      expect(res).toEqual({
        month: '2026-04',
        daysWithRecords: [
          '2026-04-01',
          '2026-04-03',
          '2026-04-04',
          '2026-04-20',
        ],
      });
      // 월 범위는 [2026-04-01, 2026-05-01) 로 잡혔는지 확인
      expect(prisma.dailyEntry.findMany).toHaveBeenCalledWith({
        where: {
          projectId: 'cuid_p1',
          deletedAt: null,
          date: {
            gte: new Date(Date.UTC(2026, 3, 1)),
            lt: new Date(Date.UTC(2026, 4, 1)),
          },
        },
        select: { date: true },
        orderBy: { date: 'asc' },
      });
    });

    it('기록이 없는 달은 빈 배열을 반환 (month 는 그대로 에코)', async () => {
      prisma.project.findFirst.mockResolvedValue(projectRow);
      prisma.dailyEntry.findMany.mockResolvedValue([]);

      const res = await service.getCalendar('cuid_p1', '2026-12');

      expect(res).toEqual({ month: '2026-12', daysWithRecords: [] });
      // 12월 → [2026-12-01, 2027-01-01)
      expect(prisma.dailyEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            date: {
              gte: new Date(Date.UTC(2026, 11, 1)),
              lt: new Date(Date.UTC(2027, 0, 1)),
            },
          }),
        }),
      );
    });
  });

  // ─────────────────────────── INVALID_MONTH_FORMAT ───────────────────────────

  describe('INVALID_MONTH_FORMAT (400)', () => {
    it('YYYY-MM 형식이 아니면 거부 — 프로젝트 조회 전에 막힘', async () => {
      await expect(service.getCalendar('cuid_p1', '2026/04')).rejects.toMatchObject({
        code: ErrorCode.INVALID_MONTH_FORMAT,
      });
      expect(prisma.project.findFirst).not.toHaveBeenCalled();
      expect(prisma.dailyEntry.findMany).not.toHaveBeenCalled();
    });

    it('월 자릿수는 맞지만 1~12 범위 밖이면 거부 (예: 2026-13)', async () => {
      await expect(service.getCalendar('cuid_p1', '2026-13')).rejects.toMatchObject({
        code: ErrorCode.INVALID_MONTH_FORMAT,
      });
    });

    it('월이 00 이면 거부 (예: 2026-00)', async () => {
      await expect(service.getCalendar('cuid_p1', '2026-00')).rejects.toMatchObject({
        code: ErrorCode.INVALID_MONTH_FORMAT,
      });
    });

    it('빈 문자열도 형식 위반', async () => {
      await expect(service.getCalendar('cuid_p1', '')).rejects.toMatchObject({
        code: ErrorCode.INVALID_MONTH_FORMAT,
      });
    });
  });

  // ─────────────────────────── PROJECT_NOT_FOUND ───────────────────────────

  describe('PROJECT_NOT_FOUND (404)', () => {
    it('projectId 미존재 또는 soft delete 시 404 — DailyEntry 조회까지 가지 않음', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(
        service.getCalendar('cuid_unknown', '2026-04'),
      ).rejects.toMatchObject({
        code: ErrorCode.PROJECT_NOT_FOUND,
      });
      // 프로젝트 검증은 deletedAt: null 조건과 함께 들어가야 함
      expect(prisma.project.findFirst).toHaveBeenCalledWith({
        where: { id: 'cuid_unknown', deletedAt: null },
        select: { id: true },
      });
      expect(prisma.dailyEntry.findMany).not.toHaveBeenCalled();
    });
  });
});
