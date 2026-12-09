import { defineConfig } from 'oxlint';

// Oxlint also respects .gitignore for dependencies and generated files.
export default defineConfig({
  plugins: [
    'eslint',
    'typescript',
    'unicorn',
    'oxc',
    'import',
    'vue',
    'vitest'
  ],
  categories: {
    correctness: 'error'
  },
  env: {
    builtin: true,
    browser: true,
    node: true
  },
  ignorePatterns: ['build/**', '**/*.min.js'],
  rules: {
    'no-array-constructor': 'error',
    'typescript/ban-ts-comment': 'error',
    'typescript/no-empty-object-type': 'error',
    'typescript/no-explicit-any': 'error',
    'typescript/no-namespace': 'error',
    'typescript/no-require-imports': 'error',
    'typescript/no-unnecessary-type-constraint': 'error',
    'typescript/no-unsafe-function-type': 'error',
    'import/no-anonymous-default-export': 'error',
    'no-unused-vars': [
      'error',
      {
        args: 'after-used',
        argsIgnorePattern: '^_',
        ignoreRestSiblings: true,
        caughtErrors: 'none',
        destructuredArrayIgnorePattern: '^_',
        varsIgnorePattern: '^_'
      }
    ],
    'no-unused-expressions': [
      'error',
      {
        allowShortCircuit: true,
        allowTernary: true
      }
    ],
    'no-empty': [
      'error',
      {
        allowEmptyCatch: true
      }
    ],
    'no-var': 'error',
    'prefer-const': 'error',
    'prefer-rest-params': 'error',
    'prefer-spread': 'error',
    'oxc/no-accumulating-spread': 'error'
  },
  overrides: [
    {
      files: ['**/*.{js,mjs,cjs,jsx}'],
      rules: {
        'no-undef': 'error',
        'typescript/no-require-imports': 'off'
      }
    }
  ]
});
