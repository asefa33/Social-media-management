jest.mock("../../../models/Company", () => ({
  exists: jest.fn(),
}));

jest.mock("../../../models/CompanyMember", () => ({
  find: jest.fn(),
}));

const CompanyMember = require("../../../models/CompanyMember");
const { getUserCompanyMemberships } = require("../../../services/companyService");

describe("getUserCompanyMemberships", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns only active, non-deleted company memberships", async () => {
    const activeCompany = {
      _id: "507f1f77bcf86cd799439011",
      name: "Active Workspace",
      slug: "active-workspace",
      status: "active",
      deletedAt: null,
    };
    const query = {
      populate: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        { companyId: activeCompany, role: "owner", status: "active" },
        { companyId: null, role: "owner", status: "active" }, // suspended or deleted by populate match
      ]),
    };
    CompanyMember.find.mockReturnValue(query);

    const companies = await getUserCompanyMemberships("507f1f77bcf86cd799439012");

    expect(query.populate).toHaveBeenCalledWith({
      path: "companyId",
      match: { status: "active", deletedAt: null },
      select: "name slug status deletedAt",
    });
    expect(companies).toEqual([
      expect.objectContaining({
        companyId: activeCompany._id,
        name: "Active Workspace",
        companyStatus: "active",
      }),
    ]);
  });

  it("returns an empty list for an invalid user ID", async () => {
    await expect(getUserCompanyMemberships("invalid")).resolves.toEqual([]);
    expect(CompanyMember.find).not.toHaveBeenCalled();
  });
});
