// The service is ESM, so Jest runs with --experimental-vm-modules (see the "test" script)
export default {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  // Every test file empties and fills the same test database, so they run one after the other
  maxWorkers: 1,
  // Creates a fresh test database once, before any test file runs
  globalSetup: '<rootDir>/tests/globalSetup.ts',
  // Points the service at the test database and fake service URLs before it is imported
  setupFiles: ['<rootDir>/tests/setupEnv.ts'],
  // Source imports end in .js (NodeNext); map them back to the .ts files
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: true, tsconfig: 'tsconfig.test.json' }],
  },
};
