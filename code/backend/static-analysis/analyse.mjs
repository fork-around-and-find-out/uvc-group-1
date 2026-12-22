// Static code analysis of one backend service.
//
//   node analyse.mjs <service>             e.g. node analyse.mjs printz-service
//
// Reports for the service's src/ folder:
// - size: files and lines of code
// - cyclomatic complexity of every function (ESLint "complexity" rule): average, maximum and the most complex ones
// - code smells (SonarJS rules), per rule
// - test coverage, read from <service>/coverage/coverage-summary.json when the tests ran with coverage first
//
// Writes the report as Markdown to stdout (and to $GITHUB_STEP_SUMMARY in GitHub Actions) and as JSON to
// reports/<service>.json. Exits with 1 when the quality gate fails (see GATE).
import { ESLint } from 'eslint';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Quality gate: the pipeline fails when one of these is crossed
const GATE = {
  maxFunctionComplexity: 20, // no function may be more complex than this
};
// Functions above this complexity are listed as hard to test (the usual limit, also used by SonarQube)
const COMPLEX_FUNCTION = 10;

const here = path.dirname(fileURLToPath(import.meta.url));
const service = process.argv[2];
if (!service) {
  console.error('Usage: node analyse.mjs <service>');
  process.exit(2);
}
const serviceDir = path.resolve(here, '..', service);
const srcDir = path.join(serviceDir, 'src');
if (!fs.existsSync(srcDir)) {
  console.error(`No src/ folder in ${serviceDir}`);
  process.exit(2);
}

// ---- Run ESLint with the analysis rules ----
// ESLint only lints files below its cwd, so it runs from code/backend/
const eslint = new ESLint({ cwd: path.dirname(serviceDir), overrideConfigFile: path.join(here, 'eslint.config.js') });
const results = await eslint.lintFiles([`${service}/src/**/*.ts`]);

let lines = 0;
const functions = [];
const smells = {};
for (const result of results) {
  const file = path.relative(serviceDir, result.filePath).replaceAll('\\', '/');
  const source = result.source ?? fs.readFileSync(result.filePath, 'utf8');
  lines += source.split('\n').filter((l) => l.trim() && !/^\s*(\/\/|\/\*|\*)/.test(l)).length;
  for (const m of result.messages) {
    if (m.ruleId === 'complexity') {
      const match = /^(.*) has a complexity of (\d+)/.exec(m.message);
      if (match) functions.push({ name: match[1], complexity: Number(match[2]), file, line: m.line });
    } else if (m.ruleId) {
      const rule = m.ruleId.replace('sonarjs/', '');
      smells[rule] ??= [];
      smells[rule].push({ file, line: m.line, message: m.message });
    } else if (m.fatal) {
      console.error(`${file}:${m.line} ${m.message}`);
    }
  }
}

const complexities = functions.map((f) => f.complexity);
const total = complexities.reduce((a, b) => a + b, 0);
const metrics = {
  service,
  files: results.length,
  linesOfCode: lines,
  functions: functions.length,
  complexity: {
    total,
    average: functions.length ? Number((total / functions.length).toFixed(2)) : 0,
    max: functions.length ? Math.max(...complexities) : 0,
    over10: functions.filter((f) => f.complexity > COMPLEX_FUNCTION).length,
  },
  codeSmells: Object.values(smells).reduce((a, list) => a + list.length, 0),
  smellsPerRule: Object.fromEntries(Object.entries(smells).map(([rule, list]) => [rule, list.length])),
  coverage: readCoverage(),
};

// ---- Coverage from the tests (written by `c8 --reporter=json-summary`) ----
function readCoverage() {
  const file = path.join(serviceDir, 'coverage', 'coverage-summary.json');
  if (!fs.existsSync(file)) return null;
  const totals = JSON.parse(fs.readFileSync(file, 'utf8')).total;
  return {
    lines: totals.lines.pct,
    statements: totals.statements.pct,
    functions: totals.functions.pct,
    branches: totals.branches.pct,
  };
}

// ---- Quality gate ----
const failures = [];
if (metrics.complexity.max > GATE.maxFunctionComplexity) {
  const worst = functions.filter((f) => f.complexity > GATE.maxFunctionComplexity);
  failures.push(
    `${worst.length} function(s) have a cyclomatic complexity above ${GATE.maxFunctionComplexity}: ` +
      worst.map((f) => `${f.name} (${f.complexity}, ${f.file}:${f.line})`).join(', '),
  );
}

// ---- Report ----
const pct = (v) => (v === null || v === undefined || Number.isNaN(v) ? 'n/a' : `${v}%`);
const md = [];
md.push(`### Static code analysis ${service}`, '');
md.push('| Metric | Value |', '|---|---|');
md.push(`| Files | ${metrics.files} |`);
md.push(`| Lines of code | ${metrics.linesOfCode} |`);
md.push(`| Functions | ${metrics.functions} |`);
md.push(`| Cyclomatic complexity (average per function) | ${metrics.complexity.average} |`);
md.push(`| Cyclomatic complexity (highest) | ${metrics.complexity.max} |`);
md.push(`| Functions with complexity above ${COMPLEX_FUNCTION} | ${metrics.complexity.over10} |`);
md.push(`| Code smells | ${metrics.codeSmells} |`);
md.push(
  `| Test coverage (lines / branches / functions) | ${
    metrics.coverage
      ? `${pct(metrics.coverage.lines)} / ${pct(metrics.coverage.branches)} / ${pct(metrics.coverage.functions)}`
      : 'no tests'
  } |`,
);
md.push(`| Quality gate | ${failures.length ? '❌ failed' : '✅ passed'} |`, '');

const top = [...functions].sort((a, b) => b.complexity - a.complexity).slice(0, 5);
if (top.length) {
  md.push('<details><summary>Most complex functions</summary>', '');
  md.push('| Function | Complexity | Where |', '|---|---|---|');
  for (const f of top) md.push(`| ${f.name} | ${f.complexity} | ${f.file}:${f.line} |`);
  md.push('', '</details>', '');
}
if (metrics.codeSmells) {
  md.push('<details><summary>Code smells per rule</summary>', '');
  md.push('| Rule | Count | First one |', '|---|---|---|');
  for (const [rule, list] of Object.entries(smells).sort((a, b) => b[1].length - a[1].length)) {
    md.push(`| [${rule}](https://sonarsource.github.io/rspec/#/rspec/?query=${rule}) | ${list.length} | ${list[0].file}:${list[0].line} |`);
  }
  md.push('', '</details>', '');
}
for (const f of failures) md.push(`> **Quality gate:** ${f}`, '');

const report = md.join('\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
fs.mkdirSync(path.join(here, 'reports'), { recursive: true });
fs.writeFileSync(path.join(here, 'reports', `${service}.json`), `${JSON.stringify(metrics, null, 2)}\n`);

for (const f of failures) console.log(`::error title=Quality gate ${service}::${f}`);
process.exit(failures.length ? 1 : 0);
