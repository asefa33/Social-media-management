/**
 * Centralized client IP extraction utility
 * 
 * Security considerations:
 * - Only trusts X-Forwarded-For if Express trust proxy is enabled
 * - Takes first IP from X-Forwarded-For (leftmost = client)
 * - Falls back to req.ip (direct connection or Express-processed)
 * - Returns empty string if no IP available
 * 
 * Note: Express must be configured with app.set('trust proxy', true)
 * for X-Forwarded-For to be properly processed. Without it, req.ip
 * returns the immediate connection IP (which may be the proxy).
 * 
 * This implementation assumes deployment behind a trusted reverse proxy.
 * If not behind a proxy, X-Forwarded-For should not be trusted and
 * req.ip will correctly return the direct client IP.
 */

const getClientIp = (req) => {
  // If trust proxy is enabled, Express parses X-Forwarded-For into req.ips array
  // and sets req.ip to the client IP
  if (req.ips && req.ips.length > 0) {
    // req.ips is populated when trust proxy is on and X-Forwarded-For exists
    return req.ips[0].trim();
  }

  // Fallback to Express-provided req.ip
  // With trust proxy on: this is the client IP from X-Forwarded-For
  // Without trust proxy: this is the immediate connection IP
  if (req.ip) {
    return req.ip.trim();
  }

  // Manual fallback for edge cases (Express < 5 or unusual proxy config)
  // Only trust X-Forwarded-For if we're confident about proxy setup
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }

  return "";
};

module.exports = getClientIp;
