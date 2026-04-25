import { Controller, Get, Param, Query } from '@nestjs/common';
import { BrowseService } from './browse.service';
import { CalendarQueryDto } from './dto/calendar-query.dto';
import { CalendarResponseDto } from './dto/calendar-response.dto';

/**
 * Browse HTTP 라우팅 — 달력 뷰 1개 엔드포인트.
 * docs/api/04-browse.md §1 — GET /projects/:projectId/calendar?month=YYYY-MM
 *
 * 리스트 뷰·날짜 상세는 02-daily-entry 의 라우팅을 그대로 재사용 (본 모듈 책임 아님).
 */
@Controller('projects/:projectId/calendar')
export class BrowseController {
  constructor(private readonly service: BrowseService) {}

  // GET /projects/:projectId/calendar
  @Get()
  getCalendar(
    @Param('projectId') projectId: string,
    @Query() query: CalendarQueryDto,
  ): Promise<CalendarResponseDto> {
    return this.service.getCalendar(projectId, query.month);
  }
}
