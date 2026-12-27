# 캡슐 충돌 및 입력 수명주기 책임

GameKit0.82.0, StoneHeart0.236.0 권위/수치·Worker/입력 FIFO 계약은 유지한다.

- `gallery-capsule-query.js`: 실제 건조/갤러리 유한 캡슐과 terrain 후보 region, dyadic/finite native query의 독립 기하 책임. 기존 `gallery-articulated-contact.js` 공개 export·정확한 endpoint, first/peak witness, 후보 순서, 실제 `DetMath` 및 기존 허용 오차를 보존한다. 실제 terrain/shape/충돌 조건·샘플 수는 변경하지 않는다.
- `stone-input.js`: 기존 GameKit `ActionState`/DOM adapter와 정상 onMove/onAction 계약. 실제 가상 stick pointer capture/release/clear/dispose 및 nub 표시를 작은 `attachStoneJoystick` 책임으로 분리한다. 기존 touch/keyboard 합성, 축/결정론 정규화, 잃은 capture의 동기 callback 순서, 듣는 이벤트 제거를 유지한다. 각 입력 객체의 실제 축 상태는 한 곳에만 존재한다.

실제 검증: 기존 현행 0.82와 분리본 same-runtime 2,440틱/197개 실제 입력 packed/event/rig/loss/owner 일치, native 48개 lane 82,588,224 logical/114,868,224 capacity 및 983,988 owner checks 일치. 실제 controlled capsule48/sphere48/pose96/link48 (70 실제 non-null witness) 정확 일치, DOM 27 phase/23 callback 및 동기 release/clear/dispose listener 0 정확 일치. 현재 104/102/2 실제 바닥·접지 실패만 유지. 실제 3개 변경 소스 strict0/0 (원래 두 파일 구조 진단6), 별도 preview lint 예외를 사용하지 않는다. 이 테스트는 일반 gameplay 규칙, 통신·권위 보존 및 수명주기 검증이며 FPS 향상을 주장하지 않는다.
