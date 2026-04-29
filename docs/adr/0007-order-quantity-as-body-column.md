# ADR-0007: 주문 수량(quantity)은 Order 본체 컬럼

- **상태**: Accepted
- **작성일**: 2026-04-29

## Context

사용자가 한 주문에 대해 책을 **여러 권** 받을 수 있어야 한다는 요구가 추가됐다 (FR-L2-O07). 선물용·재인쇄·기념용 등 같은 콘텐츠를 N권 만드는 시나리오가 자연스럽다.

이 수량을 어디에 둘 것인가에 두 갈래가 있었다.

1. **snapshot 안** — `orderMetadata.quantity`로 박제해 manifest까지 자연스럽게 흐르게 한다.
2. **Order 본체 컬럼** — `Order.quantity`를 새 컬럼으로 추가하고, manifest 빌더가 본체에서 직접 주입한다.

ADR-0005가 정한 핵심 원칙은 "snapshot은 책 콘텐츠를 박제하며 이후 어떤 경로로도 수정하지 않는다"이고, 그와 짝지어 "상태·메타는 본체 컬럼에서만 관리한다"였다. quantity가 어느 쪽인지가 결정 포인트.

## Decision

**`Order.quantity`를 본체 컬럼으로 추가.** snapshot에는 박제하지 않는다.

근거:

- **quantity는 책 콘텐츠가 아니라 주문 처리 메타다.** 책 안에 들어가는 표지·일일 페이지·요약 통계 같은 "책의 내용물"이 아니라, "이 주문을 어떻게 처리할지"를 가리키는 외부 메타. 같은 콘텐츠를 1권 만들든 5권 만들든 책 자체는 바뀌지 않는다.
- **ADR-0005의 분리 원칙과 일관.** ADR-0005는 "snapshot은 콘텐츠만, 메타는 본체 컬럼"으로 분리했다. quantity를 snapshot에 넣으면 그 분리가 흐려져 "박제된 메타와 현재 메타 중 무엇을 쓸 것인가"라는 정합성 부담이 생긴다.
- **manifest는 본체에서 주입.** `buildManifest(orderId, quantity, snapshot)` 시그니처로 본체 컬럼 두 가지(`orderId`·`quantity`)를 manifest 최상위에 직접 주입한다. snapshot은 그대로 패스스루(ADR-0005 불변).
- **상한 미설정 — 자유 입력.** SweetBook 단일 유저 시연 환경에서 비즈니스적 상한 근거가 없다. DTO 검증은 `@Min(1)`만 — 0/음수만 거절. 운영 단계에서 상한이 필요하면 그때 추가.

## Consequences

**긍정**

- ADR-0005 보존 — snapshot 불변 정책에 손대지 않음. 마이그레이션도 본체 컬럼 1개 추가만으로 끝.
- manifest.json 최상위에 quantity가 평면 노출 — 파트너가 별도 파싱 없이 책 한 권의 본문을 얻고 권수를 별도 메타로 받음.
- 향후 quantity 변경(예: 결제 단계에서 재조정)이 필요해져도 본체 컬럼이라 update만 하면 됨. snapshot 박제와 무관.

**부정**

- snapshot과 manifest의 트리가 완전히 1:1 미러는 아니게 됨 — manifest 최상위에 본체 메타 두 필드(`orderId`·`quantity`)가 추가됨. 그러나 `orderId`도 이미 같은 패턴(snapshot 외부에서 주입)이라 새 예외가 아님.
- "quantity가 snapshot에 없는 이유"를 docs(ERD §3.1, manifest-schema §3, 본 ADR)에 일관되게 적어야 한다.

## 관련 문서

- [ADR-0005 — 주문 편집 정책 (스냅샷)](./0005-order-snapshot-policy.md)
- [ERD 04 — Order](../erd/04-order.md) §2 필드 표·§3.1 snapshot 미포함 항목
- [API 05 — Order](../api/05-order.md) §1 POST /orders 요청·응답
- [API 07 — Export](../api/07-export.md) §1 manifest 최상위 본체 메타
- [Spec — manifest-schema](../spec/manifest-schema.md) §3 필드 해설
- [PRD 05 — Order](../prd/05-order.md) FR-L2-O07
- [PRD 07 — Export](../prd/07-export.md) FR-L3-E07
