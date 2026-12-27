# GameKit source provenance

공식 GameKit 배포 태그 0.74.0, 공식 gamekit-pin 생성기 결과 gamekit.lock.json. 실제 공식 CDN bytes와 로컬 파일을 비교했습니다. 19개 런타임 파일 모두 원본 URL 및 SHA-256과 현재 vendored SHA-256을 기록합니다. 이전 game-feel 연구소 참조용 pin은 historical/game-feel-source.lock.json에 보관합니다.

공식 input.js는 기존 API 본문 변경 없이 angleDelta/dragInto 함수와 export만 추가한 실제 배포 바이트로 복원하였습니다. 현재 17개 파일 정확히 공식 원본, 두 예외:

- interpolation.js: local packed-flat row API. 유한 numeric schema/stride/column 조건, transient row handle, 실제 capture 시 값 복사. 보간 히스토리와 재사용 전달 배열 alias 금지. Stone presentation의 실제 packed 입력에 사용. 향후 공용 모듈 후보는 이 명시적 계약을 테스트하여 upstream 검토.
- rendering.js: 공식 0.74.0과 다른 strict alpha 및 frame boundary 처리와 이전 렌더 경로. 현재 검증된 화면·실행 상태 유지 목적의 명시적 예외. 공식 최신 버전으로 무작정 덮어쓰지 않으며, 공용 렌더 계약과 실제 pixel/order/vertex/오류 검증을 별도 비교 후 교체.

공식 browser-build.mjs/browser-loader.js는 0.74.0 원본 바이트 그대로 tools/vendor/gamekit/pin.json에 고정. 정적 HTTP 배포 출력에서만 사용. 로컬 소스/배포 자산을 검증하고 같은 시뮬레이션/워커 entrypoint를 해시된 모듈로 묶습니다. 단일 HTML 예외 때문에 별도 offline bundler가 있습니다.

현재 Reference/GameKit local latest 0.80.1의 0.79 결정론 수학은 기존 권위 숫자 연산과 리플레이 호환성 변경이므로 별도 마이그레이션과 실제 비교가 필요합니다. 현재 로컬 패치를 공식 원본 모듈이라고 표시하거나 전체 최신 모듈 적용이라고 주장하지 않습니다.
