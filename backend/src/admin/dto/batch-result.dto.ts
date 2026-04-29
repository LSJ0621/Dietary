import { AdminOrderResponseDto } from './admin-order-response.dto';

/**
 * 일괄 처리 응답 — docs/api/06-admin.md §5.
 *
 * 정책 (CLAUDE.md ADR-0005·backend.md §5):
 *  - 트랜잭션 X (부분 성공 허용). 각 id 독립 처리 후 success/failed 로 분리.
 *  - failed.errorCode 는 ErrorCode enum 문자열 — 단건 호출이었다면 throw 됐을 코드와 동일.
 *  - failed.message 는 한국어 사용자 메시지(BusinessException.message 그대로).
 *
 * 본 DTO 는 응답 전용이므로 class-validator 데코레이터를 붙이지 않는다 (backend.md §3.5).
 */

export interface BatchFailureDto {
  /** 실패한 주문 ID */
  id: string;
  /** ErrorCode enum 문자열. 예: 'ORDER_NOT_FOUND' · 'INVALID_STATUS_TRANSITION' */
  errorCode: string;
  /** 한국어 사용자 메시지. 결과 모달에 그대로 표시 가능 */
  message: string;
}

export interface BatchStartProcessingResponseDto {
  /** 단건 #3 응답과 동일 모양(snapshot 전체 포함). 성공 건만 들어감. */
  success: AdminOrderResponseDto[];
  /** 실패 건. 단건 호출이었다면 throw 됐을 사유 정보. */
  failed: BatchFailureDto[];
}
