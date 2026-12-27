# Actor face readout — v0.237.2

The frame previously scanned each actor's owned stones twice to select the head-surface and canonical sculpted face, even when the actor draw path never asked for them. `ActorFaceReadout` owns a frame-local lazy lookup. Existing queued draw callbacks request the same original selection functions; no cross-frame cache, new culling, geometry change, or simulation change.

- Actual recorded P route: 18/18 packed/body checkpoints, 161 player rows and seven commands. 216 samples from the recorded authority/camera path, 429 queued actor draws and 64,336 ordered draw commands matched exactly. Owned-row visits 150,534 → 6,790.
- Sustained recorded route: 58/58 packed checkpoints and 24 commands, 258 samples using controlled interpolation/camera; 1,125 queued actor draws and 324,640 ordered draw commands matched. Owned-row visits 218,262 → 54,976.
- Alternating isolated Node source experiment (21 passes), median per-sample pass means 0.169 → 0.034 ms and 0.265 → 0.121 ms. These are not individual native render-frame or GPU measurements.
- Personal PC mobile viewport actual title/control replay, 390×844: 18/18 packed/body checkpoints, 7/7 command receipts, 178/178 ordered events, final 20 owned stones, zero errors. Original camera-timed photographs checked in the n6/n15 states; no missing face or owned silhouette observed. 407 versus 409 original capture frames is not an FPS benchmark.

The preview gate passes 122/124 current tests, with only the same two known physical floor/support failures. No historical test is altered; strict full remains red. No claim that general lag, 60 FPS, or G4 is resolved.
