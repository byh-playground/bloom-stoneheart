import js from '@eslint/js';
import globals from 'globals';
export default [
    { ignores: ['legacy/**', 'dist/**', 'release/**', 'vendor/**'] },
    js.configs.recommended,
    { files: ['*.js', '*.mjs'], languageOptions: { globals: globals.node } },
    { files: ['src/**/*.js'], languageOptions: { globals: globals.browser } },
    { files: ['src/client.js'], languageOptions: { globals: { WORKER_SOURCE: 'readonly' } } },
    { files: ['src/worker.js'], languageOptions: { globals: { ...globals.worker, onmessage: 'writable' } } },
];
