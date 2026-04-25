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
      },
      // findAll 의 $transaction([count, findMany]) 호출 형태를 단순 Promise.all 로 대체
      $transaction: jest
        .fn()
        .mockImplementation((queries: Promise<unknown>[]) => Promise.all(queries)),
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

    it('GET /projects/active — endDate < today 이면 completed 로 update 후 NO_ACTIVE_PROJECT(404)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject); // active + 어제 끝남
      prisma.project.update.mockResolvedValue({
        ...baseProject,
        status: ProjectStatus.completed,
      });

      await expect(service.findActive()).rejects.toMatchObject({
        code: ErrorCode.NO_ACTIVE_PROJECT,
      });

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

      expect(res.id).toBe('cuid_p1');
      expect(res.status).toBe('active');
      // lazy 전이 트리거 안 됨
      expect(prisma.project.update).not.toHaveBeenCalled();
    });

    it('활성 프로젝트가 없으면 NO_ACTIVE_PROJECT(404)', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(service.findActive()).rejects.toMatchObject({
        code: ErrorCode.NO_ACTIVE_PROJECT,
      });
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

      const res = await service.findAll({ limit: 20, offset: 0 });

      expect(res.total).toBe(1);
      expect(res.items).toHaveLength(1);
      expect(res.items[0].startDate).toBe('2026-02-01'); // YYYY-MM-DD
      expect(res.items[0]).not.toHaveProperty('deletedAt');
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
      // 기간 미변경 → 고아화 검사 건너뜀
      expect(prisma.dailyEntry.findFirst).not.toHaveBeenCalled();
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
