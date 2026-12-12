const { sanitizeMetadata, hashEmail, hashIp } = require('../../../services/securityService');

describe('securityService', () => {
  describe('sanitizeMetadata', () => {
    it('should return empty object for non-object input', () => {
      expect(sanitizeMetadata(null)).toEqual({});
      expect(sanitizeMetadata('string')).toEqual({});
      expect(sanitizeMetadata(123)).toEqual({});
      expect(sanitizeMetadata([])).toEqual({});
    });

    it('should filter out non-whitelisted keys', () => {
      const input = {
        reason: 'test',
        notAllowed: 'value',
        anotherBad: 'key',
      };
      const result = sanitizeMetadata(input);
      expect(result).toEqual({ reason: 'test' });
    });

    it('should truncate long strings', () => {
      const longString = 'a'.repeat(300);
      const input = { reason: longString };
      const result = sanitizeMetadata(input);
      expect(result.reason.length).toBeLessThanOrEqual(200);
    });

    it('should preserve valid data types', () => {
      const input = {
        reason: 'test reason',
        statusCode: 404,
        count: 5,
      };
      const result = sanitizeMetadata(input);
      expect(result).toEqual({
        reason: 'test reason',
        statusCode: 404,
        count: 5,
      });
    });

    it('should limit total metadata size', () => {
      const input = {};
      // Add many keys to exceed limit
      for (let i = 0; i < 100; i++) {
        input[`key${i}`] = 'a'.repeat(50);
      }
      const result = sanitizeMetadata(input);
      const serialized = JSON.stringify(result);
      expect(serialized.length).toBeLessThanOrEqual(2000);
    });
  });

  describe('hashEmail', () => {
    it('should return empty string for empty input', () => {
      expect(hashEmail('')).toBe('');
      expect(hashEmail(null)).toBe('');
      expect(hashEmail(undefined)).toBe('');
    });

    it('should normalize email to lowercase before hashing', () => {
      const hash1 = hashEmail('Test@Example.com');
      const hash2 = hashEmail('test@example.com');
      expect(hash1).toBe(hash2);
      expect(hash1.length).toBeGreaterThan(0);
    });

    it('should produce consistent hashes', () => {
      const email = 'user@example.com';
      const hash1 = hashEmail(email);
      const hash2 = hashEmail(email);
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different emails', () => {
      const hash1 = hashEmail('user1@example.com');
      const hash2 = hashEmail('user2@example.com');
      expect(hash1).not.toBe(hash2);
    });
  });

  describe('hashIp', () => {
    it('should return empty string for empty input', () => {
      expect(hashIp('')).toBe('');
      expect(hashIp(null)).toBe('');
    });

    it('should hash IP addresses', () => {
      const hash = hashIp('192.168.1.1');
      expect(hash.length).toBeGreaterThan(0);
      expect(typeof hash).toBe('string');
    });

    it('should produce consistent hashes', () => {
      const ip = '192.168.1.1';
      const hash1 = hashIp(ip);
      const hash2 = hashIp(ip);
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different IPs', () => {
      const hash1 = hashIp('192.168.1.1');
      const hash2 = hashIp('192.168.1.2');
      expect(hash1).not.toBe(hash2);
    });
  });
});
