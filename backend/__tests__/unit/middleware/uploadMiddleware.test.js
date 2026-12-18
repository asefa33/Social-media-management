const express = require("express");
const os = require("os");
const path = require("path");
const fs = require("fs");
const request = require("supertest");
const { upload, fileFilter, getMediaType, MAX_FILE_SIZE, validateFileSize } = require("../../../middleware/uploadMiddleware");
const errorHandler = require("../../../middleware/errorHandler").errorHandler;
const setUploadResponseHeaders = require("../../../utils/uploadResponseHeaders");

const filterFile = (file) => new Promise((resolve, reject) => {
  fileFilter({}, file, (error, accepted) => error ? reject(error) : resolve(accepted));
});

describe("upload security", () => {
  it("keeps supported raster image uploads compatible", async () => {
    await expect(filterFile({ mimetype: "image/png", originalname: "brand.png" })).resolves.toBe(true);
    expect(getMediaType("image/png")).toBe("image");
  });

  it("rejects active SVG uploads, including malicious payloads", async () => {
    const maliciousSvg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
    expect(maliciousSvg).toContain("<script>");
    await expect(filterFile({ mimetype: "image/svg+xml", originalname: "brand.svg" }))
      .rejects.toThrow("File type not allowed");
  });

  it("rejects extension and MIME mismatches", async () => {
    await expect(filterFile({ mimetype: "image/png", originalname: "payload.html" }))
      .rejects.toThrow("extension does not match");
    await expect(filterFile({ mimetype: "application/octet-stream", originalname: "payload.exe" }))
      .rejects.toThrow("File type not allowed");
  });

  it("enforces the existing per-media size limits", () => {
    expect(upload.limits.fileSize).toBe(MAX_FILE_SIZE.video);
    expect(() => validateFileSize({ mimetype: "image/png", size: MAX_FILE_SIZE.image + 1 }))
      .toThrow("File size exceeds limit");
    expect(() => validateFileSize({ mimetype: "video/mp4", size: MAX_FILE_SIZE.video }))
      .not.toThrow();
  });

  it("returns a client error for rejected uploads", async () => {
    const app = express();
    app.post("/upload", upload.single("file"), (req, res) => res.sendStatus(201));
    app.use(errorHandler);

    const response = await request(app)
      .post("/upload")
      .attach("file", Buffer.from("<svg><script>bad()</script></svg>"), {
        filename: "bad.svg",
        contentType: "image/svg+xml",
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("File type not allowed");
  });

  it("forces delivery of legacy SVG files as downloads with nosniff", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "asefa-upload-test-"));
    const app = express();
    fs.writeFileSync(path.join(directory, "legacy.svg"), "<svg><script>bad()</script></svg>");
    app.use("/uploads", express.static(directory, { setHeaders: setUploadResponseHeaders }));

    try {
      const response = await request(app).get("/uploads/legacy.svg");
      expect(response.status).toBe(200);
      expect(response.headers["content-disposition"]).toBe("attachment");
      expect(response.headers["content-security-policy"]).toContain("sandbox");
      expect(response.headers["x-content-type-options"]).toBe("nosniff");
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
