const {
  hasCompanyPermission,
  requireCompanyPermission,
} = require('../../../middleware/requireCompanyPermission');

const SOCIAL_PERMISSIONS = [
  'social_accounts.view',
  'social_accounts.connect',
  'social_accounts.manage',
  'social_accounts.disconnect',
];

const membership = (overrides = {}) => ({
  role: 'member',
  status: 'active',
  permissionPreset: 'default',
  permissionGrants: [],
  permissionDenials: [],
  ...overrides,
});

describe('hasCompanyPermission', () => {
  test('owner receives every social account permission even with denials', () => {
    const owner = membership({
      role: 'owner',
      permissionDenials: SOCIAL_PERMISSIONS,
    });

    SOCIAL_PERMISSIONS.forEach((permission) => {
      expect(hasCompanyPermission(owner, permission)).toBe(true);
    });
  });

  test('admin receives every social account permission', () => {
    const admin = membership({ role: 'admin', permissionPreset: 'default' });

    SOCIAL_PERMISSIONS.forEach((permission) => {
      expect(hasCompanyPermission(admin, permission)).toBe(true);
    });
  });

  test('admin social account permissions ignore explicit denials', () => {
    const admin = membership({
      role: 'admin',
      permissionDenials: SOCIAL_PERMISSIONS,
    });

    SOCIAL_PERMISSIONS.forEach((permission) => {
      expect(hasCompanyPermission(admin, permission)).toBe(true);
    });
  });

  test('admin denials still apply to non-social permissions', () => {
    const admin = membership({
      role: 'admin',
      permissionDenials: ['posts.publish'],
    });

    expect(hasCompanyPermission(admin, 'posts.publish')).toBe(false);
    expect(hasCompanyPermission(admin, 'posts.approve')).toBe(true);
  });

  test('suspended admin is denied even protected social permissions', () => {
    const admin = membership({
      role: 'admin',
      status: 'suspended',
      permissionDenials: SOCIAL_PERMISSIONS,
    });

    SOCIAL_PERMISSIONS.forEach((permission) => {
      expect(hasCompanyPermission(admin, permission)).toBe(false);
    });
  });

  test('member default preset can view but not connect, manage or disconnect', () => {
    const member = membership();

    expect(hasCompanyPermission(member, 'social_accounts.view')).toBe(true);
    expect(hasCompanyPermission(member, 'social_accounts.connect')).toBe(false);
    expect(hasCompanyPermission(member, 'social_accounts.manage')).toBe(false);
    expect(hasCompanyPermission(member, 'social_accounts.disconnect')).toBe(false);
  });

  test('member grants allow connect and disconnect', () => {
    const member = membership({
      permissionGrants: [
        'social_accounts.connect',
        'social_accounts.disconnect',
      ],
    });

    expect(hasCompanyPermission(member, 'social_accounts.connect')).toBe(true);
    expect(hasCompanyPermission(member, 'social_accounts.disconnect')).toBe(true);
    expect(hasCompanyPermission(member, 'social_accounts.manage')).toBe(false);
  });

  test('member denial overrides preset and grant', () => {
    const member = membership({
      permissionGrants: ['social_accounts.connect'],
      permissionDenials: [
        'social_accounts.view',
        'social_accounts.connect',
      ],
    });

    expect(hasCompanyPermission(member, 'social_accounts.view')).toBe(false);
    expect(hasCompanyPermission(member, 'social_accounts.connect')).toBe(false);
  });

  test('publisher preset can view social accounts but not manage them', () => {
    const publisher = membership({ permissionPreset: 'publisher' });

    expect(hasCompanyPermission(publisher, 'social_accounts.view')).toBe(true);
    expect(hasCompanyPermission(publisher, 'social_accounts.manage')).toBe(false);
  });

  test('rejects missing membership and unknown permissions', () => {
    expect(hasCompanyPermission(null, 'social_accounts.view')).toBe(false);
    expect(hasCompanyPermission(membership(), 'not.a.permission')).toBe(false);
    expect(hasCompanyPermission(membership({ role: 'admin' }), '')).toBe(false);
  });
});

describe('requireCompanyPermission middleware', () => {
  const run = (req) => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();
    requireCompanyPermission('social_accounts.manage')(req, res, next);
    return { res, next };
  };

  test('returns 403 with insufficient permissions when denied', () => {
    const { res, next } = run({
      companyMembership: membership(),
    });

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: 'Insufficient company permissions',
        requiredPermission: 'social_accounts.manage',
      })
    );
  });

  test('calls next for an admin even when denied for that permission', () => {
    const { res, next } = run({
      companyMembership: membership({
        role: 'admin',
        permissionDenials: ['social_accounts.manage'],
      }),
    });

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });
});
