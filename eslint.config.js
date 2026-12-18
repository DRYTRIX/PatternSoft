import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'src-tauri/target', 'src-tauri/target/**']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // This rule is too strict for common React patterns (data-fetching, derived state, refs/DOM measurement).
      'react-hooks/set-state-in-effect': 'off',
      // This rule is not a good fit for typical app code (and can flag valid memoization).
      'react-hooks/preserve-manual-memoization': 'off',
      // These two (new in eslint-plugin-react-hooks 7.1) keep code safe for the React Compiler, which
      // this app doesn't use. They flag the "latest value" ref pattern (ref.current = value during
      // render, read in event handlers) and keyboard handlers calling functions declared further
      // down, both intended here.
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'off',
      // Context files commonly export hooks alongside Provider components.
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
])
