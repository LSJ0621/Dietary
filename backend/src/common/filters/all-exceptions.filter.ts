import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ErrorCode } from '../error-code.enum';
import { BusinessException } from '../exceptions/business.exception';

// HTTP status → 헤더용 영문 텍스트 매핑 (docs/api/README §3.3 `error` 필드)
const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
};

/**
 * 전역 예외 필터 — 모든 응답을 `{ statusCode, error, message, code, ...extra }` 모양으로 통일.
 * - BusinessException: code·extra 그대로 사용
 * - HttpException(NestJS 기본): VALIDATION_FAILED 또는 HTTP_ERROR로 매핑
 * - 그 외: 500 + 로깅
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code: string = 'INTERNAL_ERROR';
    let extra: Record<string, unknown> = {};

    if (exception instanceof BusinessException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse() as Record<string, unknown>;
      message = (body.message as string) ?? exception.message;
      code = exception.code;
      extra = exception.extra ?? {};
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const responseBody = exception.getResponse();
      if (typeof responseBody === 'string') {
        message = responseBody;
      } else if (typeof responseBody === 'object' && responseBody !== null) {
        message = (responseBody as { message?: string | string[] }).message ?? exception.message;
      }
      code = statusCode === 400 ? ErrorCode.VALIDATION_FAILED : 'HTTP_ERROR';
    } else {
      this.logger.error('Unhandled exception', exception instanceof Error ? exception.stack : exception);
    }

    res.status(statusCode).json({
      statusCode,
      error: STATUS_TEXT[statusCode] ?? 'Error',
      message,
      code,
      ...extra,
    });
  }
}
