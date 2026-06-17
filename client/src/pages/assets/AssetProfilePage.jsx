import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import * as api from '../../api/assets.js';
import { list as listEmployees } from '../../api/employees.js';
import Badge from '../../components/common/Badge.jsx';
import Modal from '../../components/common/Modal.jsx';
import { useConfirm } from '../../components/common/ConfirmProvider.jsx';

const API_BASE  = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const ASSET_TYPES        = ['Laptop', 'Desktop', 'Monitor', 'Phone', 'Tablet', 'Printer', 'Network', 'Accessory', 'Other'];
const ACCESSORY_SUBTYPES = ['Headphones', 'Mouse', 'Keyboard', 'Charger', 'Hub / Dock', 'Webcam', 'Adapter', 'Cable', 'Stand', 'Other'];
const CONDITIONS         = ['New', 'Good', 'Fair', 'Poor', 'Damaged'];
const OFFICES            = ['Budapest Office', 'Madrid Office', 'London Office', 'Berlin Office'];
const RETIRE_REASONS     = ['End of Life', 'Damaged Beyond Repair', 'Lost / Stolen', 'Sold', 'Donated', 'Other'];

function daysUntil(d) { return d ? Math.round((new Date(d) - Date.now()) / 86400000) : null; }

function InfoRow({ label, value }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ width: 140, fontSize: 11, fontWeight: 700, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '.5px', flexShrink: 0, paddingTop: 1 }}>{label}</div>
      <div style={{ fontSize: 13, color: 'var(--text1)' }}>{value}</div>
    </div>
  );
}

export default function AssetProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();

  const [asset,     setAsset]     = useState(null);
  const [employees, setEmployees] = useState([]);
  const [allAssets, setAllAssets] = useState([]);
  const [history,   setHistory]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [err,       setErr]       = useState(null);

  const [modal,        setModal]        = useState(null);
  const [form,         setForm]         = useState(null);
  const [assignEmpId,  setAssignEmpId]  = useState('');
  const [retireReason, setRetireReason] = useState('');
  const [saving,       setSaving]       = useState(false);
  const [formError,    setFormError]    = useState('');
  const [qrOpen,       setQrOpen]       = useState(false);

  useEffect(() => {
    Promise.all([api.getById(id), listEmployees(), api.list(), api.history(id)])
      .then(([a, emps, assets, hist]) => { setAsset(a); setEmployees(emps ?? []); setAllAssets(assets ?? []); setHistory(hist ?? []); })
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const reloadHistory = () => api.history(id).then(h => setHistory(h ?? [])).catch(() => {});

  function openEdit() {
    setForm({
      name: asset.name, asset_type: asset.asset_type, subcategory: asset.subcategory ?? '',
      serial_number: asset.serial_number ?? '', model: asset.model ?? '',
      condition: asset.condition ?? 'Good', location: asset.location ?? '',
      purchase_date: asset.purchase_date ? asset.purchase_date.slice(0, 10) : '',
      purchase_cost: asset.purchase_cost ?? '',
      purchased_by: asset.purchased_by ?? '',
      warranty_expires_at: asset.warranty_expires_at ? asset.warranty_expires_at.slice(0, 10) : '',
    });
    setFormError(''); setModal('edit');
  }

  function openAssign() { setAssignEmpId(''); setFormError(''); setModal('assign'); }
  function openRetire() { setRetireReason(''); setFormError(''); setModal('retire'); }
  function closeModal() { setModal(null); }

  async function handleSave() {
    if (!form.name.trim() || !form.asset_type) { setFormError('Name and type are required.'); return; }
    setSaving(true); setFormError('');
    try {
      const p = { ...form, purchase_cost: form.purchase_cost || null, purchase_date: form.purchase_date || null, purchased_by: form.purchased_by?.trim() || null, subcategory: form.subcategory || null, warranty_expires_at: form.warranty_expires_at || null };
      const updated = await api.update(id, p);
      setAsset(updated); closeModal();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleAssign() {
    if (!assignEmpId) { setFormError('Select an option.'); return; }
    setSaving(true); setFormError('');
    try {
      const updated = assignEmpId === '__UNASSIGN__' ? await api.unassign(id) : await api.assign(id, assignEmpId);
      setAsset(updated); reloadHistory(); closeModal();
    } catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleRetire() {
    if (!retireReason) { setFormError('Select a reason.'); return; }
    setSaving(true); setFormError('');
    try { const updated = await api.retire(id); setAsset(updated); closeModal(); }
    catch (e) { setFormError(e.message); }
    finally { setSaving(false); }
  }

  async function handleRestore() {
    const ok = await confirm({ title: 'Restore asset', message: `Restore "${asset.name}" to the available pool?`, confirmLabel: 'Restore' });
    if (!ok) return;
    try { const updated = await api.restore(id); setAsset(updated); }
    catch (e) { alert(e.message); }
  }

  async function handleRepair() {
    const ok = await confirm({
      title: 'Send for repair',
      message: asset.assigned_to
        ? `Send "${asset.name}" for repair? It will be released from its current holder and marked out of service until it returns.`
        : `Send "${asset.name}" for repair? It will be marked out of service until it returns.`,
      confirmLabel: 'Send for repair',
    });
    if (!ok) return;
    try { const updated = await api.repair(id); setAsset(updated); reloadHistory(); }
    catch (e) { alert(e.message); }
  }

  async function handleReturnFromRepair() {
    const ok = await confirm({ title: 'Return from repair', message: `Mark "${asset.name}" repaired and return it to the available pool?`, confirmLabel: 'Return to pool' });
    if (!ok) return;
    try { const updated = await api.returnFromRepair(id); setAsset(updated); }
    catch (e) { alert(e.message); }
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text2)' }}>Loading…</div>;
  if (err)     return <div style={{ padding: 32, color: '#b91c1c' }}>{err}</div>;
  if (!asset)  return null;

  const assignee  = asset.assigned_to ? employees.find(e => e.id === asset.assigned_to) : null;
  const wDays     = daysUntil(asset.warranty_expires_at);
  const warnColor = wDays !== null && wDays < 0 ? '#991b1b' : wDays !== null && wDays <= 30 ? '#92400e' : wDays !== null && wDays <= 90 ? '#854d0e' : 'var(--text1)';
  const isRetired = asset.status === 'RETIRED';
  const isRepair  = asset.status === 'REPAIR';
  // Only offer employees who don't already hold an active device.
  const employeesWithDevice = new Set(
    allAssets.filter(a => a.assigned_to && a.status !== 'RETIRED').map(a => a.assigned_to)
  );
  const activeEmps = employees.filter(e => e.status === 'ACTIVE' && !employeesWithDevice.has(e.id));

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }}>

      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <button className="btn btn-ghost" onClick={() => navigate('/assets')}>
          <i className="ti ti-arrow-left" /> Back to Assets
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={() => setQrOpen(true)}>
            <i className="ti ti-qrcode" /> QR Code
          </button>
          {isRetired ? (
            <button className="btn btn-ghost" onClick={handleRestore}>
              <i className="ti ti-arrow-back-up" /> Restore
            </button>
          ) : isRepair ? (
            <>
              <button className="btn btn-ghost" onClick={handleReturnFromRepair}>
                <i className="ti ti-arrow-back-up" /> Return from Repair
              </button>
              <button className="btn btn-ghost" style={{ color: '#b91c1c' }} onClick={openRetire}>
                <i className="ti ti-archive" /> Retire
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost" onClick={openAssign}>
                <i className={`ti ${asset.assigned_to ? 'ti-arrows-exchange' : 'ti-user-plus'}`} />
                {asset.assigned_to ? 'Reassign' : 'Assign'}
              </button>
              <button className="btn btn-ghost" onClick={handleRepair}>
                <i className="ti ti-tools" /> Send for Repair
              </button>
              <button className="btn btn-ghost" style={{ color: '#b91c1c' }} onClick={openRetire}>
                <i className="ti ti-archive" /> Retire
              </button>
            </>
          )}
          <button className="btn btn-primary" onClick={openEdit}>
            <i className="ti ti-pencil" /> Edit Asset
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="section" style={{ marginBottom: 16 }}>
        <div style={{ padding: '24px', display: 'flex', alignItems: 'flex-start', gap: 20 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 12, flexShrink: 0,
            background: 'var(--primary-soft)', color: 'var(--primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28,
          }}>
            <i className={`ti ${asset.asset_type === 'Laptop' || asset.asset_type === 'Desktop' ? 'ti-device-laptop' : asset.asset_type === 'Monitor' ? 'ti-device-desktop' : asset.asset_type === 'Phone' ? 'ti-device-mobile' : asset.asset_type === 'Tablet' ? 'ti-device-tablet' : asset.asset_type === 'Printer' ? 'ti-printer' : asset.asset_type === 'Network' ? 'ti-router' : 'ti-package'}`} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text1)' }}>{asset.name}</div>
              <Badge value={asset.status} />
            </div>
            {asset.model && <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 3 }}>{asset.model}</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <span className="chip"><i className="ti ti-tag" style={{ fontSize: 11 }} /> {asset.asset_type}</span>
              {asset.subcategory && <span className="chip" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>{asset.subcategory}</span>}
              {asset.location && <span className="chip"><i className="ti ti-building" style={{ fontSize: 11 }} /> {asset.location}</span>}
              {asset.condition && (
                <span className={`badge ${asset.condition === 'Good' || asset.condition === 'New' ? 'badge-green' : asset.condition === 'Fair' ? 'badge-amber' : 'badge-red'}`}>
                  {asset.condition}
                </span>
              )}
              {asset.serial_number && <span style={{ fontSize: 11, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--text2)', alignSelf: 'center' }}>{asset.serial_number}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Two-column */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>

        {/* Asset details */}
        <div className="section">
          <div className="section-header">
            <i className="ti ti-info-circle" style={{ color: 'var(--primary)', fontSize: 15 }} />
            <div className="section-title">Asset Details</div>
          </div>
          <div style={{ padding: '0 20px 16px' }}>
            <InfoRow label="Type"         value={asset.asset_type} />
            <InfoRow label="Subcategory"  value={asset.subcategory} />
            <InfoRow label="Model"        value={asset.model} />
            <InfoRow label="Serial No."   value={asset.serial_number
              ? <span style={{ fontFamily: "'IBM Plex Mono',monospace" }}>{asset.serial_number}</span>
              : null} />
            <InfoRow label="Condition"    value={asset.condition} />
            <InfoRow label="Location"     value={asset.location} />
            <InfoRow label="Purchase Date" value={asset.purchase_date ? asset.purchase_date.slice(0, 10) : null} />
            <InfoRow label="Cost"         value={asset.purchase_cost ? `€${Number(asset.purchase_cost).toLocaleString()}` : null} />
            <InfoRow label="Purchased By" value={asset.purchased_by} />
            <InfoRow label="Warranty"     value={asset.warranty_expires_at
              ? <span style={{ color: warnColor, fontFamily: "'IBM Plex Mono',monospace" }}>
                  {asset.warranty_expires_at.slice(0, 10)}
                  {wDays !== null && wDays < 0 && ' · Expired'}
                  {wDays !== null && wDays >= 0 && wDays <= 30 && ` · ${wDays}d left ⚠`}
                  {wDays !== null && wDays > 30 && wDays <= 90 && ` · ${wDays}d left`}
                </span>
              : null} />
          </div>
        </div>

        {/* Assignment */}
        <div className="section">
          <div className="section-header">
            <i className="ti ti-user-check" style={{ color: 'var(--primary)', fontSize: 15 }} />
            <div className="section-title">Assignment</div>
          </div>
          <div style={{ padding: '0 20px 16px' }}>
            {assignee ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, flexShrink: 0 }}>
                    {(assignee.first_name?.[0] ?? assignee.full_name?.[0] ?? '?').toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{assignee.full_name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>{assignee.job_title ?? assignee.email}</div>
                  </div>
                </div>
                <InfoRow label="Email"      value={assignee.email} />
                <InfoRow label="Department" value={assignee.department} />
                <InfoRow label="Location"   value={assignee.work_location} />
                <div style={{ marginTop: 14 }}>
                  <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => navigate(`/employees/${assignee.id}`)}>
                    <i className="ti ti-external-link" /> View Employee Profile
                  </button>
                </div>
              </>
            ) : (
              <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text2)' }}>
                <i className="ti ti-user-off" style={{ fontSize: 28, display: 'block', marginBottom: 8, opacity: 0.5 }} />
                <div style={{ fontSize: 13 }}>Not assigned to anyone</div>
                {!isRetired && (
                  <button className="btn btn-primary" style={{ marginTop: 14, fontSize: 12 }} onClick={openAssign}>
                    <i className="ti ti-user-plus" /> Assign Now
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* QR Code */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-qrcode" style={{ color: 'var(--primary)', fontSize: 15 }} />
          <div className="section-title">QR Code</div>
        </div>
        <div style={{ padding: '16px 20px 20px', display: 'flex', alignItems: 'center', gap: 24 }}>
          <a href={`/device/${asset.id}`} target="_blank" rel="noopener noreferrer">
            <img
              src={`${API_BASE}/api/public/asset/${asset.id}/qr.png`}
              alt="QR"
              style={{ width: 100, height: 100, borderRadius: 8, border: '1px solid var(--border)', display: 'block' }}
            />
          </a>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Scan to open device page</div>
            <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.6, marginBottom: 12 }}>
              No login required. Employees can scan this with any phone camera to view device details and raise issues.
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <a href={`${API_BASE}/api/public/asset/${asset.id}/qr.png`} download={`${asset.name.replace(/\s+/g, '-')}-qr.png`}
                className="btn btn-ghost" style={{ fontSize: 12, textDecoration: 'none' }}>
                <i className="ti ti-download" /> Download PNG
              </a>
              <a href={`/device/${asset.id}`} target="_blank" rel="noopener noreferrer"
                className="btn btn-primary" style={{ fontSize: 12, textDecoration: 'none' }}>
                <i className="ti ti-external-link" /> Open Device Page
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Custody history — every person who has held this asset, newest first */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-history" style={{ color: 'var(--primary)', fontSize: 15 }} />
          <div className="section-title">Custody History</div>
          <div className="section-sub">Who has held this asset over time</div>
        </div>
        <div style={{ padding: '8px 20px 18px' }}>
          {history.length === 0 ? (
            <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text2)', fontSize: 13 }}>
              <i className="ti ti-history-off" style={{ fontSize: 26, display: 'block', marginBottom: 8, opacity: 0.5 }} />
              This asset has never been assigned.
            </div>
          ) : (
            <div style={{ position: 'relative' }}>
              {history.map((h, i) => {
                const current = !h.unassigned_at;
                const fmt = (d) => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
                const span = `${fmt(h.assigned_at)} → ${current ? 'present' : fmt(h.unassigned_at)}`;
                return (
                  <div key={h.id} style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '12px 0', borderBottom: i < history.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <div style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0, background: current ? 'var(--primary)' : 'var(--border)', color: current ? '#fff' : 'var(--text2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>
                      {(h.employee_name?.[0] ?? '?').toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {h.employee_id ? (
                          <button onClick={() => navigate(`/employees/${h.employee_id}`)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontWeight: 700, fontSize: 13.5, color: 'var(--text1)' }}>
                            {h.employee_name ?? 'Unknown'}
                          </button>
                        ) : (
                          <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text2)' }}>{h.employee_name ?? 'Removed employee'}</span>
                        )}
                        {current && <span className="badge badge-green" style={{ fontSize: 10 }}>Current holder</span>}
                        {h.employee_department && <span style={{ fontSize: 11, color: 'var(--text2)' }}>· {h.employee_department}</span>}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 3, fontFamily: "'IBM Plex Mono',monospace" }}>{span}</div>
                      {h.note && <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4, fontStyle: 'italic' }}>{h.note}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Modals ── */}

      {/* Edit */}
      {modal === 'edit' && form && (
        <Modal title="Edit Asset" onClose={closeModal}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-row">
              <div className="form-group"><label>Name *</label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
              <div className="form-group">
                <label>Type *</label>
                <select value={form.asset_type} onChange={e => setForm(f => ({ ...f, asset_type: e.target.value, subcategory: '' }))}>
                  <option value="">Select type…</option>
                  {ASSET_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            {form.asset_type === 'Accessory' && (
              <div className="form-group">
                <label>Accessory Type</label>
                <select value={form.subcategory} onChange={e => setForm(f => ({ ...f, subcategory: e.target.value }))}>
                  <option value="">Select accessory…</option>
                  {ACCESSORY_SUBTYPES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            )}
            <div className="form-row">
              <div className="form-group"><label>Serial Number</label><input value={form.serial_number} onChange={e => setForm(f => ({ ...f, serial_number: e.target.value }))} /></div>
              <div className="form-group"><label>Model</label><input value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} /></div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Condition</label>
                <select value={form.condition} onChange={e => setForm(f => ({ ...f, condition: e.target.value }))}>
                  {CONDITIONS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Office</label>
                <select value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))}>
                  <option value="">Select office…</option>
                  {OFFICES.map(o => <option key={o}>{o}</option>)}
                  {form.location && !OFFICES.includes(form.location) && <option value={form.location}>{form.location}</option>}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Purchase Date</label><input type="date" value={form.purchase_date} onChange={e => setForm(f => ({ ...f, purchase_date: e.target.value }))} /></div>
              <div className="form-group"><label>Purchase Cost (€)</label><input type="number" value={form.purchase_cost} onChange={e => setForm(f => ({ ...f, purchase_cost: e.target.value }))} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Purchased By</label><input value={form.purchased_by} onChange={e => setForm(f => ({ ...f, purchased_by: e.target.value }))} /></div>
              <div className="form-group"><label>Warranty Expires</label><input type="date" value={form.warranty_expires_at} onChange={e => setForm(f => ({ ...f, warranty_expires_at: e.target.value }))} /></div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</button>
          </div>
        </Modal>
      )}

      {/* Assign */}
      {modal === 'assign' && (
        <Modal title={`${asset.assigned_to ? 'Reassign' : 'Assign'} — ${asset.name}`} onClose={closeModal}>
          <div className="modal-body">
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Assign to Employee</label>
              <select value={assignEmpId} onChange={e => setAssignEmpId(e.target.value)}>
                <option value="">Select employee…</option>
                {asset.assigned_to && <option value="__UNASSIGN__">— Unassign · return to available —</option>}
                {activeEmps.map(e => <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
            <button className="btn btn-primary" onClick={handleAssign} disabled={saving}>
              {saving ? 'Saving…' : assignEmpId === '__UNASSIGN__' ? 'Make Available' : 'Assign Asset'}
            </button>
          </div>
        </Modal>
      )}

      {/* Retire */}
      {modal === 'retire' && (
        <Modal title="Retire Asset" onClose={closeModal}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', marginBottom: 14, lineHeight: 1.6 }}>
              Retire <strong>{asset.name}</strong>? This marks the asset as end-of-life.
            </p>
            {formError && <div className="field-error" style={{ marginBottom: 14 }}>{formError}</div>}
            <div className="form-group">
              <label>Reason *</label>
              <select value={retireReason} onChange={e => setRetireReason(e.target.value)}>
                <option value="">Select reason…</option>
                {RETIRE_REASONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={closeModal}>Cancel</button>
            <button className="btn btn-danger" onClick={handleRetire} disabled={saving}>{saving ? 'Retiring…' : 'Retire Asset'}</button>
          </div>
        </Modal>
      )}

      {/* QR modal */}
      {qrOpen && (
        <Modal title={`QR Code — ${asset.name}`} onClose={() => setQrOpen(false)}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
            <img src={`${API_BASE}/api/public/asset/${asset.id}/qr.png`} alt="QR" style={{ width: 220, height: 220, borderRadius: 8, border: '1px solid var(--border)' }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{asset.name}</div>
              {asset.serial_number && <div style={{ fontSize: 11, color: 'var(--text2)', fontFamily: "'IBM Plex Mono',monospace" }}>{asset.serial_number}</div>}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <a href={`${API_BASE}/api/public/asset/${asset.id}/qr.png`} download={`${asset.name.replace(/\s+/g, '-')}-qr.png`}
                className="btn btn-ghost" style={{ fontSize: 12, textDecoration: 'none' }}>
                <i className="ti ti-download" /> Download PNG
              </a>
              <a href={`/device/${asset.id}`} target="_blank" rel="noopener noreferrer"
                className="btn btn-primary" style={{ fontSize: 12, textDecoration: 'none' }}>
                <i className="ti ti-external-link" /> Open Device Page
              </a>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setQrOpen(false)}>Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
