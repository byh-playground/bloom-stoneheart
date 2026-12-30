# HUD 렌더 수명주기와 초기 화면 지연

## 실제 원인 조사

공개 0.236.0 / GameKit 0.82.0의 개인 PC Chrome, CSS 390×844, DPR 2에서 실제 시작 후 우측 6초, 위쪽 2초, 입력 해제로 확인했다. 기존 원본 `requestAnimationFrame` 호출만 관찰한 진단에서 250~266.7ms의 표시 간격 동안 브라우저가 실제 콜백을 한 번도 전달하지 않았고, Worker는 50ms 주기로 실제 틱을 계속 완료했다. 헤드리스와 별도 visible/focused Chrome 둘 다 관찰되었다.

제한된 Chrome trace에서 최대 raw rAF 간격 259.542ms와 GPU 프로세스의 `RasterDecoderImpl::DoEndRasterCHROMIUM::Flush` 262.487ms wall / 12.244ms thread CPU가 겹쳤다. 다음 121.274ms raw 간격과 같은 flush 130.087ms / 5.780ms가, 127.156ms raw 간격과 `SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass` 127.607ms / 2.087ms가 겹쳤다. 직전 실제 paint 노드는 수복력 fill과 HUD였다. GPU 드라이버 내부의 정확한 원인은 미확인이다.

진단용 HUD 숨김은 같은 정상 입력에서 59.94 표시 callback FPS, 최대 24.90ms로 개선되었지만 제품 변경이 아니다. 수복력 fill 배경만 단색 고정한 진단은 여전히 258.5ms 지연을 보였으므로 gradient 색상만 원인이라고 판단하지 않았다.

## 구조 변경

- `HudView`는 수복력·심장·행동 버튼·지역·해금 경고 및 목표 UI와 해당 표현 수명주기를 소유한다. `HudDom`을 HAS-A로 가지며 실제 DOM이 이미 같은 값을 표시하면 다시 쓰지 않는다. 권위 상태는 Worker에만 존재하고 HUD는 읽기 소비자다.
- 목표와 배너의 기존 우선순위를 유지해 최종 텍스트를 한 번만 쓴다. 상태 변화, 재시작, 해금, 실제 수복 비용과 버튼 활성화는 기존과 동일하며 표시 갱신 빈도를 낮추지 않는다.
- 실제 CSS HUD와 meter transform을 독립 합성 레이어로 유지한다. 원래 색·gradient·filter·투명도·아이콘·텍스트·크기를 유지한다.
- `index.html` 전체 포맷팅으로 실제 브라우저 시작 marker에 공백이 생기는 경우, 기존 로컬 build adapter가 정확하게 하나의 `/* GAME */` module marker만 인식하도록 조정했다. 공식 GameKit builder/loader와 vendor pin을 변경하지 않았다.

## 검증 범위

독립 controlled DOM 비교: 기존 main HUD/event/reset와 신규 두 class의 최종 DOM 38 연속 상태 일치. 사망 clear→pause→death 한 번, 해금·첫 결합·목표·재구성·수복/성장/버튼·재시작 포함. mock write 호출 1,228→160, 변하지 않은 두 상태 27/31→0. 이는 실제 raster 호출 수와 동일하다는 주장이 아니다.

실제 visible Chrome no-capture 정상 움직임 비교 (기준 입력 194/314/355, 후보 193/313/354, 같은 방향/시간이지만 1틱 차이, 전체 상태 정확명령 비교 아님):

| 지표                |   기준 |   후보 |
| ------------------- | -----: | -----: |
| Raw rAF callback/s  | 111.80 | 116.85 |
| 표시 callback/s     |  56.22 |  58.48 |
| 최대 표시 간격 (ms) | 266.70 | 124.80 |
| 표시 간격 >33ms     |      7 |      4 |
| Worker TPS          | 20.002 | 20.001 |
| Worker sim P95 (ms) |   26.8 |   26.1 |
| Worker sim max (ms) |   31.9 |   31.5 |
| Worker sim >50ms    |      0 |      0 |

양쪽 실제 생존 n17, 최종 위치 차이 약 0.00012wu. 실제 마지막 DPR2 전체 화면 및 HUD leaf 검사에서 값/색/ARIA/위치/크기 동일. HUD를 숨기거나 물리 규칙을 바꾸지 않았다. 최대 124.8ms 잔여 지연, 성체/장시간/실제 휴대폰에 대한 전부 60FPS 보장 없음. 관련 issue [#1](https://github.com/byh-playground/bloom-stoneheart/issues/1) 유지.

현행 테스트 2개 추가: 변경 없는 DOM 쓰기 방지와 실제 기존 HUD 수명주기/목표·회복·해금 표시. 기존 모든 현행 및 역사적 실패 assertion 유지. `main.js` 엄격 구조 진단 7→3, 새 모듈 각각 strict 0. 정확 base+source hash+report receipt에 한정한 preview 통과이며 strict changed/full은 FAIL을 유지한다.
