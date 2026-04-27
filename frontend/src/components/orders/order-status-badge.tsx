// 주문 상태 칩 — 09-admin·08-orders-user 양쪽에서 재사용 (08 사이클에서 components/orders/ 로 이동).
// 색은 `.diet-order-status-pill`(중립 클래스)에 정의. 03-history는 같은 색 정의를
// `.diet-history-order-pill` alias로 가져가므로, 어느 한 화면의 변경이 다른 화면에 새지 않는다.
//
// 컴포넌트로 추출한 이유: 테이블·카드·상세 메타·액션 바 안내 등 여러 곳에 같은 모양이 반복.
// 컴포넌트가 라벨까지 책임지므로 호출자는 status만 넘기면 됨.

import type { OrderStatus } from "@/lib/types/order";
import { ORDER_STATUS_LABEL } from "@/lib/types/order";

interface Props {
  status: OrderStatus;
}

export function OrderStatusBadge({ status }: Props) {
  return (
    <span
      className={`diet-order-status-pill is-${status}`}
      // 시각적으로도 텍스트가 있지만, SR이 "상태"임을 명시하도록 라벨 보강.
      aria-label={`주문 상태 ${ORDER_STATUS_LABEL[status]}`}
    >
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}

// 외부에서 라벨만 필요한 경우(헤더 보조 텍스트, 토스트 메시지 등) 재export — 기존 호출부 유지용.
export { ORDER_STATUS_LABEL };
