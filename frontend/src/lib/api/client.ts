// 백엔드 fetch wrapper + 도메인 예외 단일 출구.
//
// 백엔드 AllExceptionsFilter가 모든 예외를 다음 모양으로 통일해 응답한다
// (backend/src/common/filters/all-exceptions.filter.ts).
//
//   { statusCode, error, message, code, ...extra }
//
// 여기서 `extra`는 BusinessException 생성자에 넘긴 부가 페이로드가 spread된 결과다.
// 예: RANGE_SHRINK_ORPHANS_RECORDS는 `{ affectedEntryCount, affectedDates }`를 함께 던진다.
//
// 본 모듈은 비-2xx 응답을 BusinessError로 변환해, 호출자가 도메인 분기 패턴
// (`err instanceof BusinessError && err.code === "X"`)을 일관되게 쓰게 한다.

// Server Component(SSR) ↔ 브라우저 환경에서 backend 호출 URL이 다르다.
// docker compose 환경:
//  - SSR (frontend 컨테이너 내부): localhost는 자기 자신 → INTERNAL_API_URL=http://backend:3001/api
//  - 브라우저 (호스트 머신): NEXT_PUBLIC_API_URL=http://localhost:3001/api
// 로컬 개발(non-docker)에서는 둘 다 localhost로 동작.
//
// `/api` prefix 자동 보정 — 사용자 .env에 옛 값(http://localhost:3001)만 있어도 안전.
function ensureApiPrefix(url: string): string {
  return url.endsWith("/api") ? url : `${url.replace(/\/$/, "")}/api`;
}

function resolveApiBase(): string {
  if (typeof window === "undefined") {
    return ensureApiPrefix(
      process.env.INTERNAL_API_URL ?? "http://localhost:3001/api",
    );
  }
  return ensureApiPrefix(
    process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api",
  );
}

// 도메인 예외.
// status·code·detail 시그니처는 BusinessException(extra)와 1:1 정합.
//
// detail은 표준 4개 필드(statusCode·error·message·code)를 제외한 나머지 페이로드.
// 예: RANGE_SHRINK_ORPHANS_RECORDS의 경우 `{ affectedEntryCount, affectedDates }`.
// 호출자는 `(err.detail as { affectedEntryCount?: number; affectedDates?: string[] })` 형태로 좁혀서 사용.
export class BusinessError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: unknown;
  constructor(
    code: string,
    status: number,
    message?: string,
    detail?: unknown,
  ) {
    super(message ?? code);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

export async function apiFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  // multipart(FormData) 본문이면 Content-Type을 직접 설정하지 않는다.
  // 브라우저가 boundary를 포함한 multipart/form-data 헤더를 자동 부여해야 하기 때문.
  // JSON·기타 본문은 기본으로 application/json을 부여 (기존 호출 호환).
  const isFormData =
    typeof FormData !== "undefined" && init?.body instanceof FormData;
  const baseHeaders: Record<string, string> = isFormData
    ? {}
    : { "Content-Type": "application/json" };
  const res = await fetch(`${resolveApiBase()}${path}`, {
    ...init,
    headers: {
      ...baseHeaders,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw await toBusinessError(res, path);
  }
  return res;
}

// 200 응답 + 빈 본문(Content-Length: 0)을 null로 안전 변환.
// NestJS controller가 `return null` 시 Express가 빈 본문을 보내는데,
// `Response.json()`이 빈 문자열에 SyntaxError를 던져 호출자가 fetch 실패로 오인.
// "데이터 없음 = 정상 시나리오"인 GET endpoint(getActiveProject·getEntry)에서 사용.
export async function readJsonOrNull<T>(res: Response): Promise<T | null> {
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : null;
}

// 표준 envelope의 예약 필드 — 나머지를 detail로 추출하기 위한 화이트리스트.
const RESERVED_ENVELOPE_KEYS = new Set([
  "statusCode",
  "error",
  "message",
  "code",
]);

// 비-2xx Response를 BusinessError로 변환.
// body가 JSON이 아니거나 code 필드가 없는 경우 fallback("HTTP_ERROR")로 안전하게 throw.
async function toBusinessError(
  res: Response,
  path: string,
): Promise<BusinessError> {
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    // JSON 파싱 실패는 허용 (HTML 에러 페이지·텍스트 응답 등)
  }
  const code = typeof body.code === "string" ? body.code : "HTTP_ERROR";
  const message =
    typeof body.message === "string"
      ? body.message
      : `API ${res.status}: ${path}`;
  const detail: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (!RESERVED_ENVELOPE_KEYS.has(k)) detail[k] = v;
  }
  const safeDetail = Object.keys(detail).length > 0 ? detail : undefined;
  return new BusinessError(code, res.status, message, safeDetail);
}
