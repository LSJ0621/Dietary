import { Controller, Get } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminDashboardResponseDto } from './dto/admin-dashboard-response.dto';

/**
 * 운영자 대시보드 라우팅 — docs/api/06-admin.md §6.
 *
 * AdminController(prefix `admin/orders`) 와 prefix 가 달라서 별도 컨트롤러로 분리.
 * 같은 도메인 폴더 안에 두어 backend.md §1 도메인 단위 구조를 유지한다.
 *
 * 인증 없음(FR-L2-A01) — /admin 화면 진입 자체에 게이팅이 없으므로 본 호출도 마찬가지.
 */
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly service: AdminService) {}

  // 6. GET /admin/dashboard
  @Get()
  getDashboard(): Promise<AdminDashboardResponseDto> {
    return this.service.getDashboard();
  }
}
