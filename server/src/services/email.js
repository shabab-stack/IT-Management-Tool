import nodemailer from 'nodemailer';

function createTransport() {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host:   process.env.SMTP_HOST,
    port:   parseInt(process.env.SMTP_PORT ?? '587'),
    secure: parseInt(process.env.SMTP_PORT ?? '587') === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function sendMail({ to, subject, html }) {
  const transport = createTransport();
  if (!transport) {
    console.log('\n📧 EMAIL (no SMTP configured — logging only)');
    console.log(`   To:      ${to}`);
    console.log(`   Subject: ${subject}`);
    console.log('   Configure SMTP_HOST/SMTP_USER/SMTP_PASS in .env to send real emails.\n');
    return { ok: true, preview: null };
  }
  const info = await transport.sendMail({
    from: process.env.SMTP_FROM ?? 'IT Manager <it@company.com>',
    to,
    subject,
    html,
  });
  return { ok: true, messageId: info.messageId };
}

export function agreementEmail({ employee, asset, assignedAt, deviceUrl }) {
  const date = new Date(assignedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body { margin: 0; background: #f4f4f7; font-family: 'Segoe UI', sans-serif; color: #1a1a2e; }
  .wrap { max-width: 620px; margin: 32px auto; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,.08); }
  .header { background: #581b4e; padding: 32px 36px; }
  .header h1 { margin: 0; color: #fff; font-size: 22px; font-weight: 700; }
  .header p  { margin: 6px 0 0; color: rgba(255,255,255,.7); font-size: 13px; }
  .body { padding: 32px 36px; }
  .greeting { font-size: 15px; margin-bottom: 20px; }
  .device-card { background: #f8f4f8; border: 1px solid #e8d8e8; border-radius: 10px; padding: 20px 24px; margin-bottom: 24px; }
  .device-card h2 { margin: 0 0 14px; font-size: 17px; color: #581b4e; }
  .row { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid #e8d8e8; font-size: 13px; }
  .row:last-child { border-bottom: none; }
  .row .lbl { color: #888; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: .05em; }
  .row .val { font-weight: 600; color: #1a1a2e; }
  .agreement { background: #fff9e6; border-left: 4px solid #f59e0b; border-radius: 6px; padding: 16px 20px; margin-bottom: 24px; font-size: 13px; line-height: 1.7; }
  .agreement strong { color: #92400e; }
  .btn { display: inline-block; background: #581b4e; color: #fff !important; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; margin-bottom: 24px; }
  .footer { background: #f8f4f8; padding: 20px 36px; font-size: 11px; color: #aaa; border-top: 1px solid #e8d8e8; }
</style>
</head>
<body>
<div class="wrap">
  <div class="header">
    <h1>Equipment Assignment</h1>
    <p>IT Manager · ${date}</p>
  </div>
  <div class="body">
    <p class="greeting">Hi <strong>${employee.full_name}</strong>,</p>
    <p style="font-size:14px;color:#555;margin-bottom:20px">
      The following device has been assigned to you. Please review the details below and acknowledge the IT equipment usage policy.
    </p>

    <div class="device-card">
      <h2>${asset.name}</h2>
      ${[
        ['Type',        asset.asset_type],
        ['Model',       asset.model || '—'],
        ['Serial No.',  asset.serial_number || '—'],
        ['Condition',   asset.condition || '—'],
        ['Location',    asset.location || '—'],
        ['Assigned on', date],
      ].map(([l, v]) => `<div class="row"><span class="lbl">${l}</span><span class="val">${v}</span></div>`).join('')}
    </div>

    <div class="agreement">
      <strong>By using this device you agree to:</strong><br>
      • Keep the device secure and report loss or theft immediately to IT.<br>
      • Use it only for work-related purposes in line with company policy.<br>
      • Not install unauthorised software or modify the hardware.<br>
      • Return it in the same condition upon leaving or when requested by IT.<br>
      • Allow IT to remotely manage, update, and wipe the device if required.
    </div>

    <a class="btn" href="${deviceUrl}">View Device Profile &amp; QR Code</a>

    <p style="font-size:12px;color:#888">
      Keep this email as your record of assignment. If you have questions contact your IT team.
    </p>
  </div>
  <div class="footer">This is an automated message from IT Manager. Do not reply to this email.</div>
</div>
</body>
</html>`;
}
