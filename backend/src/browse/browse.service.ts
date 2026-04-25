import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorCode } from '../common/error-code.enum';
import { BusinessException } from '../common/exceptions/business.exception';
import { CalendarResponseDto } from './dto/calendar-response.dto';

/**
 * Browse 도메인 서비스 — 달력 뷰 조회 전용.
 * docs/api/04-browse.md §1 — GET /projects/:projectId/calendar
 *
 * 책임:
 *  1) `month` 형식 검증 (YYYY-MM, 월 1~12)
 *  2) projectId 존재 검증 (soft delete 포함)
 *  3) 해당 월의 DailyEntry(deletedAt IS NULL) 날짜 목록 추출 → 오름차순 YYYY-MM-DD
 *
 * 단순 조회라 통합 테스트 작성하지 않음 — 단위 테스트로 충분 (test-strategy.md §2).
 */
@Injectable()
export class BrowseService {
  constructor(private readonly prisma: PrismaService) {}

  async getCalendar(
    projectId: string,
    month: string,
  ): Promise<CalendarResponseDto> {
    // 1) month 형식·범위 검증
    const range = parseMonth(month);
    if (!range) {
      throw new BusinessException(
        ErrorCode.INVALID_MONTH_FORMAT,
        400,
        'month는 YYYY-MM 형식(월은 01~12)이어야 합니다.',
      );
    }

    // 2) 프로젝트 존재 확인 (활성·종료 무관, 단 soft delete 는 제외)
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      select: { id: true },
    });
    if (!project) {
      throw new BusinessException(
        ErrorCode.PROJECT_NOT_FOUND,
        404,
        '프로젝트를 찾을 수 없습니다.',
      );
    }

    // 3) 월 범위 [start, end) 안의 DailyEntry 날짜만 조회.
    //    select 로 date 만 끌어와 페이로드 최소화. DB orderBy 로 정렬.
    const entries = await this.prisma.dailyEntry.findMany({
      where: {
        projectId,
        deletedAt: null,
        date: { gte: range.start, lt: range.end },
      },
      select: { date: true },
      orderBy: { date: 'asc' },
    });

    return {
      month,
      daysWithRecords: entries.map((e) => formatDateOnly(e.date)),
    };
  }
}

// 모듈 외부 헬퍼 ────────────────────────────────────────────

/**
 * `YYYY-MM` 문자열을 검증하고 [start, end) 월 범위(UTC 자정)로 변환.
 *  - 형식 불일치 또는 월 범위(1~12) 밖이면 null 반환 → service 가 INVALID_MONTH_FORMAT 던짐.
 *  - end 는 다음 달 1일(exclusive)로 잡아 `date < end` 비교가 안전.
 */
function parseMonth(month: string): { start: Date; end: Date } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return null;
  const year = Number(m[1]);
  const monthNum = Number(m[2]);
  // 자릿수는 정규식이 잡지만 13·00 같은 잘못된 값을 한 번 더 거름.
  if (monthNum < 1 || monthNum > 12) return null;
  const start = new Date(Date.UTC(year, monthNum - 1, 1));
  const end = new Date(Date.UTC(year, monthNum, 1));
  return { start, end };
}

/**
 * Prisma Date(@db.Date) → 'YYYY-MM-DD'.
 * @db.Date 는 UTC 자정 Date 로 들어오므로 toISOString 의 앞 10글자만 잘라낸다.
 */
function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}
