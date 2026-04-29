-- Order 테이블에 일괄 ZIP 추출 실패 추적용 컬럼 2개 추가.
-- docs/api/07-export.md §2 — 부분 성공 정책의 영구 추적 (실패 시 ErrorCode + 시각 박제, 성공 시 NULL 리셋).
-- ADR-0005 영향 없음 — snapshot 컬럼은 그대로 불변.
ALTER TABLE "Order"
  ADD COLUMN "lastExportFailureCode" TEXT,
  ADD COLUMN "lastExportFailureAt" TIMESTAMP(3);
