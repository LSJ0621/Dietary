import { HttpException } from '@nestjs/common';
import { ErrorCode } from '../error-code.enum';

/**
 * 비즈니스 규칙 위반 예외.
 * 전역 ExceptionFilter가 이 객체를 가공해서 docs/api/README §3.3 응답 모양으로 변환.
 *
 * @param code   ErrorCode enum 값 — 클라이언트가 분기에 사용
 * @param status HTTP 상태 코드 (400/404/409/413/422 등)
 * @param message 사람이 읽을 메시지 (한국어 OK)
 * @param extra  응답 본문에 함께 노출할 부가 정보 (예: affectedEntryCount/affectedDates)
 */
export class BusinessException extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    status: number,
    message: string,
    public readonly extra?: Record<string, unknown>,
  ) {
    super({ statusCode: status, message, code, ...(extra ?? {}) }, status);
  }
}
