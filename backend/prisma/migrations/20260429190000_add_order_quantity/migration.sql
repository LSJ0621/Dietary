-- Order 테이블에 주문 수량(quantity) 본체 컬럼 추가.
-- 사용자가 "몇 권을 주문할지" 입력 — 기본 1, 최소 1, 상한 없음.
-- 기존 row는 default 1로 회고 처리. snapshot은 건드리지 않음(ADR-0005 영향 없음).
ALTER TABLE "Order"
  ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;
