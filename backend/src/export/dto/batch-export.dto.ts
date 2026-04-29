import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
} from 'class-validator';

/**
 * POST /admin/orders/batch/export 입력 — docs/api/07-export.md §2.
 *
 * 검증 규칙:
 *  - ids 는 1~50개 문자열 배열. 위반 시 ValidationPipe 가 400 VALIDATION_FAILED.
 *  - ids 중 하나라도 미존재/삭제 → 부분 ZIP 만들지 않고 전체 거부(404 ORDER_NOT_FOUND).
 */
export class BatchExportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  ids!: string[];
}
