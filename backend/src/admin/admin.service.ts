import { Injectable } from '@nestjs/common';
import { Order, OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';
import { BusinessException } from '../common/exceptions/business.exception';
import { ListAdminOrdersQueryDto } from './dto/list-admin-orders-query.dto';
import {
  AdminOrderListResponseDto,
  AdminOrderResponseDto,
  toAdminOrderListItem,
  toAdminOrderResponse,
} from './dto/admin-order-response.dto';
import {
  BatchFailureDto,
  BatchStartProcessingResponseDto,
} from './dto/batch-result.dto';
import {
  AdminDashboardResponseDto,
  WeeklyTrendItemDto,
} from './dto/admin-dashboard-response.dto';
import { OrderStatusCounts } from '../order/dto/order-response.dto';
import { OrderSnapshot } from '../order/snapshot/order-snapshot.types';

/**
 * Admin 도메인 서비스 — docs/api/06-admin.md.
 *
 * 책임 분담:
 *  - 사용자 시점(05) cancel 은 OrderService 가 담당. Admin 은 손대지 않는다.
 *  - Admin 은 ERD §5.2 매트릭스의 두 셀(pending→processing, processing→completed)만 담당.
 *
 * T1-5 상태 머신(Admin 절반):
 *  - startProcessing: 현재 pending 만 허용. 그 외 → INVALID_STATUS_TRANSITION(409).
 *  - complete:        현재 processing 만 허용. 그 외 → INVALID_STATUS_TRANSITION(409).
 *  - 멱등 X — 이미 같은 상태일 때 호출도 거부.
 *
 * 스냅샷 불변(ADR-0005):
 *  - 상태 전이 시 snapshot 컬럼은 절대 수정하지 않는다. status·processingAt·completedAt 만 변경.
 *
 * 에러:
 *  - ORDER_NOT_FOUND(404)            — id 매치 실패 또는 soft delete
 *  - INVALID_STATUS_TRANSITION(409)  — ERD §5.2 매트릭스 위반
 */
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ─────────────────────────── 1. 관리자 주문 목록 ───────────────────────────

  /**
   * BE-AD1(09-admin §11) 보강:
   *  - 응답에 counts(4종 status별 카운트) 객체 추가 — 사용자 시점 BE-OU1과 동일 패턴.
   *  - 칩 라벨 4번 호출 → 1번으로 절감.
   *
   * counts는 status 필터 무관하게 baseWhere(deletedAt만)에서 산출.
   */
  async findAll(
    query: ListAdminOrdersQueryDto,
  ): Promise<AdminOrderListResponseDto> {
    // counts 집계용 baseWhere — status 필터 제외(관리자 시점은 projectId 필터 X)
    const baseWhere: Prisma.OrderWhereInput = { deletedAt: null };
    // 본 목록용 where — status 필터 적용
    const where: Prisma.OrderWhereInput = {
      ...baseWhere,
      ...(query.status ? { status: query.status } : {}),
    };
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;
    // sort 기본값: createdAt:desc (docs §1)
    const orderBy: Prisma.OrderOrderByWithRelationInput =
      query.sort === 'createdAt:asc'
        ? { createdAt: 'asc' }
        : { createdAt: 'desc' };

    const [total, items, grouped] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy,
        take: limit,
        skip: offset,
        include: { project: { select: { name: true } } },
      }),
      // BE-AD1 — status별 집계 (4종 칩 라벨 카운트)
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
        toAdminOrderListItem(o as Order & { project: { name: string } }),
      ),
      counts: normalizeCounts(grouped),
    };
  }

  // ─────────────────────────── 2. 관리자 주문 상세 ───────────────────────────

  async findOne(id: string): Promise<AdminOrderResponseDto> {
    const order = await this.requireOrder(id);
    return toAdminOrderResponse(
      order,
      order.snapshot as unknown as OrderSnapshot,
    );
  }

  // ─────────────────────────── 3. 처리 시작 (pending → processing) ───────────────────────────

  async startProcessing(id: string): Promise<AdminOrderResponseDto> {
    const order = await this.requireOrder(id);

    // T1-5 — pending 만 허용. 멱등 X (이미 processing/completed/cancelled 면 거부)
    if (order.status !== OrderStatus.pending) {
      throw new BusinessException(
        ErrorCode.INVALID_STATUS_TRANSITION,
        409,
        '접수 상태의 주문만 처리 시작할 수 있습니다.',
      );
    }

    // processingAt 컬럼은 NULL 일 때만 now() 로 채움 (덮어쓰지 않음 — ERD §5.2)
    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.processing,
        processingAt: order.processingAt ?? new Date(),
      },
    });
    return toAdminOrderResponse(
      updated,
      updated.snapshot as unknown as OrderSnapshot,
    );
  }

  // ─────────────────────────── 5. 일괄 처리 시작 (pending → processing, 부분 성공 허용) ───────────────────────────

  /**
   * 여러 주문을 한 번에 pending → processing 으로 전이.
   *
   * 트랜잭션 X — docs/api/06-admin.md §5 "부분 성공 허용" 정책. 한 건이 실패해도 다른 건은
   * 그대로 전이. 단건 startProcessing(id) 로직을 for 루프 + try/catch 로 재사용한다.
   *
   *  - 단건 성공: success 배열에 AdminOrderResponseDto 모양 그대로 추가
   *  - 단건 실패(ORDER_NOT_FOUND·INVALID_STATUS_TRANSITION): failed 배열에 분리
   *  - 검증 실패(빈 배열·길이 50 초과·문자열 아님)는 ValidationPipe 가 400 으로 차단
   *    (본 메서드 진입 전에 거부됨)
   *
   * 응답 자체는 항상 200 — failed.length 와 무관.
   */
  async startProcessingBatch(
    ids: string[],
  ): Promise<BatchStartProcessingResponseDto> {
    const success: AdminOrderResponseDto[] = [];
    const failed: BatchFailureDto[] = [];

    for (const id of ids) {
      try {
        success.push(await this.startProcessing(id));
      } catch (e) {
        if (e instanceof BusinessException) {
          // 단건 호출이었다면 throw 됐을 코드(ORDER_NOT_FOUND·INVALID_STATUS_TRANSITION)
          // 를 그대로 failed 배열에 옮겨 클라이언트가 결과 모달에서 분기 표시 가능.
          failed.push({ id, errorCode: e.code, message: e.message });
        } else {
          // 그 외 예외는 다시 던져 전역 ExceptionFilter 가 500 으로 응답.
          // 부분 성공 정책이 운영 사고를 가리지 않도록 — 알 수 없는 에러까지 삼키진 않는다.
          throw e;
        }
      }
    }

    return { success, failed };
  }

  // ─────────────────────────── 6. 운영자 대시보드 KPI ───────────────────────────

  /**
   * /admin 대시보드 KPI · 최근 7일 추이 — docs/api/06-admin.md §6.
   *
   * 처리해야 하는 건 카드(AdminPendingList)는 본 응답에 포함하지 않는다 — 페이지네이션이
   * 필요해 별도로 `GET /admin/orders?status=pending&limit=5&offset=N` 을 호출한다.
   *
   * 시간 범위는 모두 Asia/Seoul 기준. KST 헬퍼로 단일 처리.
   *  - 오늘:    KST 00:00 (오늘) 이후
   *  - 이번 주: KST 00:00 (이번 주 월요일) 이후
   *  - 7일:    오늘 KST 00:00 부터 6일 전 KST 00:00 까지(오늘 포함 7일)
   *
   * 단일 $transaction 안에서 7개 쿼리 병렬:
   *  1. todayPending          — count
   *  2. totalPending          — count
   *  3. totalProcessing       — count
   *  4. thisWeekCompleted     — count
   *  5. failedExportPending   — count (pending + lastExportFailureCode IS NOT NULL)
   *  6. createdRows           — findMany (최근 7일 createdAt) → JS 에서 일자 그룹화
   *  7. completedRows         — findMany (최근 7일 completedAt) → JS 에서 일자 그룹화
   *
   * groupBy 대신 findMany + JS 그룹화를 쓰는 이유: Postgres timezone-aware date_trunc 는
   * Prisma raw SQL 이 필요하고, 데이터 규모상 7일 × 수백건 수준이라 JS 그룹화가 안전·간결.
   */
  async getDashboard(): Promise<AdminDashboardResponseDto> {
    const now = new Date();
    const todayKstStart = startOfKstDay(now);
    const weekKstStart = startOfKstWeek(now);
    // 7일 범위: 오늘 KST 00:00 - 6일 = 가장 오래된 날의 KST 00:00
    const sevenDaysStart = new Date(
      todayKstStart.getTime() - 6 * 24 * 60 * 60 * 1000,
    );
    // 7일 끝 경계 — 내일 KST 00:00 (오늘 자정 포함)
    const sevenDaysEnd = new Date(
      todayKstStart.getTime() + 24 * 60 * 60 * 1000,
    );

    const [
      todayPending,
      totalPending,
      totalProcessing,
      thisWeekCompleted,
      failedExportPending,
      createdRows,
      completedRows,
    ] = await this.prisma.$transaction([
      // 1. 오늘(KST) 들어온 pending
      this.prisma.order.count({
        where: {
          deletedAt: null,
          status: OrderStatus.pending,
          createdAt: { gte: todayKstStart },
        },
      }),
      // 2. 누적 pending
      this.prisma.order.count({
        where: { deletedAt: null, status: OrderStatus.pending },
      }),
      // 3. 누적 processing
      this.prisma.order.count({
        where: { deletedAt: null, status: OrderStatus.processing },
      }),
      // 4. 이번 주(월~지금) completedAt
      this.prisma.order.count({
        where: {
          deletedAt: null,
          completedAt: { gte: weekKstStart },
        },
      }),
      // 5. failedExportPending — 일괄 ZIP에서 실패한 채 pending 으로 남은 건수
      this.prisma.order.count({
        where: {
          deletedAt: null,
          status: OrderStatus.pending,
          lastExportFailureCode: { not: null },
        },
      }),
      // 6. weeklyTrend.pending 산출용 — 최근 7일 createdAt 들어온 모든 주문 (status 무관)
      this.prisma.order.findMany({
        where: {
          deletedAt: null,
          createdAt: { gte: sevenDaysStart, lt: sevenDaysEnd },
        },
        select: { createdAt: true },
      }),
      // 7. weeklyTrend.completed 산출용 — 최근 7일 completedAt
      this.prisma.order.findMany({
        where: {
          deletedAt: null,
          completedAt: { gte: sevenDaysStart, lt: sevenDaysEnd },
        },
        select: { completedAt: true },
      }),
    ]);

    return {
      kpi: {
        todayPending,
        totalPending,
        totalProcessing,
        thisWeekCompleted,
        failedExportPending,
      },
      weeklyTrend: buildWeeklyTrend(
        sevenDaysStart,
        createdRows.map((r) => r.createdAt),
        completedRows
          .map((r) => r.completedAt)
          .filter((d): d is Date => d !== null),
      ),
    };
  }

  // ─────────────────────────── 4. 완료 처리 (processing → completed) ───────────────────────────

  async complete(id: string): Promise<AdminOrderResponseDto> {
    const order = await this.requireOrder(id);

    // T1-5 — processing 만 허용. 종결 상태(completed/cancelled)·접수(pending) 모두 거부
    if (order.status !== OrderStatus.processing) {
      throw new BusinessException(
        ErrorCode.INVALID_STATUS_TRANSITION,
        409,
        '처리 중 상태의 주문만 완료할 수 있습니다.',
      );
    }

    // completedAt 컬럼은 NULL 일 때만 now() 로 채움 (덮어쓰지 않음 — ERD §5.2)
    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.completed,
        completedAt: order.completedAt ?? new Date(),
      },
    });
    return toAdminOrderResponse(
      updated,
      updated.snapshot as unknown as OrderSnapshot,
    );
  }

  // ─────────────────────────── 내부 헬퍼 ───────────────────────────

  /** 활성 주문 1건을 보장. 없으면 ORDER_NOT_FOUND(404). soft delete 도 미존재로 취급. */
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
}

/**
 * Prisma groupBy 결과를 4종 키로 정규화 — BE-AD1.
 * Order 도메인 normalizeCounts와 동일 모양 (3회 룰 미달이라 도메인별 동거 유지).
 * 누락된 status는 0으로 채워 칩 라벨이 항상 4종을 보여줄 수 있게 한다.
 *
 * Prisma 의 groupBy 결과 타입은 _count 가 `true | object` 유니언으로 추론되어
 * 정확한 좁힘이 까다롭다. 본 헬퍼는 요청 시점에 `_count: { _all: true }`로 고정한
 * 결과만 처리한다는 가정 하에 unknown으로 받고 안전 추출한다.
 */
// ─────────────────────────── KST 헬퍼 (대시보드 시간 범위) ───────────────────────────

/** Asia/Seoul 은 UTC+9 고정(서머타임 없음). 분 단위 계산이라 충분. */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * 주어진 시점 기준 "오늘 KST 00:00" 의 UTC 시각.
 *
 * 동작:
 *  - now 의 UTC 시각에 +9h 를 더해 KST 벽시계로 옮긴 뒤 자정을 잘라낸다.
 *  - 그 결과(KST 자정의 UTC 표기)를 다시 -9h 한 값이 우리가 원하는 "KST 자정에 해당하는 UTC 시각".
 */
function startOfKstDay(now: Date): Date {
  const kstWall = new Date(now.getTime() + KST_OFFSET_MS);
  const kstMidnightUtcLooking = Date.UTC(
    kstWall.getUTCFullYear(),
    kstWall.getUTCMonth(),
    kstWall.getUTCDate(),
  );
  return new Date(kstMidnightUtcLooking - KST_OFFSET_MS);
}

/** "이번 주 월요일 KST 00:00" 의 UTC 시각. KST 의 요일을 기준으로 월~일 주를 잘라 사용. */
function startOfKstWeek(now: Date): Date {
  const todayKstStart = startOfKstDay(now);
  // KST 로 옮겨 요일 추출 (UTC getDay() 가 KST 요일과 어긋나는 경계 케이스 회피)
  const kstWall = new Date(todayKstStart.getTime() + KST_OFFSET_MS);
  const dayOfWeek = kstWall.getUTCDay(); // 0=일, 1=월, ... 6=토
  // 월요일까지 거슬러 갈 일수 (일요일이면 6일 전)
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return new Date(
    todayKstStart.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000,
  );
}

/** UTC 시각을 KST 기준 'YYYY-MM-DD' 로 포맷. */
function formatKstDate(d: Date): string {
  const kstWall = new Date(d.getTime() + KST_OFFSET_MS);
  return kstWall.toISOString().slice(0, 10);
}

/**
 * 7일 추이 빌더 — 정확히 7개 항목을 오래된 날짜→오늘 순으로.
 * 데이터 없는 날짜는 0/0 으로 채운다.
 */
function buildWeeklyTrend(
  sevenDaysStart: Date,
  createdAts: Date[],
  completedAts: Date[],
): WeeklyTrendItemDto[] {
  // 7일치 빈 슬롯 초기화 — date 키로 빠른 조회
  const buckets = new Map<string, { pending: number; completed: number }>();
  for (let i = 0; i < 7; i++) {
    const dayStart = new Date(
      sevenDaysStart.getTime() + i * 24 * 60 * 60 * 1000,
    );
    buckets.set(formatKstDate(dayStart), { pending: 0, completed: 0 });
  }

  // pending = 그 날 createdAt 들어온 모든 주문 (status 무관) — docs §6 필드 정의
  for (const ts of createdAts) {
    const key = formatKstDate(ts);
    const bucket = buckets.get(key);
    if (bucket) bucket.pending += 1;
  }
  // completed = 그 날 completedAt 채워진 주문 수
  for (const ts of completedAts) {
    const key = formatKstDate(ts);
    const bucket = buckets.get(key);
    if (bucket) bucket.completed += 1;
  }

  // Map 삽입 순서가 곧 시간 오름차순 (위 for 루프 i=0~6 보장)
  return Array.from(buckets.entries()).map(([date, v]) => ({
    date,
    pending: v.pending,
    completed: v.completed,
  }));
}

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
