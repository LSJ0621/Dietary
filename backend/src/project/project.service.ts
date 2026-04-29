import { Injectable } from '@nestjs/common';
import { OrderStatus, Prisma, Project, ProjectStatus } from '@prisma/client';
import * as fs from 'fs/promises';
import * as path from 'path';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';
import { BusinessException } from '../common/exceptions/business.exception';
import { PaginatedResponseDto } from '../common/dto/paginated-response.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { ListProjectsQueryDto, UpdateProjectDto } from './dto/update-project.dto';
import {
  ProjectResponseDto,
  formatDateOnly,
  toProjectResponse,
} from './dto/project-response.dto';
import { CoverImageResponseDto } from './dto/cover-image-response.dto';

// 표지 이미지 허용 MIME (docs/api/01-project.md §7 — jpg/png/webp)
const ALLOWED_COVER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

// MIME → 파일 확장자 매핑. 응답 경로의 확장자가 실제 컨텐츠와 일치하도록 강제.
const MIME_EXTENSION: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

// 최대 파일 크기 — 10MB. FileInterceptor `limits` 대신 service에서 직접 검사해 docs SoT 코드(FILE_TOO_LARGE)를 그대로 사용.
const MAX_COVER_BYTES = 10 * 1024 * 1024;

// 디스크 저장 위치 — docs/api/01-project.md §7 그대로 `data/images/covers/`.
const COVER_DIR = path.join('data', 'images', 'covers');

/**
 * Project 도메인 서비스.
 * docs/api/01-project.md 의 6개 엔드포인트(생성·목록·활성·상세·편집·종료) 구현.
 *
 * T1 시나리오:
 *  - T1-1 활성 프로젝트 유일성: 사전 findFirst 검사 + Prisma P2002 폴백
 *  - T1-2 자동 종료 lazy 전이: findActive / findOne / findAll 호출 시 endDate < today 인 active 를 completed 로 즉시 update
 */
@Injectable()
export class ProjectService {
  constructor(private readonly prisma: PrismaService) {}

  // ─────────────────────────── 1. 생성 ───────────────────────────

  async create(dto: CreateProjectDto): Promise<ProjectResponseDto> {
    const startDate = parseDateOnly(dto.startDate);
    const endDate = parseDateOnly(dto.endDate);

    // 기간 역전 검증 (DB CHECK 제약은 raw SQL 이지만 사전 거절로 친절한 에러 코드 부여)
    if (endDate.getTime() < startDate.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_DATE_RANGE,
        400,
        'endDate는 startDate 이상이어야 합니다.',
      );
    }

    // T1-1 사전 검사 — 활성(active && deletedAt IS NULL) 1건 존재 시 거부
    const existingActive = await this.prisma.project.findFirst({
      where: { status: ProjectStatus.active, deletedAt: null },
    });
    if (existingActive) {
      throw new BusinessException(
        ErrorCode.ACTIVE_PROJECT_ALREADY_EXISTS,
        409,
        '이미 활성 프로젝트가 존재합니다.',
      );
    }

    try {
      const created = await this.prisma.project.create({
        data: {
          name: dto.name,
          startDate,
          endDate,
          coverImagePath: dto.coverImagePath ?? null,
          // status 는 Prisma default(active) 사용
        },
      });
      return toProjectResponse(created);
    } catch (e) {
      // T1-1 폴백 — 동시 요청 경합으로 부분 유니크 인덱스가 거절한 경우
      if (isPrismaUniqueViolation(e)) {
        throw new BusinessException(
          ErrorCode.ACTIVE_PROJECT_ALREADY_EXISTS,
          409,
          '이미 활성 프로젝트가 존재합니다.',
        );
      }
      throw e;
    }
  }

  // ─────────────────────────── 2. 목록 ───────────────────────────

  async findAll(
    query: ListProjectsQueryDto,
  ): Promise<PaginatedResponseDto<ProjectResponseDto>> {
    // T1-2 lazy 전이 — 종료일이 지난 active 들을 일괄 completed 로 갱신 후 조회
    await this.transitionExpiredActive();

    const where: Prisma.ProjectWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
    };
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;

    // BE-Hist-2 — status=completed 일 때 정렬을 endDate desc로 박제(03-history.md §6).
    // 클라이언트 sort 의존을 제거하고 페이지네이션 안전성을 확보한다.
    // 다른 케이스(전체/active)는 기존 createdAt desc 유지 — 회귀 영향 최소화.
    const orderBy: Prisma.ProjectOrderByWithRelationInput =
      query.status === ProjectStatus.completed
        ? { endDate: 'desc' }
        : { createdAt: 'desc' };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.project.count({ where }),
      this.prisma.project.findMany({
        where,
        orderBy,
        take: limit,
        skip: offset,
      }),
    ]);

    // BE-Hist-1 — 카드별 N+1 회피.
    // 한 번의 order.findMany(projectId IN [...]) 호출로 모든 카드의 최신 주문을 일괄 조회 후
    // Map으로 매핑. 빈 페이지는 IN ([]) 호출을 생략.
    const latestByProject = await this.fetchLatestOrderStatuses(
      items.map((p) => p.id),
    );

    return {
      total,
      items: items.map((p) =>
        toProjectResponse(p, latestByProject.get(p.id) ?? null),
      ),
    };
  }

  /**
   * 카드 N개에 대한 가장 최근 주문 상태를 한 번의 쿼리로 산출.
   *
   * 트레이드오프:
   *  - groupBy(projectId, max(createdAt)) 후 두 번째 조회로 status를 가져오면 쿼리 2회.
   *  - findMany(projectId IN, orderBy createdAt desc) + 첫 매칭 채택은 N건이 적은 본 도메인에서 충분히 효율적.
   *  - 활성 페이지 한 번에 12 카드(03-history §5.4) → 주문은 보통 0~3건이라 결과 행수도 작다.
   * 따라서 단일 쿼리(findMany) + 메모리 dedupe를 채택한다.
   *
   * 빈 입력은 IN ([]) 호출 자체를 회피.
   */
  private async fetchLatestOrderStatuses(
    projectIds: string[],
  ): Promise<Map<string, OrderStatus>> {
    if (projectIds.length === 0) {
      return new Map();
    }
    const orders = await this.prisma.order.findMany({
      where: {
        deletedAt: null,
        projectId: { in: projectIds },
      },
      orderBy: { createdAt: 'desc' },
      select: { projectId: true, status: true, createdAt: true },
    });
    const latest = new Map<string, OrderStatus>();
    for (const o of orders) {
      // 정렬이 desc 이므로 처음 만난 projectId 가 가장 최근 주문
      if (!latest.has(o.projectId)) {
        latest.set(o.projectId, o.status);
      }
    }
    return latest;
  }

  // ─────────────────────────── 3. 활성 단건 ───────────────────────────

  /**
   * 활성 프로젝트 단건 조회.
   *
   * "활성 책 없음"은 정상 상태(첫 진입·종료 직후·새 책 시작 전)이므로
   * 404 throw 대신 200 + null 로 반환한다 — 콘솔 노이즈 제거 + 의미 정합.
   * 호출 시 endDate 가 이미 지난 active 가 있다면 lazy 전이(active→completed) 후 null 반환.
   */
  async findActive(): Promise<ProjectResponseDto | null> {
    const active = await this.prisma.project.findFirst({
      where: { status: ProjectStatus.active, deletedAt: null },
    });

    if (!active) {
      return null;
    }

    // T1-2 — 종료일이 이미 지났다면 즉시 completed 로 전이하고 "활성 없음" 반환
    if (isEndDatePast(active.endDate)) {
      await this.prisma.project.update({
        where: { id: active.id },
        data: { status: ProjectStatus.completed },
      });
      return null;
    }

    return toProjectResponse(active);
  }

  // ─────────────────────────── 4. 상세 ───────────────────────────

  async findOne(id: string): Promise<ProjectResponseDto> {
    const project = await this.prisma.project.findFirst({
      where: { id, deletedAt: null },
    });
    if (!project) {
      throw new BusinessException(
        ErrorCode.PROJECT_NOT_FOUND,
        404,
        '프로젝트를 찾을 수 없습니다.',
      );
    }

    // T1-2 — 활성 + 종료일 경과 시 lazy 전이된 결과 반환
    if (project.status === ProjectStatus.active && isEndDatePast(project.endDate)) {
      const transitioned = await this.prisma.project.update({
        where: { id: project.id },
        data: { status: ProjectStatus.completed },
      });
      return toProjectResponse(transitioned);
    }

    return toProjectResponse(project);
  }

  // ─────────────────────────── 5. 편집 ───────────────────────────

  async update(id: string, dto: UpdateProjectDto): Promise<ProjectResponseDto> {
    // EMPTY_PATCH_BODY — 본문에 갱신할 필드가 1개도 없으면 거부
    if (
      dto.name === undefined &&
      dto.startDate === undefined &&
      dto.endDate === undefined &&
      dto.coverImagePath === undefined
    ) {
      throw new BusinessException(
        ErrorCode.EMPTY_PATCH_BODY,
        400,
        '갱신할 필드가 없습니다.',
      );
    }

    const found = await this.prisma.project.findFirst({
      where: { id, deletedAt: null },
    });
    if (!found) {
      throw new BusinessException(
        ErrorCode.PROJECT_NOT_FOUND,
        404,
        '프로젝트를 찾을 수 없습니다.',
      );
    }

    const newStart = dto.startDate ? parseDateOnly(dto.startDate) : found.startDate;
    const newEnd = dto.endDate ? parseDateOnly(dto.endDate) : found.endDate;

    if (newEnd.getTime() < newStart.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_DATE_RANGE,
        400,
        'endDate는 startDate 이상이어야 합니다.',
      );
    }

    // 기간 축소 시 기존 기록 고아화 검사 (FR-L1-P08)
    // 정책: 거부가 아니라 "확인 후 cascade soft delete + 기간 갱신" 으로 진행.
    if (dto.startDate !== undefined || dto.endDate !== undefined) {
      const orphans = await this.prisma.dailyEntry.findMany({
        where: {
          projectId: id,
          deletedAt: null,
          OR: [{ date: { lt: newStart } }, { date: { gt: newEnd } }],
        },
        select: { id: true, date: true },
        orderBy: { date: 'asc' },
      });

      if (orphans.length > 0) {
        // 사용자가 다이얼로그에서 확인하기 전이면 422 — 영향 받는 건수·날짜를 동봉.
        if (dto.confirmShrinkDeletes !== true) {
          throw new BusinessException(
            ErrorCode.RANGE_SHRINK_ORPHANS_RECORDS,
            422,
            '삭제될 기간 안에 기록이 존재합니다.',
            {
              affectedEntryCount: orphans.length,
              affectedDates: orphans.map((o) => formatDateOnly(o.date)),
            },
          );
        }

        // 확인됨 → cascade soft delete + 프로젝트 갱신을 한 트랜잭션으로 묶음.
        // ERD §4.3 — 부모/자식 동일 deletedAt 타임스탬프 (daily-entry.service.ts:241-251 패턴 동일).
        const orphanIds = orphans.map((o) => o.id);
        const now = new Date();
        const data: Prisma.ProjectUpdateInput = {};
        if (dto.name !== undefined) data.name = dto.name;
        if (dto.startDate !== undefined) data.startDate = newStart;
        if (dto.endDate !== undefined) data.endDate = newEnd;
        if (dto.coverImagePath !== undefined) data.coverImagePath = dto.coverImagePath;

        const updated = await this.prisma.$transaction(async (tx) => {
          // 자식 Meal 먼저 — 부모/자식 동일 deletedAt 보장
          await tx.meal.updateMany({
            where: { dailyEntryId: { in: orphanIds }, deletedAt: null },
            data: { deletedAt: now },
          });
          await tx.dailyEntry.updateMany({
            where: { id: { in: orphanIds } },
            data: { deletedAt: now },
          });
          return tx.project.update({ where: { id }, data });
        });
        return toProjectResponse(updated);
      }
    }

    // 고아 0건 — confirmShrinkDeletes 값과 무관하게 평소대로 update.
    const data: Prisma.ProjectUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.startDate !== undefined) data.startDate = newStart;
    if (dto.endDate !== undefined) data.endDate = newEnd;
    if (dto.coverImagePath !== undefined) data.coverImagePath = dto.coverImagePath;

    const updated = await this.prisma.project.update({ where: { id }, data });
    return toProjectResponse(updated);
  }

  // ─────────────────────────── 6. 수동 종료 ───────────────────────────

  async close(id: string): Promise<ProjectResponseDto> {
    const found = await this.prisma.project.findFirst({
      where: { id, deletedAt: null },
    });
    if (!found) {
      throw new BusinessException(
        ErrorCode.PROJECT_NOT_FOUND,
        404,
        '프로젝트를 찾을 수 없습니다.',
      );
    }
    if (found.status === ProjectStatus.completed) {
      throw new BusinessException(
        ErrorCode.PROJECT_ALREADY_CLOSED,
        409,
        '이미 종료된 프로젝트입니다.',
      );
    }
    const closed = await this.prisma.project.update({
      where: { id },
      data: { status: ProjectStatus.completed },
    });
    return toProjectResponse(closed);
  }

  // ─────────────────────────── 7. 표지 이미지 임시 업로드 ───────────────────────────

  /**
   * POST /projects/cover-image — 자원 ID 없는 임시 업로드.
   *
   * 책임: 파일 저장만 수행. Project 레코드 변경 X (docs/api/01-project.md §7).
   * 응답 `coverImagePath`를 클라이언트가 #1 생성/#5 편집 본문에 실어야 실제 연결됨.
   *
   * 검증 위치:
   *  - file 부재/buffer 부재 → VALIDATION_FAILED (400) — 컨트롤러에서 @UploadedFile()로 받은 직후의 안전장치
   *  - MIME 화이트리스트 외 → INVALID_FILE_TYPE (400)
   *  - 10MB 초과 → FILE_TOO_LARGE (413) — docs SoT 코드 일관성을 위해 interceptor.limits 대신 service에서 검사
   *
   * 파일명: `Date.now()-<8자 hex>.<ext>` — docs §7 예시(`1714000000-abc.jpg`)에 맞춘 형태.
   * 항상 새 파일명으로 저장 — 원본 덮어쓰기 금지(ADR-0005, ERD 01-project §5.3).
   */
  async saveCoverImage(
    file: Express.Multer.File | undefined,
  ): Promise<CoverImageResponseDto> {
    // file 자체가 안 들어왔거나 multer가 buffer를 못 채운 경우
    if (!file || !file.buffer || file.size === 0) {
      throw new BusinessException(
        ErrorCode.VALIDATION_FAILED,
        400,
        '업로드 파일이 비어 있습니다.',
      );
    }

    if (!ALLOWED_COVER_MIME_TYPES.has(file.mimetype)) {
      throw new BusinessException(
        ErrorCode.INVALID_FILE_TYPE,
        400,
        '지원하지 않는 이미지 형식입니다. (jpg/png/webp만 허용)',
      );
    }

    if (file.size > MAX_COVER_BYTES) {
      throw new BusinessException(
        ErrorCode.FILE_TOO_LARGE,
        413,
        '이미지 크기는 최대 10MB까지 허용됩니다.',
      );
    }

    const ext = MIME_EXTENSION[file.mimetype];
    const filename = `${Date.now()}-${randomBytes(4).toString('hex')}${ext}`;

    // 디렉토리 없으면 생성. docker-compose backend 컨테이너 cwd 기준 상대 경로.
    await fs.mkdir(COVER_DIR, { recursive: true });
    const fullPath = path.join(COVER_DIR, filename);
    await fs.writeFile(fullPath, file.buffer);

    // 응답은 항상 forward slash 경로 (Windows path.join 결과 정규화)
    const coverImagePath = `${COVER_DIR}/${filename}`.replace(/\\/g, '/');
    return { coverImagePath };
  }

  // ─────────────────────────── 내부 유틸 ───────────────────────────

  /**
   * endDate < today 이면서 active 인 프로젝트들을 일괄 completed 로 전이.
   * 목록 조회 시점에 호출되어 lazy 전이를 보장한다.
   */
  private async transitionExpiredActive(): Promise<void> {
    await this.prisma.project.updateMany({
      where: {
        status: ProjectStatus.active,
        deletedAt: null,
        endDate: { lt: todayDateOnly() },
      },
      data: { status: ProjectStatus.completed },
    });
  }
}

// ─────────────────────────── 모듈 외부 헬퍼 ───────────────────────────

/**
 * 'YYYY-MM-DD' 문자열 → UTC 자정 Date 객체.
 * Prisma @db.Date 컬럼은 시간 정보를 무시하므로 자정 기준으로 보내면 안전.
 */
function parseDateOnly(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

/**
 * 오늘 날짜의 UTC 자정 Date.
 * 자동 종료 비교 기준 — DB 저장이 UTC 라 같은 기준으로 통일 (api/README §1).
 */
function todayDateOnly(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

/**
 * 종료일이 오늘 이전(<)인지 — "endDate < today" 자동 종료 트리거.
 * endDate === today 는 종료일 당일이므로 아직 active 유지.
 */
function isEndDatePast(endDate: Date): boolean {
  return endDate.getTime() < todayDateOnly().getTime();
}

/**
 * Prisma 부분 유니크 인덱스 충돌(P2002) 식별.
 * 단위 테스트에서도 같은 인터페이스로 mock 가능하도록 duck-typing.
 */
function isPrismaUniqueViolation(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    return e.code === 'P2002';
  }
  // 테스트 환경에서 prototype chain 이 끊긴 fake 에러 대비
  return (
    typeof e === 'object' &&
    e !== null &&
    (e as { code?: unknown }).code === 'P2002'
  );
}
