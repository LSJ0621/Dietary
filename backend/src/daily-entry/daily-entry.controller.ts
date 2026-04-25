import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { DailyEntryService } from './daily-entry.service';
import { UpsertDailyEntryDto } from './dto/upsert-daily-entry.dto';
import { ListEntriesQueryDto } from './dto/list-entries-query.dto';
import {
  DailyEntryResponseDto,
  DailyEntrySummaryDto,
} from './dto/daily-entry-response.dto';
import { PaginatedResponseDto } from '../common/dto/paginated-response.dto';

/**
 * DailyEntry HTTP 라우팅. 비즈니스 로직은 DailyEntryService.
 * docs/api/02-daily-entry.md 의 4 엔드포인트(upsert·목록·단건·삭제)와 1:1 매핑.
 *
 * 끼니 이미지 업로드(POST .../meals/:slot/image)는 2차 패스에서 추가 예정.
 */
@Controller('projects/:projectId/entries')
export class DailyEntryController {
  constructor(private readonly service: DailyEntryService) {}

  // 1. PUT /projects/:projectId/entries/:date
  @Put(':date')
  upsert(
    @Param('projectId') projectId: string,
    @Param('date') date: string,
    @Body() dto: UpsertDailyEntryDto,
  ): Promise<DailyEntryResponseDto> {
    return this.service.upsertEntry(projectId, date, dto);
  }

  // 2. GET /projects/:projectId/entries
  @Get()
  findAll(
    @Param('projectId') projectId: string,
    @Query() query: ListEntriesQueryDto,
  ): Promise<PaginatedResponseDto<DailyEntrySummaryDto>> {
    return this.service.findAll(projectId, query);
  }

  // 3. GET /projects/:projectId/entries/:date
  @Get(':date')
  findOne(
    @Param('projectId') projectId: string,
    @Param('date') date: string,
  ): Promise<DailyEntryResponseDto> {
    return this.service.findOne(projectId, date);
  }

  // 4. DELETE /projects/:projectId/entries/:date — 204 No Content
  @Delete(':date')
  @HttpCode(204)
  remove(
    @Param('projectId') projectId: string,
    @Param('date') date: string,
  ): Promise<void> {
    return this.service.remove(projectId, date);
  }
}
