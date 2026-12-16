// Rules for the static code analysis (not for `npm run lint`).
// Every finding is a warning: the analysis reports metrics and code smells, the quality gate in analyse.mjs decides
// what fails the pipeline. The services keep their own eslint.config.js for the lint step.
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';

// The rules the SonarJS "recommended" set switches on, as warnings
const sonarRules = Object.fromEntries(
  Object.entries(sonarjs.configs.recommended.rules)
    .filter(([, level]) => (Array.isArray(level) ? level[0] : level) !== 'off')
    .map(([rule]) => [rule, 'warn']),
);
// TypeScript already reports unknown names, and this rule does not know Node's globals
sonarRules['sonarjs/no-reference-error'] = 'off';

export default [
  { ignores: ['**/dist/**', '**/node_modules/**', '**/generated/**'] },
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser, sourceType: 'module' },
    plugins: { sonarjs },
    rules: {
      ...sonarRules,
      // Cyclomatic complexity of every function: with a maximum of 0 ESLint reports each function with its number,
      // which analyse.mjs collects. It is not counted as a code smell.
      complexity: ['warn', { max: 0 }],
    },
  },
];
