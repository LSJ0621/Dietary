"use client";

// 03-history 카드 1건 — 책장에 꽂힌 한 권.
// stretched-link 패턴(§9): <Link>가 카드 전체를 덮고, 보조 버튼은 카드 위로 띄움.
//   - 1차 액션: 카드 본체 클릭 → /history/{id}
//   - 2차 액션: 호버/포커스 시 페이드 인 → /book-preview?projectId={id}
// Client인 이유: 보조 버튼이 router.push를 호출 + 호버 인터랙션을 가짐.
// DOM 순서: <Link>(1차 액션)를 article 첫 자식으로 둬서 키보드 Tab이 카드 → 보조 button 순으로 흐르게 한다.
// 시각 위치는 stretched-link CSS(position:absolute; inset:0)로 제어하므로 DOM 순서와 무관.

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Book, BookOpen } from "lucide-react";
import type { CompletedProjectListItem } from "@/lib/types/history";
import type { OrderStatus } from "@/lib/types/order";
import { imageUrl } from "@/lib/imageUrl";
import { formatPeriod } from "@/lib/format";

interface Props {
  project: CompletedProjectListItem;
  // 첫 줄(데스크탑 4장) above-the-fold 카드는 LCP 최적화 대상.
  priority?: boolean;
}

// 기간(일) — endDate - startDate + 1
function totalDaysOf(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

// 00-layout §6.2 — 주문 상태 칩 라벨. 03-history.md §11.
const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "접수",
  processing: "처리 중",
  completed: "책 주문 완료",
  cancelled: "취소됨",
};

export function CompletedProjectCard({ project, priority = false }: Props) {
  const router = useRouter();
  const cover = imageUrl(project.coverImagePath);
  const total = totalDaysOf(project.startDate, project.endDate);

  // 보조 버튼은 stretched-link "위"에 z-index로 떠 있어야 한다 — 동일 좌표를 두 인터랙션이 공유.
  // 클릭은 router.push 직접 호출(중첩 <a> 회피).
  const handleSecondary = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    router.push(`/book-preview?projectId=${project.id}`);
  };

  return (
    <article className="diet-history-card">
      {/* 카드 본체 = stretched-link. article 첫 자식으로 두어 키보드 Tab 1순위.
          시각 위치는 CSS(position:absolute; inset:0)로 카드 전체를 덮음. */}
      <Link
        href={`/history/${project.id}`}
        className="diet-history-card-link"
        aria-label={`${project.name} 기록 다시 보기`}
      >
        <span className="sr-only">{project.name} 기록 다시 보기</span>
      </Link>

      {/* 표지 영역 — 종료 뱃지 + 호버 보조 액션을 자식으로 가짐 */}
      <div className="diet-history-card-cover">
        {cover ? (
          <Image
            src={cover}
            alt={`${project.name} 표지`}
            width={320}
            height={400}
            className="diet-history-card-cover-img"
            sizes="(max-width: 480px) 90vw, (max-width: 1023px) 45vw, (max-width: 1279px) 30vw, 22vw"
            priority={priority}
          />
        ) : (
          // 00-layout §6.3 placeholder — 4:5 비율 유지
          <div className="diet-history-card-cover-placeholder" aria-hidden="true">
            <Book size={28} strokeWidth={1.5} />
            <small>{project.name}</small>
          </div>
        )}
        {/* 종료 뱃지 — 표지 좌상단에 띄움(00-layout §6.2 옅은 회) */}
        <span className="diet-history-card-status">종료</span>

        {/* 호버/포커스 시 페이드 인되는 보조 액션 — 표지 우하단.
            stretched-link 위(z-index:2)에서 클릭 가능. DOM 마지막 = Tab 마지막 순서. */}
        <button
          type="button"
          className="diet-history-card-secondary"
          onClick={handleSecondary}
          aria-label={`${project.name} 한 권으로 펼쳐 보기`}
        >
          <BookOpen size={14} strokeWidth={1.7} />
          한 권으로 펼쳐 보기
        </button>
      </div>

      {/* 텍스트 영역 */}
      <div className="diet-history-card-meta">
        <h2 className="diet-history-card-name">{project.name}</h2>
        <p className="diet-history-card-period tabular-nums">
          {formatPeriod(project.startDate, project.endDate)} · {total}일
        </p>
        {project.latestOrderStatus && (
          <span
            className={`diet-history-order-pill is-${project.latestOrderStatus}`}
          >
            {ORDER_STATUS_LABEL[project.latestOrderStatus]}
          </span>
        )}
      </div>
    </article>
  );
}
