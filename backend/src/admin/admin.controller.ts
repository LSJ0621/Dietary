import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { AdminService } from './admin.service';
import { ListAdminOrdersQueryDto } from './dto/list-admin-orders-query.dto';
import { PaginatedResponseDto } from '../common/dto/paginated-response.dto';
import {
  AdminOrderListItemDto,
  AdminOrderResponseDto,
} from './dto/admin-order-response.dto';

/**
 * 관리자 HTTP 라우팅 — docs/api/06-admin.md 의 4 엔드포인트와 1:1 매핑.
 *
 * 인증 없음 (FR-L2-A01 — 과제 범위상 단일 유저).
 * /admin/orders/preview 같은 경로는 없으므로 :id 파라미터 충돌 우려 X.
 */
@Controller('admin/orders')
export class AdminController {
  constructor(private readonly service: AdminService) {}

  // 1. GET /admin/orders
  @Get()
  findAll(
    @Query() query: ListAdminOrdersQueryDto,
  ): Promise<PaginatedResponseDto<AdminOrderListItemDto>> {
    return this.service.findAll(query);
  }

  // 2. GET /admin/orders/:id
  @Get(':id')
  findOne(@Param('id') id: string): Promise<AdminOrderResponseDto> {
    return this.service.findOne(id);
  }

  // 3. PATCH /admin/orders/:id/start-processing
  @Patch(':id/start-processing')
  startProcessing(@Param('id') id: string): Promise<AdminOrderResponseDto> {
    return this.service.startProcessing(id);
  }

  // 4. PATCH /admin/orders/:id/complete
  @Patch(':id/complete')
  complete(@Param('id') id: string): Promise<AdminOrderResponseDto> {
    return this.service.complete(id);
  }
}
