import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ExportService } from './export.service';
import { BatchExportDto } from './dto/batch-export.dto';

/**
 * Export HTTP 라우팅 — docs/api/07-export.md 의 2 엔드포인트.
 *
 * #1 GET  /admin/orders/:id/export       → 단건 ZIP
 * #2 POST /admin/orders/batch/export     → 다중 ZIP (단일 파일 안 주문별 폴더)
 *
 * @Res() 로 Express 응답 객체를 직접 받아 헤더를 설정하고 스트림을 흘려보낸다.
 * 기본 NestJS 응답 직렬화는 JSON 가정이라 바이너리 스트림에 부적합.
 *
 * 검증 에러(ORDER_NOT_FOUND·VALIDATION_FAILED) 는 service / ValidationPipe 단계에서 throw 되며
 * 헤더 설정 전이라 전역 ExceptionFilter 가 정상적으로 JSON 응답으로 가공한다.
 */
@Controller('admin/orders')
export class ExportController {
  constructor(private readonly service: ExportService) {}

  // 정적 경로(batch/export)를 동적 :id 보다 먼저 선언 — 라우터가 'batch' 를 id 로 오인하지 않도록.
  // POST 인 이유: 50개까지 ID 배열을 body 로 받기 때문(URL 길이·캐시 회피).
  @Post('batch/export')
  async downloadBatch(
    @Body() dto: BatchExportDto,
    @Res() res: Response,
  ): Promise<void> {
    const { archive, filename, success, failed } =
      await this.service.createExportBatch(dto.ids);

    // 응답 헤더 — docs §2 (부분 성공 정책)
    //  - X-Export-Result: success/failed 메타를 URL-encoded JSON 으로 직렬화.
    //    클라가 fetch 한 번에 ZIP + 결과 메타를 함께 받음.
    //  - Access-Control-Expose-Headers: 브라우저가 fetch 응답에서 위 헤더와 Content-Disposition 을 읽을 수 있도록 노출.
    const resultPayload = JSON.stringify({ success, failed });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.setHeader('X-Export-Result', encodeURIComponent(resultPayload));
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-Export-Result, Content-Disposition',
    );

    archive.pipe(res);
    await archive.finalize();
  }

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
