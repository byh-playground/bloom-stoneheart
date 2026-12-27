# 소스 구조와 인수인계

사용자에게 전달된 단일 HTML은 v361b 부착 수신 예약 수정본입니다. 최종 실제 HTML SHA-256: C28C932F6106C9E47C58856EB83B59297B5E7F68154FAF7A449C0AA70DB6EFFA. 해당 기준본은 변경하지 않습니다. v362는 빌드·테스트 계약 및 이미 지불한 돌의 이탈 트랜잭션 분리 후보입니다. 제품 버전은 내부 리팩터링으로 임의 변경하지 않고 기존 package.json 0.235.0을 유지합니다. Git 저장소·원격 생성·게시·릴리스 승인 없음.

## 책임 구조

- src/world.js: 실제 게임 권위. 광물·소유권·지형·행동·전투를 20 TPS로 처리합니다.
- src/magnetic-arrival.js, magnetic-reservation.js, owner-id-table.js: 실제 빈 수신점, 물리 접근, 유효성 및 단일 소유권.
- src/rock-motion-columns.js, tick-pose-table.js, loose-contact.js: 실제 Float64 권위 및 워커 틱 임시 숫자 열. 별도 렌더 권위 없음.
- src/runtime.js: 입력 큐, Worker 시뮬레이션 및 스냅샷 게시. 실제 상호작용은 20 TPS, 표시 보간 60fps 목표.
- src/frame\*.js, stone-presentation.js: 숫자 전달·표시 스냅샷·보간.
- src/main.js, stone-input.js, render.js: UI/입력·카메라 및 게임 화면. 권위 상태 변경 없음.
- src/gamekit/: GameKit 0.74.0 배포 파일. 17개 바이트 동일, 두 로컬 패치 예외는 gamekit.lock.json과 별도 문서 참고.
- assets/: 런타임 자산 및 원본 아트. 실제 배포용 목록은 tools/assets.mjs 한곳에서 선택. 40개 권위 지형 타일.
- tools/: 빌드/검사 도구. tools/vendor/gamekit은 공식 0.74.0 빌더/로더 원본. 게임 런타임에 개발 도구를 넣지 않습니다.
- tests/current/: 현재 권위와 실제 수신·이탈·기하 계약. tests/manifest.json에서 활성 테스트를 명시합니다.
- 이전 버전별 검수 파일은 원래 경로에 보존합니다. 버전별 원본 비교를 현재 게임에 그대로 적용하여 합격을 요구하지 않습니다. 현행에서도 적용되어야 하는 실패는 현재 목록에 유지합니다.

빌드 출력과 런타임 프로파일·native 스크린캐스트·원본 로그는 소스와 분리합니다. 저장소 remote를 생성하지 않습니다.

## 빌드 계약

단일 HTML은 로컬 file:// 실행을 위해 실제 main/runtime/worker 3개 번들을 인라인하고 파일 URL의 opaque origin Worker 런처를 사용합니다. 사용자 요청 단일 파일 계약 때문에 HTTP 청크 기반 공식 브라우저 빌더와 분리된 예외입니다. HTTP 브라우저 빌드는 공식 buildBrowserRelease·verifyBrowserRelease와 loader 원본을 사용하고 해시된 실제 Worker/runtime entry와 동일한 자산 목록을 사용합니다. 로컬 staged 폴더의 빌드이지 게시 작업이 아닙니다.

## 다음 작업

1. 현행 테스트 실패가 실제 규칙 결함인지 과거 고정 시나리오의 변화인지 확인하고, 실제 행동/geometry 불변식을 보존하며 수정합니다.
2. 운영 runtime의 unconditional QA 전체 스캔/해시/디버그 메시지를 진단 모드와 분리합니다. 기존 진단 모드의 정확한 증거 값은 유지합니다.
3. 재사용 가능 packed-flat/렌더 최적화는 별도 GameKit API 제안으로 정리합니다. 현재 게임의 물리 결과가 바뀌는 GameKit 0.79+ 결정론 수학 변경은 별도 Migration.
4. 새 타입 열 후보는 독립 검증 이후에만 통합합니다. 이 시점에 전체 최적화/기능 완성/G4/모든 PC·폰 성능을 주장하지 않습니다.
