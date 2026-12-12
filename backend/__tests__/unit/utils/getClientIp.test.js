const getClientIp = require("../../../utils/getClientIp");

describe("getClientIp", () => {
  test("should return first IP from req.ips array when trust proxy is enabled", () => {
    const req = {
      ips: ["192.168.1.100", "10.0.0.1"],
      ip: "10.0.0.1",
    };

    const result = getClientIp(req);

    expect(result).toBe("192.168.1.100");
  });

  test("should return req.ip when req.ips is empty", () => {
    const req = {
      ips: [],
      ip: "203.0.113.42",
    };

    const result = getClientIp(req);

    expect(result).toBe("203.0.113.42");
  });

  test("should return req.ip when req.ips is undefined", () => {
    const req = {
      ip: "198.51.100.10",
    };

    const result = getClientIp(req);

    expect(result).toBe("198.51.100.10");
  });

  test("should fallback to X-Forwarded-For header when req.ips and req.ip are not available", () => {
    const req = {
      headers: {
        "x-forwarded-for": "192.0.2.50, 198.51.100.1",
      },
    };

    const result = getClientIp(req);

    expect(result).toBe("192.0.2.50");
  });

  test("should return empty string when no IP information is available", () => {
    const req = {
      headers: {},
    };

    const result = getClientIp(req);

    expect(result).toBe("");
  });

  test("should trim whitespace from IP addresses", () => {
    const req = {
      ips: ["  203.0.113.100  "],
    };

    const result = getClientIp(req);

    expect(result).toBe("203.0.113.100");
  });

  test("should handle req.ip with whitespace", () => {
    const req = {
      ip: "  198.51.100.42  ",
    };

    const result = getClientIp(req);

    expect(result).toBe("198.51.100.42");
  });
});
