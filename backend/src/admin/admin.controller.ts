import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { AdminService } from './admin.service';
import { ListAdminOrdersQueryDto } from './dto/list-admin-orders-query.dto';
import {
  AdminOrderListResponseDto,
  AdminOrderResponseDto,
} from './dto/admin-order-response.dto';
import { BatchStartProcessingDto } from './dto/batch-start-processing.dto';
import { BatchStartProcessingResponseDto } from './dto/batch-result.dto';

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
  ): Promise<AdminOrderListResponseDto> {
    return this.service.findAll(query);
  }

  // 2. GET /admin/orders/:id
  @Get(':id')
  findOne(@Param('id') id: string): Promise<AdminOrderResponseDto> {
    return this.service.findOne(id);
  }

  // 5. PATCH /admin/orders/batch/start-processing — 정적 경로를 동적 :id 보다 먼저 선언하여
  //    Nest 라우터가 'batch' 를 id 로 오인하지 않도록 한다.
  @Patch('batch/start-processing')
  startProcessingBatch(
    @Body() dto: BatchStartProcessingDto,
  ): Promise<BatchStartProcessingResponseDto> {
    return this.service.startProcessingBatch(dto.ids);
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
