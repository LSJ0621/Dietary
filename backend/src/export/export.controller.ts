import { Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ExportService } from './export.service';

/**
 * Export HTTP 라우팅 — docs/api/07-export.md 의 1 엔드포인트.
 *
 * GET /admin/orders/:id/export → ZIP 바이너리 스트림.
 *
 * @Res() 로 Express 응답 객체를 직접 받아 헤더를 설정하고 스트림을 흘려보낸다.
 * 기본 NestJS 응답 직렬화는 JSON 가정이라 바이너리 스트림에 부적합.
 *
 * 검증 에러(ORDER_NOT_FOUND/EXPORT_NOT_AVAILABLE) 는 service 단계에서 throw 되며
 * 헤더 설정 전이라 전역 ExceptionFilter 가 정상적으로 JSON 응답으로 가공한다.
 */
@Controller('admin/orders')
export class ExportController {
  constructor(private readonly service: ExportService) {}

  @Get(':id/export')
  async download(
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { archive, filename } = await this.service.createExport(id);

    // 응답 헤더 — docs §1 성공 응답
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );

    // archive → res 파이프 후 finalize. archive 의 'error' 는 res 에 전파되어 끊김.
    archive.pipe(res);
    await archive.finalize();
  }
}
