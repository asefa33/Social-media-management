
const nodemailer = require("nodemailer");

const createTransporter = () => {
  const {
    GMAIL_SMTP_HOST,
    GMAIL_SMTP_PORT,
    GMAIL_SMTP_USER,
    GMAIL_SMTP_PASS,
    GMAIL_SENDER_EMAIL,
  } = process.env;

  if (
    !GMAIL_SMTP_HOST ||
    !GMAIL_SMTP_USER ||
    !GMAIL_SMTP_PASS ||
    !GMAIL_SENDER_EMAIL
  ) {
    return null;
  }

  const port = Number(GMAIL_SMTP_PORT || 587);

  return nodemailer.createTransport({
    host: GMAIL_SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: GMAIL_SMTP_USER,
      pass: GMAIL_SMTP_PASS,
    },
  });
};

const sendPasswordResetOtpEmail = async ({ to, userName, otp }) => {
  const transporter = createTransporter();

  if (!transporter) {
    return { sent: false, reason: "not_configured" };
  }

  const from = process.env.GMAIL_SENDER_EMAIL;

  await transporter.sendMail({
    from,
    to,
    subject: "Your AI Publisher password reset code",
    text: [
      `Hi ${userName || "there"},`,
      "",
      "Your AI Publisher password reset code is:",
      "",
      otp,
      "",
      "This code is valid for 5 minutes.",
      "",
      "If you did not request this, you can ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a;">
        <h2>Password reset code</h2>
        <p>Hi ${userName || "there"},</p>
        <p>Use this 6-digit code to reset your AI Publisher password. It is valid for 5 minutes.</p>
        <p style="font-size: 32px; font-weight: 700; letter-spacing: 8px; margin: 24px 0;">
          ${otp}
        </p>
        <p>If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });

  return { sent: true };
};

module.exports = {
  sendPasswordResetOtpEmail,
};
