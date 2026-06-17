import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync.js';
import * as api from '../../api/tools.js';
import { list as listEmployees } from '../../api/employees.js';
import Modal from '../../components/common/Modal.jsx';
import ActionMenu from '../../components/common/ActionMenu.jsx';

const EMPTY = { name: '', category: '', vendor: '', monthly_cost: '', renewal_date: '', seats: '', plan: '', admin_email: '', billing_cycle: 'MONTHLY' };
const CATEGORIES = ['Communication', 'Productivity', 'Design', 'Development', 'Project Mgmt', 'Security', 'Analytics', 'Other'];

// Small deterministic avatar palette
const AV_COLORS = ['#581b4e', '#7c3aed', '#9333ea', '#a21caf', '#be185d', '#4f46e5'];
function initials(name) { return (name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); }

function renewalWarning(date) {
  if (!date) return null;
  const days = Math.ceil((new Date(date) - Date.now()) / 86400000);
  if (days < 0)  return { label: 'Expired',  cls: 'badge-red' };
  if (days <= 7)  return { label: `${days}d`, cls: 'badge-red' };
  if (days <= 30) return { label: `${days}d`, cls: 'badge-amber' };
  if (days <= 60) return { label: `${days}d`, cls: 'badge-blue' };
  return null;
}

export default function ToolsPage() {
  const { data: tools, loading, error, reload } = useAsync(api.list);
  const { data: employees } = useAsync(listEmployees);
  const [search, setSearch]           = useState('');
  const [modal, setModal]             = useState(null);
  const [selected, setSelected]       = useState(null);
  const [form, setForm]               = useState(EMPTY);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [saving, setSaving]           = useState(false);
  const [formError, setFormError]     = useState('');

  const filtered = (tools ?? []).filter(t =>
    `${t.name} ${t.vendor ?? ''} ${t.category ?? ''}`.toLowerCase().includes(search.toLowerCase())
  );

  const activeTools  = (tools ?? []).filter(t => !t.is_deprecated);
  const totalSpend   = activeTools.reduce((s, t) => s + Number(t.monthly_cost || 0), 0);
  const totalSeats   = activeTools.reduce((s, t) => s + Number(t.seats || 0), 0);
  const usedSeats    = activeTools.reduce((s, t) => s + Number(t.used || 0), 0);
  const renewingSoon = activeTools.filter(t => { if (!t.renewal_date) return false; const d = Math.ceil((new Date(t.renewal_date) - Date.now()) / 86400000); return d >= 0 && d <= 30; }).length;

  function openCreate() { setForm(EMPTY); setFormError(''); setModal('create'); }
  function openEdit(t)  { setSelected(t); setForm({ name: t.name, category: t.category ?? '', vendor: t.vendor ?? '', monthly_cost: t.monthly_cost ?? '', renewal_date: t.renewal_date ? t.renewal_date.slice(0, 10) : '', seats: t.seats ?? '', plan: t.plan ?? '', admin_email: t.admin_email ?? '', billing_cycle: t.billing_cycle ?? 'MONTHLY' }); setFormError(''); setModal('edit'); }
  function openAssign(t){ setSelected(t); setAssignEmpId(''); setFormError(''); setModal('assign'); }
  function openDeprecate(t){ setSelected(t); setModal('deprecate'); }
  function openDelete(t)   { setSelected(t); setFormError(''); setModal('delete'); }
  function close() { setModal(null); setSelected(null); }

  async function handleSave() {
    if (!form.name.trim()) { setFormError('Name is required.'); return; }
    setSaving(true); setFormError('');
    try {
      const p = { ...form, monthly_cost: form.monthly_cost || null, renewal_date: form.renewal_date || null, seats: form.seats ? Number(form.seats) : null, plan: form.plan?.trim() || null };
      if (modal === 'create') await api.create(p);
      else                    await api.update(selected.id, p);
      reload(); close();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleAssign() {
    if (!assignEmpId) { setFormError('Select an employee.'); return; }
    setSaving(true); setFormError('');
    try { await api.assignUser(selected.id, assignEmpId); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleDeprecate() {
    setSaving(true);
    try { await api.deprecate(selected.id); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    setSaving(true);
    try { await api.remove(selected.id); reload(); close(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div>
      {/* Spend stat */}
      <div className="stats-row" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <div className="stat-card">
          <div className="stat-label">Monthly SaaS Spend</div>
          <div className="stat-val">€{totalSpend.toFixed(0)}</div>
          <div className="stat-sub">Active tools only</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Tools</div>
          <div className="stat-val">{activeTools.length}</div>
          <div className="stat-sub">In use</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Seats Used</div>
          <div className="stat-val">{usedSeats} / {totalSeats}</div>
          <div className="stat-sub">{Math.max(totalSeats - usedSeats, 0)} available</div>
        </div>
        <div className="stat-card" style={renewingSoon > 0 ? { border: '1.5px solid #fca5a5' } : {}}>
          <div className="stat-label" style={renewingSoon > 0 ? { color: '#991b1b' } : {}}>Renewing Soon</div>
          <div className="stat-val" style={renewingSoon > 0 ? { color: '#991b1b' } : {}}>{renewingSoon}</div>
          <div className="stat-sub" style={renewingSoon > 0 ? { color: '#991b1b' } : {}}>Within 30 days</div>
        </div>
      </div>

      <div className="section">
        <div className="section-header">
          <i className="ti ti-apps" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Tools & Subscriptions</div>
          <div className="section-sub">{filtered.length} tools</div>
          <div className="section-actions">
            <div className="search-box">
              <i className="ti ti-search" style={{ color: 'var(--text2)', fontSize: 14 }} />
              <input placeholder="Search name, vendor, category…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <button className="btn btn-primary" onClick={openCreate}>
              <i className="ti ti-plus" /> New Tool
            </button>
          </div>
        </div>

        {error && <div className="field-error" style={{ margin: '12px 18px' }}>{error}</div>}

        {loading && <div style={{ padding: '24px 18px', color: 'var(--text2)', fontSize: 13 }}>Loading…</div>}
        {!loading && filtered.length === 0 && <div style={{ padding: '24px 18px', color: 'var(--text2)', fontSize: 13 }}>No tools found.</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14, padding: '14px 18px' }}>
          {filtered.map(t => {
            const warn = renewalWarning(t.renewal_date);
            const members = Array.isArray(t.members) ? t.members : [];
            const used = Number(t.used ?? 0);
            const seats = t.seats != null ? Number(t.seats) : null;
            const available = seats != null ? Math.max(seats - used, 0) : null;
            const full = seats != null && available === 0;
            return (
              <div key={t.id} className="tool-card" style={{ opacity: t.is_deprecated ? 0.5 : 1 }}>
                {/* header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                  <div className="tool-icon"><i className="ti ti-apps" /></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text1)' }}>{t.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text2)' }}>
                      {t.category || 'Uncategorized'}{seats != null ? ` · ${seats} seats` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                    <ActionMenu items={[
                      { label: 'Assign Seat', icon: 'ti-user-plus', onClick: () => openAssign(t), disabled: t.is_deprecated || full },
                      { label: 'Edit',        icon: 'ti-pencil',    onClick: () => openEdit(t),   disabled: t.is_deprecated },
                      { divider: true },
                      { label: 'Deprecate',   icon: 'ti-archive',   onClick: () => openDeprecate(t), disabled: t.is_deprecated },
                      { label: 'Delete',      icon: 'ti-trash',     onClick: () => openDelete(t), danger: true },
                    ]} />
                    <div style={{ fontSize: 15, fontWeight: 800, fontFamily: "'IBM Plex Mono',monospace" }}>
                      {t.monthly_cost ? `€${Number(t.monthly_cost).toFixed(0)}` : '—'}<span style={{ fontSize: 10, color: 'var(--text2)', fontWeight: 600 }}>/mo</span>
                    </div>
                    
                  </div>
                </div>

                {/* members + seat usage */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 30, marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    {members.slice(0, 5).map((m, i) => (
                      <div key={m.id} title={m.name} className="tool-av"
                           style={{ background: AV_COLORS[i % AV_COLORS.length], marginLeft: i === 0 ? 0 : -8 }}>
                        {initials(m.name)}
                      </div>
                    ))}
                    {members.length > 5 && <div className="tool-av tool-av-more" style={{ marginLeft: -8 }}>+{members.length - 5}</div>}
                    {members.length === 0 && <span style={{ fontSize: 11, color: 'var(--text2)' }}>No members yet</span>}
                  </div>
                  {seats != null
                    ? <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: full ? '#991b1b' : 'var(--text1)' }}>{used}/{seats}<span style={{ fontSize: 11, color: 'var(--text2)', fontWeight: 600 }}> used</span></div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: full ? '#991b1b' : '#16a34a', marginTop: 2 }}>
                          {full ? 'No seats left' : `${available} available`}
                        </div>
                      </div>
                    : <span style={{ fontSize: 12, color: 'var(--text2)' }}>{used} assigned</span>}
                </div>

                {/* footer */}
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: t.admin_email ? 6 : 0 }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      {t.plan
                        ? <span className="tool-plan">{t.plan}</span>
                        : <span style={{ fontSize: 11, color: 'var(--text2)' }}>—</span>}
                      {t.billing_cycle === 'ANNUAL' && <span className="badge" style={{ fontSize: 9, background: '#dbeafe', color: '#1d4ed8' }}>Annual</span>}
                      {t.is_deprecated && <span className="badge badge-gray" style={{ fontSize: 10 }}>Deprecated</span>}
                    </div>
                    {t.renewal_date && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 11, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>Renews {t.renewal_date.slice(0, 10)}</span>
                        {warn && <span className={`badge ${warn.cls}`} style={{ fontSize: 9 }}>{warn.label}</span>}
                      </div>
                    )}
                  </div>
                  {t.admin_email && (
                    <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4 }}>
                      <i className="ti ti-user-shield" style={{ fontSize: 11, marginRight: 4 }} />{t.admin_email}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {(modal === 'create' || modal === 'edit') && (
        <Modal title={modal === 'create' ? 'New Tool' : 'Edit Tool'} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-row">
              <div className="form-group"><label>Name *</label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Slack" /></div>
              <div className="form-group"><label>Vendor</label><input value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor: e.target.value }))} placeholder="Salesforce" /></div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Category</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                  <option value="">Select…</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group"><label>Plan tier</label><input value={form.plan} onChange={e => setForm(f => ({ ...f, plan: e.target.value }))} placeholder="Pro, Team, Business…" /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Monthly Cost (€)</label><input type="number" min="0" step="0.01" value={form.monthly_cost} onChange={e => setForm(f => ({ ...f, monthly_cost: e.target.value }))} /></div>
              <div className="form-group">
                <label>Billing cycle</label>
                <select value={form.billing_cycle} onChange={e => setForm(f => ({ ...f, billing_cycle: e.target.value }))}>
                  <option value="MONTHLY">Monthly</option>
                  <option value="ANNUAL">Annual</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Total Seats</label><input type="number" min="1" value={form.seats} onChange={e => setForm(f => ({ ...f, seats: e.target.value }))} placeholder="e.g. 30" /></div>
              <div className="form-group"><label>Renewal Date</label><input type="date" value={form.renewal_date} onChange={e => setForm(f => ({ ...f, renewal_date: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label>Admin email</label><input type="email" value={form.admin_email} onChange={e => setForm(f => ({ ...f, admin_email: e.target.value }))} placeholder="admin@company.com" /></div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : modal === 'create' ? 'Create Tool' : 'Save Changes'}</button>
          </div>
        </Modal>
      )}

      {modal === 'assign' && (
        <Modal title={`Assign Seat — ${selected?.name}`} onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            {selected?.seats != null && (
              <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 14 }}>
                <strong style={{ color: 'var(--text1)' }}>{Math.max(Number(selected.seats) - Number(selected.used ?? 0), 0)}</strong> of {selected.seats} seats available
              </div>
            )}
            <div className="form-group">
              <label>Employee</label>
              <select value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
                <option value="">Select employee…</option>
                {(() => {
                  const assigned = new Set((selected?.members ?? []).map(m => m.id));
                  const options = (employees ?? []).filter(e => e.status === 'ACTIVE' && !assigned.has(e.id));
                  return options.length
                    ? options.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)
                    : <option value="" disabled>Everyone already has this tool</option>;
                })()}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={handleAssign} disabled={saving}>{saving ? 'Assigning…' : 'Assign'}</button>
          </div>
        </Modal>
      )}

      {modal === 'deprecate' && (
        <Modal title="Deprecate Tool" onClose={close}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6 }}>
              Mark <strong>{selected?.name}</strong> as deprecated? All user assignments will be revoked immediately.
            </p>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleDeprecate} disabled={saving}>{saving ? 'Deprecating…' : 'Deprecate'}</button>
          </div>
        </Modal>
      )}

      {modal === 'delete' && (
        <Modal title="Delete Tool" onClose={close}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6 }}>
              Permanently delete <strong>{selected?.name}</strong>? This removes the tool and all its seat assignments. This cannot be undone.
            </p>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={saving}>{saving ? 'Deleting…' : 'Delete Tool'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
