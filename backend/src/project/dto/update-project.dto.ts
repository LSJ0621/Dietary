import { IsBoolean, IsOptional, IsString, Length, Matches } from 'class-validator';

/**
 * PATCH /projects/:id 요청 본문.
 * docs/api/01-project.md §5 — 모든 필드 선택, 1개 이상 필수 (EMPTY_PATCH_BODY 검사는 service).
 */
export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @Length(1, 50)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate는 YYYY-MM-DD 형식이어야 합니다.',
  })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate는 YYYY-MM-DD 형식이어야 합니다.',
  })
  endDate?: string;

  // null 명시 시 표지 제거
  @IsOptional()
  @IsString()
  coverImagePath?: string | null;

  // 기간 축소 시 잘려나갈 기록을 함께 soft delete 할지 여부.
  // false/미지정이고 고아 기록이 존재하면 422(RANGE_SHRINK_ORPHANS_RECORDS) — 다이얼로그 노출.
  // true 면 cascade soft delete + 기간 갱신을 한 트랜잭션으로 진행.
  @IsOptional()
  @IsBoolean()
  confirmShrinkDeletes?: boolean;
}

/**
 * GET /projects 쿼리 — status 필터 + 공통 페이지네이션.
 * 별도 파일로 분리하지 않고 같은 DTO 모듈에 둠 (도메인 응집도 우선).
 */
import { IsEnum } from 'class-validator';
import { ProjectStatus } from '@prisma/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class ListProjectsQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;
}
