jest.mock("../../../models/Company", () => ({
  find: jest.fn(),
  findById: jest.fn(),
  countDocuments: jest.fn(),
  create: jest.fn(),
  deleteOne: jest.fn(),
}));

jest.mock("../../../models/CompanyMember", () => ({
  find: jest.fn(),
  create: jest.fn(),
}));

jest.mock("../../../models/User", () => ({
  find: jest.fn(),
  findById: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock("../../../services/companyService", () => ({
  getUniqueCompanySlug: jest.fn(),
}));

jest.mock("../../../services/securityService", () => ({
  recordSecurityEvent: jest.fn().mockResolvedValue(true),
  recordAuditLog: jest.fn().mockResolvedValue(true),
}));

jest.mock("../../../utils/getClientIp", () => jest.fn(() => "127.0.0.1"));

const Company = require("../../../models/Company");
const User = require("../../../models/User");

const {
  listCompanies,
  getCompanyDetails,
  createCompany,
  updateCompanyStatus,
  searchUsers,
} = require("../../../controllers/adminCompanyController");

const createResponse = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe("adminCompanyController", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("listCompanies", () => {
    it("should return paginated companies and metrics", async () => {
      const companies = [{ name: "Test Company", status: "active" }];

      const query = {
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(companies),
      };

      Company.find.mockReturnValue(query);
      Company.countDocuments.mockResolvedValue(1);

      const req = { query: {} };
      const res = createResponse();

      await listCompanies(req, res);

      expect(Company.find).toHaveBeenCalledWith({ deletedAt: null });
      expect(query.skip).toHaveBeenCalledWith(0);
      expect(query.limit).toHaveBeenCalledWith(10);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: companies,
          pagination: expect.objectContaining({
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1,
          }),
          metrics: {
            total: 1,
            active: 1,
            suspended: 1,
          },
        })
      );
    });

    it("should apply status and search filters", async () => {
      const query = {
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue([]),
      };

      Company.find.mockReturnValue(query);
      Company.countDocuments.mockResolvedValue(0);

      const req = {
        query: {
          page: "2",
          limit: "5",
          status: "active",
          search: "Example",
        },
      };

      const res = createResponse();

      await listCompanies(req, res);

      const filter = Company.find.mock.calls[0][0];

      expect(filter.status).toBe("active");
      expect(filter.$or).toBeDefined();
      expect(query.skip).toHaveBeenCalledWith(5);
      expect(query.limit).toHaveBeenCalledWith(5);
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe("getCompanyDetails", () => {
    it("should reject an invalid company ID", async () => {
      const req = { params: { companyId: "invalid-id" } };
      const res = createResponse();

      await getCompanyDetails(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Invalid company ID",
        })
      );

      expect(Company.findById).not.toHaveBeenCalled();
    });
  });

  describe("createCompany", () => {
    it("should reject a request without a company name", async () => {
      const req = {
        body: { ownerUserId: "507f1f77bcf86cd799439011" },
        user: { _id: "507f1f77bcf86cd799439012" },
      };

      const res = createResponse();

      await createCompany(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Company name is required",
        })
      );

      expect(Company.create).not.toHaveBeenCalled();
    });

    it("should reject an invalid authenticated admin ID", async () => {
      const req = {
        body: {
          name: "Example Company",
          ownerUserId: "not-a-valid-id",
        },
        user: { _id: "not-a-valid-id" },
      };

      const res = createResponse();

      await createCompany(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Authenticated administrator is required",
        })
      );

      expect(User.findById).not.toHaveBeenCalled();
    });
  });

  describe("updateCompanyStatus", () => {
    it("should reject an invalid status", async () => {
      const req = {
        params: { companyId: "507f1f77bcf86cd799439011" },
        body: { status: "inactive" },
      };

      const res = createResponse();

      await updateCompanyStatus(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Status must be either active or suspended",
        })
      );

      expect(Company.findById).not.toHaveBeenCalled();
    });
  });

  describe("searchUsers", () => {
    it("should return users without exposing password fields", async () => {
      const users = [
        {
          _id: "507f1f77bcf86cd799439011",
          name: "Test User",
          email: "test@example.com",
          role: "user",
        },
      ];

      const query = {
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(users),
      };

      User.find.mockReturnValue(query);
      User.countDocuments.mockResolvedValue(1);

      const req = { query: { search: "Test" } };
      const res = createResponse();

      await searchUsers(req, res);

      expect(User.find).toHaveBeenCalledWith(
        expect.objectContaining({
          role: "user",
          $or: expect.any(Array),
        })
      );

      expect(query.select).toHaveBeenCalledWith("name email role");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: users,
          pagination: expect.objectContaining({
            page: 1,
            limit: 10,
            total: 1,
          }),
        })
      );
    });
  });
});
