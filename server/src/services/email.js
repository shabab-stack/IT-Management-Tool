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

function shell(title, inner) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f4f4f7;font-family:'Segoe UI',sans-serif;color:#1a1a2e">
  <div style="max-width:620px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">
    <div style="background:#581b4e;padding:28px 36px"><h1 style="margin:0;color:#fff;font-size:20px;font-weight:700">${title}</h1></div>
    <div style="padding:30px 36px;font-size:14px;line-height:1.6;color:#333">${inner}</div>
    <div style="background:#f8f4f8;padding:18px 36px;font-size:11px;color:#aaa;border-top:1px solid #e8d8e8">Automated message from IT Manager.</div>
  </div>
</body></html>`;
}

export function ticketReplyEmail({ employee, ticket, message, portalUrl }) {
  return shell('New reply on your ticket', `
    <p>Hi <strong>${employee.full_name}</strong>,</p>
    <p>IT has responded to your support ticket <strong>&ldquo;${ticket.title}&rdquo;</strong>:</p>
    <div style="background:#f8f4f8;border-left:4px solid #581b4e;border-radius:6px;padding:14px 18px;margin:16px 0;font-size:13px;white-space:pre-wrap">${(message || '').replace(/</g, '&lt;')}</div>
    <p><a href="${portalUrl}" style="display:inline-block;background:#581b4e;color:#fff;text-decoration:none;padding:11px 26px;border-radius:8px;font-weight:700">Open My Workspace</a></p>
    <p style="font-size:12px;color:#888">You can reply directly from your workspace portal.</p>`);
}

export function resetPasswordEmail({ user, resetUrl }) {
  return shell('Reset your password', `
    <p>Hi <strong>${user.full_name}</strong>,</p>
    <p>We received a request to reset the password for your IT Manager account (<strong>${user.email}</strong>).</p>
    <p>Click the button below to choose a new password:</p>
    <p><a href="${resetUrl}" style="display:inline-block;background:#581b4e;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:700">Reset My Password</a></p>
    <p style="font-size:12px;color:#888">This link expires in <strong>1 hour</strong>. If you didn't request a reset, you can safely ignore this email — your password won't change.</p>`);
}

export function inviteEmail({ employee, setupUrl }) {
  return shell('Set up your IT portal account', `
    <p>Hi <strong>${employee.full_name}</strong>,</p>
    <p>An account has been created for you on the company IT portal, where you can see your assigned devices, software, licenses, and raise support tickets.</p>
    <p>Click below to set your password and activate your account:</p>
    <p><a href="${setupUrl}" style="display:inline-block;background:#581b4e;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:700">Set My Password</a></p>
    <p style="font-size:12px;color:#888">This link expires in 7 days. If you didn't expect this, you can ignore this email.</p>`);
}

// Sent after a visitor self-registers on the portal.
export function welcomeEmail({ user, portalUrl }) {
  return shell('Welcome to the IT portal', `
    <p>Hi <strong>${user.full_name}</strong>,</p>
    <p>Your account on the Murzilli IT portal is ready. You can view the devices and software assigned to you, raise support tickets, and request equipment — all in one place.</p>
    <p>You're signed in with <strong>${user.email}</strong>.</p>
    <p><a href="${portalUrl}/my" style="display:inline-block;background:#581b4e;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:700">Open My Workspace</a></p>
    <p style="font-size:12px;color:#888">If you didn't create this account, please contact your IT team.</p>`);
}

const STAFF_ROLE_BLURB = {
  IT_ADMIN:   'full administrator access — user management, every module, and the audit log',
  IT_MANAGER: 'manager access — all day-to-day operations: assets, people, lifecycle, tickets and reviews',
};

// Sent to the requesting employee when IT approves or rejects their equipment request.
export function requestDecisionEmail({ employee, request, portalUrl }) {
  const approved = request.status === 'APPROVED';
  const qty = request.quantity > 1 ? `${request.quantity} × ` : '';
  const verdict = approved
    ? '<span style="color:#15803d;font-weight:700">approved ✓</span>'
    : '<span style="color:#b91c1c;font-weight:700">not approved</span>';
  const note = request.review_note
    ? `<div style="background:#f8f4f8;border-left:4px solid #581b4e;border-radius:6px;padding:14px 18px;margin:16px 0;font-size:13px;white-space:pre-wrap"><strong>Note from IT:</strong><br>${String(request.review_note).replace(/</g, '&lt;')}</div>`
    : '';
  return shell('Update on your equipment request', `
    <p>Hi <strong>${employee.full_name}</strong>,</p>
    <p>Your equipment request for <strong>${qty}${request.item_type}</strong> has been ${verdict}.</p>
    ${note}
    <p>${approved
        ? 'IT will be in touch about next steps and delivery.'
        : 'If you have questions or think this needs another look, reply from your workspace and IT will follow up.'}</p>
    <p><a href="${portalUrl}/my/requests" style="display:inline-block;background:#581b4e;color:#fff;text-decoration:none;padding:11px 26px;border-radius:8px;font-weight:700">View my requests</a></p>`);
}

// Sent when an existing, already-active account is granted an IT staff role.
// No password setup is needed (they already sign in), so this is purely a heads-up.
export function staffRoleEmail({ user, role, portalUrl }) {
  const label = role.replace(/_/g, ' ');
  const blurb = STAFF_ROLE_BLURB[role] ?? `the ${label} role`;
  return shell('Your IT platform access has changed', `
    <p>Hi <strong>${user.full_name}</strong>,</p>
    <p>Your access on the company IT platform has been updated — you are now an <strong>${label}</strong>.</p>
    <p>This gives you ${blurb}. Your existing sign-in (<strong>${user.email}</strong>) and password are unchanged — just sign in as usual and you'll see the new tools.</p>
    <p><a href="${portalUrl}" style="display:inline-block;background:#581b4e;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:700">Open the IT console</a></p>
    <p style="font-size:12px;color:#888">If you weren't expecting this change, please contact your IT team.</p>`);
}
