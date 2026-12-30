# 돌의 심장 · Stone Heart

돌을 모아 몸을 이루고, 몸을 잃거나 스스로 버린 뒤 새로운 광물로 다시 성장하는 물리 액션 게임입니다.

- [브라우저 미리보기](https://byh-playground.github.io/bloom-stoneheart/) (Pages 게시 후)
- #물리액션 #광물성장 #실시간전투

## 게임의 특징

- 이족, 사족, 거미, 뱀의 서로 다른 실제 관절과 이동 구조
- 광물을 직접 흡수해 몸을 만들고, 실제 돌을 발사하거나 피격으로 잃는 전투
- 몸을 희생해 코어로 도약하고 새 장소에서 다시 몸을 구성하는 탐험

## 전투와 조작

시작할 때 형태를 고른다. WASD나 방향키로 이동하고 J로 회피, K로 몸을 희생해 심장 도약, L로 특수기를 사용한다. 터치 화면에서는 오른쪽의 ✦ 버튼으로 특수기를 쓴다. 특수기 재사용 시간은 2초다.

| 형태 | 자동 공격             | 특수기          |
| ---- | --------------------- | --------------- |
| 이족 | 몸의 돌 하나를 투척   | 주먹 내려찍기   |
| 사족 | 몸통박치기            | 강습 돌진       |
| 거미 | 두 다리로 연속 찌르기 | 뛰어올라 덮치기 |
| 뱀   | 머리로 물기           | 몸통 휩쓸기     |

근접 공격은 실제 몸에 붙은 돌의 이동 경로가 상대 돌이나 심장에 닿아야 적중한다. 같은 동작으로 같은 상대에게 피해를 한 번만 준다. 떨어진 파편은 먼저 당기기 시작한 쪽이 가져간다. 몸이 벗겨진 심장이 다시 맞으면 쓰러진다.

## 경량 실행

형태 선택 직후 광산에서 시작한다. 프롤로그 184틱과 수중 지형은 기본 플레이에서 제외했다. 원거리 골렘은 플레이어가 접근할 때 깨어난다. 이미 시작한 흡수, 날아가는 돌과 피격은 계속 계산한다. 플레이어와 주변 돌은 연속 보간하고 먼 돌은 시뮬레이션 스냅샷으로 표시한다. 화면 해상도 상한은 1280×800이다.

## 로컬 실행

BLOOM Compiler가 광물 거리 일괄 계산을 WASM으로 빌드한다. 아래는 새로 설치할 때의 예시다. 기존 컴파일러가 있으면 해당 리비전의 별도 작업 경로를 `BLOOM_COMPILER_DIR`로 지정할 수 있다.

```sh
git clone https://github.com/byh-playground/bloom-compiler.git ../bloom-compiler
git -C ../bloom-compiler checkout --detach f4ef2121834f833671b990a5be457614974f7aa5
npm ci --prefix ../bloom-compiler --omit=dev --ignore-scripts
rustup toolchain install 1.101.0 --profile minimal --component rustfmt --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN=1.101.0
```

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
