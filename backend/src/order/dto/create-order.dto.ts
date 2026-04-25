import { IsString, Matches } from 'class-validator';

/**
 * POST /orders 요청 본문 — docs/api/05-order.md §1.
 *
 * 검증 정책 (이전 도메인에서 합의):
 *  - 형식 검증(YYYY-MM-DD, 문자열)만 DTO 에서 거른다.
 *  - 비즈니스 코드(RANGE_OUT_OF_PROJECT·INVALID_RANGE·EMPTY_ORDER_RANGE·PROJECT_NOT_FOUND)는
 *    service 에서 BusinessException 으로 던진다.
 */
export class CreateOrderDto {
  @IsString()
  projectId!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'rangeStart는 YYYY-MM-DD 형식이어야 합니다.',
  })
  rangeStart!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'rangeEnd는 YYYY-MM-DD 형식이어야 합니다.',
  })
  rangeEnd!: string;
}
