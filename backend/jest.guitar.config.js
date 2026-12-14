// Guitar practice tests. They mock Prisma, so unlike the main suite they need
// no test database: `npm run test:guitar --workspace=backend`.
const { maxWorkers, ...base } = require('./jest.config');

module.exports = {
  ...base,
  roots: ['<rootDir>/src/__tests__/guitar'],
  testMatch: ['**/*.test.ts'],
  collectCoverageFrom: ['src/routes/guitar.ts', 'src/controllers/guitarSongsController.ts', 'src/validation/guitarSchemas.ts'],
  coverageThreshold: {},
  setupFilesAfterEnv: ['<rootDir>/src/__tests__/guitar/setup.ts'],
};
