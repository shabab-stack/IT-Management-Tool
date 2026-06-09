import { useOutletContext } from 'react-router-dom';

export const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const EMPTY_TICKET = { title: '', description: '', priority: 'MEDIUM', category: '' };
export const REPORT_PROBLEMS = ['Not working / faulty', 'Damaged', 'Lost / Stolen', 'Needs repair', 'Other'];
export const TICKET_CATEGORIES = ['Hardware', 'Software', 'Network / Wi-Fi', 'Email / M365', 'Account / Access', 'Security', 'Other'];

export const KB_ARTICLES = [
  { q: 'How do I connect to the VPN?', a: 'Open the GlobalProtect app, enter vpn.company.com as the portal, and sign in with your work email and password. Contact IT if you don’t have the app installed.' },
  { q: 'How do I reset my Microsoft 365 password?', a: 'Go to passwordreset.microsoftonline.com, enter your work email, and follow the verification steps. If you’re locked out, raise a ticket and IT will reset it.' },
  { q: 'My laptop is running slowly — what can I do?', a: 'Restart the machine, close unused browser tabs and apps, and make sure pending OS updates are installed. If it persists, report the device and IT will take a look.' },
  { q: 'How do I request new software?', a: 'Use the “Request Software” button on the Overview page. Describe what you need and why — IT will review and provision it or follow up.' },
  { q: 'What do I do if my device is lost or stolen?', a: 'Report it immediately from My Devices → “Report a problem” (choose Lost / Stolen). This is treated as high priority so IT can secure your accounts.' },
];

export function fmtDate(d) { return d ? new Date(d).toLocaleDateString() : '—'; }

// Shared portal data provided by PortalLayout via <Outlet context>.
export function usePortal() { return useOutletContext(); }

export function Empty({ icon, text }) {
  return (
    <div style={{ padding: '28px 18px', textAlign: 'center', color: 'var(--text2)', fontSize: 13 }}>
      <i className={`ti ${icon}`} style={{ fontSize: 24, display: 'block', marginBottom: 8, opacity: 0.5 }} />
      {text}
    </div>
  );
}
