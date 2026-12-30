# Exact solid ordinal broadphase (0.237.4)

## Contract

Before: every uncached articulated sphere-surface query scans all active solid snapshots, then the exact XY/Z/cylinder geometry. After: the opt-in native synchronous solver owns one immutable by-value solid snapshot and a typed CSR cell index. The index can reject only impossible XY bounds; it returns unique original ascending solid ordinals, then the unchanged XY/Z/cylinder predicates and exact surface map order. No changed radii, contact skin, candidate order, capsule path, thresholds, ownership, movement, simulation contract or GameKit version.

The 128 wu cell index uses an outward floating-point guard. Out-of-domain/oversized input falls back to the complete original scan. Non-native callbacks retain the original path. Dynamic vein/barrier changes are reflected in the next environment; no index is retained across environments/ticks by the game. The class owns index lanes and scratch, and private static helpers contain pure grid arithmetic.

## Exact correctness

- Actual saved sustained receipt route through tick 1160: 58/58 native witnesses, 375 recorded player states, 24 original inputs; full source A/B 1161 frames including initial, 118,107,844 packed bytes, 51,978,240 typed lane cells (raw bytes), 13,932 actor/rig records, 715,034 cold rock rows, all veins/barriers and 746 ordered events bit/record exact; final player n60.
- Original ordered sphere result maps exactly preserved for 1,062,834 real uncached queries; current tests cover randomized/edge/negative coordinates, actual dry/wet/fault/slab geometry, duplicate ordering, immutable next-environment changes, custom callback fallback.
- Current preview 128/130; the only two explicitly nonblocking failures remain actual floor penetration and planned versus true support geometry. Original historical tests and their hashes remain unchanged.
- Contact and new index strict lint clean. Legacy gallery articulation diagnostics are the same 17 exact rule/location/messages as the immutable base; the narrow reviewed preview receipt binds the exact base/source pair. Strict changed and full lint still report these violations. The older absorption receipt verifies its immutable merged historical source, and its old-base live verifier still rejects changed bytes.

## Measured cost and scope

Source diagnostic on the saved real gameplay route (cloud Node, not device FPS): 72,119,044 original solid visits to 793,773 unique index candidates. Alternating paired original loop 1,982.87 ms versus indexed selection + same actual cylinder 439.33 ms + complete added eligibility/freeze/typed build 729.26 ms = 1,168.60 ms, isolated ~41.1% reduction (~0.70 ms/tick). The actual 11,091 transient indices cumulatively allocated 33,306,268 B of retained lane arrays (not simultaneous). The largest one index was 3,260 B; maximum actual one tick allocation 126,048 B across 39 indexes. WeakRef checks after forced GC/task yields showed zero live at 10/11 checkpoints, 2 (5,144 B) at one. These are source diagnostics, not device GC timing.

One paired personal GTX1660Ti native Chrome no-capture exact recorded route, same real input, Worker Transferable, both errors0, visible, 58/58 witnesses, 24 controls, 92 ordered recorded player events, final n60. The measurement used the identical index algorithm immediately before moving its pure helper functions into private static class scope; the final source is independently exact on the same inputs. External sampled CPU 1.9–7.7% both; GPU usage ranges broadly similar.

| 967 live ticks (194–1160) |  Before |   Index |
| ------------------------- | ------: | ------: |
| Worker sim mean ms        |   24.49 |   23.29 |
| P95 ms                    |    36.6 |    33.3 |
| P99 ms                    |    42.1 |    40.2 |
| >33 ms                    |      87 |      52 |
| >50 ms                    |       3 |       3 |
| Max ms                    |    55.9 |    64.7 |
| Sustained TPS             | 20.0012 | 20.0001 |
| Render callback FPS       |  59.644 |  59.706 |
| Display gaps >33ms        |       6 |       4 |
| Display max ms            |   124.9 |   125.0 |
| Backlog frames            |       0 |       0 |

Dense tick window 660–690 mean 39.90→36.65 ms, >33 count30→19, but max55.7→64.7 ms and TPS20.007→19.572. Late 1088–1098 mean34.54→30.71 ms, max55.9→47.2 and >50 1→0. This is a verified typical budget improvement on one route, not a claim that every frame/tick meets 60FPS/20TPS, that all tails improve, or that mobile/other workloads are solved. No change to simulation rate or physical geometry.
