import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { OrderStatus } from '@prisma/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

/**
 * GET /admin/orders 쿼리 — docs/api/06-admin.md §1.
 *  - status: 선택. 생략 시 전체.
 *  - sort:   'createdAt:asc' | 'createdAt:desc' (기본 desc).
 *  - limit·offset: PaginationDto 상속.
 *
 * sort 는 union 문자열이므로 IsIn 으로 통제. 비즈니스 코드(INVALID_STATUS_TRANSITION 등)와
 * 무관한 단순 형식 검증 — DTO 에서 거른다(CLAUDE.md "DTO 검증 정책").
 */
export type AdminOrdersSort = 'createdAt:asc' | 'createdAt:desc';

export class ListAdminOrdersQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsIn(['createdAt:asc', 'createdAt:desc'])
  sort?: AdminOrdersSort;
}
