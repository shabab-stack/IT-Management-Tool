import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/tools.js';
import Modal from '../../components/common/Modal.jsx';

const CATEGORIES = ['Communication', 'Productivity', 'Design', 'Development', 'Project Mgmt', 'Security', 'Analytics', 'Other'];
const BILLING_CYCLES = ['MONTHLY', 'ANNUAL'];
const EMPTY = { name: '', vendor: '', category: '', plan: '', monthly_cost: '', seats: '', admin_email: '', billing_cycle: 'MONTHLY', renewal_date: '' };

function fmt(n) { return n != null ? `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 0 })}` : '—'; }
function daysUntil(d) { if (!d) return null; return Math.ceil((new Date(d) - Date.now()) / 86400000); }

const TOOL_ICONS = {
  Slack: 'ti-brand-slack', Notion: 'ti-brand-notion', Figma: 'ti-brand-figma',
  GitHub: 'ti-brand-github', Zoom: 'ti-video', Linear: 'ti-layout-kanban',
  Jira: 'ti-brand-jira', AWS: 'ti-brand-aws', Vercel: 'ti-brand-vercel',
  '1Password': 'ti-lock-password', Trello: 'ti-brand-trello', Asana: 'ti-checklist',
};

export default function SubscriptionsPage() {
  const { data: tools, loading, error, reload } = useAsync(api.list);
  const [search, setSearch]     = useState('');
  const [modal, setModal]       = useState(null); // null | 'create' | 'edit'
  const [form, setForm]         = useState(EMPTY);
  const [editId, setEditId]     = useState(null);
  const [saving, setSaving]     = useState(false);
  const [formError, setFormError] = useState('');

  const active = (tools ?? []).filter(t => !t.is_deprecated);
  const filtered = search
    ? active.filter(t => `${t.name} ${t.vendor ?? ''} ${t.category ?? ''}`.toLowerCase().includes(search.toLowerCase()))
    : active;

  // Stats
  const monthlyTotal  = active.reduce((s, t) => s + (Number(t.monthly_cost) || 0), 0);
  const annualCommit  = active.reduce((s, t) => s + (Number(t.monthly_cost) || 0) * (t.billing_cycle === 'ANNUAL' ? 12 : 12), 0);
  const renewingSoon  = active.filter(t => { const d = daysUntil(t.renewal_date); return d != null && d >= 0 && d <= 30; }).length;
  const empCount      = active.reduce((max, t) => Math.max(max, Number(t.used) || 0), 1);
  const costPerEmp    = empCount > 0 ? (monthlyTotal / Math.max(empCount, 1)) : 0;

  function openCreate() { setForm(EMPTY); setEditId(null); setFormError(''); setModal('create'); }
  function openEdit(t)  {
    setForm({
      name: t.name ?? '', vendor: t.vendor ?? '', category: t.category ?? '',
      plan: t.plan ?? '', monthly_cost: t.monthly_cost ?? '', seats: t.seats ?? '',
      admin_email: t.admin_email ?? '', billing_cycle: t.billing_cycle ?? 'MONTHLY',
      renewal_date: t.renewal_date?.slice(0, 10) ?? '',
    });
    setEditId(t.id); setFormError(''); setModal('edit');
  }
  function close() { setModal(null); setEditId(null); }

  async function handleSave() {
    if (!form.name.trim()) { setFormError('Name is required.'); return; }
    setSaving(true); setFormError('');
    try {
      if (modal === 'create') await api.create(form);
      else                    await api.update(editId, form);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  const f = (k) => (v) => setForm(p => ({ ...p, [k]: typeof v === 'object' ? v.target.value : v }));

  return (
    <div>
      {/* Stats */}
      <div className="stats-row" style={{ marginBottom: 20 }}>
        <StatCard label="Monthly Total"    value={fmt(monthlyTotal)}  sub={`${active.length} active subscriptions`} />
        <StatCard label="Annual Committed" value={fmt(annualCommit)}  sub={`${active.filter(t => t.billing_cycle === 'ANNUAL').length} annual plans`} />
        <StatCard label="Renewing Soon"    value={renewingSoon}       sub="Within 30 days" warn={renewingSoon > 0} />
        <StatCard label="Cost per Employee" value={fmt(Math.round(costPerEmp))} sub="Monthly average" />
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div className="search-box" style={{ flex: 1, maxWidth: 340 }}>
          <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
          <input placeholder="Search subscriptions…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <i className="ti ti-plus" /> Add Subscription
        </button>
      </div>

      {error && <div className="field-error" style={{ marginBottom: 12 }}>{error}</div>}
      {loading && <div style={{ textAlign: 'center', padding: 40, color: 'var(--text2)', fontSize: 13 }}>Loading…</div>}

      {/* Cards grid */}
      {!loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
          {filtered.length === 0 && (
            <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: 48, color: 'var(--text2)', fontSize: 13 }}>
              No subscriptions found.
            </div>
          )}
          {filtered.map(t => {
            const annual   = (Number(t.monthly_cost) || 0) * 12;
            const days     = daysUntil(t.renewal_date);
            const renewing = days != null && days >= 0 && days <= 30;
            const icon     = TOOL_ICONS[t.name] ?? 'ti-apps';
            return (
              <div key={t.id} className="section" style={{ marginBottom: 0, cursor: 'pointer' }} onClick={() => openEdit(t)}>
                {/* Card header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '18px 20px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <i className={`ti ${icon}`} style={{ fontSize: 20, color: 'var(--primary)' }} />
                    </div>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text1)' }}>{t.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>
                        {[t.plan ? `${t.plan} Plan` : null, t.category].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {renewing && <span className="badge badge-red" style={{ fontSize: 9 }}>Renewing</span>}
                    {t.plan && <span className="badge" style={{ fontSize: 10, background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid #ddd8f7' }}>{t.plan}</span>}
                  </div>
                </div>

                {/* Card rows */}
                <div style={{ borderTop: '1px solid var(--border)' }}>
                  <CardRow label="Monthly cost"  value={fmt(t.monthly_cost)} mono />
                  <CardRow label="Annual value"  value={fmt(annual)} mono />
                  {t.seats && <CardRow label="Seats" value={`${t.used ?? 0}/${t.seats} used`} warn={(Number(t.used) || 0) >= t.seats} />}
                  {t.renewal_date && (
                    <CardRow
                      label="Renewal date"
                      value={t.renewal_date.slice(0, 10)}
                      mono
                      warn={renewing}
                      sub={renewing ? `in ${days} day${days !== 1 ? 's' : ''}` : null}
                    />
                  )}
                  {t.admin_email && <CardRow label="Admin" value={t.admin_email} bold />}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit modal */}
      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'Add Subscription' : 'Edit Subscription'} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-row">
              <div className="form-group"><label>Tool name *</label><input value={form.name} onChange={f('name')} placeholder="e.g. Slack" /></div>
              <div className="form-group"><label>Vendor</label><input value={form.vendor} onChange={f('vendor')} placeholder="e.g. Salesforce" /></div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Category</label>
                <select value={form.category} onChange={f('category')}>
                  <option value="">Select…</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group"><label>Plan tier</label><input value={form.plan} onChange={f('plan')} placeholder="e.g. Pro, Business, Team" /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Monthly cost (€)</label><input type="number" min="0" step="0.01" value={form.monthly_cost} onChange={f('monthly_cost')} placeholder="0.00" /></div>
              <div className="form-group">
                <label>Billing cycle</label>
                <select value={form.billing_cycle} onChange={f('billing_cycle')}>
                  {BILLING_CYCLES.map(b => <option key={b} value={b}>{b.charAt(0) + b.slice(1).toLowerCase()}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Total seats</label><input type="number" min="1" value={form.seats} onChange={f('seats')} placeholder="e.g. 30" /></div>
              <div className="form-group"><label>Renewal date</label><input type="date" value={form.renewal_date} onChange={f('renewal_date')} /></div>
            </div>
            <div className="form-group"><label>Admin email</label><input type="email" value={form.admin_email} onChange={f('admin_email')} placeholder="admin@company.com" /></div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : modal === 'create' ? 'Add Subscription' : 'Save Changes'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function StatCard({ label, value, sub, warn }) {
  return (
    <div className="stat-card" style={warn ? { border: '1.5px solid #fca5a5' } : {}}>
      <div className="stat-label" style={warn ? { color: '#991b1b' } : {}}>{label}</div>
      <div className="stat-value" style={warn ? { color: '#991b1b' } : {}}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: warn ? '#991b1b' : 'var(--text2)', marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function CardRow({ label, value, mono, bold, warn, sub }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 20px', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: 12, color: 'var(--text2)' }}>{label}</span>
      <div style={{ textAlign: 'right' }}>
        <span style={{
          fontSize: 13, fontWeight: bold ? 700 : 500,
          fontFamily: mono ? "'IBM Plex Mono',monospace" : 'inherit',
          color: warn ? '#991b1b' : 'var(--text1)',
        }}>{value}</span>
        {sub && <div style={{ fontSize: 10, color: '#991b1b', marginTop: 1 }}>{sub}</div>}
      </div>
    </div>
  );
}
