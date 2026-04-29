# 프론트엔드 코드 컨벤션 — SweetBook

- **문서 버전**: 1.0
- **작성일**: 2026-04-26
- **성격**: 코드 작성 시 매번 따라야 할 규칙. 신규 코드부터 강제, 기존 코드는 손댈 때 정리.
- **스택**: Next.js 15.5 (App Router) + React 19 + Tailwind v4 + shadcn/ui

`CLAUDE.md`의 "절대 지켜야 할 원칙 5개"가 항상 우선한다. 본 문서는 그 위에서 코드 레벨 결정을 통일하기 위한 규칙이다.

---

## 1. 폴더 구조 — 3계층

```
frontend/src/
├── app/                                # 라우팅 (App Router)
│   ├── <route>/
│   │   ├── page.tsx                    # 데이터 fetch + 레이아웃 조립만
│   │   ├── loading.tsx                 # 필요 시 (Suspense fallback)
│   │   ├── error.tsx                   # 필요 시 (에러 바운더리)
│   │   └── _components/                # 이 페이지에서만 쓰는 컴포넌트
│   ├── layout.tsx
│   └── globals.css                     # Tailwind v4 토큰 정의
├── components/
│   ├── ui/                             # shadcn 원본 (수정 금지)
│   └── <domain>/                       # 2개 이상 페이지에서 쓰는 도메인 컴포넌트
└── lib/
    ├── api/<domain>.ts                 # fetch 래퍼 (도메인별)
    ├── types/<domain>.ts               # 백엔드 Response DTO 수동 미러
    ├── format.ts, utils.ts             # 공용 헬퍼 (날짜·금액·cn)
    └── mock/                           # 개발용 mock 데이터
```

**왜 3계층인가**: 컴포넌트 위치 결정 시 "어디 둘지" 고민이 0이 된다. shadcn 원본(불변) / 도메인 컴포넌트(공유) / 페이지 전용(국소) 세 칸 중 하나로 항상 분류된다.

---

## 2. 컴포넌트 분리

### 2.1. 분리 시점

- `page.tsx`의 JSX가 **50줄을 넘기 시작**하면 의미 단위로 쪼갠다.
- 줄 수보다 **"자연스러운 이름이 떠오르는가"** 가 우선 신호다.

| 신호 | 분리 여부 |
| --- | --- |
| `<MealSlider />`, `<WeightChart />`, `<EntryForm />` — 도메인 의미 이름 | ✅ 분리 |
| `<TopBlock />`, `<Section1 />`, `<HeaderArea />` — 위치·구조 기반 이름 | ❌ 보류 (아직 추상화 신호 X) |

이름이 안 떠오를 때 억지로 빼면 페이지 안에서만 통하는 "익명 분할"이 되어 가독성이 더 나빠진다.

### 2.2. 위치 결정 — 이동 기준 하나만

```
[새 컴포넌트 만들 때]
        ↓
app/<route>/_components/  에 생성
        ↓
다른 페이지에서도 쓰게 됨?
   ├ No  → 그대로 둠
   └ Yes → components/<domain>/ 으로 이동
```

- shadcn 원본은 `components/ui/`에서 **수정 금지**. 색상·여백 커스터마이즈가 필요하면 `components/<domain>/` 안에 래퍼 컴포넌트를 둔다.
- "재사용될 것 같다"는 예측만으로 미리 `components/<domain>/`에 두지 않는다. **실제 두 번째 사용처가 생긴 시점**에 이동.

### 2.3. 한 파일 한 컴포넌트

```tsx
// components/dashboard/meal-card.tsx
import Image from 'next/image';

type Props = {
  title: string;
  imageUrl: string;
  caption?: string;
};

export function MealCard({ title, imageUrl, caption }: Props) {
  return (
    <article className="rounded-lg border bg-card p-4">
      <Image src={imageUrl} alt={title} width={320} height={180} className="rounded-md" />
      <h3 className="mt-2 font-medium">{title}</h3>
      {caption && <p className="mt-1 text-sm text-muted-foreground">{caption}</p>}
    </article>
  );
}
```

- props 타입은 같은 파일 상단에 **`type Props = { ... }`**. 한 컴포넌트 한 type이라 짧은 이름으로 충분.
- export는 **named export** (`export function MealCard()`). default export는 라우팅 파일(`page.tsx`/`layout.tsx`/`error.tsx`)에서만 — Next.js 규약.

---

## 3. Server / Client 경계

기본은 **Server Component**. `'use client'`는 인터랙션을 가진 **leaf**에만 붙인다.

| 파일 | 기본 | 예외 |
| --- | --- | --- |
| `page.tsx`, `layout.tsx` | Server | 거의 없음 |
| `components/<domain>/*` | Server | 차트 hover, 토글, 모달 등 |
| `app/<route>/_components/*` | 케이스별 | 폼·인풋·드롭다운은 Client |

```tsx
// ✅ Good — 페이지는 Server, 인터랙션 leaf만 Client
// app/dashboard/page.tsx
import { getDashboard } from '@/lib/api/dashboard';
import { WeightChart } from '@/components/dashboard/weight-chart'; // Client

export default async function DashboardPage() {
  const data = await getDashboard();
  return <WeightChart points={data.weights} />;
}

// components/dashboard/weight-chart.tsx
'use client';
export function WeightChart({ points }: Props) { /* recharts hover 등 */ }
```

```tsx
// ❌ Bad — 페이지 전체를 Client로 만들고 클라이언트에서 fetch
'use client';
export default function DashboardPage() {
  const [data, setData] = useState(null);
  useEffect(() => { fetch('/api/dashboard').then(...).then(setData); }, []);
  // ↑ Server fetch로 받을 수 있는데 클라이언트로 미루면 워터폴·로딩 깜빡임 발생
}
```

**왜**: Server에서 fetch하면 응답이 HTML과 함께 도착하고 SEO·LCP가 좋다. Client fetch는 인터랙션이 진짜 필요할 때만.

---

## 4. 데이터 흐름

### 4.1. API 호출 — `lib/api/<domain>.ts` 래퍼

```ts
// lib/api/dashboard.ts
import { apiClient } from './client';
import type { DashboardResponse } from '@/lib/types/dashboard';

export async function getDashboard(): Promise<DashboardResponse> {
  return apiClient<DashboardResponse>('/dashboard');
}
```

- 컴포넌트에서 fetch URL·옵션을 직접 작성하지 않는다.
- 에러는 throw → 호출자(Server Component)가 try/catch 또는 Next.js `error.tsx`로 잡는다.
- 하나의 도메인 = `lib/api/<domain>.ts` 하나. 함수 단위로 export.

### 4.2. 타입 공유 — 수동 미러

- `lib/types/<domain>.ts`에 백엔드 Response DTO를 **수동으로 미러**.
- 자동 codegen(OpenAPI 등) 도입 X — 과제 범위 초과.
- **미러 룰**: 백엔드 Response DTO 변경 시 같은 커밋에서 프론트 type을 함께 수정. PR/커밋 메시지에 "백엔드 DTO 변경 + 프론트 type 동기화"로 명시.

```ts
// lib/types/dashboard.ts — backend의 DashboardResponseDto와 1:1
export type DashboardResponse = {
  todayWeight: number | null;
  recentEntries: RecentEntry[];
  // ...
};
```

### 4.3. 상태 관리

| 상태 종류 | 도구 |
| --- | --- |
| 서버 데이터 | Server Component fetch (= `lib/api/*` 호출) |
| 클라이언트 단일 상태 | `useState` |
| 클라이언트 복합 상태 | `useReducer` |
| 폼 상태 | `useState` 기반 단일 셸 (RHF + Zod는 §5 권장 — 본 프로젝트 미도입) |

React Query / SWR / Zustand / Redux 등 **도입 X**. SweetBook 범위(Lv1~3)에서 과잉이다. Server Component fetch + `revalidatePath` 조합으로 충분.

---

## 5. 폼 — `useState` 기반 단일 셸 (RHF + Zod 권장이나 미도입)

**현 상태(SweetBook 본 코드 기준)**: `useState` 기반의 단일 셸 컴포넌트(`*-form-shell.tsx`)에서 폼 상태·dirty 체크·서버 422 안전망을 모두 다룬다. `react-hook-form`·`zod`·`@hookform/resolvers`는 **의존성으로 추가하지 않는다**. 이유는 ① 기존 폼(`book-preview/control-bar`, `entry-form-shell`)이 useState 기반이라 일관성이 우선이고 ② 폼 필드 수가 적어(이름·기간·표지 / 끼니 4슬롯 등) `useState`로 충분하기 때문. `*-form-shell.tsx` 파일 상단 주석에 같은 결정이 박제돼 있다.

**참조용 — RHF + Zod 패턴**: 향후 폼이 복잡해지면 도입 가능. 도입 시 아래 패턴을 따른다 (shadcn 표준이자 검증·타입 추론이 한 번에 되는 조합).

```tsx
// app/projects/new/_components/project-form.tsx
'use client';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const schema = z.object({
  title: z.string().min(1, '제목을 입력해주세요'),
  startDate: z.string(),
  endDate: z.string(),
});
type FormValues = z.infer<typeof schema>;

export function ProjectForm() {
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });
  // 서버 검증 결과는 form.setError('title', { message: '...' })로 매핑
}
```

- (도입 시) Zod 스키마는 **컴포넌트 옆 `*.schema.ts`** 또는 같은 파일 상단. 도메인이 커지면 별도 파일.
- 서버 에러(`ErrorCode`)는 `setError` 또는 `useState`의 에러 상태로 필드에 매핑한다. 토스트만 띄우고 끝내면 사용자가 어느 필드가 문제인지 모른다.

---

## 6. 스타일

### 6.1. Tailwind v4 + shadcn 토큰

- 색상은 **반드시 토큰** (`bg-card`, `text-muted-foreground`, `border-border` 등).
- 임의 hex(`#ff6699`)나 임의값(`bg-[#ff6699]`) **사용 금지**. 디자인 일관성·다크모드 전환 시(미지원이지만 토큰은 유지) 깨진다.
- 새 색상이 필요하면 `globals.css`의 토큰을 추가하고 그것을 쓴다.

### 6.2. `cn()` 헬퍼

조건부 클래스는 `lib/utils.ts`의 `cn()`으로 합친다.

```tsx
import { cn } from '@/lib/utils';
<button className={cn('rounded-md px-3 py-2', isActive && 'bg-primary text-primary-foreground')} />
```

### 6.3. 다크모드 미지원

- `.dark` 변형, `dark:` prefix, `next-themes` 도입 **모두 금지** — **본 프로젝트 신규 코드 한정**.
- 라이트 단일 테마. 토큰 시스템은 유지하되 `.dark` 블록은 만들지 않는다.
- **예외**: `components/ui/`의 shadcn/ui **원본 컴포넌트**는 §2.2 "수정 금지" 원칙에 따라 그대로 둔다 — 원본에 박혀 있는 `dark:` 변형은 라이트 단일 테마에선 활성화되지 않으므로 시각적 영향 없음. shadcn 기본 의존인 `next-themes`도 같은 이유로 **package.json에 남겨 두되 `<ThemeProvider>`·`useTheme`을 호출하지 않는다** (예: `components/ui/sonner.tsx`는 `theme="light"`로 고정해 next-themes 런타임을 우회).

### 6.4. 반응형 — mobile-first

- Tailwind 기본 — 베이스(모바일) 클래스 + `sm:`/`md:`/`lg:` 추가로 데스크톱 확장.
- 페이지 검토는 **480 / 820 / 1280** 세 폭에서 (Playwright 캡처 폭과 동일).

---

## 7. 이미지 / 환경변수 / 접근성

### 7.1. 이미지

- `next/image`의 `<Image>` 사용. `<img>` 직접 사용 X (LCP·CLS 손해).
- `width`·`height` 명시. 동적 비율은 `fill` + `sizes` + 부모 `relative`.
- `alt`는 의미 있는 한국어로. 장식용은 `alt=""`.
- 외부 이미지 host는 `next.config.ts`의 `images.remotePatterns`에 등록.

### 7.2. 환경변수

- 클라이언트 노출 변수만 `NEXT_PUBLIC_` prefix. 그 외는 Server Component·route handler에서만 접근.
- 새 변수 추가 시 `.env.example` 동시 갱신.

### 7.3. 접근성 기본선

- 인터랙션 요소는 `button`/`a`/`input` 등 시맨틱 태그 사용. `div onClick` 금지.
- 아이콘만 있는 버튼은 `aria-label` 필수.
- 폼 필드는 `<label>` 연결 (shadcn `<FormLabel>` 사용 시 자동).

---

## 8. import 순서

```tsx
// 1) React / Next.js
import { useState } from 'react';
import Image from 'next/image';
// 2) 외부 라이브러리
import { useForm } from 'react-hook-form';
// 3) 내부 — 절대경로 (@/로 시작)
import { Button } from '@/components/ui/button';
import { getDashboard } from '@/lib/api/dashboard';
import type { DashboardResponse } from '@/lib/types/dashboard';
// 4) 상대경로
import { MealCard } from './meal-card';
```

---

## 9. 네이밍

| 대상 | 규칙 | 예시 |
| --- | --- | --- |
| 파일 (모든 종류) | **kebab-case** | `meal-slider.tsx`, `dashboard.ts` |
| React 컴포넌트 export | **PascalCase** | `MealSlider`, `WeightChart` |
| 변수·함수 | **camelCase** | `getDashboard`, `recentEntries` |
| 상수 (모듈 스코프 불변) | **UPPER_SNAKE** | `MAX_MEALS_PER_DAY` |
| props 타입 | **`Props`** (한 컴포넌트 한 type) | `type Props = { ... }` |
| Zod 스키마 | **camelCase + `Schema` suffix** | `projectFormSchema` |

**왜 React 컴포넌트도 kebab-case 파일명인가**: shadcn/ui·Next.js 공식 예제 표준이며, 같은 폴더 안에서 관련 파일들(`meal-slider.tsx` / `meal-slider.schema.ts` / `meal-slider.test.tsx`)이 자연스럽게 정렬된다. macOS·Linux 간 대소문자 충돌 위험도 없다.

---

## 10. 변경 이력

| 버전 | 날짜 | 변경 내용 |
| --- | --- | --- |
| 1.0 | 2026-04-26 | 초안 — 폴더 구조 / 컴포넌트 분리 / Server-Client / 데이터 흐름 / 폼 / 스타일 / 네이밍 |
