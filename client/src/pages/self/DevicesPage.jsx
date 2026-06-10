import { useState } from 'react';
import * as self from '../../api/self.js';
import Modal from '../../components/common/Modal.jsx';
import Badge from '../../components/common/Badge.jsx';
import { usePortal, Empty, API_BASE, REPORT_PROBLEMS } from './shared.jsx';

export default function DevicesPage() {
  const { assets = [], reload } = usePortal();
  const [report, setReport] = useState(null);  // asset | null
  const [repForm, setRepForm] = useState({ problem: '', details: '' });
  const [busy, setBusy] = useState(false);

  function openReport(asset) { setReport(asset); setRepForm({ problem: '', details: '' }); }

  async function ackDevice(asset) {
    try { await self.acknowledgeAsset(asset.id); reload(); }
    catch (e) { alert(e.message); }
  }

  async function submitReport() {
    if (!repForm.problem) { alert('Please choose what’s wrong.'); return; }
    setBusy(true);
    try { await self.reportDevice(report.id, repForm); setReport(null); reload(); }
    catch (e) { alert(e.message); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="section">
        <div className="section-header">
          <i className="ti ti-device-laptop" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">My Devices</div>
          <div className="section-sub">{assets.length} assigned</div>
        </div>
        {assets.length === 0 ? (
          <Empty icon="ti-package-off" text="No devices assigned to you." />
        ) : (
          <div style={{ padding: '6px 0' }}>
            {assets.map(a => (
              <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
                <a href={`/device/${a.id}`} target="_blank" rel="noopener noreferrer" title="Open device page">
                  <img src={`${API_BASE}/api/public/asset/${a.id}/qr.png`} alt="QR"
                       style={{ width: 64, height: 64, borderRadius: 6, border: '1px solid var(--border)', display: 'block' }} />
                </a>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text1)' }}>{a.name}</div>
                  {a.model && <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 4 }}>{a.model}</div>}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="chip" style={{ fontSize: 10 }}>{a.asset_type}{a.subcategory ? ` · ${a.subcategory}` : ''}</span>
                    {a.serial_number && <span style={{ fontSize: 10, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--text2)' }}>{a.serial_number}</span>}
                    {a.location && <span style={{ fontSize: 10, color: 'var(--text2)' }}>{a.location}</span>}
                    {a.acknowledged
                      ? <span className="badge badge-green" style={{ fontSize: 9 }}>✓ Acknowledged</span>
                      : <span className="badge badge-amber" style={{ fontSize: 9 }}>Acknowledgement needed</span>}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 150, flexShrink: 0 }}>
                  {!a.acknowledged && (
                    <button className="btn btn-primary" style={{ fontSize: 10, padding: '6px 10px', width: '100%', justifyContent: 'center' }} onClick={() => ackDevice(a)}>
                      <i className="ti ti-check" /> Accept device
                    </button>
                  )}
                  <button className="btn btn-ghost" style={{ fontSize: 10, padding: '6px 10px', width: '100%', justifyContent: 'center' }} onClick={() => openReport(a)}>
                    <i className="ti ti-alert-triangle" /> Report a problem
                  </button>
                  <a className="btn btn-ghost" style={{ fontSize: 10, padding: '6px 10px', width: '100%', justifyContent: 'center', textDecoration: 'none' }}
                     href={`${API_BASE}/api/public/asset/${a.id}/qr.png`} download={`${a.name.replace(/\s+/g, '-')}-qr.png`}>
                    <i className="ti ti-download" /> Download QR
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {report && (
        <Modal title={`Report a problem — ${report.name}`} onClose={() => setReport(null)}>
          <div className="modal-body">
            <div className="form-group">
              <label>What’s wrong? *</label>
              <select value={repForm.problem} onChange={e => setRepForm(f => ({ ...f, problem: e.target.value }))}>
                <option value="">Select…</option>
                {REPORT_PROBLEMS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Details</label>
              <textarea rows={3} value={repForm.details} onChange={e => setRepForm(f => ({ ...f, details: e.target.value }))}
                        placeholder="Describe what happened…" style={{ resize: 'vertical' }} />
            </div>
            {repForm.problem === 'Lost / Stolen' && (
              <div className="field-error" style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' }}>
                This will be raised as <strong>high priority</strong> so IT can secure your accounts immediately.
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setReport(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={submitReport} disabled={busy}>{busy ? 'Submitting…' : 'Report Problem'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
