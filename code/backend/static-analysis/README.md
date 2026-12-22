# Static code analysis

Measures the code quality of every backend service. It runs in GitHub Actions on every push and pull request (`.github/workflows/static-code-analysis.yml`) and reports per service:

- **Size:** files, lines of code and functions in `src/`
- **Cyclomatic complexity:** the average and highest per function, and the functions above 10
- **Code smells:** the rules of [eslint-plugin-sonarjs](https://github.com/SonarSource/SonarJS), the analyser behind SonarQube
- **Test coverage:** the share of `src/` the service's tests run, measured with [c8](https://github.com/bcoe/c8)

The **quality gate** fails the job when a function has a cyclomatic complexity above 20 (`GATE` in `analyse.mjs`).

How it works and why we chose it is on the wiki page "Static code analysis".

## Run it locally

```bash
cd code/backend/static-analysis
npm install

# Optional: measure coverage first (from the service's folder, after its own npm install)
cd ../printz-service
../static-analysis/node_modules/.bin/c8 --all --src src --include 'src/**/*.ts' --exclude 'src/generated/**' --reporter=json-summary --reporter=text-summary npm test

# Analyse the service
cd ../static-analysis
node analyse.mjs printz-service
```

The report is printed as Markdown and saved as JSON in `reports/<service>.json`.
