# 돌의 심장 개발 안내

- [BLOOM Reference](https://github.com/byh-playground/bloom-reference/blob/main/AGENTS.md)와 [GameKit](https://github.com/byh-playground/bloom-gamekit) 공통 모듈을 확인한다. 작업 브랜치에서 검증한 뒤 main을 대상으로 PR을 만든다.
- 개발 기준은 루트의 Stoneheart Core다. `legacy/`는 926b032의 보존본이다. 활성 코드, 테스트와 빌드에서 보존본을 가져오지 않는다. 예전 규칙과 구현은 해당 버전에서만 사용한다.
- 물리와 조립은 Worker에서 실행한다. 현재 60Hz 발행당 120Hz 물리 두 단계를 진행한다. 화면은 소유권이나 관절 위치를 변경하지 않고 전달받은 상태를 보간한다.
- `npm ci`, `npm run lint`, `npm test`, `npm run build:browser`로 확인한다. GameKit 배포 도구와 스케줄러는 `gamekit.lock.json`에 고정한다. 테스트 결과와 실기기 성능을 구분해서 보고한다.
- 공개 대상은 검증한 `release/browser/`뿐이다. 제품 버전과 Stable 태그는 별도 승인 없이 변경하지 않는다.
