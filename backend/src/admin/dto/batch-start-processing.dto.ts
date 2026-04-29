import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
} from 'class-validator';

/**
 * PATCH /admin/orders/batch/start-processing 입력 — docs/api/06-admin.md §5.
 *
 * 검증 규칙:
 *  - ids 는 1~50개 문자열 배열. 위반 시 ValidationPipe 가 400 VALIDATION_FAILED.
 *  - 단건 ID 형식(cuid) 검증은 단건 #3 핸들러와 마찬가지로 강제하지 않는다 — 미존재는
 *    각 항목 처리 단계에서 ORDER_NOT_FOUND 로 분기되어 응답 failed 배열에 들어간다.
 */
export class BatchStartProcessingDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  ids!: string[];
}
