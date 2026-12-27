# 렌더러 책임 경계

렌더러는 권위 시뮬레이션을 변경하지 않는다. `render.js`의 `renderer(canvas)`와 반환되는 프레임 호출 계약은 기존 그대로이며 진입점은 atlas/세션 생성, 장면 시작, 순서가 보존된 paint, 프레임 종료를 조정한다. 입력·Worker·물리·소유권 및 GameKit 0.82.0 pin/customer local patch는 변경하지 않았다.

| 책임                               | 소스                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 실제 자산/atlas 시작·코어 원본     | `atlas-bootstrap.js`, `atlas-sources.js`, `core-atlas-art.js`                                                                                           |
| 실제 viewport/clock/공통 변환      | `frame-camera.js`, `frame-clock.js`, `frame-primitives.js`, `scene-visibility.js`                                                                       |
| 실제 지형·수면·지면 접촉 순서      | `frame-terrain.js`, `ground-shadows.js`, `terrain-entity-painter.js`                                                                                    |
| 동일 entity depth/군집/paint queue | `entity-depth-queue.js`, `nonactor-painter.js`, `loose-rock-painter.js`                                                                                 |
| 실제 actor/관절/owned 암편         | `actor-painter.js`, `actor-visual-context.js`, `actor-ground-effects.js`, `actor-joints.js`, `joint-facets.js`, `actor-owned-painter.js`                |
| 실제 재질/광맥/이벤트/기존 cue     | `scene-material-painters.js`, `mineral-event-painter.js`, `scene-event-painter.js`, `scene-world-cues.js`, `leap-landing-cue.js`, `prologue-painter.js` |

`src/render/`의 25개 모듈과 `render.js`는 명시적인 브라우저 presentation 소유로 분류한다. Worker의 재귀 권위 모듈 63개 및 scheduler 포함 67개는 동일하다. 실제 CSS 좌표→독립 반올림된 backing 좌표 계약(`#2`)도 유지하며 카메라/레벨/물리와 무관한 blanket culling 변경은 없다.

## 검증

- 원래 source 책임별 differential: 실제 core atlas 및 startup, ordered camera/terrain/shadow/crowd/painter/world cue. 통합 최종 controlled 40개의 실제 publish 기반 네 체형 프레임과 49,028개 draw/batch/FX/context 호출 및 반환값 일치. 이 검증은 실제 소스의 호출 순서와 값이지만 GPU/Canvas backend는 mock이다.
- 개인 PC 실제 WebGL 390×844 CSS/DPR2, 488×1055 backing: 동일 actual published frame을 A/B 렌더. 네 체형 n40 controlled body, prequel, 실제 제어 희생/비행/착지/유료 재구성 및 과거 native wet frame 포함 20개. 반환 카메라/진단 20/20 일치, PNG 18/20 byte-identical, 남은 두 장은 각각 514,840픽셀 중 3/2개가 최대 RGB 1/255 차이. 동일 원본 A/A 자체에서도 착지 장면 같은 3개 위치 최대1 차이가 있었으며 유한 GPU raster 반올림 차이 범위로 분리했다. 원본/후보 비교에서 RGB 차이>1인 픽셀은 없다. 아트 변경이나 체감 FPS 향상은 주장하지 않는다.
- renderer 26개 파일 strict lint 0 errors/0 warnings. 실제 경계 테스트3/3. 새 물리/상태나 GameKit 모듈을 추가하지 않는다.

- 실제 GameKit 공식 브라우저 A/B build: `asset-manifest.json`과 shared/runtime/worker bundle SHA 모두 동일, browser entry만 변경. 후보 공식 HTTP stage 개인 PC 실제 normal Start/touch/release t192→239, n0→2 실제 serial471/477 repair 각1 지불, 이동82.811wu, alive/contact2/no QA/errors0. 이 입력은 원래 공개 smoke와 유사한 실제 일반 입력이지만 벽시계 타이밍이 달라 동일 상태 A/B라고 주장하지 않는다.
