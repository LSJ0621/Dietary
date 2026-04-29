import { Injectable } from '@nestjs/common';
import {
  DailyEntry,
  Meal,
  Order,
  OrderStatus,
  Prisma,
  Project,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';
import { BusinessException } from '../common/exceptions/business.exception';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import { PreviewQueryDto } from './dto/preview-query.dto';
import {
  OrderListResponseDto,
  OrderResponseDto,
  OrderStatusCounts,
  toOrderListItem,
  toOrderResponse,
} from './dto/order-response.dto';
import {
  OrderPreviewResponseDto,
  toPreviewResponse,
} from './dto/order-preview.dto';
import { OrderSnapshot } from './snapshot/order-snapshot.types';
import { buildSnapshot } from './snapshot/snapshot.builder';

/**
 * Order 도메인 서비스 — docs/api/05-order.md.
 *
 * T1 시나리오:
 *  - T1-5 상태 머신: pending → cancelled 만 1차 패스 대상.
 *    이미 cancelled/processing/completed 인 주문에 cancel 호출 시 INVALID_STATUS_TRANSITION(409).
 *  - T1-6 snapshot 박제: 생성 시점 콘텐츠를 snapshot 컬럼에 박제. 이후 원본 변경은 박제에 영향 X.
 *  - T1-7 처리 미완 부분 유니크: (projectId, status IN ('pending','processing'), deletedAt IS NULL)
 *    부분 유니크 인덱스 + service 사전 검사 + Prisma P2002 폴백.
 *
 * 추가 비즈니스 검증:
 *  - PROJECT_NOT_FOUND(404)        — projectId 미존재 또는 soft delete
 *  - INVALID_RANGE(422)            — rangeEnd < rangeStart
 *  - RANGE_OUT_OF_PROJECT(422)     — rangeStart/End 가 프로젝트 [startDate, endDate] 밖
 *  - EMPTY_ORDER_RANGE(422)        — 구간 내 활성 DailyEntry 0건
 *  - UNFINISHED_ORDER_EXISTS(409)  — 처리 미완 주문 1건 존재
 *  - ORDER_NOT_FOUND(404)          — id 로 조회 실패 (또는 soft delete)
 */
@Injectable()
export class OrderService {
  constructor(private readonly prisma: PrismaService) {}

  // ─────────────────────────── 1. 주문 생성 ───────────────────────────

  async create(dto: CreateOrderDto): Promise<OrderResponseDto> {
    const rangeStart = parseDateOnly(dto.rangeStart);
    const rangeEnd = parseDateOnly(dto.rangeEnd);

    // INVALID_RANGE — 입력 검증 다음으로 가장 빠르게 떨어뜨릴 수 있는 비교
    if (rangeEnd.getTime() < rangeStart.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_RANGE,
        422,
        'rangeEnd는 rangeStart 이상이어야 합니다.',
      );
    }

    const project = await this.requireProject(dto.projectId);

    // RANGE_OUT_OF_PROJECT — 프로젝트 기간 [startDate, endDate] 밖이면 거부
    if (
      rangeStart.getTime() < project.startDate.getTime() ||
      rangeEnd.getTime() > project.endDate.getTime()
    ) {
      throw new BusinessException(
        ErrorCode.RANGE_OUT_OF_PROJECT,
        422,
        '주문 구간이 프로젝트 기간을 벗어났습니다.',
      );
    }

    // T1-7 사전 검사 — 같은 projectId 에 처리 미완(pending/processing) 주문이 있으면 거부
    const unfinished = await this.prisma.order.findFirst({
      where: {
        projectId: dto.projectId,
        deletedAt: null,
        status: { in: [OrderStatus.pending, OrderStatus.processing] },
      },
    });
    if (unfinished) {
      throw new BusinessException(
        ErrorCode.UNFINISHED_ORDER_EXISTS,
        409,
        '이미 처리되지 않은 주문이 존재합니다.',
      );
    }

    // 박제 대상 entries 조회 — 활성 + 구간 + meals(활성) include
    const entries = await this.fetchEntriesForRange(project.id, rangeStart, rangeEnd);

    // EMPTY_ORDER_RANGE — 구간 내 활성 기록이 없으면 책으로 만들 콘텐츠가 없음
    if (entries.length === 0) {
      throw new BusinessException(
        ErrorCode.EMPTY_ORDER_RANGE,
        422,
        '주문 구간에 일일 기록이 없습니다.',
      );
    }

    // 박제 시각은 서비스가 결정한 단일 시각 — orderMetadata.createdAt 과 Order.createdAt 동기화
    const createdAt = new Date();
    const snapshot = buildSnapshot({
      project,
      rangeStart,
      rangeEnd,
      entries,
      createdAt,
    });

    // 수량 — DTO 생략 시 1로 폴백. 본체 컬럼이라 snapshot에는 박제하지 않음(ADR-0005).
    const quantity = dto.quantity ?? 1;

    try {
      const created = await this.prisma.order.create({
        data: {
          projectId: project.id,
          rangeStart,
          rangeEnd,
          quantity,
          // status 는 Prisma default(pending) 사용
          // snapshot 은 Json 컬럼이라 그대로 전달 (Prisma.InputJsonValue 호환)
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
        },
      });
      return toOrderResponse(created, snapshot);
    } catch (e) {
      // T1-7 폴백 — 동시 요청 경합으로 부분 유니크 인덱스가 거절한 경우
      if (isPrismaUniqueViolation(e)) {
        throw new BusinessException(
          ErrorCode.UNFINISHED_ORDER_EXISTS,
          409,
          '이미 처리되지 않은 주문이 존재합니다.',
        );
      }
      throw e;
    }
  }

  // ─────────────────────────── 2. 주문 목록 ───────────────────────────

  /**
   * BE-OU1·OU2(08-orders-user §11) 보강:
   *  - 응답에 counts(4종 status별 카운트) 객체 추가 — 칩 라벨 4번 호출 → 1번으로 절감.
   *  - list item에 coverThumbnailPath 평면화 — 카드별 N+1 회피.
   *
   * counts는 status 필터 무관하게 baseWhere(projectId 필터만 적용)에서 산출.
   * 칩 라벨에 4종이 모두 표시돼야 하므로, 현재 활성 칩 외 카운트도 노출 필요.
   */
  async findAll(
    query: ListOrdersQueryDto,
  ): Promise<OrderListResponseDto> {
    // counts 집계용 baseWhere — status 필터를 제외한 나머지만 적용
    const baseWhere: Prisma.OrderWhereInput = {
      deletedAt: null,
      ...(query.projectId ? { projectId: query.projectId } : {}),
    };
    // 본 목록용 where — status 필터까지 적용
    const where: Prisma.OrderWhereInput = {
      ...baseWhere,
      ...(query.status ? { status: query.status } : {}),
    };
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;

    const [total, items, grouped] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        include: { project: { select: { name: true } } },
      }),
      // BE-OU1 — status별 집계 (4종 칩 라벨 카운트)
      // orderBy는 Prisma groupBy 시그니처 필수 — status로 고정(결과 키 정렬과 무관)
      this.prisma.order.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
    ]);

    return {
      total,
      items: items.map((o) =>
        toOrderListItem(o as Order & { project: { name: string } }),
      ),
      counts: normalizeCounts(grouped),
    };
  }

  // ─────────────────────────── 3. 주문 상세 ───────────────────────────

  async findOne(id: string): Promise<OrderResponseDto> {
    const order = await this.requireOrder(id);
    return toOrderResponse(order, order.snapshot as unknown as OrderSnapshot);
  }

  // ─────────────────────────── 4. 주문 미리보기 ───────────────────────────

  async preview(query: PreviewQueryDto): Promise<OrderPreviewResponseDto> {
    const rangeStart = parseDateOnly(query.rangeStart);
    const rangeEnd = parseDateOnly(query.rangeEnd);

    if (rangeEnd.getTime() < rangeStart.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_RANGE,
        422,
        'rangeEnd는 rangeStart 이상이어야 합니다.',
      );
    }

    const project = await this.requireProject(query.projectId);

    if (
      rangeStart.getTime() < project.startDate.getTime() ||
      rangeEnd.getTime() > project.endDate.getTime()
    ) {
      throw new BusinessException(
        ErrorCode.RANGE_OUT_OF_PROJECT,
        422,
        '주문 구간이 프로젝트 기간을 벗어났습니다.',
      );
    }

    const entries = await this.fetchEntriesForRange(project.id, rangeStart, rangeEnd);

    // 미리보기는 EMPTY_ORDER_RANGE 를 던지지 않는다 — docs §4 에러 표에 명시 없음.
    // 빈 dailyPages 그대로 노출해 사용자가 "구간에 기록이 없음"을 시각적으로 확인할 수 있게 한다.
    const snapshot = buildSnapshot({
      project,
      rangeStart,
      rangeEnd,
      entries,
      createdAt: new Date(),
    });

    return toPreviewResponse(snapshot);
  }

  // ─────────────────────────── 5. 주문 취소 ───────────────────────────

  async cancel(id: string): Promise<OrderResponseDto> {
    const order = await this.requireOrder(id);

    // T1-5 — pending 외 상태에서 cancel 호출 시 거부
    if (order.status !== OrderStatus.pending) {
      throw new BusinessException(
        ErrorCode.INVALID_STATUS_TRANSITION,
        409,
        '접수 상태의 주문만 취소할 수 있습니다.',
      );
    }

    // cancelledAt 컬럼은 NULL 일 때만 now() 로 채움(덮어쓰지 않음 — ERD §5.2)
    const cancelled = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.cancelled,
        cancelledAt: order.cancelledAt ?? new Date(),
      },
    });
    return toOrderResponse(cancelled, cancelled.snapshot as unknown as OrderSnapshot);
  }

  // ─────────────────────────── 내부 헬퍼 ───────────────────────────

  /** 활성 프로젝트 1건을 보장. 없으면 PROJECT_NOT_FOUND(404). */
  private async requireProject(projectId: string): Promise<Project> {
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

  /** 활성 주문 1건을 보장. 없으면 ORDER_NOT_FOUND(404). */
  private async requireOrder(id: string): Promise<Order> {
    const order = await this.prisma.order.findFirst({
      where: { id, deletedAt: null },
    });
    if (!order) {
      throw new BusinessException(
        ErrorCode.ORDER_NOT_FOUND,
        404,
        '주문을 찾을 수 없습니다.',
      );
    }
    return order;
  }

  /** 박제·미리보기 공용 — [rangeStart, rangeEnd] 활성 엔트리 + 활성 끼니 include, date asc */
  private async fetchEntriesForRange(
    projectId: string,
    rangeStart: Date,
    rangeEnd: Date,
  ): Promise<Array<DailyEntry & { meals: Meal[] }>> {
    return this.prisma.dailyEntry.findMany({
      where: {
        projectId,
        deletedAt: null,
        date: { gte: rangeStart, lte: rangeEnd },
      },
      orderBy: { date: 'asc' },
      include: {
        meals: { where: { deletedAt: null }, orderBy: { slot: 'asc' } },
      },
    });
  }
}

// ─────────────────────────── 모듈 외부 헬퍼 ───────────────────────────

/** 'YYYY-MM-DD' → UTC 자정 Date (Prisma @db.Date 컬럼과 동일 기준) */
function parseDateOnly(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

/**
 * Prisma 부분 유니크 인덱스 충돌(P2002) 식별.
 * Project 도메인과 동일 패턴 — 단위 테스트의 fake error 도 통과시키도록 duck-typing.
 */
function isPrismaUniqueViolation(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    return e.code === 'P2002';
  }
  return (
    typeof e === 'object' &&
    e !== null &&
    (e as { code?: unknown }).code === 'P2002'
  );
}

/**
 * Prisma groupBy 결과를 4종 키로 정규화 — BE-OU1.
 * 누락된 status는 0으로 채워 칩 라벨이 항상 4종을 보여줄 수 있게 한다.
 * Admin 도메인에서도 같은 모양이 필요하지만 도메인 격리를 위해 export 하지 않고
 * 두 서비스에 동일 헬퍼를 둔다(공유 시 common 위치 결정 부담 — 3회 룰 미달).
 *
 * Prisma 의 groupBy 결과 타입은 _count 가 `true | object` 유니언으로 추론되어
 * 정확한 좁힘이 까다롭다. 본 헬퍼는 요청 시점에 `_count: { _all: true }`로 고정한
 * 결과만 처리한다는 가정 하에 unknown으로 받고 안전 추출한다.
 */
function normalizeCounts(grouped: unknown[]): OrderStatusCounts {
  const counts: OrderStatusCounts = {
    pending: 0,
    processing: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const item of grouped) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { status?: unknown; _count?: unknown };
    const status = row.status;
    if (
      status !== 'pending' &&
      status !== 'processing' &&
      status !== 'completed' &&
      status !== 'cancelled'
    ) {
      continue;
    }
    const count =
      row._count && typeof row._count === 'object'
        ? (row._count as { _all?: unknown })._all
        : undefined;
    counts[status] = typeof count === 'number' ? count : 0;
  }
  return counts;
}
