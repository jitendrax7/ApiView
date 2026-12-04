/**
 * Escape HTML special characters to safely interpolate dynamic values into HTML templates.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Format expiration seconds into a human-readable duration string.
 * @param {number|string} expiresIn
 * @returns {string}
 */
function formatExpiry(expiresIn) {
    if (typeof expiresIn === "number" && Number.isFinite(expiresIn)) {
        const minutes = Math.max(1, Math.ceil(expiresIn / 60));
        return `${minutes} minute${minutes === 1 ? "" : "s"}`;
    }
    return String(expiresIn || "5 minutes");
}

/**
 * Generates the subject and HTML body for an account verification OTP email.
 * @param {Object} [data] - Template payload
 * @param {string} data.otp - One-time passcode
 * @param {string} [data.username] - Recipient name or username
 * @param {number|string} [data.expiresIn] - Expiration in seconds or readable string
 * @returns {{ subject: string, html: string }}
 */
export function otpTemplate(data = {}) {
    const username = escapeHtml(data.username || "User");
    const otp = escapeHtml(data.otp || "");
    const expiryText = escapeHtml(formatExpiry(data.expiresIn ?? 300));

    const subject = "Verify Your Account - One-Time Password (OTP)";

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e5e7eb;">
          <tr>
            <td style="background-color:#111827;padding:24px 32px;">
              <h1 style="margin:0;font-size:18px;font-weight:600;color:#ffffff;">API Monitoring System</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h2 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#111827;">Account Verification Code</h2>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#4b5563;">
                Hello <strong>${username}</strong>, use the one-time verification code below to verify your account.
              </p>

              <div style="background-color:#f9fafb;border:1px dashed #d1d5db;border-radius:8px;padding:20px;text-align:center;margin-bottom:24px;">
                <span style="display:inline-block;font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;">${otp}</span>
              </div>

              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#4b5563;">
                This code expires in <strong>${expiryText}</strong> and can only be used once.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
                If you did not request this verification code, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f9fafb;padding:16px 32px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;text-align:center;">
              This is an automated security notification from API Monitoring System.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

    return { subject, html };
}

export default otpTemplate;
