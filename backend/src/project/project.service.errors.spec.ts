import { Test } from '@nestjs/testing';
import { ProjectStatus } from '@prisma/client';
import * as fs from 'fs/promises';
import { ProjectService } from './project.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';

// fs/promises 모듈 mock — 어떤 케이스에서도 실제 디스크 IO 발생 금지.
jest.mock('fs/promises', () => ({
  mkdir: jest.fn(),
  writeFile: jest.fn(),
}));

/**
 * Project 서비스 2차 패스 — 예외 시나리오만 분리한 spec.
 * test-strategy.md §5 (2-패스 분리 정책): happy path 는 *.service.spec.ts,
 * 예외/에러 코드는 *.service.errors.spec.ts.
 *
 * 1차 패스 happy spec(`project.service.spec.ts`)은 절대 수정하지 않으며,
 * 본 파일은 docs/api/01-project.md 의 `code` 카탈로그를 1:1 로 검증한다.
 */
describe('unit: ProjectService — errors', () => {
  let service: ProjectService;
  let prisma: any;

  // happy spec 과 동일 픽스처 (격리 위해 복제)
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
      // BE-Hist-1 — findAll이 latestOrderStatus 산출용 order.findMany 호출 (errors spec은 happy 경로 무관).
      order: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      // 배열/콜백 두 형태 모두 지원 — happy spec 과 동일 패턴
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
    jest.restoreAllMocks();
  });

  // ─────────────────────────── INVALID_DATE_RANGE (400) ───────────────────────────

  describe('INVALID_DATE_RANGE (400)', () => {
    it('create — endDate < startDate 면 INVALID_DATE_RANGE 던지고 DB 호출 X', async () => {
      await expect(
        service.create({
          name: '역전 기간',
          startDate: '2026-04-30',
          endDate: '2026-02-01',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.INVALID_DATE_RANGE,
        // BusinessException — HttpException.getStatus() === 400
      });

      // 사이드 이펙트 검사 — 사전 검증에서 막혔으므로 어떤 prisma 메서드도 호출 X
      expect(prisma.project.findFirst).not.toHaveBeenCalled();
      expect(prisma.project.create).not.toHaveBeenCalled();
    });

    it('update — 신규 endDate < 기존 startDate 면 INVALID_DATE_RANGE', async () => {
      // 기존 프로젝트는 2026-02-01 ~ 2026-04-30
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        // endDate 만 1월로 당겨 startDate(기존 2/1)보다 작게
        service.update('cuid_p1', { endDate: '2026-01-15' }),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_DATE_RANGE });

      // 검증 실패 → update 미호출
      expect(prisma.project.update).not.toHaveBeenCalled();
    });

    it('update — 본문 안에서 endDate < startDate 가 함께 들어와도 INVALID_DATE_RANGE', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.update('cuid_p1', {
          startDate: '2026-06-01',
          endDate: '2026-05-01',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_DATE_RANGE });

      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── EMPTY_PATCH_BODY (400) ───────────────────────────

  describe('EMPTY_PATCH_BODY (400)', () => {
    it('PATCH 본문에 갱신 필드가 하나도 없으면 EMPTY_PATCH_BODY', async () => {
      await expect(service.update('cuid_p1', {})).rejects.toMatchObject({
        code: ErrorCode.EMPTY_PATCH_BODY,
      });

      // EMPTY 가드는 findFirst 보다 먼저 동작 — DB 조회조차 하지 않음
      expect(prisma.project.findFirst).not.toHaveBeenCalled();
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── PROJECT_ALREADY_CLOSED (409) ───────────────────────────

  describe('PROJECT_ALREADY_CLOSED (409)', () => {
    it('close — 이미 completed 상태면 PROJECT_ALREADY_CLOSED', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...baseProject,
        status: ProjectStatus.completed,
      });

      await expect(service.close('cuid_p1')).rejects.toMatchObject({
        code: ErrorCode.PROJECT_ALREADY_CLOSED,
      });

      // 상태 전이 시도 X — completed → completed 불필요한 update 호출 방지
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── RANGE_SHRINK_ORPHANS_RECORDS (422) ───────────────────────────

  describe('RANGE_SHRINK_ORPHANS_RECORDS (422)', () => {
    it('confirmShrinkDeletes 미지정 + 고아 발생 시 422 + affectedEntryCount/affectedDates 동봉', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      // 고아 후보 2건 — 새 범위(2-10 ~ 4-20) 바깥
      prisma.dailyEntry.findMany.mockResolvedValue([
        { id: 'd_a', date: new Date('2026-02-04T00:00:00.000Z') },
        { id: 'd_b', date: new Date('2026-02-05T00:00:00.000Z') },
      ]);

      await expect(
        service.update('cuid_p1', {
          startDate: '2026-02-10',
          endDate: '2026-04-20',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.RANGE_SHRINK_ORPHANS_RECORDS,
        extra: {
          affectedEntryCount: 2,
          affectedDates: ['2026-02-04', '2026-02-05'],
        },
      });

      // 확인 안 됐으니 cascade soft delete · update 모두 미호출
      expect(prisma.meal.updateMany).not.toHaveBeenCalled();
      expect(prisma.dailyEntry.updateMany).not.toHaveBeenCalled();
      expect(prisma.project.update).not.toHaveBeenCalled();
    });

    it('confirmShrinkDeletes=false 명시 + 고아 발생 시에도 동일하게 422', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findMany.mockResolvedValue([
        { id: 'd_a', date: new Date('2026-02-04T00:00:00.000Z') },
        { id: 'd_b', date: new Date('2026-02-05T00:00:00.000Z') },
      ]);

      await expect(
        service.update('cuid_p1', {
          startDate: '2026-02-10',
          endDate: '2026-04-20',
          confirmShrinkDeletes: false,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.RANGE_SHRINK_ORPHANS_RECORDS,
        extra: {
          affectedEntryCount: 2,
          affectedDates: ['2026-02-04', '2026-02-05'],
        },
      });

      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── 표지 업로드 — INVALID_FILE_TYPE / FILE_TOO_LARGE / VALIDATION_FAILED ───────────────────────────

  describe('saveCoverImage — file errors', () => {
    const mkdirMock = fs.mkdir as jest.Mock;
    const writeFileMock = fs.writeFile as jest.Mock;

    beforeEach(() => {
      // 어떤 케이스에서도 실제 디스크 IO 발생 안 하도록 미리 mock
      mkdirMock.mockReset().mockResolvedValue(undefined);
      writeFileMock.mockReset().mockResolvedValue(undefined);
    });

    const buildFile = (
      overrides: Partial<Express.Multer.File> = {},
    ): Express.Multer.File =>
      ({
        fieldname: 'file',
        originalname: 'cover.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        buffer: Buffer.from('payload'),
        size: 7,
        ...overrides,
      }) as Express.Multer.File;

    it('file 자체가 undefined → VALIDATION_FAILED (400)', async () => {
      await expect(service.saveCoverImage(undefined)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
      expect(writeFileMock).not.toHaveBeenCalled();
    });

    it('size 0 → VALIDATION_FAILED', async () => {
      await expect(
        service.saveCoverImage(
          buildFile({ size: 0, buffer: Buffer.alloc(0) }),
        ),
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
      expect(writeFileMock).not.toHaveBeenCalled();
    });

    it('허용되지 않은 MIME (image/gif) → INVALID_FILE_TYPE (400)', async () => {
      await expect(
        service.saveCoverImage(buildFile({ mimetype: 'image/gif' })),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_FILE_TYPE });
      expect(mkdirMock).not.toHaveBeenCalled();
      expect(writeFileMock).not.toHaveBeenCalled();
    });

    it('PDF 등 이미지가 아닌 MIME → INVALID_FILE_TYPE', async () => {
      await expect(
        service.saveCoverImage(buildFile({ mimetype: 'application/pdf' })),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_FILE_TYPE });
    });

    it('size > 10MB → FILE_TOO_LARGE (413)', async () => {
      // size 만 키우고 buffer 는 작은 값으로 — 실제 검증은 file.size 기준
      await expect(
        service.saveCoverImage(
          buildFile({ size: 10 * 1024 * 1024 + 1, mimetype: 'image/png' }),
        ),
      ).rejects.toMatchObject({ code: ErrorCode.FILE_TOO_LARGE });
      expect(writeFileMock).not.toHaveBeenCalled();
    });
  });
});
