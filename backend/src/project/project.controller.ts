import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ProjectService } from './project.service';
import { CreateProjectDto } from './dto/create-project.dto';
import {
  ListProjectsQueryDto,
  UpdateProjectDto,
} from './dto/update-project.dto';
import {
  PaginatedResponseDto,
} from '../common/dto/paginated-response.dto';
import { ProjectResponseDto } from './dto/project-response.dto';
import { CoverImageResponseDto } from './dto/cover-image-response.dto';

/**
 * Project HTTP 라우팅. 비즈니스 로직은 ProjectService 가 담당.
 * docs/api/01-project.md 의 엔드포인트 7개와 1:1 매핑.
 */
@Controller('projects')
export class ProjectController {
  constructor(private readonly service: ProjectService) {}

  // 7. POST /projects/cover-image
  // 정적 경로는 :id 보다 먼저 선언. file 필드명은 docs/api/README §3.5에 따라 'file' 고정.
  // FileInterceptor의 `limits` 옵션은 의도적으로 미설정 — service에서 FILE_TOO_LARGE 코드로 직접 검증해 docs SoT와 일치시킴.
  @Post('cover-image')
  @UseInterceptors(FileInterceptor('file'))
  uploadCoverImage(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<CoverImageResponseDto> {
    return this.service.saveCoverImage(file);
  }

  // 1. POST /projects
  @Post()
  create(@Body() dto: CreateProjectDto): Promise<ProjectResponseDto> {
    return this.service.create(dto);
  }

  // 2. GET /projects
  @Get()
  findAll(
    @Query() query: ListProjectsQueryDto,
  ): Promise<PaginatedResponseDto<ProjectResponseDto>> {
    return this.service.findAll(query);
  }

  // 3. GET /projects/active
  // 정적 경로는 :id 보다 먼저 선언해야 라우팅이 충돌 없이 매칭됨.
  // 응답은 nullable — "활성 책 없음"이 정상 상태라 200 + null 반환 (NO_ACTIVE_PROJECT throw 폐지).
  @Get('active')
  findActive(): Promise<ProjectResponseDto | null> {
    return this.service.findActive();
  }

  // 4. GET /projects/:id
  @Get(':id')
  findOne(@Param('id') id: string): Promise<ProjectResponseDto> {
    return this.service.findOne(id);
  }

  // 5. PATCH /projects/:id
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ): Promise<ProjectResponseDto> {
    return this.service.update(id, dto);
  }

  // 6. PATCH /projects/:id/close
  @Patch(':id/close')
  close(@Param('id') id: string): Promise<ProjectResponseDto> {
    return this.service.close(id);
  }
}
