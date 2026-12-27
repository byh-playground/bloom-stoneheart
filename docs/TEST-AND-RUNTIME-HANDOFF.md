# Current test taxonomy and handoff

Initial v405 public baseline: 82/86, exact four inherited failures and three new bare-core-clearance current contracts PASS. The render-coordinate and rock-offset releases reached 87/91 with the same four named failures. The current-motion group now requires 98/101, with three physical/coverage nonpasses; the original three exact motion files remain immutable and run separately. User-approved initial preview is the explicit limited [release gate](RELEASE-PREVIEW.md), not a green strict suite. Earlier v396/v400 details below are historical evidence. See [current readiness](current-readiness.md).

## Gates and applicability

- `npm test` is the complete current portable gate. It still executes **37 current files**, including three explicit current physical/coverage failing assertions. The Node test runner's nonzero exit is authoritative. No expected-failure adapter, skip, red filtering, retry, or weaker physical threshold. Original three motion files unchanged; separate current behavior variants exercise current acceptance.
- `npm run test:contracts` retains the 36-file ordered subset (attachment lifecycle was already absent). It is not a substitute for the complete current gate.
- `npm run test:historical` runs the original pinned historical provenance inventory. Some version-named tests are also applicable current contracts; a filename alone does not classify a test. Historical exact-version scripts may require their original environment, source or asset path.
- `npm run test:taxonomy` validates manifest coverage, three current and four historical witness/assertion identities. It **reports metadata**, not a fresh test result, and cannot turn a failure into a pass. See `tests/manifest.json` for current category/file assignment, code-domain ownership, objective evidence and next work. Owners are code domains, not personal assignees.
- `npm run test:legacy-motion-witnesses` separately executes the three original motion files unchanged, preserving the old four failures and file SHA-256. CI reports actual historical result without relabeling current motion.
- Controlled Node fixtures exercise actual solver/ownership code with explicitly arranged states; these are not personal-PC native gameplay, motion-quality review, or a performance benchmark.

## Render coordinate contract

World projection, camera composition, terrain tile culling, and input/UI use CSS pixels. The render target is backing pixels, with dimensions rounded independently on resize. StoneHeart composes the actual backing/CSS scale through GameKit CameraFeel, then derives particle/shadow clip coordinates from that very same display transform. Camera shake remains presentation-only and does not affect input or authority. No terrain streaming or atlas changes.

Public before-witness at CSS390×844, DPR2: backing488×1055 due existing 1.25 cap; actual core appears at about 210px in 780px screenshot instead of expected about 274px from the CSS projection. The old unscaled scene also allows a preloaded tile skipped at CSS x>391 to fall inside physical viewport x<488 during motion. The new four contracts cover rounded DPR edges, a moving-camera tile boundary, shared effect transforms under resize, and DPR1 equivalence. These are not a sustained performance benchmark or a claim all possible camera edge/terrain art gaps have been reproduced.

## Rock optional-offset authority

Optional offset lanes and native identity/presence conversion live in `src/rock-offset-columns.js`; `rock-motion-columns.js` retains the dense storage allocator, shared reset, and the existing public re-exports. No new numeric mirror or object facade. Existing absent/null/vector/own-undefined, signed zero and non-finite numeric behavior are unchanged. The exact same 2,440-tick/197-input recorded legal route matches all published bytes/events, 1,843,169 rock records and 88,472,112 typed lane values. This is controlled same-runtime correctness, not a native performance improvement claim.

## Four preserved historical red assertions

Recorded v396 complete portable result: 78/82 pass, 4 fail, no skips. Evidence: `qa-v396-reference/current-suite.log`, `exact-four-red-detail.log`, `PRE-REPO-BLOCKERS.md`. Names and exact assertion expressions are in the manifest taxonomy.

| Category                                      | Observation                                                                                         | Correct interpretation                                                                                                                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Legacy numeric target + current movement debt | form2 n16 travel336.6917 vs402.0493 (−16.25%)                                                       | Deficit against original target, not all-forms physical invariance. Earlier same-ID/socket checks executed; later checks after assertion not established. |
| Current scenario responsiveness debt          | spider 19 eligible side steps vs >20; separately captured means 0.98379 sideways, 0.03343 aim error | Earlier direction/aim/slide checks passed; no claim complete strafe or physical contact.                                                                  |
| Legacy exact event witness mismatch           | spider t98 serial453 absent; another actual t88 serial455 nominal touchdown                         | Historical identity/timing no longer matches; current true floor contact is still architecture debt.                                                      |
| Legacy absolute endpoint witness mismatch     | quad x1387.1744 vs <1350, y586.9447, n7 alive, foreign penetration0, link residual2.629e−13         | Changed mixed combat trajectory; independent relative retreat fixtures pass, not equivalent to old endpoint.                                              |

The original files retain all assertions under the historical motion group. The current variants keep actual finite socket/ownership/relative direction, shot/impact and retreat checks but replace historical absolute travel/ordinal/endpoint as acceptance. True floor and support mismatch, plus absent aimed reversal coverage, remain three visible current failures. This approved taxonomy does not imply physical problems have been solved.

## Current independent physical invariants and open requirement

Existing `current/quad-retreat-recovery.test.mjs` distinguishes healthy same-body relative retreat/tangent and real chip/loss/paid recovery before new directional response. `current/actor-contact.test.mjs` tests continuously swept actual spheres, old-overlap recovery, four ordinary forms, same IDs and reverse/tangent. Existing articulated-slot, real-density, mature-biped-graph and snake-spring files already cover their corresponding owned/actual geometry contracts. No new near-duplicate fixture was added.

Strict actual support must use committed owned serial, real sphere/radius/terrain plane or normal, and true coupled limb/armor/link sweep. Do not infer physical support from a planned planted bit or nominal root-level clearance. Actual v373 controlled turn proof (V397 preflight hold): at t44 full requested spider root+yaw cannot preserve anchors0/3; half root translation/yaw0 has legal immediate geometry but old active target remains +1.567wu beyond reach. Four-tick travel29–30wu vs measured spare17–26wu before yaw effects. Quad t29 shot457 reduces true foot radius7.741567→7.657399 and leaves three centers +0.084169wu above floor in rejected strict candidate; same-XY true-radius support center with actual coupled geometry is locally feasible in that candidate only. Current v396 still uses nominal sole geometry; cherry-picking the strict radius fix would mix support conventions. Full receding-horizon real whole-foot contact/replanning across turns/reverse/attack/damage and actual legal movement remains open. No v397 production patch; preserve archived exact proof.

## Canonical runtime/build boundaries

`tools/README.md` remains canonical for build commands:

- `npm ci && npm run build` packages actual assets, main, runtime and pinned Worker into offline `release/stoneheart.html`; `npm run build:formlab` is the explicit variant.
- `npm run build:browser` uses the pinned official GameKit browser builder/loader and verified manifests, staging under fresh `release/`; `src/browser-entry.js` loads verified runtime/Worker/assets and starts the game.
- The verified local release source includes the original project assets, index template and lock and passed the official browser-stage build. Source-only cloud tests are separate; actual new native play and published browser availability still require confirmation.
- `src/runtime.js` owns 20TPS fixed scheduler, ordered tick input, authoritative Valley and frame/event publication. `src/world.js` plus recursive simulation imports own game state. `src/frame.js` publishes authority; frame-read/layout, presentation, render and main consume it and never grant new physical authority. GameKit transport/scheduler/interpolation are pinned shared infrastructure, not alternate gameplay rules. `npm run audit:simulation` checks recursive static closure from world/frame/tick-input, rejects dynamic/external/escaping/presentation imports; verified pinned vendor is an explicit boundary. `npm run verify:vendor` verifies actual local pins, not an instruction to update them.
- QA diagnostics are opt-in runtime observations, not release gameplay inputs. Historical native QA scripts and old offline builders are provenance only; original exact files remain untouched. Offline `tools/bake-terrain.mjs` now uses normal ESM authored geometry bundled through esbuild, separate from runtime asset consumption; asset authoring scripts require appropriate local dependencies and are not default build. No string-injected painter in current source.
- Source lint and portable checks, true local canonical build, native input/render/capture and performance trials are separate gates. No G4, universal 20TPS/60FPS, or all-device claim from controlled source verification.
