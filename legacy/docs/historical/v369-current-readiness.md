# 현재 개발 인수인계 (비공개 로컬 소스, 배포 전)

## 기준

실사용 전달본은 v361b (HTML SHA-256 C28C932F6106C9E47C58856EB83B59297B5E7F68154FAF7A449C0AA70DB6EFFA). 내부 구조 개편의 현재 검증 기준은 v369-owned-pose-contract입니다. v370–373 물리 후보는 실제 회귀 때문에 미채택이며 여기에 포함되지 않습니다. 제품 version 0.235.0 유지, QA revision은 제품 버전·배포가 아닙니다.

## 기존 권위 구조

World(20 TPS) → actor intent → 실제 이동/충돌 제약 → 실제 owned pose commit → loose proposal/예약 승인/물리 적분 → 순서가 고정된 TOI 탐색/실제 ram·debris·paid attach·projectile commit → loose finalization → snapshot publish. 단일 원래 world state, 실제 serial/owner/slot/repair 및 contact geometry 유지. Renderer와 UI는 보간·입력·표시(60fps 목표), 권위 상태를 재현하지 않습니다. 정상 실행은 QA 수집·메시지 없음; 명시 ?diagnostics에서만 기존 상세 진단. Native standalone input/Worker smoke에서 정상 QA0/진단 QA11, 실제 이동68.369wu 동일, error0.

## 검증

- v363→v369 동일 코드 런타임 (cloud Node24.24.0) 기록된 197개 입력, 2440/2440 published frame hash 및 event exact, owner 검사1,184,199; alive n27. 실제 모든 actor attach569/mine132/shot31/impact24, 실제 leap2/land2. 개인 PC 성능/과거 state의 재현 또는 native full-play 검증을 주장하지 않습니다.
- v363→v367 단계별 개인 PC headless Chrome CPU-only 직접 480 tick/49 inputs/published frame+event exact, 각각 owner 검사101,098.
- v368 portable current 63/67 통과; v369 신규 분리 quad 건강/실제 hurt 피해 회복 fixture 2/2 추가 확인. 원본 mixed combat endpoint 및 기존 spider 세 assertion 실패는 그대로 유지. 전체 v369 새 manifest 통합 실행 별도 필요.
- 기존 v361b 사용자 불만 정합: 실제 incoming 예약 swarm 하나의 prospective slot에 접근, old max25 vs unique valid reservation max1, actual native before/after footage 및 same controls gameplay divergence. 기존 paid retained 멀리 떨어진 snake orphan release 별도 17개 guard 유지.
- 물리 미해결: 실제 dry articulated planted sphere floor gap, 작은 거미 336.69 vs old402.05. v373 prototype true gap0, straight 400.78 개선했으나 turn/reverse 및 quad attack return support 회귀로 미채택. 실제 로그는 release tree가 아닌 QA checkpoint에 보관.

## 공통 규칙과 릴리즈

npm ci; npm test (current portable manifest; 실패 숨기지 않음); npm run build (offline standalone HTML); npm run build:browser (공식 pinned GameKit common builder/loader, local HTTP). npm run verify:vendor (정확한17 modules + 명시적2 local patch, 2 official build tools). npm run lint -- <changed files>; common lint 실제 실패 잔존, 복잡도·파일 책임 개선 중. v368 changed authority modules 61 errors (기존 world-only 46과 범위 다름), tick cognitive complexity2135→551 and functional 1933→818. 상한 예외나 테스트 완화 없음.

## 남은 작업

정상 play와 다양한 report state/direct physical parity, 실제 PC sustained timing (현재 구조 후보에 대한 전체 native performance 미입증), 미해결 운동/회복 물리, typed authority XYZ/metadata 통합(별도 검증 후보 보존), rig/renderer 대형 함수 책임 분리, common lint/portable tests 정합. 사용자가 승인하기 전 repo 생성/remote/public/배포 절대 하지 않음.

## v378 현재 검증 업데이트

현재 내부 통합 후보 v378은 v374 대비 actual published binary frame 2440/2440 exact, 실제 recorded controls197, rock rows1,843,169, Float64 비교33,177,042(음수0 포함), owner ID 검사1,235,298. 실제 XYZ native 객체 mirror 없음. Packed recovery indicator 218개 정확성 검사, 1100개 후보 중 최종1개 실제 row materialization. Current portable69/73 통과, 기존 네 실패 명시 유지. 실제 전체 common lint source93개, 244개 구조적 길이/복잡도 오류, 기타 규칙 위반0. 실제 import closure53개 모듈 현재 자동 적용. 개인 PC canonical standalone 17,826,077B SHA3BA97A13B2ADBF2111A48320922732B615B7C58F71ECBF6627D4A1C81E7A2DA8, 실제 ordinary no-query Chrome 동작 검증(Worker frame194→239, QA0, DOM 입력 이동68.369wu, 오류0). 전체 sustained native performance는 외부 PC 부하로 미측정. 제품 release 또는 repo 준비 완료를 주장하지 않음.
