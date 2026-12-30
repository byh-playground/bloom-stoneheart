# 돌의 심장 작업 안내

작업 전 [BLOOM Reference 진입 문서](https://github.com/byh-playground/bloom-reference/blob/main/AGENTS.md)의 필수 코어와 해당 프리셋·표면 팩을 읽는다. 규칙 원문을 복제하지 않는다. [GameKit 모듈 색인](https://github.com/byh-playground/bloom-gamekit#readme)에서 공통 책임을 먼저 확인한다.

- 저장소: `byh-playground/bloom-stoneheart`, PR 대상 `main`; 변경은 독립 작업 브랜치에서 검증한다.
- 게임 규칙과 소유권은 Worker 시뮬레이션이 권위다. 고정 20TPS, 표시 60FPS 목표, 보간·입력·음향은 별도 표현 경계다. 실제 소유 ID·좌표·유한 충돌·수복 비용을 시각 효과로 대신하지 않는다.
- `gamekit.lock.json` 및 기존 vendored 검증 계약을 유지한다. 로컬 예외를 숨기거나 임의의 다른 버전으로 대체하지 않는다.
- 원본은 `index.html`, `src/`, `assets/`; `npm run build:browser`가 공식 GameKit 로더·번들·해시 검증을 거친 게시 파일을 만든다. 오프라인 HTML은 `npm run build`.
- `npm test`, `npm run test:contracts`는 원래의 현재 계약을 엄격하게 검사한다. 초기 공개 미리보기의 한정된 예외 및 별도 실제 검증 명령은 [초기 검증 범위](docs/RELEASE-PREVIEW.md)를 따른다. 테스트 생략·기대값 완화·광범위 예외 금지.
- PR 정적 검사는 변경 파일 전체 Prettier 및 ESLint를 적용한다. 생성물·외부 소스 제외 규칙과 공통 BLOOM 린트는 유지한다. 부하·프레임 성능은 별도 검증으로 분리한다.
- 실제 UI·이동·전투 검수는 실제 환경과 입력·결과를 기록한다. Cloud 정확성 검증을 개인 PC 성능이나 실제 네이티브 게임으로 과장하지 않는다.
- Pages 게시 소스는 GitHub Actions. 검증된 `release/browser/`만 게시하며 제품 버전 또는 Stable은 별도 승인·검증 없이 변경하지 않는다.
- 문서는 한국어 중심으로 작성하고 구현·검증·머지·배포를 구분한다.
