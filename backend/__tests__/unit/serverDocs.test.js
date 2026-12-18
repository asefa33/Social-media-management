const request = require("supertest");
const app = require("../../server");

describe("API documentation and health routes", () => {
  it("serves the OpenAPI document at /api-docs", async () => {
    const response = await request(app).get("/api-docs").expect(200);
    expect(response.body.openapi).toBe("3.0.0");
    expect(response.body.paths["/api/health"].get).toBeDefined();
  });

  it("serves the same document at its explicit JSON path", async () => {
    const response = await request(app).get("/api-docs/openapi.json").expect(200);
    expect(response.body.openapi).toBe("3.0.0");
  });

  it("keeps the existing API health route available", async () => {
    const response = await request(app).get("/api/health").expect(200);
    expect(response.body).toEqual({ success: true, message: "Server is healthy" });
  });

  it("keeps existing API route registration intact", async () => {
    await request(app).get("/api/social-accounts").expect(401);
  });
});
