const jwt = require('jsonwebtoken');
const generateToken = require('../../../utils/generateToken');

describe('generateToken', () => {
  it('should generate a valid JWT token', () => {
    const user = { _id: 'user123', role: 'user' };
    const token = generateToken(user);

    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(0);
  });

  it('should encode user ID and role in token', () => {
    const user = { _id: 'user123', role: 'admin' };
    const token = generateToken(user);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    expect(decoded.id).toBe('user123');
    expect(decoded.role).toBe('admin');
  });

  it('should set expiration time', () => {
    const user = { _id: 'user123', role: 'user' };
    const token = generateToken(user);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    expect(decoded.exp).toBeDefined();
    expect(decoded.exp).toBeGreaterThan(Date.now() / 1000);
  });

  it('should generate different tokens for different users', () => {
    const token1 = generateToken({ _id: 'user1', role: 'user' });
    const token2 = generateToken({ _id: 'user2', role: 'user' });

    expect(token1).not.toBe(token2);
  });
});
