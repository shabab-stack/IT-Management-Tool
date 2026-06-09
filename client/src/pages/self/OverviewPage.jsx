import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as self from '../../api/self.js';
import Modal from '../../components/common/Modal.jsx';
import { usePortal, PRIORITIES } from './shared.jsx';

export default function OverviewPage() {
  const navigate = useNavigate();
  const { employee, assets = [], tools = [], licenses = [], tickets = [], reload } = usePortal();

  const [request, setRequest] = useState(null);  // { kind } | null
  const [reqForm, setReqForm] = useState({ item: '', details: '', priority: 'MEDIUM' });
  const [profileOpen, setProfileOpen] = useState(false);
  const [profForm, setProfForm] = useState({ preferred_name: '', phone: '' });
  const [busy, setBusy] = useState(false);

  const openTickets = tickets.filter(t => !['RESOLVED', 'CLOSED'].includes(t.status)).length;

  async function submitRequest() {
    setBusy(true);
    try { await self.requestItem({ kind: request.kind, ...reqForm }); setRequest(null); reload(); navigate('/my/tickets'); }
    catch (e) { alert(e.message); }
    finally { setBusy(false); }
  }

  async function saveProfile() {
    setBusy(true);
    try { await self.updateProfile(profForm); setProfileOpen(false); reload(); }
    catch (e) { alert(e.message); }
    finally { setBusy(false); }
  }

  const steps = [
    { label: 'Account activated', done: true },
    { label: 'Device assigned', done: assets.length > 0 },
    { label: 'Device acknowledged', done: assets.length > 0 && assets.every(a => a.acknowledged) },
    { label: 'Tools provisioned', done: tools.length > 0 },
    { label: 'M365 license', done: licenses.length > 0 },
    { label: 'Profile completed', done: !!employee.phone },
  ];
  const doneCount = steps.filter(s => s.done).length;

  return (
    <div>
      <div className="stats-row">
        <Stat label="My Devices" value={assets.length} />
        <Stat label="My Tools" value={tools.length} />
        <Stat label="M365 Licenses" value={licenses.length} />
        <Stat label="Open Tickets" value={openTickets} />
      </div>

      {/* Profile */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-id-badge-2" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">{employee.preferred_name || employee.full_name}</div>
          <div className="section-sub">{employee.department || 'No department'} · {employee.email}{employee.phone ? ` · ${employee.phone}` : ''}</div>
          <div className="section-actions">
            <button className="btn btn-ghost" style={{ fontSize: 11 }}
              onClick={() => { setProfForm({ preferred_name: employee.preferred_name ?? '', phone: employee.phone ?? '' }); setProfileOpen(true); }}>
              <i className="ti ti-edit" /> Edit profile
            </button>
          </div>
        </div>
      </div>

      {/* Onboarding checklist */}
      {doneCount < steps.length && (
        <div className="section">
          <div className="section-header">
            <i className="ti ti-checklist" style={{ color: 'var(--primary)', fontSize: 16 }} />
            <div className="section-title">Getting set up</div>
            <div className="section-sub">{doneCount}/{steps.length} complete</div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, padding: '14px 18px' }}>
            {steps.map(s => (
              <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: s.done ? 'var(--text1)' : 'var(--text2)' }}>
                <i className={`ti ${s.done ? 'ti-circle-check-filled' : 'ti-circle'}`} style={{ color: s.done ? '#16a34a' : 'var(--text2)', fontSize: 16 }} />
                {s.label}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick actions */}
      <div className="section">
        <div className="section-header">
          <i className="ti ti-wand" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Quick actions</div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, padding: '14px 18px' }}>
          <button className="btn btn-ghost" onClick={() => { setReqForm({ item: '', details: '', priority: 'MEDIUM' }); setRequest({ kind: 'HARDWARE' }); }}>
            <i className="ti ti-device-laptop" /> Request Equipment
          </button>
          <button className="btn btn-ghost" onClick={() => { setReqForm({ item: '', details: '', priority: 'MEDIUM' }); setRequest({ kind: 'SOFTWARE' }); }}>
            <i className="ti ti-apps" /> Request Software
          </button>
          <button className="btn btn-ghost" onClick={() => navigate('/my/tickets')}>
            <i className="ti ti-ticket" /> Support Tickets
          </button>
        </div>
      </div>

      {/* Request modal */}
      {request && (
        <Modal title={request.kind === 'HARDWARE' ? 'Request Equipment' : 'Request Software'} onClose={() => setRequest(null)}>
          <div className="modal-body">
            <div className="form-group">
              <label>{request.kind === 'HARDWARE' ? 'What equipment do you need?' : 'Which software / app?'} *</label>
              <input value={reqForm.item} onChange={e => setReqForm(f => ({ ...f, item: e.target.value }))}
                     placeholder={request.kind === 'HARDWARE' ? 'e.g. Second monitor, docking station' : 'e.g. Adobe Photoshop, Figma'} />
            </div>
            <div className="form-group">
              <label>Why do you need it?</label>
              <textarea rows={3} value={reqForm.details} onChange={e => setReqForm(f => ({ ...f, details: e.target.value }))}
                        placeholder="A short justification helps IT approve faster…" style={{ resize: 'vertical' }} />
            </div>
            <div className="form-group">
              <label>Priority</label>
              <select value={reqForm.priority} onChange={e => setReqForm(f => ({ ...f, priority: e.target.value }))}>
                {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setRequest(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={submitRequest} disabled={busy || !reqForm.item.trim()}>
              {busy ? 'Sending…' : 'Submit Request'}
            </button>
          </div>
        </Modal>
      )}

      {/* Edit profile modal */}
      {profileOpen && (
        <Modal title="Edit my profile" onClose={() => setProfileOpen(false)}>
          <div className="modal-body">
            <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 14 }}>
              Name, email and department are managed by IT. You can update these:
            </p>
            <div className="form-group">
              <label>Preferred name</label>
              <input value={profForm.preferred_name} onChange={e => setProfForm(f => ({ ...f, preferred_name: e.target.value }))} placeholder="What should we call you?" />
            </div>
            <div className="form-group">
              <label>Phone</label>
              <input value={profForm.phone} onChange={e => setProfForm(f => ({ ...f, phone: e.target.value }))} placeholder="+36 …" />
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setProfileOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={saveProfile} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}
