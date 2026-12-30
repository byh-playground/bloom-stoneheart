import { bloomLint } from './tools/vendor/bloom-lint/preset.mjs';

import { simulationModuleClosure } from './tools/simulation-module-closure.mjs';

// Every reachable authority module is included; runtime clock and presentation
// adapters are outside this graph, pinned GameKit is verified separately.
const SIMULATION = simulationModuleClosure();
export default [
    { ignores: ['release/**', 'src/gamekit/**', 'tools/vendor/**', 'node_modules/**'] },
    ...bloomLint({
        files: ['src/**/*.js'],
        browser: [
            'src/main.js',
            'src/browser-entry.js',
            'src/render.js',
            'src/render/**/*.js',
            'src/stone-input.js',
            'src/stone-presentation.js',
        ],
        simulation: SIMULATION,
    }),
];
