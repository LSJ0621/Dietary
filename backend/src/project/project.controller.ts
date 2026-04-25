import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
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

/**
 * Project HTTP 라우팅. 비즈니스 로직은 ProjectService 가 담당.
 * docs/api/01-project.md 의 엔드포인트 6개와 1:1 매핑.
 *
 * 주의: 표지 이미지 임시 업로드(POST /projects/cover-image)는 2차 패스에서 추가 예정.
 */
@Controller('projects')
export class ProjectController {
  constructor(private readonly service: ProjectService) {}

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
  @Get('active')
  findActive(): Promise<ProjectResponseDto> {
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
