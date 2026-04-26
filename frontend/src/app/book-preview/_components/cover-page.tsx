// 04-book-preview 표지 페이지 (§5.2).
// 표지 이미지 + 책 제목 + 기간 라벨 + 카운트 카피(0/1/N) + 시작→마지막 체중 + 미니 라인.
// 인터랙션 없음 — Server Component (frontend.md §3).

import Image from "next/image";
import { Book } from "lucide-react";
import type { OrderPreview } from "@/lib/types/book-preview";
import { imageUrl } from "@/lib/imageUrl";
import { MiniWeightChart } from "@/components/book-preview/mini-weight-chart";

interface Props {
  preview: OrderPreview;
}

export function CoverPage({ preview }: Props) {
  const { cover, summary } = preview;
  const img = imageUrl(cover.coverSourcePath);
  const showWeightLine = cover.startWeight !== null && cover.endWeight !== null;

  return (
    <article className="diet-book-page diet-book-cover" aria-label="표지">
      {img ? (
        <Image
          src={img}
          alt={`${cover.title} 표지`}
          width={400}
          height={500}
          className="diet-book-cover-image"
          sizes="(max-width: 768px) 80vw, 360px"
          priority
        />
      ) : (
        // 00-layout §6.3 placeholder
        <div className="diet-book-cover-placeholder" aria-hidden="true">
          <Book size={28} strokeWidth={1.5} />
          <small>{cover.title}</small>
        </div>
      )}
      <div className="diet-book-cover-meta">
        <h2 className="diet-book-cover-title">{cover.title}</h2>
        <p className="diet-book-cover-period">{cover.period}</p>
        <p className="diet-book-cover-count">
          {formatCountCopy(summary.totalRecordedDays)}
        </p>
        {showWeightLine && (
          <div className="diet-book-cover-weight-row">
            <MiniWeightChart
              series={summary.weightSeries}
              startWeight={cover.startWeight}
              endWeight={cover.endWeight}
            />
            <span className="diet-book-cover-weight-line tabular-nums">
              시작 {(cover.startWeight as number).toFixed(1)}kg → 마지막{" "}
              {(cover.endWeight as number).toFixed(1)}kg
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

// §5.2.1 — 1/N 분기. 0은 EmptyRange로 분기되어 표지가 그려지지 않음 (§5.2.1).
function formatCountCopy(n: number): string {
  if (n === 1) return "1개의 하루가 담겼어요.";
  return `${n}개의 하루가 담겼어요.`;
}
