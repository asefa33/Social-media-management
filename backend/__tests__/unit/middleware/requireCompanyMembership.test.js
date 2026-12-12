const mongoose = require('mongoose');
const Company = require('../../../models/Company');
const CompanyMember = require('../../../models/CompanyMember');
const requireCompanyMembership = require('../../../middleware/requireCompanyMembership');
const { recordSecurityEvent } = require('../../../services/securityService');

jest.mock('../../../models/Company');
jest.mock('../../../models/CompanyMember');
jest.mock('../../../services/securityService', () => ({
  recordSecurityEvent: jest.fn(),
}));

describe('requireCompanyMembership', () => {
  let req, res, next;

  const validCompanyId = '507f1f77bcf86cd799439011';

  const mockMembership = {
    companyId: validCompanyId,
    userId: 'user123',
    status: 'active',
    role: 'member',
  };

  const mockCompany = {
    _id: validCompanyId,
    name: 'Test Company',
    status: 'active',
  };

  beforeEach(() => {
    req = {
      user: { _id: 'user123' },
      params: { companyId: validCompanyId },
      headers: {},
      method: 'GET',
      baseUrl: '/api/companies',
      path: `/${validCompanyId}`,
      ip: '127.0.0.1',
    };

    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    next = jest.fn();

    CompanyMember.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(mockMembership),
    });

    Company.findById.mockReturnValue({
      lean: jest.fn().mockResolvedValue(mockCompany),
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should return 401 if user is not authenticated', async () => {
    req.user = null;

    await requireCompanyMembership(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 404 if company ID is missing', async () => {
    req.params = {};

    await requireCompanyMembership(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 404 if company ID is invalid', async () => {
    req.params.companyId = 'invalid-id';

    await requireCompanyMembership(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
    expect(CompanyMember.findOne).not.toHaveBeenCalled();
  });

  it('should return 404 if active membership does not exist', async () => {
    CompanyMember.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });

    await requireCompanyMembership(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'authz.cross_company_attempt',
        outcome: 'denied',
        actorUserId: 'user123',
        companyId: validCompanyId,
      })
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 404 if company does not exist or is inactive', async () => {
    Company.findById.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...mockCompany,
        status: 'inactive',
      }),
    });

    await requireCompanyMembership(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });

  it('should attach company and membership and call next for an active member', async () => {
    await requireCompanyMembership(req, res, next);

    expect(CompanyMember.findOne).toHaveBeenCalledWith({
      companyId: validCompanyId,
      userId: 'user123',
      status: 'active',
    });

    expect(req.company).toEqual(mockCompany);
    expect(req.companyMembership).toEqual(mockMembership);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should return 500 if database verification fails', async () => {
    CompanyMember.findOne.mockReturnValue({
      lean: jest.fn().mockRejectedValue(new Error('Database error')),
    });

    await requireCompanyMembership(req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: 'Could not verify company membership',
      })
    );
    expect(next).not.toHaveBeenCalled();
  });
});
