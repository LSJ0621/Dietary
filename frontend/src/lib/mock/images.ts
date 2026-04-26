// mock 단계 이미지 경로 상수. 실제 파일은 public/images/ 하위에 다운받아 둠.

export const MOCK_IMAGES = {
  coverSpring: "/images/covers/cover-spring.jpg",
  coverWinter: "/images/covers/cover-winter.jpg",
  meal1: "/images/meals/meal-1.jpg",
  meal2: "/images/meals/meal-2.jpg",
  meal3: "/images/meals/meal-3.jpg",
} as const;

// 02-project / 03-history 공통 — Unsplash 외부 이미지 풀.
// 직접 다운로드 없이 next/image에서 띄우기 위해 next.config.ts의 remotePatterns에 등록됨.
// 작가 페이지 우회 — 안정적인 photo-XXXX 고정 URL만 사용. ?w= 쿼리로 필요한 폭만 수신.

// 끼니 사진 풀 — Unsplash 음식 사진 ID들. 슬롯·날짜에 적당히 회전 배치.
export const MOCK_FOOD_PHOTOS: string[] = [
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80", // 샐러드 보울
  "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=600&q=80", // 피자
  "https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=600&q=80", // 팬케이크
  "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=600&q=80", // 샐러드
  "https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=600&q=80", // 죽 그릇
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600&q=80", // 햄버거
  "https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=600&q=80", // 면 요리
  "https://images.unsplash.com/photo-1550547660-d9450f859349?w=600&q=80", // 치즈버거
  "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=600&q=80", // 닭요리
  "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=600&q=80", // 파스타
  "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=600&q=80", // 라떼
  "https://images.unsplash.com/photo-1432139509613-5c4255815697?w=600&q=80", // 토스트
  "https://images.unsplash.com/photo-1551782450-a2132b4ba21d?w=600&q=80", // 버거
  "https://images.unsplash.com/photo-1519996529931-28324d5a630e?w=600&q=80", // 떡볶이
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&q=80", // 야채 보울
  "https://images.unsplash.com/photo-1484723091739-30a097e8f929?w=600&q=80", // 시리얼
  "https://images.unsplash.com/photo-1466637574441-749b8f19452f?w=600&q=80", // 과일 보울
  "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=600&q=80", // 과일
  "https://images.unsplash.com/photo-1495521821757-a1efb6729352?w=600&q=80", // 한식 한상
  "https://images.unsplash.com/photo-1576749872435-ff88a71c1ae2?w=600&q=80", // 김밥
];

// 표지 사진 풀 — 02·03 공통. Unsplash 잘 알려진 풍경/음식 사진.
export const MOCK_PROJECT_COVERS: string[] = [
  "https://images.unsplash.com/photo-1490818387583-1baba5e638af?w=800&q=80", // 봄꽃
  "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=800&q=80", // 들판
  "https://images.unsplash.com/photo-1502082553048-f009c37129b9?w=800&q=80", // 숲
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=800&q=80", // 호수 (이전 산책길 ID 404 → 안정 ID로 교체)
  "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80", // 가을
];

// 결정 가능한 회전 — 인덱스 → URL. (날짜·슬롯 시드를 인덱스로 변환하면 항상 같은 사진)
export function pickFoodPhoto(seed: number): string {
  const idx = ((seed % MOCK_FOOD_PHOTOS.length) + MOCK_FOOD_PHOTOS.length) %
    MOCK_FOOD_PHOTOS.length;
  return MOCK_FOOD_PHOTOS[idx];
}
