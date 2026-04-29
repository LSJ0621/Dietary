// 09-admin §5.17 / API 07 §2 — 다중 ZIP 추출 API 래퍼.
//
// 단건 ZIP 다운로드는 `lib/api/admin.ts`의 `exportOrderZip`이 담당 — 기존 호출부 호환을 위해 그대로 둠.
// 일괄(batch) 다운로드는 POST 본문이라 단건 GET과 시그니처가 달라 본 파일에 분리한다.

import type {
  BatchExportResult,
  BatchExportResultMeta,
} from "@/lib/types/admin";
import { BusinessError } from "./client";

// 일괄 ZIP 다운로드 — API 07 §2 (부분 성공 정책).
// 응답: ZIP 바이너리 + Content-Disposition + X-Export-Result(URL-encoded JSON) 헤더.
// ZIP에는 success ids 만 담기고, failed는 헤더 메타로 분리.
// 호출자는 result.success.length > 0 일 때만 startProcessingBatch(result.success)를 호출.
export async function exportBatchZip(
  ids: string[],
): Promise<BatchExportResult> {
  // base URL 분기는 client.ts apiFetch와 동일 정책 (docker compose 네트워크).
  const rawBase =
    typeof window === "undefined"
      ? process.env.INTERNAL_API_URL ?? "http://localhost:3001/api"
      : process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
  const base = rawBase.endsWith("/api")
    ? rawBase
    : `${rawBase.replace(/\/$/, "")}/api`;

  const res = await fetch(`${base}/admin/orders/batch/export`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/zip",
    },
    body: JSON.stringify({ ids }),
  });

  if (!res.ok) {
    let code = "EXPORT_FAILED";
    let message: string | undefined;
    try {
      const body = (await res.json()) as { code?: string; message?: string };
      if (body.code) code = body.code;
      message = body.message;
    } catch {
      // body가 JSON이 아니면 EXPORT_FAILED로 간주
    }
    throw new BusinessError(code, res.status, message);
  }

  const blob = await res.blob();
  const filename = parseFilenameFromDisposition(
    res.headers.get("Content-Disposition"),
    "books-batch.zip",
  );

  // X-Export-Result 헤더 디코드 — 백엔드가 URL-encoded JSON으로 직렬화.
  // 실패 시(헤더 누락 등) success/failed 빈 배열로 폴백 — 호출자가 분기 처리.
  const result = parseExportResult(res.headers.get("X-Export-Result"));

  return { blob, filename, result };
}

// X-Export-Result 헤더 → BatchExportResultMeta. 디코드 실패 시 빈 결과 반환.
function parseExportResult(header: string | null): BatchExportResultMeta {
  if (!header) return { success: [], failed: [] };
  try {
    const decoded = decodeURIComponent(header);
    const parsed = JSON.parse(decoded) as BatchExportResultMeta;
    // 모양 검증 — 잘못된 응답이면 빈 결과로 폴백
    if (!Array.isArray(parsed.success) || !Array.isArray(parsed.failed)) {
      return { success: [], failed: [] };
    }
    return parsed;
  } catch {
    return { success: [], failed: [] };
  }
}

// Content-Disposition 헤더에서 파일명 추출 (filename* > filename > fallback)
function parseFilenameFromDisposition(
  header: string | null,
  fallback: string,
): string {
  if (!header) return fallback;
  const star = /filename\*=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      return star[1];
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  if (plain?.[1]) return plain[1];
  return fallback;
}

// Blob을 브라우저 다운로드로 트리거 — 일괄·단건 공용 헬퍼.
// URL.createObjectURL + a[download] 클릭 → 1초 뒤 revoke (1라운드 검증 A2 패턴).
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
