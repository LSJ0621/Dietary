import { Injectable } from '@nestjs/common';
import { Prisma, Project, ProjectStatus } from '@prisma/client';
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

    const [total, items] = await this.prisma.$transaction([
      this.prisma.project.count({ where }),
      this.prisma.project.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
    ]);

    return { total, items: items.map(toProjectResponse) };
  }

  // ─────────────────────────── 3. 활성 단건 ───────────────────────────

  async findActive(): Promise<ProjectResponseDto> {
    const active = await this.prisma.project.findFirst({
      where: { status: ProjectStatus.active, deletedAt: null },
    });

    if (!active) {
      throw new BusinessException(
        ErrorCode.NO_ACTIVE_PROJECT,
        404,
        '활성 프로젝트가 없습니다.',
      );
    }

    // T1-2 — 종료일이 이미 지났다면 즉시 completed 로 전이하고 "활성 없음" 반환
    if (isEndDatePast(active.endDate)) {
      await this.prisma.project.update({
        where: { id: active.id },
        data: { status: ProjectStatus.completed },
      });
      throw new BusinessException(
        ErrorCode.NO_ACTIVE_PROJECT,
        404,
        '활성 프로젝트가 없습니다.',
      );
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
    if (dto.startDate !== undefined || dto.endDate !== undefined) {
      const orphan = await this.prisma.dailyEntry.findFirst({
        where: {
          projectId: id,
          deletedAt: null,
          OR: [{ date: { lt: newStart } }, { date: { gt: newEnd } }],
        },
      });
      if (orphan) {
        const earliest = await this.prisma.dailyEntry.findFirst({
          where: { projectId: id, deletedAt: null },
          orderBy: { date: 'asc' },
        });
        const latest = await this.prisma.dailyEntry.findFirst({
          where: { projectId: id, deletedAt: null },
          orderBy: { date: 'desc' },
        });
        throw new BusinessException(
          ErrorCode.RANGE_SHRINK_ORPHANS_RECORDS,
          422,
          '축소된 기간 밖에 기록이 존재합니다.',
          {
            minimumRange: {
              startDate: formatDateOnly(earliest!.date),
              endDate: formatDateOnly(latest!.date),
            },
          },
        );
      }
    }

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
