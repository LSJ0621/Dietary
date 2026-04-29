import { Test } from '@nestjs/testing';
import { ProjectStatus } from '@prisma/client';
import { promises as fs } from 'fs';
import { DailyEntryService } from './daily-entry.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';

// 끼니 이미지 업로드 spec 에서 디스크 I/O 를 격리하려고 fs.promises 를 mock 한다.
// 다른 describe 는 fs 를 호출하지 않으므로 영향 없음.
jest.mock('fs', () => {
  const actual = jest.requireActual('fs');
  return {
    ...actual,
    promises: {
      ...actual.promises,
      mkdir: jest.fn().mockResolvedValue(undefined),
      writeFile: jest.fn().mockResolvedValue(undefined),
    },
  };
});

/**
 * DailyEntry 서비스 1차 패스 spec — happy path + T1 시나리오 (RED-first).
 * 예외 시나리오 전체는 2차 패스 *.errors.spec.ts 로 분리.
 *
 * Prisma mock 전략: 도메인이 사용하는 메서드만 jest.fn 으로 노출.
 * $transaction 은 콜백/배열 두 형태를 모두 처리하도록 분기 mock.
 */
describe('unit: DailyEntryService', () => {
  let service: DailyEntryService;
  let prisma: any;

  // 활성 프로젝트 — 기간 2026-02-01 ~ 2026-04-30
  const baseProject = {
    id: 'cuid_p1',
    name: '봄 다이어트',
    startDate: new Date('2026-02-01T00:00:00.000Z'),
    endDate: new Date('2026-04-30T00:00:00.000Z'),
    status: ProjectStatus.active,
    coverImagePath: null,
    createdAt: new Date('2026-01-25T00:00:00.000Z'),
    updatedAt: new Date('2026-01-25T00:00:00.000Z'),
    deletedAt: null,
  };

  // 한 DailyEntry — 응답 매퍼가 요구하는 필드 포함
  const baseEntry = {
    id: 'cuid_e1',
    projectId: 'cuid_p1',
    date: new Date('2026-04-20T00:00:00.000Z'),
    weight: 65.2,
    reflection: '회식이 있었다',
    createdAt: new Date('2026-04-20T13:00:00.000Z'),
    updatedAt: new Date('2026-04-20T13:00:00.000Z'),
    deletedAt: null,
  };

  // 한 Meal
  const baseMeal = {
    id: 'cuid_m1',
    dailyEntryId: 'cuid_e1',
    slot: 'breakfast' as const,
    foodName: '김치볶음밥',
    imagePath: 'data/images/abc.jpg',
    carbs: 60,
    protein: 20,
    fat: 12.5,
    calories: 480,
    createdAt: new Date('2026-04-20T13:00:00.000Z'),
    updatedAt: new Date('2026-04-20T13:00:00.000Z'),
    deletedAt: null,
  };

  beforeEach(async () => {
    prisma = {
      project: {
        findFirst: jest.fn(),
      },
      dailyEntry: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      meal: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      // 콜백 형태(upsert·remove)와 배열 형태(findAll) 모두 지원
      $transaction: jest.fn().mockImplementation((arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        DailyEntryService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(DailyEntryService);
  });

  // ─────────────────────────── upsertEntry — happy ───────────────────────────

  describe('upsertEntry — happy path', () => {
    it('신규 생성 — 응답 모양 준수, meals 포함, deletedAt 제외', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findFirst
        .mockResolvedValueOnce(null) // 사전 lookup — 없음
        .mockResolvedValueOnce({ ...baseEntry, meals: [baseMeal] }); // 재조회
      prisma.dailyEntry.create.mockResolvedValue(baseEntry);
      prisma.meal.findMany.mockResolvedValue([]);
      prisma.meal.create.mockResolvedValue(baseMeal);

      const res = await service.upsertEntry('cuid_p1', '2026-04-20', {
        weight: 65.2,
        reflection: '회식이 있었다',
        meals: [
          {
            slot: 'breakfast' as any,
            imagePath: 'data/images/abc.jpg',
            foodName: '김치볶음밥',
            carbs: 60,
            protein: 20,
            fat: 12.5,
            calories: 480,
          },
        ],
      });

      expect(res.id).toBe('cuid_e1');
      expect(res.date).toBe('2026-04-20'); // YYYY-MM-DD 직렬화
      expect(res.meals).toHaveLength(1);
      expect(res.meals[0].slot).toBe('breakfast');
      expect(res).not.toHaveProperty('deletedAt');
      // 본 자원에 한해 updatedAt 노출 (api/02 §"응답 스키마")
      expect(res.updatedAt).toBe('2026-04-20T13:00:00.000Z');
      expect(prisma.dailyEntry.create).toHaveBeenCalled();
    });

    it('T1-3 멱등 upsert — 같은 (projectId, date) 두 번째 호출은 update 경로로 분기', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      // 사전 lookup 에서 기존 row 발견 → update 경로
      prisma.dailyEntry.findFirst
        .mockResolvedValueOnce(baseEntry)
        .mockResolvedValueOnce({ ...baseEntry, weight: 64.8, meals: [] });
      prisma.dailyEntry.update.mockResolvedValue({ ...baseEntry, weight: 64.8 });

      await service.upsertEntry('cuid_p1', '2026-04-20', {
        weight: 64.8,
        reflection: '재시도',
      });

      // 새 row 가 만들어지지 않아야 한다 — 부분 유니크 충돌 자체 회피
      expect(prisma.dailyEntry.create).not.toHaveBeenCalled();
      expect(prisma.dailyEntry.update).toHaveBeenCalledWith({
        where: { id: 'cuid_e1' },
        data: { weight: 64.8, reflection: '재시도' },
      });
    });
  });

  // slot enum 위반(INVALID_SLOT 미명시)은 ValidationPipe → VALIDATION_FAILED 로 처리됨.
  // service 단위 spec 영역 밖이라 케이스 제거. e2e 차원에서 ValidationPipe 작동은 Project 도메인이 검증 완료.

  // ─────────────────────────── T1-4 끼니 슬롯 유일성 ───────────────────────────

  describe('T1-4 — 끼니 슬롯 본문 중복', () => {
    it('동일 slot 이 meals 에 두 번 포함되면 DUPLICATE_MEAL_SLOT(400)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.upsertEntry('cuid_p1', '2026-04-20', {
          meals: [
            { slot: 'breakfast' as any, foodName: 'A' },
            { slot: 'breakfast' as any, foodName: 'B' },
          ],
        }),
      ).rejects.toMatchObject({ code: ErrorCode.DUPLICATE_MEAL_SLOT });

      // 사전 거부 — DB 호출 없음
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────── EMPTY_ENTRY ───────────────────────────

  describe('EMPTY_ENTRY — 전체 빈 본문 거부 (FR-L1-D06)', () => {
    it('weight·reflection 미포함 + meals 빈 배열 → EMPTY_ENTRY(422)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.upsertEntry('cuid_p1', '2026-04-20', { meals: [] }),
      ).rejects.toMatchObject({ code: ErrorCode.EMPTY_ENTRY });
    });

    it('weight·reflection null + meals 모든 항목이 all-null → EMPTY_ENTRY', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.upsertEntry('cuid_p1', '2026-04-20', {
          weight: null,
          reflection: null,
          meals: [{ slot: 'breakfast' as any }], // 매크로·이미지·음식명 전부 미포함
        }),
      ).rejects.toMatchObject({ code: ErrorCode.EMPTY_ENTRY });
    });
  });

  // ─────────────────────────── DATE_OUT_OF_PROJECT_RANGE ───────────────────────────

  describe('DATE_OUT_OF_PROJECT_RANGE — 기간 밖 날짜 거부 (FR-L1-D07)', () => {
    it('date < startDate → 422', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.upsertEntry('cuid_p1', '2026-01-31', { weight: 60 }),
      ).rejects.toMatchObject({ code: ErrorCode.DATE_OUT_OF_PROJECT_RANGE });
    });

    it('date > endDate → 422', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.upsertEntry('cuid_p1', '2026-05-01', { weight: 60 }),
      ).rejects.toMatchObject({ code: ErrorCode.DATE_OUT_OF_PROJECT_RANGE });
    });

    it('경계값 — startDate / endDate 당일은 통과', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...baseEntry, meals: [] });
      prisma.dailyEntry.create.mockResolvedValue(baseEntry);

      await expect(
        service.upsertEntry('cuid_p1', '2026-02-01', { weight: 60 }),
      ).resolves.toBeDefined();
    });
  });

  // ─────────────────────────── PROJECT_NOT_FOUND ───────────────────────────

  describe('PROJECT_NOT_FOUND — 프로젝트 없음/소프트삭제', () => {
    it('upsert 호출 시 PROJECT_NOT_FOUND(404)', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(
        service.upsertEntry('missing', '2026-04-20', { weight: 60 }),
      ).rejects.toMatchObject({ code: ErrorCode.PROJECT_NOT_FOUND });
    });

    it('findOne / findAll / remove 모두 PROJECT_NOT_FOUND', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing', '2026-04-20')).rejects.toMatchObject({
        code: ErrorCode.PROJECT_NOT_FOUND,
      });
      await expect(service.findAll('missing', { limit: 20, offset: 0 })).rejects.toMatchObject({
        code: ErrorCode.PROJECT_NOT_FOUND,
      });
      await expect(service.remove('missing', '2026-04-20')).rejects.toMatchObject({
        code: ErrorCode.PROJECT_NOT_FOUND,
      });
    });
  });

  // ─────────────────────────── findAll — happy ───────────────────────────

  describe('findAll — happy path', () => {
    it('{ total, items } 형태 + items 는 mealCount + firstMeal 노출 (BE-H3/BE-P1)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.count.mockResolvedValue(1);
      // service 가 slot asc + take:1 로 가져온다고 가정 — mock 에 1건만 반환
      prisma.dailyEntry.findMany.mockResolvedValue([
        {
          ...baseEntry,
          _count: { meals: 3 },
          meals: [
            { slot: 'breakfast', imagePath: 'data/images/abc.jpg', foodName: '김치볶음밥' },
          ],
        },
      ]);

      const res = await service.findAll('cuid_p1', { limit: 20, offset: 0 });

      expect(res.total).toBe(1);
      expect(res.items[0].mealCount).toBe(3);
      expect(res.items[0].date).toBe('2026-04-20');
      // BE-H3/BE-P1 — 대표 끼니 정보(firstMeal)
      expect(res.items[0].firstMeal).toEqual({
        slot: 'breakfast',
        imagePath: 'data/images/abc.jpg',
        foodName: '김치볶음밥',
      });
      // 목록 항목에는 meals 본문이 없어야 함
      expect((res.items[0] as any).meals).toBeUndefined();
    });

    it('BE-H3/BE-P1 — 끼니가 0건이면 firstMeal=null', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.count.mockResolvedValue(1);
      prisma.dailyEntry.findMany.mockResolvedValue([
        { ...baseEntry, _count: { meals: 0 }, meals: [] },
      ]);

      const res = await service.findAll('cuid_p1', { limit: 20, offset: 0 });

      expect(res.items[0].firstMeal).toBeNull();
      expect(res.items[0].mealCount).toBe(0);
    });

    it('BE-H3/BE-P1 — Prisma include 옵션이 slot asc + take:1 로 호출된다 (DB 진실 검증은 통합)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.count.mockResolvedValue(0);
      prisma.dailyEntry.findMany.mockResolvedValue([]);

      await service.findAll('cuid_p1', { limit: 20, offset: 0 });

      expect(prisma.dailyEntry.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            meals: expect.objectContaining({
              where: { deletedAt: null },
              orderBy: { slot: 'asc' },
              take: 1,
              select: { slot: true, imagePath: true, foodName: true },
            }),
          }),
        }),
      );
    });
  });

  // ─────────────────────────── findOne — happy / not found ───────────────────────────

  describe('findOne — happy / not found', () => {
    it('해당 날짜 기록 + meals 반환', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findFirst.mockResolvedValue({
        ...baseEntry,
        meals: [baseMeal],
      });

      const res = await service.findOne('cuid_p1', '2026-04-20');

      // findOne 이 nullable 시그니처라 좁히기 후 검증
      expect(res).not.toBeNull();
      expect(res!.meals).toHaveLength(1);
      expect(res!.meals[0]).not.toHaveProperty('dailyEntryId');
      expect(res!.meals[0]).not.toHaveProperty('deletedAt');
    });

    it('기록 없으면 200 + null (그날 안 적은 게 정상 상태 — 콘솔 노이즈 제거)', async () => {
      // GET 분기에서 ENTRY_NOT_FOUND throw 폐지. 200 + null 로 EmptyDate 분기.
      // PUT/DELETE 의 ENTRY_NOT_FOUND 동작은 그대로 유지됨(아래 remove describe 참조).
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findFirst.mockResolvedValue(null);

      const res = await service.findOne('cuid_p1', '2026-04-20');

      expect(res).toBeNull();
    });

    it('잘못된 projectId 는 PROJECT_NOT_FOUND(404) 유지', async () => {
      // 책 ID 자체가 잘못된 경우는 여전히 404 — URL 오입력 시나리오라 의미 정합 유지.
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(
        service.findOne('cuid_does_not_exist', '2026-04-20'),
      ).rejects.toMatchObject({
        code: ErrorCode.PROJECT_NOT_FOUND,
      });
    });
  });

  // ─────────────────────────── remove — soft delete cascade ───────────────────────────

  describe('remove — soft delete + Meal cascade', () => {
    it('DailyEntry + 자식 Meal 모두 동일 deletedAt 으로 soft delete', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findFirst.mockResolvedValue(baseEntry);
      prisma.meal.updateMany.mockResolvedValue({ count: 2 });
      prisma.dailyEntry.update.mockResolvedValue({
        ...baseEntry,
        deletedAt: new Date(),
      });

      await service.remove('cuid_p1', '2026-04-20');

      // 두 호출 모두 일어났는지 — 동일 트랜잭션에서 동일 타임스탬프 (실제 값은 비교하지 않음)
      expect(prisma.meal.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { dailyEntryId: 'cuid_e1', deletedAt: null },
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
      expect(prisma.dailyEntry.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'cuid_e1' },
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
    });

    it('해당 날짜 기록 없으면 ENTRY_NOT_FOUND(404)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);
      prisma.dailyEntry.findFirst.mockResolvedValue(null);

      await expect(service.remove('cuid_p1', '2026-04-20')).rejects.toMatchObject({
        code: ErrorCode.ENTRY_NOT_FOUND,
      });
    });
  });

  // ─────────────────────────── saveMealImage — 끼니 이미지 업로드 ───────────────────────────

  describe('saveMealImage — 끼니 이미지 업로드 (docs/api/02 §5)', () => {
    // 합법 jpg 1KB. 실제 디스크 I/O 는 fs mock 으로 격리.
    const okFile = (over: Partial<Express.Multer.File> = {}): Express.Multer.File =>
      ({
        fieldname: 'file',
        originalname: 'meal.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('fake-jpg-bytes'),
        ...over,
      }) as unknown as Express.Multer.File;

    beforeEach(() => {
      (fs.mkdir as jest.Mock).mockClear();
      (fs.writeFile as jest.Mock).mockClear();
      (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
      (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
    });

    // ── happy path ──
    it('정상 — 새 파일명으로 디스크 저장 후 imagePath 반환 (Meal/DailyEntry update X)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      const res = await service.saveMealImage(
        'cuid_p1',
        '2026-04-20',
        'breakfast',
        okFile(),
      );

      // §5 응답 — `imagePath` 만 노출. data/images/ prefix + jpg 확장자 보장
      expect(res).toEqual({ imagePath: expect.stringMatching(/^data\/images\/2026-04-20-[0-9a-f]{16}\.jpg$/) });
      // §5 비즈니스 규칙 — 업로드는 Meal/DailyEntry row 를 만들지 않는다
      expect(prisma.dailyEntry.findFirst).not.toHaveBeenCalled();
      expect(prisma.meal.create).not.toHaveBeenCalled();
      expect(prisma.meal.update).not.toHaveBeenCalled();
      // README §3.5 — 디렉터리 생성 후 새 파일명으로 한 번만 write
      expect(fs.mkdir).toHaveBeenCalledTimes(1);
      expect(fs.writeFile).toHaveBeenCalledTimes(1);
    });

    it('webp/png 도 허용 — 확장자 매핑 일치', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      const r1 = await service.saveMealImage('cuid_p1', '2026-04-20', 'lunch', okFile({ mimetype: 'image/png' }));
      const r2 = await service.saveMealImage('cuid_p1', '2026-04-20', 'dinner', okFile({ mimetype: 'image/webp' }));

      expect(r1.imagePath.endsWith('.png')).toBe(true);
      expect(r2.imagePath.endsWith('.webp')).toBe(true);
    });

    it('동일 파일을 두 번 업로드해도 새 파일명이 부여된다 — 원본 덮어쓰기 금지(ADR-0005)', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      const a = await service.saveMealImage('cuid_p1', '2026-04-20', 'breakfast', okFile());
      const b = await service.saveMealImage('cuid_p1', '2026-04-20', 'breakfast', okFile());

      expect(a.imagePath).not.toBe(b.imagePath);
    });

    // ── 검증 분기 ──
    it('file 누락 → VALIDATION_FAILED(400) — §5 표 외 케이스의 폴백', async () => {
      await expect(
        service.saveMealImage('cuid_p1', '2026-04-20', 'breakfast', undefined),
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
      // 디스크/DB 어느 쪽도 닿지 않음
      expect(fs.writeFile).not.toHaveBeenCalled();
      expect(prisma.project.findFirst).not.toHaveBeenCalled();
    });

    it('허용되지 않는 MIME → INVALID_FILE_TYPE(400)', async () => {
      await expect(
        service.saveMealImage('cuid_p1', '2026-04-20', 'breakfast', okFile({ mimetype: 'application/pdf' })),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_FILE_TYPE });
      expect(fs.writeFile).not.toHaveBeenCalled();
    });

    it('10MB 초과 → FILE_TOO_LARGE(413) — service 가 limits 와 별개로 보강 검사', async () => {
      await expect(
        service.saveMealImage('cuid_p1', '2026-04-20', 'breakfast', okFile({ size: 10 * 1024 * 1024 + 1 })),
      ).rejects.toMatchObject({ code: ErrorCode.FILE_TOO_LARGE });
    });

    it('slot enum 외 값 → INVALID_SLOT(400) — URL 파라미터라 ValidationPipe 미적용', async () => {
      await expect(
        service.saveMealImage('cuid_p1', '2026-04-20', 'midnight', okFile()),
      ).rejects.toMatchObject({ code: ErrorCode.INVALID_SLOT });
      // slot 검증은 project 조회 이전이라 DB 호출 X
      expect(prisma.project.findFirst).not.toHaveBeenCalled();
    });

    it('PROJECT_NOT_FOUND(404) — 프로젝트 미존재/소프트삭제', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      await expect(
        service.saveMealImage('missing', '2026-04-20', 'breakfast', okFile()),
      ).rejects.toMatchObject({ code: ErrorCode.PROJECT_NOT_FOUND });
      expect(fs.writeFile).not.toHaveBeenCalled();
    });

    it('DATE_OUT_OF_PROJECT_RANGE(422) — 프로젝트 기간 밖 날짜', async () => {
      prisma.project.findFirst.mockResolvedValue(baseProject);

      await expect(
        service.saveMealImage('cuid_p1', '2026-01-31', 'breakfast', okFile()),
      ).rejects.toMatchObject({ code: ErrorCode.DATE_OUT_OF_PROJECT_RANGE });
      // 검증 실패 시 디스크 저장 일어나지 않아야 함
      expect(fs.writeFile).not.toHaveBeenCalled();
    });
  });
});
