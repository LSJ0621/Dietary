# SweetBook Frontend

Next.js 15.5 + React 19 + Tailwind v4 + shadcn/ui (`base-nova`) 기반 프론트엔드.

## 개발 서버

```bash
npm install
npm run dev
```

[http://localhost:3000](http://localhost:3000) 진입.

## 홈 화면 케이스 시연

mock 데이터 단계라 쿼리 파라미터로 4가지 대시보드 상태를 즉시 전환할 수 있다.

| URL | 상태 |
|---|---|
| `/?case=A` (또는 `/`) | 활성 프로젝트 진행 중 |
| `/?case=B` | 종료 프로젝트 — "책으로 남기시겠어요?" |
| `/?case=C` | 빈 상태 |
| `/?case=D` | 처리 중 주문이 있는 상태 |

백엔드 연동 시 `NEXT_PUBLIC_USE_MOCK=false`로 설정하면 `fetchDashboard()`가 실제 API 호출로 자연 전환된다 (`src/lib/api/`).

## 테스트

```bash
npm test
```

홈 화면 4 케이스의 핵심 텍스트 노출을 확인하는 RTL smoke 테스트 (`src/app/__tests__/home-view.smoke.test.tsx`).

## 주요 폴더

```
src/
  app/                       # 라우트 (App Router)
    _components/             # 페이지 전용 컴포넌트 (케이스 분기)
  components/
    layout/                  # 헤더 / 푸터
    home/                    # 홈 도메인 컴포넌트
    ui/                      # shadcn/ui
  lib/
    api/                     # fetch 래퍼 + 도메인 호출
    mock/                    # 시드 데이터 (백엔드 붙기 전)
    types/                   # 응답 타입 (docs/api 기반)
    format.ts                # 한국어 날짜·숫자 포맷
    imageUrl.ts              # 정적 자산 경로 헬퍼
public/images/               # mock 이미지 (CREDITS.md 참고)
```

## 디자인 톤

따뜻한 일기장. 차갑고 데이터 중심인 다이어트 앱(눔·다노)과 정반대.
- 한글 명조체 헤드라인 (Gowun Batang)
- 한글 본문 (Noto Sans KR)
- 따뜻한 크림 배경 + 테라코타 액센트
- 다크모드 미지원 (의도적 결정)
