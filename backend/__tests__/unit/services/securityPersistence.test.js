jest.mock("../../../models/SecurityEvent", () => ({
  create: jest.fn(),
}));

jest.mock("../../../models/AuditLog", () => ({
  create: jest.fn(),
}));

const SecurityEvent = require("../../../models/SecurityEvent");
const AuditLog = require("../../../models/AuditLog");

const {
  recordSecurityEvent,
  recordAuditLog,
} = require("../../../services/securityService");

describe("Security and Audit persistence", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("recordSecurityEvent", () => {
    test("should save a valid security event", async () => {
      SecurityEvent.create.mockResolvedValue({});

      const result = await recordSecurityEvent({
        type: "auth.login",
        severity: "info",
        outcome: "success",
        ip: "192.168.1.10",
        email: "test@example.com",
      });

      expect(result).toEqual({ ok: true });
      expect(SecurityEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "auth.login",
          severity: "info",
          outcome: "success",
          ipHash: expect.any(String),
          emailHash: expect.any(String),
          expiresAt: expect.any(Date),
        })
      );
    });

    test("should reject an event without a type", async () => {
      const result = await recordSecurityEvent({
        severity: "high",
      });

      expect(result).toEqual({ ok: false });
      expect(SecurityEvent.create).not.toHaveBeenCalled();
    });

    test("should handle database errors safely", async () => {
      SecurityEvent.create.mockRejectedValue(
        new Error("Database error")
      );

      const result = await recordSecurityEvent({
        type: "auth.login",
      });

      expect(result).toEqual({ ok: false });
    });
  });

  describe("recordAuditLog", () => {
    test("should save a valid audit log", async () => {
      AuditLog.create.mockResolvedValue({});

      const result = await recordAuditLog({
        action: "post.created",
        ip: "192.168.1.10",
      });

      expect(result).toEqual({ ok: true });
      expect(AuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "post.created",
          ipHash: expect.any(String),
          expiresAt: expect.any(Date),
        })
      );
    });

    test("should reject an audit log without an action", async () => {
      const result = await recordAuditLog({
        resourceType: "post",
      });

      expect(result).toEqual({ ok: false });
      expect(AuditLog.create).not.toHaveBeenCalled();
    });

    test("should handle database errors safely", async () => {
      AuditLog.create.mockRejectedValue(
        new Error("Database error")
      );

      const result = await recordAuditLog({
        action: "post.created",
      });

      expect(result).toEqual({ ok: false });
    });
  });
});
