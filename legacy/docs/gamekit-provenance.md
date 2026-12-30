# GameKit source provenance

이 변경은 이전 공개 0.235.0(GameKit 0.74.0, byh-playground/bloom-stoneheart commit 33c99443cf36cbd1b712cc67fad8b61b2d70218e)의 권위 물리와 호환되지 않는 기술적 minor 이관입니다. 새 제품 버전은 0.236.0, 권위 입력/리플레이 식별자는 `stoneheart-math-1`입니다.

- 불변 실제 배포 태그: `v0.82.0`, commit `e929603974b7f86ea2aa66e38c361ef17fd2041b`, manifest Git blob `96503a45cb5fa27e90a8ebec1cae52df28df0fc8`. Reference의 비-v 태그 표기와 실제 배포 태그가 일치하지 않으므로 이 정확한 태그/커밋/manifest에만 한정한 예외를 lock에 명시했습니다. 다른 태그나 branch HEAD로 자동 대체하지 않습니다.
- 실제 사용 14개 파일: 원본 SHA-256 일치 12개, 이전 로컬 패치 예외 2개. 변경된 공식 사용 모듈은 deterministic/geometry/input/kinematics/procedural-motion 5개입니다. 미사용 5개는 복원하지 않습니다. 모든 원본·vendored SHA-256과 URL은 lock으로 확인합니다.
- interpolation.js: packed-flat row API. 유한 numeric schema/stride/column 조건, transient row handle, capture 시 값 복사. history/reusable array alias 금지. rendering.js: strict alpha/frame boundary/ordered geometry 계약. 두 파일의 0.82.0 원본 baseline은 0.74.0과 byte-identical이라 기존 로컬 패치 bytes를 그대로 유지합니다. 공식 최신 원본이라고 주장하지 않습니다.
- 공식 browser-build.mjs/browser-loader.js도 실제 0.82.0 원본 SHA-256 일치(이전과 동일 bytes). dev inline lint processor는 별도 기존 sourceCommit 고정이며 런타임 핀과 혼동하지 않습니다.

## 권위 수학과 호환성

공식 deterministicMath version 1로 권위 경로 43개 파일의 442개 연산을 명시적으로 이관했습니다. 전역 Math를 변경하지 않고, 기존 Float64/물리 경계·정밀도·순서·tick을 유지합니다. Math.hypot 등의 실제 계산 rounding 차이는 새 수치 계열과 RNG 분기를 만들 수 있습니다. 이전 리플레이는 이 새 버전의 정확 상태 재현을 약속하지 않습니다. 이전 기록은 해당 불변 제품/패키지 버전에서만 비교합니다.

실제 main→Worker init이 `simulationVersion`을 전달하며, 누락 또는 불일치 버전은 첫 publish 전에 거부합니다. 명시적 버전이 없는 오래된 진단/리플레이 스크립트는 그 원래 불변 제품에서만 실행하고 새 권위 버전으로 암묵 변환하지 않습니다. 진단 init에도 동일 identity가 기록됩니다. 현재 제품의 사용자 저장/리플레이 불러오기 UI·지속 저장 backend는 존재하지 않으므로 별도 저장 migration이나 기존 데이터 삭제는 없습니다.

## 검증 범위

- 새 런타임 독립 동일 입력 2440 ticks / 197 commands, packed frame bytes와 events, 48개 native lanes 및 소유권/rig 정확 일치. 기존 버전과의 물리 hash 일치는 주장하지 않습니다.
- 초기 이관에서 거미형 기존 고정 조준 도약이 실패했습니다. 실제 원인은 새 수치 상태에서 기존 파이프 벽을 넘는 과거 경로(0.74.0에도 직접 확인)이며, 현재 #6의 원자적 차단·기존 겹침 탈출 계약을 사용합니다. 기존 불법 고정 명령은 비용·소유권·권위 변경 없이 거부하고, 실제 유효 동쪽 조준이 필요한 체형은 해당 고정 입력으로 정상 희생→착지→유료 복구를 확인했으며, 네 체형 현행 검사가 통과했습니다. 원래 역사적 시험과 기록은 변경하지 않았습니다.
- 엄격 현행 104개 중 102 통과, 기존 공개된 실제 물리 바닥/접지 2건 미충족. 로컬 실행 correctness 범위이며, 실제 개인 PC 렌더/성능 측정이나 배포 성공은 별도로 확인합니다.

- 이전 고정 원본은 이동 8/12, 부착 4/7, 조준 3/4 엄격 실행이다. 원본의 실패를 없애려는 입력 수정·skip은 없다. 실제 현재 양방향 조준은 법적으로 유효한 두 입력 구간에서 접선 98.2676705/33.1043645wu, 유효 조준 0.85/0.70초, foreign depth0/slide0으로 4/4 통과한다.

## 형식화된 원본 기준과 임시 린트 진단

실제 변경 파일 전체의 Prettier와 기본 ESLint를 실행한다. 기존 legacy 31개 파일의 공통 구조 진단은 원본 그대로 172개, 동일 원본을 실제 현재 Prettier 정책으로 형식화한 상태 175개, 이관 후보 175개이다. 기존 compact 코드에서 형식화로 드러난 3개 line-limit과 23개의 명시적 함수/파일 line metric 증가를 실제 원인(결정론 수학 import·명시 연산 및 동일 정책 줄바꿈)과 분리해 `tools/preview-gamekit-082-lint-receipt.json`에 원본·동일 형식 원본·후보 보고서/파일 SHA 전체를 고정한다. 정규화한 기존 함수/룰을 재사용할 수 없거나 cognitive complexity가 증가하면 차단하며, 다른 파일 및 새 책임 모듈은 일반 strict 적용. `strict-changed` 및 `strict-full-lint-diagnostic`은 그대로 FAIL이며 이 승인된 기반·후보의 예외를 다른 PR에 자동 적용하지 않는다. 구조 책임 분리는 별도 검증 후보로 이어진다.

## 0.237.0 권위 규칙 경계

GameKit 0.82.0 및 DetMath 1은 그대로다. 다중 결합 예약으로 실제 흡수 순서와 생태가 달라지는 별도 제품 minor 및 권위 입출력 식별자 `stoneheart-sim-2-math-1`을 사용한다. 이전 `stoneheart-math-1` 기록은 기존 불변 제품에서만 해석한다. [결합 예약](absorption-reservation.md).

0.238.0: [Authored snake loss contact policy](authored-snake-loss.md) changes authoritative physics only for a verified native dry authored damage transition. New authority identity stoneheart-sim-3-math-1; GameKit 0.82.0/DetMath 1 unchanged, old stoneheart-sim-2-math-1 recordings remain on their immutable artifact.

0.239.0: [Ordinary snake flat handoff](ordinary-snake-flat-handoff.md) changes authoritative native dry ordinary n12 handoff only. New authority identity stoneheart-sim-4-math-1, GameKit 0.82.0 and DetMath 1 unchanged; older authority recordings require their immutable artifacts.

0.240.0: [Short biped vein tangent](short-biped-vein-tangent.md) changes authoritative native dry short n1 biped walking fallback only. New authority identity stoneheart-sim-5-math-1; GameKit 0.82.0 and DetMath 1 unchanged; previous authority recordings require their immutable artifacts.

0.240.1: [건조 단층 표면 깊이](fault-surface-depth.md), official GameKit v0.83.2 immutable distribution eb594e0cbba8f239aa33574d4615737dd25927ca, manifest 990659e10339e153b4ca31fcf862d14b342dfe77. 13 official runtime modules exact, one reproducible packed-row interpolation adapter (no authority changes), two official browser build tools exact. Authority identity remains stoneheart-sim-5-math-1.
