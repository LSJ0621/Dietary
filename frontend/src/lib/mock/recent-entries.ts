import type { RecentEntry } from "@/lib/types/dashboard";
import { MOCK_IMAGES } from "./images";

export const MOCK_RECENT_ENTRIES: RecentEntry[] = [
  {
    id: "clxe_0423",
    date: "2026-04-23",
    weight: 65.2,
    reflection: "야식을 피했더니 아침이 가벼웠다.",
    mealCount: 3,
    firstMealImagePath: MOCK_IMAGES.meal1,
  },
  {
    id: "clxe_0420",
    date: "2026-04-20",
    weight: 65.4,
    reflection: "회식이 있었지만 한 잔만. 작은 승리.",
    mealCount: 4,
    firstMealImagePath: MOCK_IMAGES.meal2,
  },
  {
    id: "clxe_0418",
    date: "2026-04-18",
    weight: null,
    reflection: "사진은 못 찍었지만 기록은 남기고 싶어서.",
    mealCount: 2,
    firstMealImagePath: null,
  },
  {
    id: "clxe_0415",
    date: "2026-04-15",
    weight: 65.5,
    reflection: "비 오는 날의 따뜻한 죽 한 그릇.",
    mealCount: 3,
    firstMealImagePath: MOCK_IMAGES.meal3,
  },
  {
    id: "clxe_0412",
    date: "2026-04-12",
    weight: 65.3,
    reflection: "산책 30분, 마음이 조금 풀렸다.",
    mealCount: 3,
    firstMealImagePath: MOCK_IMAGES.meal1,
  },
];
