import github from 'eslint-plugin-github'

const configs = github.getFlatConfigs()

export default [
  {ignores: ['dist/**']},
  configs.browser,
  configs.recommended,
  ...configs.typescript.map(config => ({...config, files: config.files || ['**/*.ts']})),
  {
    files: ['**/*.js', '**/*.ts'],
    rules: {'import/no-unresolved': 'off'},
  },
  {
    files: ['**/*.ts'],
    rules: {'@typescript-eslint/no-unused-vars': ['error', {caughtErrors: 'none'}]},
  },
  {
    files: ['**/*.js'],
    languageOptions: {ecmaVersion: 2017},
  },
  {
    files: ['eslint.config.js'],
    languageOptions: {ecmaVersion: 2022},
  },
  {
    files: ['test/test.js'],
    languageOptions: {globals: {describe: 'readonly', it: 'readonly', beforeEach: 'readonly', afterEach: 'readonly'}},
    linterOptions: {reportUnusedDisableDirectives: 'off'},
    rules: {
      'import/extensions': 'off',
      'github/no-inner-html': 'off',
      'github/unescaped-html-literal': 'off',
      'eslint-comments/no-use': 'off',
      camelcase: 'off',
    },
  },
]
