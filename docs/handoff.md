# 초기 공개 작업 인계

기존 공개 제품은 0.235.0이며, 초기 v405 이후 DPR 보정과 구조 정리 PR을 반영했다. 실제 커밋 SHA는 매 빌드의 `release/browser/build.json`으로 기록한다. 예전 v361b/v369 인계 내용은 역사적 기록이다.

## Worker 런타임 경계

- `runtime.js`: GameKit deadline scheduler와 실행 진입점.
- `runtime-session.js`: 실제 FIFO 입력 처리, 세션 pause/resume/restart/form/skip, 같은 사건 순서와 상태 전이.
- `runtime-frame.js`: 이전/현재 packed buffer와 frame boundary, 전송 실패 포함 일관된 flush.
- `runtime-qa.js`: 명시적 diagnostics일 때만 batch/hash/telemetry. 일반 실행에서 QA 객체·스캔·메시지를 만들지 않는다.

기존 0.235.0 transport 분리의 동일 런타임 실제 기록 2,440틱/197개 입력, 2,299 accepted frame pair/2,442 attempts(143 drops), 1,311 events/QA messages, 전체 채널 순서 3,754개, clock reads13,082 정확히 동일. 이 수치는 실제 지연/성능 개선을 주장하지 않는 deterministic transport correctness이다. 새 역할은 scheduler-only이며 simulation authority import closure에 들어오지 않는다.

## 이어서 작업하는 순서

1. 실제 원본 `index.html`, 자산 및 GameKit lock/벤더를 함께 보존한다. 소스 또는 자산 목록의 누락은 빌드에서 실패시킨다. QA 캡처·개인 파일·내부 로그·인증정보는 공개 저장소나 Pages에 포함하지 않는다.
2. `npm ci`, `npm run verify:vendor`, `npm run test:taxonomy`, `npm run audit:simulation`, `node tools/verify-preview.mjs`를 실행한다. 엄격 현재 시험은 그대로 red이며 초기 공개 허용 범위는 [검증 문서](RELEASE-PREVIEW.md)를 읽는다.
3. 새 출력 폴더에서 `npm run build:browser`를 실행한다. 공식 GameKit 검증된 브라우저 산출물과 실제 자산 해시만 Pages에 제공한다. 이 산출물과 같은 HTTP 경로에서 실제 진입·이동·오류/복구를 확인한다.
4. main SHA와 공개 Pages의 `build.json` SHA·버전·의존성을 대조하고 배포 결과를 기록한다. Stable과 Nightly는 공통 불변 태그 기준으로 분리한다.
5. 남은 과제는 실제 전체 관절 접촉과 거미/사족 이동 반응, 개인 기기 성능, 구조적 린트다. 게임 규칙/물리 범위가 달라지는 개선은 독립 검수하고 기존의 승인된 광물/소유권/입력/도약 계약을 유지한다.

[현재 준비 상태](current-readiness.md) · [초기 공개 범위](RELEASE-PREVIEW.md) · [런타임 및 시험 계약](TEST-AND-RUNTIME-HANDOFF.md)

0.236.0 GameKit 0.82.0은 권위 `stoneheart-math-1` 호환성 경계이다. 기존 불변 제품 기록을 새 수치 계열의 상태 hash로 재해석하지 않는다. 새 권위 init/진단 identity 및 현행·역사 시험을 [GameKit provenance](gamekit-provenance.md)에서 확인한다.

현재 권위 버전 0.237.0 / `stoneheart-sim-2-math-1`: [다중 결합 예약](absorption-reservation.md)의 기하·비용·예약 수명 경계를 먼저 읽는다. GameKit 0.82.0 고정, 이전 권위 기록 재해석 금지.
