import { Controller, Get } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardResponseDto } from './dto/dashboard-response.dto';

/**
 * Dashboard HTTP 라우팅 — docs/api/03-dashboard.md.
 * 단일 엔드포인트(GET /dashboard) 가 state 분기로 모든 케이스를 표현.
 *
 * 쿼리·바디·경로 파라미터 모두 없음. 항상 200 OK (5xx 외 에러는 분기로 흡수).
 */
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  // GET /dashboard
  @Get()
  getDashboard(): Promise<DashboardResponseDto> {
    return this.service.getDashboard();
  }
}
