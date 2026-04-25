import { IsString, Matches } from 'class-validator';

/**
 * GET /orders/preview 쿼리 — docs/api/05-order.md §4.
 * 박제 X, 실시간 계산 — 그러나 입력 검증 정책은 POST /orders 와 동일.
 */
export class PreviewQueryDto {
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
