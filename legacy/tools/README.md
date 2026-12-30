# Local build and authoring contracts

Canonical local build: npm ci followed by npm run build (offline single HTML, release/stoneheart.html). npm run build:browser uses the pinned common GameKit browser builder and loader for local HTTP. npm run build:formlab is the explicit variant of the same standalone builder. No implicit cloud service, external module filename or sibling QA checkout is needed.

Verification: npm run verify:vendor, npm run audit:simulation, npm test. npm run lint -- <changed-file> and npm run lint:all provide the common lint gate. Current failures remain visible. Historical exact-version tests are available separately and may require their pinned historical QA source/evidence.

Optional offline authoring (not release/runtime dependencies): bake-terrain.mjs uses Playwright and optional local Chromium. Install/use an authorized local Playwright installation or supply PLAYWRIGHT_MODULE (absolute local module or module specifier); CHROMIUM optionally selects the executable. Original authored asset tools grade-environment.py and compress-terrain.py require their local imaging libraries. These scripts mutate actual authored assets and are not part of normal packaging.

Obsolete duplicate gallery/reef/integrated standalone builder sources are preserved byte-for-byte in docs/historical/tools. They are not current entry points; one has an old sibling checkout dependency. Use the current canonical builder for all supported modes. Generated build output, profile/capture logs, QA workspaces and dependencies stay outside release source.

The offline terrain painter now imports its authored trail coordinates from `src/route-site.js` as a normal ESM module. The bake tool bundles it via the same local esbuild IIFE path as the quarry/mine material painters; ordinary release rendering still uses the existing baked assets. Historical `tests/v243-mine-background.mjs` and `tests/qa-bg-layers.mjs` intentionally retain their original string-injection harnesses for pinned historical checkouts, not the current ESM source. The current mine aperture contract imports the real module directly.
