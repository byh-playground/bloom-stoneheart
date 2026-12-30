import JS from '@eslint/js';
import GLOBALS from 'globals';
import GAMEKIT_CONFIG from './tools/vendor/gamekit/lint-rules.js';

const SOURCE = [
    'src/**/*.{js,mjs}',
    'tools/**/*.{js,mjs}',
    'tests/current/**/*.{js,mjs}',
    '*.config.js',
    '*.config.mjs',
];
export default [
    {
        ignores: [
            '**/node_modules/**',
            'release/**',
            'src/gamekit/**',
            'tools/vendor/**',
            'tests/v*.mjs',
            'tests/qa-*.mjs',
            '**/*.generated.*',
            'assets/**',
        ],
    },
    { files: ['index.html'], plugins: { gamekit: GAMEKIT_CONFIG }, processor: 'gamekit/inline-scripts' },
    {
        files: [...SOURCE, 'index.html/*.js'],
        languageOptions: { ecmaVersion: 'latest' },
        rules: {
            ...JS.configs.recommended.rules,
            'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
        },
    },
    {
        files: ['src/**/*.{js,mjs}', 'index.html/*.js'],
        languageOptions: { globals: { ...GLOBALS.browser, ...GLOBALS.worker } },
    },
    {
        files: ['tools/**/*.{js,mjs}', 'tests/current/**/*.{js,mjs}', '*.config.js', '*.config.mjs'],
        languageOptions: { globals: GLOBALS.node },
    },
];
