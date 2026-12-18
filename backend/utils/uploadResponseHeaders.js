const path = require("path");

const setUploadResponseHeaders = (res, filePath) => {
  res.setHeader("X-Content-Type-Options", "nosniff");

  // Legacy SVGs may already exist in the public upload tree. Force download
  // instead of allowing a browser to navigate to them as active documents.
  if (path.extname(filePath).toLowerCase() === ".svg") {
    res.setHeader("Content-Disposition", "attachment");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  }
};

module.exports = setUploadResponseHeaders;
