# 현재 공개 미리보기 상태

초기 공개 기준은 **v405 bare-core-clearance**이며 이후 DPR 보정(#2), 오프셋/중복 표현 책임 정리(#3)가 실제 공개되었다. 기존 공개 제품은 0.235.0이며, 현재 이관 후보는 0.240.1(GameKit 0.83.2, 권위 `stoneheart-sim-5-math-1`)이다. v369/v361b 및 더 이전 기록은 역사적 검증 스냅샷이며 현재 상태가 아니다.

- 최근 공개 검증: 91개 중 87 통과, 기존 실패 4개. 현행 동작 분류에서는 104개 중 102 통과, 계획/실제 접지와 실제 바닥 관통 2건만 명시적으로 비차단 허용한다. 원본 네 실패는 별도의 역사적 엄격 CI로 유지하며 전체 strict 결과는 여전히 실패다.
- v405 신규 3개 제어 시험 모두 통과: 원래 원형 경계와 단조 접선 이동, 실제 겹친 bare-core 네 체형의 정상 입력 탈출 및 새 침투 방지, 불법 도약의 희생/비용 원자적 거부와 유효한 방향 보존. 제어 시험은 실제 네이티브 유저 선택이나 모든 이동 성공을 증명하지 않는다.
- v405의 기존 실제 유효 입력 기록 2440틱/197개 입력은 같은 런타임에서 모든 검증 상태가 일치했고, 건조/수중 유효 네 체형 8개 제어 검증도 일치했다. 불법 도약/이전 겹침에서는 의도된 도약 거부·탈출 변화가 별도 검증됐다. 실제 로컬 공식 브라우저 스테이징 및 공개 Pages 개인 PC 정상 시작/이동/암편 유료 부착 통과. 개별 도약 회복의 직접 source replay와 별도 실제 검증 범위를 구분한다.
- 실제 관절 접촉·거미 이동 여유·일부 혼합 전투 후 반응 및 긴 물리 계산의 예산은 별도 과제다. 20TPS/60FPS는 목표이며 모든 환경에서 달성했다고 보고하지 않는다.
- 초기 공개 미리보기는 사용자가 비차단 문제를 기록한 상태로 출시를 진행하라고 승인한 범위이다. 공개 링크 https://byh-playground.github.io/bloom-stoneheart/ 는 실제 개인 PC WebGL로 시작/이동 확인했다. Stable 승인·G4·전체 물리 완성은 주장하지 않는다.
- 기존 구조적 ESLint 실패는 별도 엄격 진단에 보고한다. 새 오류를 숨기지 않으며 PR 변경 파일 규칙 유지.

관련 문서: [검증 계약 및 제한적 게이트](RELEASE-PREVIEW.md) · [현재 실행 인계](handoff.md) · [기존 테스트와 물리 계약](TEST-AND-RUNTIME-HANDOFF.md).

튜브 경계 진행 차단 수정의 상세한 실제 검증 및 고정된 임시 프리뷰 린트 범위: [BARE-CORE-BOUNDARY.md](BARE-CORE-BOUNDARY.md).

조준 양방향 커버리지: 동일한 기존 실제 제어 fixture, 초기 몸/상대/AI 무변경, 반대 일반 입력 t43→t30. 실제 요청 방향 이동 99.84/41.10wu, 접선 98.27/33.10wu, 방향 0.9865/0.7546, aim error 0.0329/0.2577rad, foreign depth0·sustained true slide0. 원래 t43 실패는 별도 역사 strict 테스트. 물리 접지 2개는 계속 별도 실패.

0.236.0 권위 이관 검증: 현행 102/104, 두 기존 실제 바닥/접지 실패만 유지. 새 권위 독립 기록 재현과 실제 정상 대체 도약·유료 복구의 근거는 [GameKit provenance](gamekit-provenance.md)를 참조한다. 0.235.0의 이전 기록 hash 재현 또는 개인 PC 새 성능 측정은 주장하지 않는다. 현행 양방향 조준 검증은 새 권위에서도 4/4, 접선 거리 98.2676705/33.1043645wu, 요청 방향 이동 99.8375285/41.0998807wu, 유효 조준 0.85/0.70초, 실제 foreign depth0·slide0이다. 원래 세 가지 역사적 그룹의 엄격 실패도 각각 유지한다.

HUD presentation / initial display-tail evidence: [hud-performance.md](hud-performance.md). Current test inventory adds two passing HUD contracts; the same two physical floor/support failures remain open.

0.237.0 현재 다중 결합 예약과 실제 수복 비용 검증은 [결합 예약](absorption-reservation.md) 참조. 구 단일 슬롯 계약은 원본 그대로 별도 실행하며 물리 바닥/접촉 2개 기존 실패는 비차단 이슈로 남는다.

0.237.1: 일반 광맥과 잠긴 낱알 표시의 잘못된 귀속을 [실제 화면 검증](mineral-lock-cue.md)으로 바로잡았다. 권위와 GameKit 버전은 그대로 유지되며 기존 물리 바닥/접촉 2건은 열린 채로 남긴다.

0.237.2: [Actor face readout](actor-face-readout.md). Current preview 122/124; the same two physical floor/support failures remain. This is presentation-only, not a native FPS claim.

0.237.3: [Local hit display clock](local-hit-display-clock.md). Preview 125/127; same two physical failures remain. Actual authored contact timing repaired, not a visual quality or performance claim.

0.237.4: [Exact solid ordinal broadphase](solid-ordinal-broadphase.md). Preview 128/130, same two actual physical debts; scoped native typical Worker budget improvement, worst tail remains.

0.238.0: [Authored snake damage recovery](authored-snake-loss.md). Actual native affected physics and current regression; authority sim-3-math-1, same two open physical debts. No broader snake floor, visual, or performance A/B claim.

0.239.0: [Ordinary snake flat handoff](ordinary-snake-flat-handoff.md). Scoped legacy n12 ground/finite-cylinder exit and subsequent true support; previous mature-shell late-capture experiment not included. Independent current route and native stress evidence, same two open physical debts.

0.240.0: [Short biped vein tangent](short-biped-vein-tangent.md). 좁은 실제 지형 접촉에서 기존 물리 검증을 통과하는 접선 이동만 추가; 현행 142/144, 기존 실제 물리 실패 2건 유지. 실제 동일 입력 개인 PC A/B와 독립 실제 영상 검수는 제한된 이동 개선을 검증한다.

0.240.1 건조 단층 실제 표면 깊이 및 제한된 주인공 가림 표현: [계약 및 검증 범위](fault-surface-depth.md). 일반 투명 합성이나 G4를 주장하지 않으며 실제 기존 물리 실패는 유지한다.
