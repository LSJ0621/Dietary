// 백엔드 fetch wrapper. 현재는 mock 단계라 호출되지 않지만 시그니처만 확정해 둔다.

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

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
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...baseHeaders,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${path}`);
  }
  return res;
}

export function shouldUseMock(): boolean {
  // 기본은 mock. 환경변수 NEXT_PUBLIC_USE_MOCK=false 일 때만 실제 호출.
  return process.env.NEXT_PUBLIC_USE_MOCK !== "false";
}
