import { IsOptional, IsString, Length, Matches } from 'class-validator';

/**
 * POST /projects 요청 본문.
 * docs/api/01-project.md §1 — name 1~50자, startDate/endDate는 YYYY-MM-DD 문자열.
 * endDate >= startDate 비교는 service 계층에서 INVALID_DATE_RANGE 로 처리.
 */
export class CreateProjectDto {
  @IsString()
  @Length(1, 50)
  name!: string;

  // YYYY-MM-DD 만 허용 (docs/api/README §3.1 직렬화 규칙)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate는 YYYY-MM-DD 형식이어야 합니다.',
  })
  startDate!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate는 YYYY-MM-DD 형식이어야 합니다.',
  })
  endDate!: string;

  // null 또는 undefined 허용 — IsOptional 은 둘 다 통과시킴
  @IsOptional()
  @IsString()
  coverImagePath?: string | null;
}
