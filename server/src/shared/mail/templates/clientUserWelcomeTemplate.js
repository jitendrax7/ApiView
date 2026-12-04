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
 * Generates the subject and HTML body for a newly created client user welcome email.
 * @param {Object} [data] - Template payload
 * @param {string} [data.username] - Created username
 * @param {string} [data.email] - Created user email
 * @param {string} [data.password] - Initial account password
 * @param {string} [data.clientId] - Organization / Client ID
 * @param {string} [data.role] - Assigned role
 * @param {string} [data.userId] - Created user ID
 * @returns {{ subject: string, html: string }}
 */
export function clientUserWelcomeTemplate(data = {}) {
    const username = escapeHtml(data.username || "User");
    const email = escapeHtml(data.email || "N/A");
    const password = escapeHtml(data.password || "N/A");
    const clientId = escapeHtml(data.clientId || "N/A");
    const role = escapeHtml(data.role || "client_viewer");
    const userId = escapeHtml(data.userId || "N/A");

    const subject = "Welcome to Apiview — Your Account Has Been Created";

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
            <td style="background-color:#09090b;padding:24px 32px;">
              <h1 style="margin:0;font-size:18px;font-weight:600;color:#ffffff;">Apiview</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h2 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#111827;">Account Created Successfully</h2>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#4b5563;">
                Hello <strong>${username}</strong>, your Apiview organization account has been created successfully. Below are your account details and login credentials:
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;font-size:14px;line-height:1.8;color:#374151;">
                    <div><strong>Username:</strong> ${username}</div>
                    <div><strong>Email:</strong> ${email}</div>
                    <div><strong>Password:</strong> <code style="background:#e5e7eb;padding:2px 6px;border-radius:4px;">${password}</code></div>
                    <div><strong>Role:</strong> ${role}</div>
                    <div><strong>User ID:</strong> <code>${userId}</code></div>
                    <div><strong>Client ID:</strong> <code>${clientId}</code></div>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#4b5563;">
                Sign in at <a href="https://apiview.tech" style="color:#111827;font-weight:600;">apiview.tech</a> using your username and password. After logging in, please complete your email OTP verification.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
                For security, we recommend keeping your credentials private and updating your password if needed.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f9fafb;padding:16px 32px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;text-align:center;">
              This is an automated account notification from Apiview.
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

export default clientUserWelcomeTemplate;
