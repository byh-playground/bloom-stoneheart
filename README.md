# 돌의 심장 · Stone Heart

돌을 모아 몸을 이루고, 몸을 잃거나 스스로 버린 뒤 새로운 광물로 다시 성장하는 물리 액션 게임입니다.

- [브라우저 미리보기](https://byh-playground.github.io/bloom-stoneheart/) (Pages 게시 후)
- #물리액션 #광물성장 #실시간전투

## 게임의 특징

- 이족, 사족, 거미, 뱀의 서로 다른 실제 관절과 이동 구조
- 광물을 직접 흡수해 몸을 만들고, 실제 돌을 발사하거나 피격으로 잃는 전투
- 몸을 희생해 코어로 도약하고 새 장소에서 다시 몸을 구성하는 탐험

화면의 이동 조작과 기존 행동 버튼으로 플레이합니다.

## 로컬 실행

```sh
npm ci
npm run build:browser
```

생성된 `release/browser/`를 새 HTTP 서버로 제공하고 브라우저에서 엽니다. 오프라인 단일 HTML은 `npm run build`로 생성하는 `release/stoneheart.html`입니다. 동일 경로로 다시 브라우저 빌드하려면 이전 생성 폴더를 정리합니다.

## 개발

- `src/`: 게임 규칙, Worker 시뮬레이션, 화면 표현
- `tools/`: 공식 GameKit 기반 빌드·자산·검증 도구
- `tests/`: 현재 계약과 보존된 역사적 시험
- `assets/`: 실행 및 원본 아트 자산

[검증 및 실행 인계](docs/TEST-AND-RUNTIME-HANDOFF.md) · [초기 공개 미리보기 검증 범위](docs/RELEASE-PREVIEW.md)
