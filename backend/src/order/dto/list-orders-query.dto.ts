import { IsEnum, IsOptional, IsString } from 'class-validator';
import { OrderStatus } from '@prisma/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

/**
 * GET /orders 쿼리 — docs/api/05-order.md §2.
 *  - projectId·status 는 선택 필터
 *  - limit·offset 은 PaginationDto 에서 상속
 */
export class ListOrdersQueryDto extends PaginationDto {
  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;
}
