# 광맥 권위 생명주기

`src/vein-lifecycle.js`는 실제 광맥의 생성/유효 실제 배치, 채굴 대상/고정 광맥 안내/준비/실제 채굴, 유효 자원 파괴/실제 암편 발생, 광맥 지지점 상실, 재생성/일반 shedding 책임을 소유한다. `Valley`의 기존 이름·호출 순서·기본 인자와 실제 `rock()`, `event()`, `validVein()` 동적 호출은 그대로다. 세계의 물질 배열/소유권/RNG를 복제하지 않으며 기존 0.82 결정론 math와 실제 충돌/수복/광맥 HP/geometry 계약을 유지한다.

검증: 실제 같은 런타임 2,440틱/197개 입력, packed/forecast 변화0, 매 tick 전체 실제 vein record와 PRNG state 일치, 82,588,224 native lanes·1,083,360 actor fields·983,988 retained ownership 검증 일치. 실제 mine113/break19/spawn19/shed6/paid495 이벤트 동일. 추가 제어 paired41단계는 실제 채굴/고정 안내/부분 할당 거부/지지 상실/재생성/난수까지 완전 일치, 기존 집중22/22 통과. 이는 실제 source controlled correctness이며 GPU 성능이나 플레이 개선을 새로운 수치로 주장하지 않는다.

실제 strict 구조 진단: `world.js` effective max-lines4701→4371, 기존 46→41 오류(채굴/광맥 파괴/재생성 함수 5개 완전 해소), 다른 진단 신규 또는 악화0, basic0. 독립 `vein-lifecycle.js`는 strict0/0. 기존 world의 남은 엄격 실패를 숨기지 않는 scoped preview receipt(`tools/preview-vein-lint-receipt.json`)는 정확한 기반 커밋와 파일 SHA, 기존 전체 결과를 비교하고 nonworse 및46→41을 직접 검증한다. 다른 PR/파일에는 자동 적용하지 않으며 `strict-changed`/`strict-full-lint-diagnostic`은 별도 실패로 그대로 보고한다.
