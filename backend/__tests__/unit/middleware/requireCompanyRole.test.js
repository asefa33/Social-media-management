const requireCompanyRole = require('../../../middleware/requireCompanyRole');
const { recordSecurityEvent } = require('../../../services/securityService');

jest.mock('../../../services/securityService', () => ({
  recordSecurityEvent: jest.fn(),
}));

describe('requireCompanyRole', () => {
  let req, res, next;

  beforeEach(() => {
    req = {
      user: { _id: 'user123' },
      company: { _id: 'company123' },
      companyMembership: { role: 'member' },
      params: { companyId: 'company123' },
      headers: {},
      method: 'GET',
      baseUrl: '/api/companies',
      path: '/company123',
      ip: '127.0.0.1',
    };

    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    next = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should call next if user has an allowed role', () => {
    const middleware = requireCompanyRole(['owner', 'admin', 'member']);

    middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
    expect(recordSecurityEvent).not.toHaveBeenCalled();
  });

  it('should allow owner role', () => {
    req.companyMembership.role = 'owner';

    requireCompanyRole(['owner', 'admin'])(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should allow admin role', () => {
    req.companyMembership.role = 'admin';

    requireCompanyRole(['owner', 'admin'])(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should return 403 if user role is not allowed', () => {
    requireCompanyRole(['owner', 'admin'])(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Insufficient company permissions',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 403 if company membership is missing', () => {
    req.companyMembership = undefined;

    requireCompanyRole(['owner', 'admin'])(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('should accept a single role as a string', () => {
    req.companyMembership.role = 'owner';

    requireCompanyRole('owner')(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should deny access when allowed roles array is empty', () => {
    requireCompanyRole([])(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('should record a security event when access is denied', () => {
    requireCompanyRole(['owner'])(req, res, next);

    expect(recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'authz.forbidden',
        severity: 'medium',
        outcome: 'denied',
        actorUserId: 'user123',
        companyId: 'company123',
      })
    );
  });
});
