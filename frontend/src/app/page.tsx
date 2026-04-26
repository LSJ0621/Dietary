import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Flag,
  Flame,
  LineChart,
  PenLine,
  Plus,
  Scale,
} from "lucide-react";
import { fetchDashboard } from "@/lib/api/dashboard";
import { fetchRecentEntries } from "@/lib/api/recent-entries";
import { imageUrl } from "@/lib/imageUrl";
import {
  formatPeriod,
  formatRecordedDaysCaption,
  formatStreakCaption,
  formatWeight,
  formatWeightDelta,
} from "@/lib/format";
import type {
  DashboardActive,
  DashboardCompleted,
  RecentEntry,
} from "@/lib/types/dashboard";
import { Sidebar } from "./_components/sidebar";
import { SiteHeader } from "./_components/site-header";
import { WeightChart } from "./_components/weight-chart";
import { MealSlider } from "./_components/meal-slider";

interface PageProps {
  searchParams: Promise<{ case?: string }>;
}

// docs/screens/01-home.md — 홈(`/`).
// RSC에서 /dashboard 1회 호출 + 케이스 A일 때만 최근 기록 추가 호출.
export default async function HomePage({ searchParams }: PageProps) {
  const { case: caseId } = await searchParams;
  const data = await fetchDashboard(caseId);

  const recent =
    data.state === "active"
      ? await fetchRecentEntries(data.project.id, 5)
      : [];

  return (
    <div className="diet-app-shell">
      <Sidebar />
      <main className="diet-main">
        <SiteHeader />
        {data.state === "active" ? (
          <ActiveHome data={data} recent={recent} />
        ) : data.state === "completed" ? (
          <CompletedHome data={data} />
        ) : (
          <EmptyHome />
        )}
      </main>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────
// 케이스 A — 활성 프로젝트
// ──────────────────────────────────────────────────────────────────────

function ActiveHome({
  data,
  recent,
}: {
  data: DashboardActive;
  recent: RecentEntry[];
}) {
  const { project, metrics, hasUnprocessedOrder } = data;
  const cover = imageUrl(project.coverImagePath);
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="diet-content">
      {/* Hero — 표지 + 제목 + 오늘 기록 (단순화) */}
      <section className="diet-hero-card">
        {cover ? (
          <Image
            src={cover}
            alt=""
            width={220}
            height={170}
            priority
            className="diet-cover"
          />
        ) : (
          <div className="diet-cover" aria-hidden="true" style={{ background: "#eee5d6" }} />
        )}

        <div className="diet-project-title">
          <span>진행 중</span>
          <h2>{project.name}</h2>
          <p>
            {formatPeriod(project.startDate, project.endDate)} · {metrics.totalDays}일
          </p>
        </div>

        {/* 오늘 기록 카드 — 사용자 요구로 단순화: CTA + 상태 1줄만 (끼니 카운트·체중 미기록 제거) */}
        <div className="diet-today-card">
          <strong>오늘 기록</strong>
          <Link href={`/entries/${todayIso}`} className="diet-primary-button">
            {metrics.recordedToday ? (
              <>
                <PenLine size={14} strokeWidth={1.8} />
                오늘 기록 이어 쓰기
              </>
            ) : (
              <>
                오늘을 기록하기
                <ArrowRight size={15} strokeWidth={1.7} />
              </>
            )}
          </Link>
          <span
            className={
              metrics.recordedToday
                ? "diet-today-status is-done"
                : "diet-today-status"
            }
          >
            {metrics.recordedToday ? (
              <>
                <Check size={13} strokeWidth={2.2} />
                오늘 한 줄 남겼어요
              </>
            ) : (
              <>
                <span className="dot" aria-hidden="true" />
                오늘은 아직 비어 있어요
              </>
            )}
          </span>
        </div>
      </section>

      {/* 4지표 — is-loss/is-gain 의미 기반 색 (다이어트 맥락 음수=좋음).
          아이콘은 의미별 분리: Scale(체중) / Flag(시작) / LineChart(변화) / Flame(연속) */}
      <section className="diet-metrics" aria-label="이번 책의 지표">
        <Metric
          icon={<Scale size={14} />}
          label="현재 체중"
          value={formatWeight(metrics.currentWeight)}
          sub={lastRecordedWeightHelper(metrics.chart)}
        />
        <Metric
          icon={<Flag size={14} />}
          label="시작 체중"
          value={formatWeight(metrics.startWeight)}
          sub={formatStartHelper(project.startDate)}
        />
        <Metric
          icon={<LineChart size={14} />}
          label="변화량"
          value={formatWeightDelta(metrics.weightChange)}
          sub={`지난 ${metrics.totalDays}일 동안`}
          tone={tonifyDelta(metrics.weightChange)}
        />
        <Metric
          icon={<Flame size={14} className="diet-fire" />}
          label="연속 기록"
          value={`${metrics.streak}일`}
          sub={formatStreakCaption(metrics.streak)}
        />
      </section>

      {/* 진행률 */}
      <section className="diet-progress-card" aria-label="프로젝트 진행률">
        <div>
          <strong>진행률</strong>
          <b>{Math.round(metrics.progressPercentage)}%</b>
        </div>
        <div className="diet-progress-track">
          <span style={{ width: `${metrics.progressPercentage}%` }} />
        </div>
        <p>
          {metrics.recordedDays} / {metrics.totalDays}일 기록
        </p>
      </section>

      {/* 체중 변화 차트 — 카드 헤더(탭)·SVG·호버 인터랙션 모두 컴포넌트가 책임 */}
      <WeightChart data={metrics.chart} />

      {/* 최근 기록 — 가로 스크롤 + 화살표 인터랙션은 MealSlider가 책임 */}
      <MealSlider entries={recent} />

      {/* 책 미리보기 CTA — 카피 책 메타포, hasUnprocessedOrder면 보조 CTA 추가 */}
      <section className="diet-book-cta">
        <div className="diet-book-preview" aria-hidden="true">
          <Image
            src="/design-assets/book-preview.png"
            alt=""
            width={430}
            height={172}
          />
        </div>
        <div>
          <p>{formatRecordedDaysCaption(metrics.recordedDays)}</p>
          <h2>한 권으로 펼쳐 보기</h2>
          <span>지금까지의 하루들이 어떻게 모여 있는지 펼쳐보세요.</span>
        </div>
        <div className="diet-book-actions">
          <Link href={`/book-preview?projectId=${project.id}`}>
            한 권으로 펼쳐 보기
            <ArrowRight size={16} strokeWidth={1.7} />
          </Link>
          {hasUnprocessedOrder && (
            <Link href="/orders">
              주문 보러 가기
              <ArrowRight size={16} strokeWidth={1.7} />
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────
// 케이스 B — 최근 종료 + 미처리 주문 없음 → 책 주문 제안
// docs/screens/01-home.md §5.B — 단일 목적: 책 주문 제안. 체중 변화 수치는 의도적 비노출.
// ──────────────────────────────────────────────────────────────────────

function CompletedHome({ data }: { data: DashboardCompleted }) {
  const { project } = data;
  return (
    <div className="diet-content">
      <section className="diet-completed-card" aria-labelledby="completed-title">
        <h1 id="completed-title">책으로 남기시겠어요?</h1>
        <p className="meta">
          {project.name} · {formatPeriod(project.startDate, project.endDate)}
        </p>
        <p className="desc">
          {project.totalRecordedDays}일을 한 권으로 묶을 수 있어요.
        </p>
        <div className="diet-completed-actions">
          <Link href={`/book-preview?projectId=${project.id}`} className="primary">
            한 권으로 펼쳐 보기
            <ArrowRight size={15} strokeWidth={1.7} />
          </Link>
          <Link href="/projects/new" className="secondary">
            <Plus size={14} strokeWidth={1.7} />
            새 책 시작하기
          </Link>
        </div>
      </section>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────
// 케이스 C — 빈 상태
// ──────────────────────────────────────────────────────────────────────

function EmptyHome() {
  return (
    <div className="diet-empty-content">
      <Image
        src="/design-assets/empty-state.png"
        alt=""
        width={600}
        height={600}
        priority
        sizes="(max-width: 640px) 60vw, (max-width: 1024px) 40vw, 28vw"
        className="diet-empty-illustration"
      />
      <h1>아직 시작한 책이 없어요.</h1>
      <p>첫 하루부터 천천히 채워볼까요?</p>
      <Link href="/projects/new">
        새 책 시작하기
        <Plus size={18} strokeWidth={1.8} />
      </Link>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────
// 보조 컴포넌트
// ──────────────────────────────────────────────────────────────────────

type Tone = "neutral" | "loss" | "gain";

function tonifyDelta(delta: number | null): Tone {
  if (delta === null) return "neutral";
  if (delta < 0) return "loss";
  if (delta > 0) return "gain";
  return "neutral";
}

function formatStartHelper(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(m)}월 ${Number(d)}일 시작`;
}

// 명세 §5.A.4 — "현재 체중" 부가: "최근 기록 M월 D일" (체중이 기록된 가장 최근 날)
function lastRecordedWeightHelper(
  chart: { date: string; weight: number }[],
): string {
  if (chart.length === 0) return "체중 미기록";
  const [, m, d] = chart[chart.length - 1].date.split("-");
  return `최근 기록 ${Number(m)}월 ${Number(d)}일`;
}

function Metric({
  icon,
  label,
  value,
  sub,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  tone?: Tone;
}) {
  const valueClass =
    tone === "loss" ? "is-loss" : tone === "gain" ? "is-gain" : "";
  return (
    <article className="diet-metric-card">
      <div className="diet-metric-label">
        {icon}
        <span>{label}</span>
      </div>
      <p className={valueClass}>{value}</p>
      <small>{sub}</small>
    </article>
  );
}

// MealCard는 _components/meal-slider.tsx로 이전됨
// 차트는 _components/weight-chart.tsx로 이전됨 (클라이언트, 호버 인터랙티브 + 탭)
