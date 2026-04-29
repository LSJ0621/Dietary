import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { randomBytes } from 'crypto';
import * as path from 'path';
import { DailyEntry, Meal, MealSlot, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';
import { BusinessException } from '../common/exceptions/business.exception';
import { PaginatedResponseDto } from '../common/dto/paginated-response.dto';
import {
  UpsertDailyEntryDto,
  UpsertMealDto,
} from './dto/upsert-daily-entry.dto';
import { ListEntriesQueryDto } from './dto/list-entries-query.dto';
import {
  DailyEntryResponseDto,
  DailyEntrySummaryDto,
  toDailyEntryResponse,
  toDailyEntrySummary,
} from './dto/daily-entry-response.dto';
import { MealImageResponseDto } from './dto/meal-image-response.dto';

// 끼니 이미지 업로드 정책 — docs/api/02 §5 + README §3.5
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg', // 일부 클라이언트가 잘못 보내는 케이스 보강
  'image/png': 'png',
  'image/webp': 'webp',
};
const IMAGE_DIR = 'data/images';

/**
 * DailyEntry + Meal 도메인 서비스.
 * docs/api/02-daily-entry.md 4 엔드포인트(upsert·목록·단건·삭제) 구현.
 * 끼니 이미지 업로드(POST .../meals/:slot/image)는 2차 패스.
 *
 * T1 시나리오:
 *  - T1-3 (projectId, date) 부분 유니크 — PUT 은 멱등 upsert 라 서비스 흐름상 충돌 자체 없음.
 *    DB 부분 유니크 인덱스의 진실 검증은 통합 spec 이 담당.
 *  - T1-4 (dailyEntryId, slot) 부분 유니크 — 본문 중복은 DUPLICATE_MEAL_SLOT(400) 으로 사전 거부.
 *    DB 진실 검증은 통합 spec.
 *
 * 추가 비즈니스 검증:
 *  - PROJECT_NOT_FOUND(404) — projectId 미존재 또는 soft delete
 *  - DATE_OUT_OF_PROJECT_RANGE(422) — date 가 [startDate, endDate] 밖
 *  - EMPTY_ENTRY(422) — weight·reflection·meals 전부 비어 있는 본문
 */
@Injectable()
export class DailyEntryService {
  constructor(private readonly prisma: PrismaService) {}

  // ─────────────────────────── 1. upsert ───────────────────────────

  async upsertEntry(
    projectId: string,
    dateParam: string,
    dto: UpsertDailyEntryDto,
  ): Promise<DailyEntryResponseDto> {
    const project = await this.requireActiveProject(projectId);
    const dateOnly = parseDateOnly(dateParam);

    // 프로젝트 기간 검증 (FR-L1-D07)
    if (
      dateOnly.getTime() < project.startDate.getTime() ||
      dateOnly.getTime() > project.endDate.getTime()
    ) {
      throw new BusinessException(
        ErrorCode.DATE_OUT_OF_PROJECT_RANGE,
        422,
        '프로젝트 기간을 벗어난 날짜입니다.',
      );
    }

    // 본문 끼니 항목 검증 — slot enum 위반은 DTO @IsEnum 으로 ValidationPipe 가 처리(VALIDATION_FAILED).
    // service 는 docs/api/02 §1 명시된 비즈니스 코드만 담당:
    //  - 동일 slot 중복 → DUPLICATE_MEAL_SLOT(400)
    if (dto.meals && dto.meals.length > 0) {
      const slots = dto.meals.map((m) => m.slot);
      if (new Set(slots).size !== slots.length) {
        throw new BusinessException(
          ErrorCode.DUPLICATE_MEAL_SLOT,
          400,
          '동일한 끼니 슬롯이 중복되었습니다.',
        );
      }
    }

    // 빈 기록 거부 (FR-L1-D06)
    if (isEmptyBody(dto)) {
      throw new BusinessException(
        ErrorCode.EMPTY_ENTRY,
        422,
        '저장할 내용이 없습니다.',
      );
    }

    // 트랜잭션 — 엔트리 upsert + 끼니 동기화를 원자적으로 묶어 부분 실패 방지
    const refreshed = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.dailyEntry.findFirst({
        where: { projectId, date: dateOnly, deletedAt: null },
      });

      let entry: DailyEntry;
      if (existing) {
        // 멱등 update — 같은 본문 두 번 호출해도 새 row 가 생기지 않음 (T1-3 충돌 회피)
        entry = await tx.dailyEntry.update({
          where: { id: existing.id },
          data: {
            ...(dto.weight !== undefined ? { weight: dto.weight } : {}),
            ...(dto.reflection !== undefined ? { reflection: dto.reflection } : {}),
          },
        });
      } else {
        entry = await tx.dailyEntry.create({
          data: {
            projectId,
            date: dateOnly,
            weight: dto.weight ?? null,
            reflection: dto.reflection ?? null,
          },
        });
      }

      // meals 가 본문에 포함되었을 때만 끼니 상태 동기화 (undefined → 기존 유지)
      if (dto.meals !== undefined) {
        await syncMeals(tx, entry.id, dto.meals);
      }

      // 응답에 포함할 활성 끼니만 슬롯 순으로 재조회
      const result = await tx.dailyEntry.findFirst({
        where: { id: entry.id },
        include: {
          meals: {
            where: { deletedAt: null },
            orderBy: { slot: 'asc' },
          },
        },
      });
      return result!;
    });

    return toDailyEntryResponse(refreshed);
  }

  // ─────────────────────────── 2. 목록 ───────────────────────────

  async findAll(
    projectId: string,
    query: ListEntriesQueryDto,
  ): Promise<PaginatedResponseDto<DailyEntrySummaryDto>> {
    await this.requireActiveProject(projectId);

    const where: Prisma.DailyEntryWhereInput = { projectId, deletedAt: null };
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;

    // BE-H3 / BE-P1 — meals 를 slot 우선순위(asc — Prisma enum 정의 순서) 로 1건만 함께 가져와
    // 카드 대표 끼니(firstMeal) 산출. _count 는 활성 끼니 수만 집계.
    const [total, entries] = await this.prisma.$transaction([
      this.prisma.dailyEntry.count({ where }),
      this.prisma.dailyEntry.findMany({
        where,
        orderBy: { date: 'desc' },
        take: limit,
        skip: offset,
        include: {
          _count: { select: { meals: { where: { deletedAt: null } } } },
          meals: {
            where: { deletedAt: null },
            orderBy: { slot: 'asc' },
            take: 1,
            select: { slot: true, imagePath: true, foodName: true },
          },
        },
      }),
    ]);

    return {
      total,
      items: entries.map((e) =>
        toDailyEntrySummary(
          e as DailyEntry & {
            _count: { meals: number };
            meals: { slot: MealSlot; imagePath: string | null; foodName: string | null }[];
          },
        ),
      ),
    };
  }

  // ─────────────────────────── 3. 단건 ───────────────────────────

  /**
   * 특정 날짜의 단일 기록 조회.
   *
   * "그날 안 적은 게 정상 상태"이므로 entry 부재 시 404 throw 대신 200 + null 반환 —
   * 콘솔 노이즈 제거 + 의미 정합. 잘못된 projectId 는 PROJECT_NOT_FOUND(404) 그대로 유지.
   * mutation(PUT/DELETE) 분기는 ENTRY_NOT_FOUND throw 동작 변경 X.
   */
  async findOne(
    projectId: string,
    dateParam: string,
  ): Promise<DailyEntryResponseDto | null> {
    await this.requireActiveProject(projectId);
    const dateOnly = parseDateOnly(dateParam);

    const entry = await this.prisma.dailyEntry.findFirst({
      where: { projectId, date: dateOnly, deletedAt: null },
      include: {
        meals: {
          where: { deletedAt: null },
          orderBy: { slot: 'asc' },
        },
      },
    });
    if (!entry) {
      return null;
    }
    return toDailyEntryResponse(entry);
  }

  // ─────────────────────────── 4. 삭제 (soft) ───────────────────────────

  async remove(projectId: string, dateParam: string): Promise<void> {
    await this.requireActiveProject(projectId);
    const dateOnly = parseDateOnly(dateParam);

    const entry = await this.prisma.dailyEntry.findFirst({
      where: { projectId, date: dateOnly, deletedAt: null },
    });
    if (!entry) {
      throw new BusinessException(
        ErrorCode.ENTRY_NOT_FOUND,
        404,
        '해당 날짜의 기록을 찾을 수 없습니다.',
      );
    }

    // ERD §4.3 — 부모/자식 동일 deletedAt 타임스탬프 전파. 트랜잭션으로 묶어 원자성 보장.
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.meal.updateMany({
        where: { dailyEntryId: entry.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.dailyEntry.update({
        where: { id: entry.id },
        data: { deletedAt: now },
      });
    });
  }

  // ─────────────────────────── 5. 끼니 이미지 업로드 ───────────────────────────

  /**
   * POST /projects/:projectId/entries/:date/meals/:slot/image
   * docs/api/02-daily-entry.md §5 SoT.
   *
   * 정책 요약:
   *  - 업로드 자체는 Meal/DailyEntry row 를 만들지 않는다 (§5 비즈니스 규칙).
   *    파일 디스크 저장 후 imagePath 만 반환. 실제 끼니 연결은 PUT upsert 본문이 담당.
   *  - 새 업로드는 항상 새 파일명으로 저장 (README §3.5, ADR-0005). 원본 덮어쓰기 금지 —
   *    주문 스냅샷이 경로로 박제하므로 무결성을 보호한다.
   *  - 검증 순서: file 존재 → MIME → size → slot enum → date 형식 → project → 기간.
   *    빠른 입력 검증을 앞에 둬 디스크 I/O 전에 실패시킨다.
   *
   * 에러 표(§5):
   *  - PROJECT_NOT_FOUND(404), DATE_OUT_OF_PROJECT_RANGE(422),
   *    INVALID_SLOT(400), INVALID_FILE_TYPE(400), FILE_TOO_LARGE(413).
   *  - file 누락 자체는 §5 표에 명시 코드가 없으므로 VALIDATION_FAILED(400) 사용.
   */
  async saveMealImage(
    projectId: string,
    dateParam: string,
    slot: string,
    file: Express.Multer.File | undefined,
  ): Promise<MealImageResponseDto> {
    // 1) file 존재
    if (!file) {
      throw new BusinessException(
        ErrorCode.VALIDATION_FAILED,
        400,
        'file 필드가 비어 있습니다.',
      );
    }

    // 2) MIME 타입 화이트리스트 — jpg/png/webp 만 허용
    const ext = ALLOWED_MIME_TO_EXT[file.mimetype];
    if (!ext) {
      throw new BusinessException(
        ErrorCode.INVALID_FILE_TYPE,
        400,
        '허용되지 않는 파일 형식입니다. (jpg/png/webp만 가능)',
      );
    }

    // 3) size — FileInterceptor limits 가 한 번 거르지만 일관된 비즈니스 코드 응답을
    //    보장하려고 service 에서도 보강 검사한다 (limits 만 의존 시 NestJS 가 다른 status 던질 수 있음).
    if (file.size > MAX_IMAGE_BYTES) {
      throw new BusinessException(
        ErrorCode.FILE_TOO_LARGE,
        413,
        '파일 크기는 10MB 이하여야 합니다.',
      );
    }

    // 4) slot enum — URL 파라미터라 ValidationPipe 가 닿지 않음. service 에서 직접 검증.
    if (!isValidMealSlot(slot)) {
      throw new BusinessException(
        ErrorCode.INVALID_SLOT,
        400,
        'slot은 breakfast/lunch/dinner/snack 중 하나여야 합니다.',
      );
    }

    // 5) date 형식 + 6) project 존재 + 7) 기간 검증
    const dateOnly = parseDateOnly(dateParam);
    const project = await this.requireActiveProject(projectId);
    if (
      dateOnly.getTime() < project.startDate.getTime() ||
      dateOnly.getTime() > project.endDate.getTime()
    ) {
      throw new BusinessException(
        ErrorCode.DATE_OUT_OF_PROJECT_RANGE,
        422,
        '프로젝트 기간을 벗어난 날짜입니다.',
      );
    }

    // 8) 디스크 저장 — 새 파일명. 예: 2026-04-20-3f9a1c2d4e5f6071.jpg
    const filename = `${dateParam}-${randomBytes(8).toString('hex')}.${ext}`;
    const relPath = path.posix.join(IMAGE_DIR, filename);
    const absDir = path.resolve(process.cwd(), IMAGE_DIR);
    await fs.mkdir(absDir, { recursive: true });
    await fs.writeFile(path.join(absDir, filename), file.buffer);

    // 9) 응답 — Meal/DailyEntry update 없이 경로 문자열만 반환 (§5 비즈니스 규칙)
    return { imagePath: relPath };
  }

  // ─────────────────────────── 내부 헬퍼 ───────────────────────────

  /**
   * projectId 가 활성(soft delete X) 프로젝트인지 확인.
   * 없으면 PROJECT_NOT_FOUND(404) 던지고, 있으면 row 반환.
   * 종료된 프로젝트도 편집 허용(FR-L1-P06)이라 status 는 검사하지 않음.
   */
  private async requireActiveProject(projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!project) {
      throw new BusinessException(
        ErrorCode.PROJECT_NOT_FOUND,
        404,
        '프로젝트를 찾을 수 없습니다.',
      );
    }
    return project;
  }
}

// ─────────────────────────── 모듈 외부 헬퍼 ───────────────────────────

/**
 * 'YYYY-MM-DD' 문자열 → UTC 자정 Date.
 * URL 파라미터로 들어오는 date 는 DTO 가 닿지 않으므로 여기서 형식 검증.
 */
/**
 * 문자열이 MealSlot enum 값인지 확인.
 * URL 파라미터로 들어오는 slot 은 ValidationPipe 가 닿지 않으므로 service 에서 분기.
 * Prisma 가 export 한 MealSlot 객체의 키를 진실로 사용해 enum 변경 시 자동 동기화.
 */
function isValidMealSlot(s: string): s is MealSlot {
  return Object.prototype.hasOwnProperty.call(MealSlot, s);
}

function parseDateOnly(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new BusinessException(
      ErrorCode.VALIDATION_FAILED,
      400,
      'date는 YYYY-MM-DD 형식이어야 합니다.',
    );
  }
  return new Date(`${s}T00:00:00.000Z`);
}

/**
 * EMPTY_ENTRY 판정 — weight·reflection·meals 모두 "값 없음"인지.
 * - weight, reflection 은 null/undefined 면 비어있는 것으로 간주
 * - meals 는 미포함(undefined)·빈 배열·또는 모든 항목의 (imagePath·foodName·매크로 4종) 전부 null 이면 비어있는 것
 *   (docs/api/02 §1 비즈니스 규칙 인용 — "이미지·음식명·매크로 4종 전부 null")
 */
function isEmptyBody(dto: UpsertDailyEntryDto): boolean {
  const weightEmpty = dto.weight === null || dto.weight === undefined;
  const reflectionEmpty = dto.reflection === null || dto.reflection === undefined;
  const mealsEmpty =
    dto.meals === undefined ||
    dto.meals.length === 0 ||
    dto.meals.every(isMealAllNull);
  return weightEmpty && reflectionEmpty && mealsEmpty;
}

function isMealAllNull(m: UpsertMealDto): boolean {
  return (
    (m.imagePath === null || m.imagePath === undefined) &&
    (m.foodName === null || m.foodName === undefined) &&
    (m.carbs === null || m.carbs === undefined) &&
    (m.protein === null || m.protein === undefined) &&
    (m.fat === null || m.fat === undefined) &&
    (m.calories === null || m.calories === undefined)
  );
}

/**
 * 끼니 동기화 — 본문 meals 가 끼니 전체 상태를 의미.
 *  - 본문에 빠진 슬롯: 활성 row 를 soft delete
 *  - 본문에 있는 슬롯: 기존 활성 row 가 있으면 update, 없으면 create
 *
 * Prisma upsert 가 부분 유니크 인덱스를 직접 지원하지 않으므로 수동 분기. T1-4 의 본문 검증은
 * 호출 전에 서비스가 끝냈고, DB 부분 유니크 인덱스가 추가 안전망 역할을 한다.
 */
async function syncMeals(
  tx: Prisma.TransactionClient,
  dailyEntryId: string,
  incoming: UpsertMealDto[],
): Promise<void> {
  const existing = await tx.meal.findMany({
    where: { dailyEntryId, deletedAt: null },
  });
  const incomingSlots = new Set(incoming.map((m) => m.slot));
  const now = new Date();

  // 1) 본문에서 빠진 슬롯 → soft delete
  const toRemove = existing.filter((m) => !incomingSlots.has(m.slot));
  for (const m of toRemove) {
    await tx.meal.update({
      where: { id: m.id },
      data: { deletedAt: now },
    });
  }

  // 2) 본문에 포함된 슬롯 → upsert (수동)
  for (const m of incoming) {
    const found = existing.find((e: Meal) => e.slot === m.slot);
    const data = {
      imagePath: m.imagePath ?? null,
      foodName: m.foodName ?? null,
      carbs: m.carbs ?? null,
      protein: m.protein ?? null,
      fat: m.fat ?? null,
      calories: m.calories ?? null,
    };
    if (found) {
      await tx.meal.update({ where: { id: found.id }, data });
    } else {
      await tx.meal.create({
        data: { dailyEntryId, slot: m.slot, ...data },
      });
    }
  }
}
