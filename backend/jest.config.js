/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  // Cobertura de comandos e de ramos, incluindo arquivos que nenhum teste carrega.
  collectCoverageFrom: ['src/**/*.ts'],
  coverageReporters: ['text', 'html', 'lcov'],
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  transform: {
    '^.+\\.ts$': ['@swc/jest', { jsc: { target: 'es2022', parser: { syntax: 'typescript' } }, module: { type: 'commonjs' } }],
  },
};
