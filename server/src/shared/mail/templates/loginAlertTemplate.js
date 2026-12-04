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
 * Generates the subject and HTML body for a login alert notification email.
 * @param {Object} [data] - Template payload
 * @param {string} [data.username] - Username of the logged-in user
 * @param {string} [data.email] - Email of the logged-in user
 * @param {string} [data.loginTime] - Timestamp of the login event
 * @param {string} [data.ipAddress] - IP address from which the login occurred
 * @param {string} [data.userAgent] - Browser or client user-agent string
 * @returns {{ subject: string, html: string }}
 */
export function loginAlertTemplate(data = {}) {
    const username = escapeHtml(data.username || "User");
    const email = escapeHtml(data.email || "N/A");
    const loginTime = escapeHtml(data.loginTime || new Date().toUTCString());
    const ipAddress = escapeHtml(data.ipAddress || "Unknown");
    const userAgent = escapeHtml(data.userAgent || "Unknown device");

    const subject = "Security Alert: New Login to Your Account";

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
              <h1 style="margin:0;font-size:18px;font-weight:600;color:#ffffff;">APIVIEW</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h2 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#111827;">New Login Detected</h2>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#4b5563;">
                Hello <strong>${username}</strong>, we noticed a new sign-in to your account. If this was you, no further action is needed.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;font-size:14px;line-height:1.7;color:#374151;">
                    <div><strong>Account:</strong> ${email}</div>
                    <div><strong>Time:</strong> ${loginTime}</div>
                    <div><strong>IP Address:</strong> ${ipAddress}</div>
                    <div><strong>Device / User-Agent:</strong> ${userAgent}</div>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
                If you did not recognize this activity, please change your password immediately and contact your administrator.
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

export default loginAlertTemplate;
