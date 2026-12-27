# 초기 공개 미리보기 검증 범위

현재 이관 후보 버전은 `package.json`의 0.237.3이며, 개발 후보 번호는 제품 버전이 아니다. 공개 미리보기와 Stable은 서로 다르다. 승인·검증된 Stable SHA와 태그가 없으므로 매니페스트에 Stable을 기록하지 않는다. 실제 배포 이후 `build.json`의 SHA·해시와 공개 페이지에서 실행을 확인한다.

## 별도 검증

- `npm test`, `npm run test:contracts`: 현행 실제 동작 기준의 두 가지 비차단 미충족까지 그대로 FAIL을 표시한다. 현재 그룹은 계약 그룹 전체와 추가 수복 계약을 함께 포함한다.
- `node tools/verify-preview.mjs`: 초기 공개에만 승인된 제한적 검사. 모든 현재 테스트 파일을 실행하고, 현재 2개 정확히 이름·경로·원본 파일 해시·실제 AssertionError 위치·메시지·실제/기대값에 일치할 때만 비차단으로 기록한다. 누락·새 실패·변화·skip·todo·중단·실제 critical 테스트 실패는 모두 차단한다. 이미 고쳐진 예외가 있다면 승인된 기록을 정리한 뒤 정상 게이트로 전환해야 한다. 원래 운동 테스트 세 파일은 SHA-256을 검증하고 별도 엄격 검사에서 그대로 실행한다.
- 특히 코어 도약 거부의 비용/소유권 원자성, 실제 이전 겹침 상태에서 정상 입력 탈출, 새 침투 방지 검증은 차단 조건이다.
- `npm run verify:vendor`, `npm run audit:simulation`, `npm run test:taxonomy`, `npm run build:browser`는 각각 원본 의존성·시뮬레이션 경계·테스트 분류·실제 게시 산출물 검증이다.
- 초기 구조적 린트 오류와 경고는 숨기지 않는다. 기존 실패는 별도 엄격 검사를 통해 드러내며, 신규 PR에서 변경 파일의 Prettier/ESLint 오류는 원칙적으로 차단한다. 진행 차단 터널 경계 수정만 정확한 기반 커밋과 후보 파일 SHA, 비악화 전체 진단 영수증을 검증하는 프리뷰 예외를 사용하며 실제 strict-changed 실패는 유지한다. [터널 경계 계약](BARE-CORE-BOUNDARY.md). 성능 측정은 CI correctness gate에 넣지 않는다.

### 현재 실제 동작 기준의 미충족 (엄격 current FAIL)

| 현상      | 실제 미충족                                                                     |
| --------- | ------------------------------------------------------------------------------- |
| 바닥 관통 | 제어 환경 실제 소유 암편 구의 바닥 관통: [0,16], [0,40], [2,40], [3,16], [3,40] |
| 실제 접지 | 이족/사족/거미 n16·40에서 계획 접지와 실제 발 구 접촉 불일치                    |

이 두 표준 실패는 건너뛰지 않는다. 별도 현재 동작 테스트는 네 체형 방향 전환/복귀/실제 ID와 소유권/상대 후퇴·타격·관절 물리·정지 응답을 검증한다. 실제 현재 움직임 검증을 기준으로 하되 물리 접지 개선을 주장하지 않는다.

### 원본 역사적 이동 증거 (엄격 별도 실행)

`npm run test:legacy-motion-witnesses`는 원본 세 파일 그대로 실행하며, 아래 네 가지 실제 기존 실패 결과를 별도 CI에 공개한다. 과거 고정 이동량/특정 일련번호·틱/절대 전투 종료 위치는 현행 동작의 일반 합격 여부와 구분한다.

| 현상                   | 실제 기존 실패                                       |
| ---------------------- | ---------------------------------------------------- |
| 거미 3초 이동량        | 336.69172787760704, 기존 기준 402.0492944038988 미달 |
| 거미 측면 이동         | 유효 사례 19 vs `side.length > 20`                   |
| 거미 발 접촉           | 예전 t98/serial453 touchdown 증거 불일치             |
| 사족 혼합 전투 후 이동 | `q.a.x < 1350 && q.a.y > 500` 종료 위치 불일치       |

이 결과는 물리 완성·모든 동작 정상·G4·개인 PC 지연 해소를 보증하지 않는다. 기존 물리 문제를 평균 FPS나 화면 연출로 대체하지 않는다.

### 기존 부착 입력 원본 검증 (별도 실행)

`npm run test:legacy-attachment-witnesses`: 원본 파일과 실제 입력 fixture는 SHA-256 고정. 수정된 물리 세계에서 새 권위에서는 세 원래 불법 도약은 실제 소모 없이 거절되므로 원본의 고정 성공 전제는 별도 실패로 표시한다. 현행 부착 검증은 실제 합법 대체 입력으로 기존 소유권/수복/재구성 조건을 검증한다.

### 기존 조준 양방향 커버리지 원본 (별도 실행)

`npm run test:legacy-aim-coverage-witnesses`: 동일한 기존 제어 시나리오 원본에서 t43의 두 번째 방향 명령 시 유효 상대가 없다는 실패를 보존한다. 현행 테스트는 같은 초기 몸/상대/AI/물리에서 실제 상대가 유효할 때 t30에 반대 일반 입력을 하며, 실제 요청 방향 이동량과 조준 중 접선 이동이 두 방향 모두 코어 지름(20wu) 이상인 것을 검증한다. 역방향 입력 직후 남은 정방향 관성은 성과에 넣지 않는다. 지면 관통/실제 접지 불일치 2개는 그대로 FAIL이다. 이 조준 커버리지 수정 자체는 게임 코드 변경이 없다.

## 운영

공통 [프로젝트 관리 규칙](https://github.com/byh-playground/bloom-reference/blob/main/rules/project-management.md), [게임 매니페스트 규격](https://github.com/byh-playground/bloom-world/blob/main/playground/MANIFEST.md)을 적용한다. Nightly는 공통 불변 태그 워크플로에 의해 생성하며 Pages 게시본에만 동일 이름을 추가한다. 별도 Stable 승격은 검증된 실제 main SHA와 명시적 승인 후 수행한다.

GameKit 0.82.0 권위 이관의 별도 버전 경계와 기존·새 기록 비교 원칙은 [GameKit provenance](gamekit-provenance.md)를 참조한다. 세 역사적 그룹은 원본 hash와 strict-run을 유지한다(이관 후보 이동 8/12, 부착 4/7, 조준 3/4). 새 현행 102/104 합격은 이 역사적 실패를 삭제하지 않는다.

HUD preview adds two current presentation contracts; 106 tests, 104 pass and the same two explicitly documented physical failures. Exact one-base main-only structural receipt (7 to 3); strict diagnostics stay visible. See [HUD verification](hud-performance.md).

현재 다중 결합 예약 규칙은 실제 기하/수복/소유권 검증을 강화하고 이전 단일 예약 검사를 별도 역사 기록으로 보존한다. 현재 114개 검사 중 112개 통과, 동일한 바닥/접촉 두 실제 실패는 엄격 기록한다. 자세한 권위와 검증 범위는 [결합 예약](absorption-reservation.md).

Authored snake loss preview adds three current tests (133 total, 131 pass and the same two explicitly known physical failures). Exact two-file preexisting lint receipt; new contact-policy owner and current regression are strict. See [verification](authored-snake-loss.md).
