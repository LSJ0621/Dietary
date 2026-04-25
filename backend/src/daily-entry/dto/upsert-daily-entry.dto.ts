import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';
import { MealSlot } from '@prisma/client';

/**
 * PUT /projects/:projectId/entries/:date 본문의 meals[] 항목.
 * docs/api/02-daily-entry.md §1 — 본문 검증 규칙과 1:1 일치.
 *
 * 검증 정책:
 *  - 도메인별 비즈니스 코드(DUPLICATE_MEAL_SLOT·EMPTY_ENTRY·DATE_OUT_OF_PROJECT_RANGE)는 service 가 던짐.
 *  - slot enum 위반은 docs/api/02 §1 에러 표에 INVALID_SLOT 명시가 없으므로 ValidationPipe 가 처리 →
 *    응답은 VALIDATION_FAILED(400). docs SoT 그대로.
 */
export class UpsertMealDto {
  @IsEnum(MealSlot)
  slot!: MealSlot;

  // null 허용 (사진 없음). class-validator 는 IsOptional 이 null 도 통과시킴.
  @IsOptional()
  @IsString()
  imagePath?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  foodName?: string | null;

  @IsOptional()
  @IsNumber()
  carbs?: number | null;

  @IsOptional()
  @IsNumber()
  protein?: number | null;

  @IsOptional()
  @IsNumber()
  fat?: number | null;

  @IsOptional()
  @IsNumber()
  calories?: number | null;
}

/**
 * PUT /projects/:projectId/entries/:date 요청 본문.
 * 모든 필드 선택. 멱등 upsert — 같은 본문 두 번 호출 시 동일 결과.
 *
 * 의미:
 *  - weight·reflection 미포함(undefined) → 기존 값 유지. null 명시 → null 로 설정.
 *  - meals 미포함(undefined) → 기존 끼니 유지. 배열(빈 배열 포함) → 해당 배열이 끼니 전체 상태.
 *
 * 비즈니스 검증(EMPTY_ENTRY·DATE_OUT_OF_PROJECT_RANGE·DUPLICATE_MEAL_SLOT)은 service 가 담당.
 */
export class UpsertDailyEntryDto {
  @IsOptional()
  @IsNumber()
  weight?: number | null;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  reflection?: string | null;

  // ArrayMaxSize 는 두지 않는다 — 5개 이상이면 슬롯 enum(4개) 특성상 무조건 중복이 발생하므로
  // service 의 DUPLICATE_MEAL_SLOT(400) 가 자연스럽게 잡는다 (비즈니스 코드 우선 정책).
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertMealDto)
  meals?: UpsertMealDto[];
}
