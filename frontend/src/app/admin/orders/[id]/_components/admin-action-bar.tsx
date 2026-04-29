// 09-admin §5.6 — 액션 바 (3분기).
//   pending    → "📦 ZIP 내보내기 & 처리 시작" (원클릭 — export → start-processing 시퀀스)
//   processing → "✓ 완료 처리" + 보조 "ZIP 다시 받기" (운영자가 ZIP 분실 시 재다운로드)
//   completed/cancelled → "이 주문은 종결됐어요" 안내
//
// 호출자(admin-order-shell)가 다이얼로그를 띄우고 시퀀스를 실행 — 본 컴포넌트는 클릭 트리거만.

import { Check, Download, Loader2, Package } from "lucide-react";
import type { OrderStatus } from "@/lib/types/order";

interface Props {
  status: OrderStatus;
  exporting: boolean;
  completing: boolean;
  onClickStart: () => void;
  onClickComplete: () => void;
  // processing 상태 보조 액션 — ZIP만 다시 받기. pending에서는 사용 안 함.
  onClickReexport: () => void;
}

export function AdminActionBar({
  status,
  exporting,
  completing,
  onClickStart,
  onClickComplete,
  onClickReexport,
}: Props) {
  if (status === "pending") {
    return (
      <div className="diet-admin-action-bar">
        <button
          type="button"
          className="diet-admin-action-primary"
          onClick={onClickStart}
          disabled={exporting}
          aria-label="ZIP 내보내기 및 처리 시작"
        >
          {exporting ? (
            <>
              <Loader2 size={16} strokeWidth={1.7} className="diet-admin-action-spin" />
              ZIP 만들고 있어요…
            </>
          ) : (
            <>
              <Package size={16} strokeWidth={1.7} />
              ZIP 내보내기 & 처리 시작
            </>
          )}
        </button>
        <p className="diet-admin-action-hint">
          한 번 클릭으로 ZIP을 받고, 동시에 주문 상태가 처리 중으로 바뀝니다.
        </p>
      </div>
    );
  }

  if (status === "processing") {
    return (
      <div className="diet-admin-action-bar">
        <button
          type="button"
          className="diet-admin-action-primary"
          onClick={onClickComplete}
          disabled={completing || exporting}
          aria-label="완료 처리"
        >
          {completing ? (
            <>
              <Loader2 size={16} strokeWidth={1.7} className="diet-admin-action-spin" />
              처리 중…
            </>
          ) : (
            <>
              <Check size={16} strokeWidth={1.7} />
              완료 처리
            </>
          )}
        </button>
        {/* 보조 — ZIP 분실 / 이전 시도 실패 복구용. 상태 전이는 일으키지 않음. */}
        <button
          type="button"
          className="diet-admin-action-secondary"
          onClick={onClickReexport}
          disabled={exporting || completing}
          aria-label="ZIP 다시 받기"
        >
          {exporting ? (
            <>
              <Loader2 size={14} strokeWidth={1.7} className="diet-admin-action-spin" />
              ZIP 만들고 있어요…
            </>
          ) : (
            <>
              <Download size={14} strokeWidth={1.7} />
              ZIP 다시 받기
            </>
          )}
        </button>
        <p className="diet-admin-action-hint">
          인쇄·발송이 끝난 뒤 클릭해 완료 상태로 바꿉니다.
        </p>
      </div>
    );
  }

  // completed / cancelled — 종결 안내
  return (
    <div className="diet-admin-action-bar is-final">
      <p className="diet-admin-action-final">이 주문은 종결됐어요.</p>
    </div>
  );
}
