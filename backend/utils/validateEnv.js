/**
 * Environment variable validation
 * Ensures all required variables are present before server starts
 */

const requiredEnvVars = {
  production: [
    'MONGO_URI',
    'JWT_SECRET',
    'JWT_EXPIRE',
    'SECURITY_HMAC_SECRET',
  ],
  development: [
    'MONGO_URI',
    'JWT_SECRET',
  ],
  test: [
    'JWT_SECRET',
  ],
};

const recommendedEnvVars = [
  'GEMINI_API_KEY',
  'TELEGRAM_BOT_TOKEN',
  'BREVO_SMTP_HOST',
  'BREVO_SMTP_USER',
  'BREVO_SMTP_KEY',
  'CLIENT_URL',
];

/**
 * Check if DEV_EXPOSE_OTP is enabled in production
 */
const checkDevOtpFlag = () => {
  if (process.env.NODE_ENV === 'production' && process.env.DEV_EXPOSE_OTP === 'true') {
    console.error('❌ CRITICAL SECURITY ERROR: DEV_EXPOSE_OTP is enabled in production!');
    console.error('This flag exposes OTP codes in API responses and must NEVER be enabled in production.');
    console.error('Set DEV_EXPOSE_OTP=false or remove it from your environment variables.');
    return false;
  }
  return true;
};

/**
 * Check JWT secret strength
 */
const checkJwtSecretStrength = () => {
  const secret = process.env.JWT_SECRET;
  
  if (!secret) return true; // Will be caught by required check
  
  if (secret.length < 32) {
    console.warn('⚠️  WARNING: JWT_SECRET should be at least 32 characters long for security');
    return process.env.NODE_ENV !== 'production'; // Fail in production
  }
  
  if (['secret', 'password', 'changeme', 'test'].some(weak => secret.toLowerCase().includes(weak))) {
    console.warn('⚠️  WARNING: JWT_SECRET appears to contain weak/common words');
    return process.env.NODE_ENV !== 'production'; // Fail in production
  }
  
  return true;
};

/**
 * Check MongoDB URI format
 */
const checkMongoUri = () => {
  const uri = process.env.MONGO_URI;
  
  if (!uri) return true; // Will be caught by required check
  
  if (process.env.NODE_ENV === 'production') {
    if (!uri.includes('ssl=true') && !uri.includes('tls=true')) {
      console.warn('⚠️  WARNING: MongoDB connection in production should use SSL/TLS');
    }
    
    if (!uri.includes('@')) {
      console.error('❌ ERROR: MongoDB URI in production must include authentication');
      return false;
    }
  }
  
  return true;
};

/**
 * Validate environment variables
 */
const validateEnv = () => {
  const env = process.env.NODE_ENV || 'development';
  const required = requiredEnvVars[env] || requiredEnvVars.development;
  
  console.log(`🔍 Validating environment variables for ${env} mode...`);
  
  const missing = [];
  const warnings = [];
  
  // Check required variables
  for (const varName of required) {
    if (!process.env[varName]) {
      missing.push(varName);
    }
  }
  
  // Check recommended variables
  for (const varName of recommendedEnvVars) {
    if (!process.env[varName]) {
      warnings.push(varName);
    }
  }
  
  // Security checks
  const devOtpOk = checkDevOtpFlag();
  const jwtSecretOk = checkJwtSecretStrength();
  const mongoUriOk = checkMongoUri();
  
  // Report results
  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:');
    missing.forEach(varName => console.error(`   - ${varName}`));
    console.error('\nPlease set these variables in your .env file');
    return false;
  }
  
  if (!devOtpOk || !jwtSecretOk || !mongoUriOk) {
    console.error('❌ Critical security checks failed');
    return false;
  }
  
  if (warnings.length > 0 && env !== 'test') {
    console.warn('⚠️  Missing recommended variables (some features may not work):');
    warnings.forEach(varName => console.warn(`   - ${varName}`));
  }
  
  console.log('✅ Environment validation passed\n');
  return true;
};

/**
 * Get environment info summary
 */
const getEnvInfo = () => {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    nodeVersion: process.version,
    port: process.env.PORT || 5000,
    hasDatabase: !!process.env.MONGO_URI,
    hasAI: !!process.env.GEMINI_API_KEY,
    hasTelegram: !!process.env.TELEGRAM_BOT_TOKEN,
    hasEmail: !!process.env.BREVO_SMTP_HOST,
    schedulersEnabled: {
      // Scheduled publishing runs by default; set the flag to "false" to stop it.
      telegram: process.env.TELEGRAM_PUBLISH_SCHEDULER_ENABLED !== 'false',
      security: process.env.SECURITY_DETECTION_ENABLED === 'true',
    },
  };
};

module.exports = {
  validateEnv,
  getEnvInfo,
};
