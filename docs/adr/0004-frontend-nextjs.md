# ADR-0004: 프론트엔드로 Next.js 15.5 선택

- **상태**: Accepted
- **작성일**: 2026-04-24

## Context

프론트 화면 요구:

- 메인 대시보드 (체중 차트·스트릭·진행률)
- 프로젝트 생성, 일일 기록 작성·편집 (끼니 4슬롯 + 체중 + 회고)
- 달력 뷰·리스트 뷰 (과거 기록 탐색)
- 주문 생성·미리보기·목록·상세
- 관리자 페이지 (주문 테이블·상태 전이·ZIP 익스포트 버튼)

차별화 축 중 하나가 **"식사 사진의 감성적 배치"** — 즉 UI 디자인 완성도가 평가 체감에 직결됨.

제약:
- 5일 일정 → AI 코드 생성 정확도가 속도 결정
- 단일 유저·로그인 없음 → 인증·세션 복잡도 불필요

## Decision

**Next.js 15.5.x + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui 채택.**

## Consequences

**긍정**
- App Router + Server Components → 대시보드·목록처럼 데이터 페칭 많은 화면에서 코드량 감소
- **shadcn/ui**는 Radix 접근성 기본 내장 + 세련된 기본 디자인 → "감성 배치" 요구에 최단 경로
- **Tailwind v4**는 CSS-first 설정(`@theme`)으로 테마 변수 관리 간결, shadcn/ui CLI 공식 지원
- Next.js 15.5는 2025-08 릴리스로 8개월+ 안정화 — **AI 학습 데이터 풍부도에서 16 대비 압도적**
- React 19 번들·Server Actions로 폼 제출 로직 단순화 가능

**부정**
- SSR·클라이언트 경계(`'use client'`) 개념 학습 필요
- Turbopack이 15에선 dev 빌드만 기본 — 빌드 속도는 16 대비 느림 (과제 범위에선 무시 가능)
- 다크모드 미지원으로 픽스 — 라이트 단일 테마 (Tailwind 토큰 시스템은 유지하나 `.dark` 블록 미생성, `next-themes` 런타임 우회). shadcn/ui 원본 컴포넌트의 `dark:` 변형은 그대로 두되 라이트 단일 테마에선 비활성화

## Alternatives considered

- **Next.js 16.2.4 (최신)**: Turbopack 기본화 등 이점 있음. 그러나 **2025-10 릴리스로 신규** → AI가 15 패턴과 혼용해 틀린 코드 뱉는 사례 많음. 바이브코딩 정확도에 직접 손해. 5일 일정에 리스크 큼.
- **Vue/Nuxt**: 학습 데이터·shadcn-vue 성숙도에서 React 생태계에 열세.
- **Svelte/SvelteKit**: 코드량 최소화 장점. 그러나 shadcn-svelte는 아직 원본 대비 컴포넌트 수 부족 → "감성 배치"에 손해.
- **Vite + React SPA**: 단순하지만 App Router의 라우팅·Server Component 이득을 잃음. 본 과제의 여러 화면 구조에 불리.
- **Tailwind v3**: 안정적이지만 shadcn/ui CLI가 v4 기본 → tooling과 싸움. v4는 1년+ 프로덕션 검증됨.
