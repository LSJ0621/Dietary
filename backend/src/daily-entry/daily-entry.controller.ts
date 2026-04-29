import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DailyEntryService } from './daily-entry.service';
import { UpsertDailyEntryDto } from './dto/upsert-daily-entry.dto';
import { ListEntriesQueryDto } from './dto/list-entries-query.dto';
import {
  DailyEntryResponseDto,
  DailyEntrySummaryDto,
} from './dto/daily-entry-response.dto';
import { MealImageResponseDto } from './dto/meal-image-response.dto';
import { PaginatedResponseDto } from '../common/dto/paginated-response.dto';

/**
 * DailyEntry HTTP 라우팅. 비즈니스 로직은 DailyEntryService.
 * docs/api/02-daily-entry.md 의 5 엔드포인트(upsert·목록·단건·삭제·끼니 이미지 업로드)와 1:1 매핑.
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
  // 응답은 nullable — "그날 안 적은 게 정상 상태"라 entry 부재 시 200 + null 반환
  // (ENTRY_NOT_FOUND throw 폐지). PUT/DELETE 는 ENTRY_NOT_FOUND 유지.
  @Get(':date')
  findOne(
    @Param('projectId') projectId: string,
    @Param('date') date: string,
  ): Promise<DailyEntryResponseDto | null> {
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

  // 5. POST /projects/:projectId/entries/:date/meals/:slot/image — 201 Created
  // limits.fileSize 로 1차 거름. service 가 동일 한도로 보강 검사하여 비즈니스 코드 일관성 확보.
  @Post(':date/meals/:slot/image')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  uploadMealImage(
    @Param('projectId') projectId: string,
    @Param('date') date: string,
    @Param('slot') slot: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<MealImageResponseDto> {
    return this.service.saveMealImage(projectId, date, slot, file);
  }
}
