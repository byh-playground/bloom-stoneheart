# 초기 공개 미리보기 검증 범위

현재 제품 버전은 기존 `package.json`의 0.235.0이며, 개발 후보 번호는 제품 버전이 아니다. 공개 미리보기와 Stable은 서로 다르다. 승인·검증된 Stable SHA와 태그가 없으므로 매니페스트에 Stable을 기록하지 않는다. 실제 배포 이후 `build.json`의 SHA·해시와 공개 페이지에서 실행을 확인한다.

## 별도 검증

- `npm test`, `npm run test:contracts`: 원래 기준 그대로 FAIL을 표시한다. 현재 그룹은 계약 그룹 전체와 추가 수복 계약을 함께 포함한다.
- `node tools/verify-preview.mjs`: 초기 공개에만 승인된 제한적 검사. 모든 현재 테스트 파일을 실행하고, 기존 4개 정확히 이름·경로·원본 파일 해시·실제 AssertionError 위치·메시지·실제/기대값에 일치할 때만 비차단으로 기록한다. 누락·새 실패·변화·skip·todo·중단·실제 critical 테스트 실패는 모두 차단한다. 이미 고쳐진 예외가 있다면 승인된 기록을 정리한 뒤 정상 게이트로 전환해야 한다. 원래 테스트는 수정하지 않는다.
- 특히 코어 도약 거부의 비용/소유권 원자성, 실제 이전 겹침 상태에서 정상 입력 탈출, 새 침투 방지 검증은 차단 조건이다.
- `npm run verify:vendor`, `npm run audit:simulation`, `npm run test:taxonomy`, `npm run build:browser`는 각각 원본 의존성·시뮬레이션 경계·테스트 분류·실제 게시 산출물 검증이다.
- 초기 구조적 린트 오류와 경고는 숨기지 않는다. 기존 실패는 별도 엄격 검사를 통해 드러내며, 신규 PR에서 변경 파일의 Prettier/ESLint 오류는 차단한다. 성능 측정은 CI correctness gate에 넣지 않는다.

### 공개 미리보기에서 명시적으로 남기는 기존 실패

| 현상                   | 실제 기존 실패                                       |
| ---------------------- | ---------------------------------------------------- |
| 거미 3초 이동량        | 336.69172787760704, 기존 기준 402.0492944038988 미달 |
| 거미 측면 이동         | 유효 사례 19 vs `side.length > 20`                   |
| 거미 발 접촉           | 예전 t98/serial453 touchdown 증거 불일치             |
| 사족 혼합 전투 후 이동 | `q.a.x < 1350 && q.a.y > 500` 종료 위치 불일치       |

이 결과는 물리 완성·모든 동작 정상·G4·개인 PC 지연 해소를 보증하지 않는다. 기존 물리 문제를 평균 FPS나 화면 연출로 대체하지 않는다.

## 운영

공통 [프로젝트 관리 규칙](https://github.com/byh-playground/bloom-reference/blob/main/rules/project-management.md), [게임 매니페스트 규격](https://github.com/byh-playground/bloom-world/blob/main/playground/MANIFEST.md)을 적용한다. Nightly는 공통 불변 태그 워크플로에 의해 생성하며 Pages 게시본에만 동일 이름을 추가한다. 별도 Stable 승격은 검증된 실제 main SHA와 명시적 승인 후 수행한다.
