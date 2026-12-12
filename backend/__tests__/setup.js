/**
 * Test setup file
 * Runs before all tests
 */

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing-only';
process.env.JWT_EXPIRE = '1d';
process.env.SECURITY_HMAC_SECRET = 'test-security-hmac-secret-for-testing';
process.env.DEV_EXPOSE_OTP = 'false';
process.env.TELEGRAM_PUBLISH_SCHEDULER_ENABLED = 'false';
process.env.SECURITY_DETECTION_ENABLED = 'false';

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  log: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  info: jest.fn(),
};
