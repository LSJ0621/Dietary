import { Injectable } from '@nestjs/common';
import { Order, OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';
import { BusinessException } from '../common/exceptions/business.exception';
import { PaginatedResponseDto } from '../common/dto/paginated-response.dto';
import { ListAdminOrdersQueryDto } from './dto/list-admin-orders-query.dto';
import {
  AdminOrderListItemDto,
  AdminOrderResponseDto,
  toAdminOrderListItem,
  toAdminOrderResponse,
} from './dto/admin-order-response.dto';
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

  async findAll(
    query: ListAdminOrdersQueryDto,
  ): Promise<PaginatedResponseDto<AdminOrderListItemDto>> {
    const where: Prisma.OrderWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
    };
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;
    // sort 기본값: createdAt:desc (docs §1)
    const orderBy: Prisma.OrderOrderByWithRelationInput =
      query.sort === 'createdAt:asc'
        ? { createdAt: 'asc' }
        : { createdAt: 'desc' };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy,
        take: limit,
        skip: offset,
        include: { project: { select: { name: true } } },
      }),
    ]);

    return {
      total,
      items: items.map((o) =>
        toAdminOrderListItem(o as Order & { project: { name: string } }),
      ),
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
