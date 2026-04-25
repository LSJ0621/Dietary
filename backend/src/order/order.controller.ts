import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { OrderService } from './order.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import { PreviewQueryDto } from './dto/preview-query.dto';
import { PaginatedResponseDto } from '../common/dto/paginated-response.dto';
import {
  OrderListItemDto,
  OrderResponseDto,
} from './dto/order-response.dto';
import { OrderPreviewResponseDto } from './dto/order-preview.dto';

/**
 * Order HTTP 라우팅 — docs/api/05-order.md 의 5 엔드포인트와 1:1 매핑.
 *
 * 주의: 정적 경로(/preview)는 :id 보다 먼저 선언해야 라우팅이 충돌 없이 매칭된다.
 *       관리자 시점(상태 전이 등)은 /admin 라우트 — 별도 도메인.
 */
@Controller('orders')
export class OrderController {
  constructor(private readonly service: OrderService) {}

  // 1. POST /orders
  @Post()
  create(@Body() dto: CreateOrderDto): Promise<OrderResponseDto> {
    return this.service.create(dto);
  }

  // 2. GET /orders
  @Get()
  findAll(
    @Query() query: ListOrdersQueryDto,
  ): Promise<PaginatedResponseDto<OrderListItemDto>> {
    return this.service.findAll(query);
  }

  // 4. GET /orders/preview — :id 보다 먼저
  @Get('preview')
  preview(@Query() query: PreviewQueryDto): Promise<OrderPreviewResponseDto> {
    return this.service.preview(query);
  }

  // 3. GET /orders/:id
  @Get(':id')
  findOne(@Param('id') id: string): Promise<OrderResponseDto> {
    return this.service.findOne(id);
  }

  // 5. PATCH /orders/:id/cancel
  @Patch(':id/cancel')
  cancel(@Param('id') id: string): Promise<OrderResponseDto> {
    return this.service.cancel(id);
  }
}
