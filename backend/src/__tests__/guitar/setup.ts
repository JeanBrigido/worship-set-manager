// No database: Prisma is mocked in each test.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-for-testing-only-32';
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
process.env.NODE_ENV = 'test';
