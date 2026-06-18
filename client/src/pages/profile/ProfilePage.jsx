import { useState, useEffect } from 'react';
import { useAuth } from '../../store/authStore.jsx';
import * as self from '../../api/self.js';

const LOCATIONS  = ['London', 'Dubai', 'Budapest', 'Lahore', 'Remote'];
const IT_TITLES  = ['IT Admin', 'IT Manager', 'Systems Administrator', 'Network Engineer', 'Support Engineer', 'Security Analyst', 'DevOps Engineer', 'Help Desk Technician'];

function Msg({ msg }) {
  if (!msg) return null;
  const ok = msg.type === 'ok';
  return (
    <div style={{
      padding: '8px 12px', borderRadius: 6, fontSize: 12, marginBottom: 14,
      background: ok ? '#f0fdf4' : '#fef2f2',
      color: ok ? '#15803d' : '#b91c1c',
      border: `1px solid ${ok ? '#bbf7d0' : '#fecaca'}`,
    }}>
      <i className={`ti ${ok ? 'ti-circle-check' : 'ti-alert-circle'}`} style={{ marginRight: 6 }} />
      {msg.text}
    </div>
  );
}

export default function ProfilePage() {
  const { user, patchUser } = useAuth();
  const isEmployee = user?.role === 'READ_ONLY';

  const [nameForm,  setNameForm]  = useState({ full_name: user?.full_name ?? '' });
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMsg,   setNameMsg]   = useState(null);

  // Employee profile (READ_ONLY)
  const [profForm,   setProfForm]   = useState({ preferred_name: '', phone: '', work_location: '', job_title: '' });
  const [profLoaded, setProfLoaded] = useState(false);
  const [profSaving, setProfSaving] = useState(false);
  const [profMsg,    setProfMsg]    = useState(null);

  // IT staff profile (non-READ_ONLY)
  const [staffForm,   setStaffForm]   = useState({ phone: '', work_location: '', job_title: '' });
  const [staffLoaded, setStaffLoaded] = useState(false);
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffMsg,    setStaffMsg]    = useState(null);

  const [pwForm,   setPwForm]   = useState({ current: '', next: '', confirm: '' });
  const [showPw,   setShowPw]   = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg,    setPwMsg]    = useState(null);

  useEffect(() => {
    if (!isEmployee) return;
    self.getPortal().then(data => {
      if (data.employee) {
        setProfForm({
          preferred_name: data.employee.preferred_name ?? '',
          phone:          data.employee.phone ?? '',
          work_location:  data.employee.work_location ?? '',
          job_title:      data.employee.job_title ?? '',
        });
      }
    }).finally(() => setProfLoaded(true));
  }, [isEmployee]);

  useEffect(() => {
    if (isEmployee) return;
    self.getStaffProfile().then(data => {
      if (data) {
        setStaffForm({
          phone:         data.phone         ?? '',
          work_location: data.work_location ?? '',
          job_title:     data.job_title     ?? '',
        });
      }
    }).finally(() => setStaffLoaded(true));
  }, [isEmployee]);

  async function saveName(e) {
    e.preventDefault();
    if (!nameForm.full_name.trim()) return;
    setNameSaving(true); setNameMsg(null);
    try {
      const updated = await self.updateUser({ full_name: nameForm.full_name.trim() });
      // Update the displayed name locally — no token refresh, so this can't log you out.
      patchUser({ full_name: updated.full_name });
      setNameMsg({ type: 'ok', text: 'Display name updated.' });
    } catch (err) {
      setNameMsg({ type: 'err', text: err.message || 'Failed to update name.' });
    } finally {
      setNameSaving(false);
    }
  }

  async function saveProfile(e) {
    e.preventDefault();
    setProfSaving(true); setProfMsg(null);
    try {
      await self.updateProfile({ ...profForm, work_location: profForm.work_location || null });
      setProfMsg({ type: 'ok', text: 'Profile updated.' });
    } catch (err) {
      setProfMsg({ type: 'err', text: err.message || 'Failed to update profile.' });
    } finally {
      setProfSaving(false);
    }
  }

  async function saveStaffProfile(e) {
    e.preventDefault();
    setStaffSaving(true); setStaffMsg(null);
    try {
      await self.updateStaffProfile({
        phone:         staffForm.phone.trim() || null,
        work_location: staffForm.work_location || null,
        job_title:     staffForm.job_title.trim() || null,
      });
      setStaffMsg({ type: 'ok', text: 'Profile updated.' });
    } catch (err) {
      setStaffMsg({ type: 'err', text: err.message || 'Failed to update profile.' });
    } finally {
      setStaffSaving(false);
    }
  }

  async function savePw(e) {
    e.preventDefault();
    setPwMsg(null);
    if (pwForm.next.length < 8) { setPwMsg({ type: 'err', text: 'New password must be at least 8 characters.' }); return; }
    if (pwForm.next !== pwForm.confirm) { setPwMsg({ type: 'err', text: 'Passwords do not match.' }); return; }
    setPwSaving(true);
    try {
      await self.changePassword({ current_password: pwForm.current, new_password: pwForm.next });
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setPwMsg({ type: 'err', text: err.message || 'Failed to update password.' });
    } finally {
      setPwSaving(false);
    }
  }

  const initials = user?.full_name
    ? user.full_name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : (user?.email?.[0] ?? '?').toUpperCase();

  return (
    <div style={{ maxWidth: 600, margin: '0 auto' }}>

      {/* Header */}
      <div className="section" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '24px' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: 'var(--primary)', color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24, fontWeight: 800, flexShrink: 0,
          }}>
            {initials}
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text1)', lineHeight: 1.2 }}>
              {user?.full_name || user?.email}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 3 }}>{user?.email}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              <span className="chip">{user?.role?.replace(/_/g, ' ')}</span>
              {!isEmployee && staffLoaded && staffForm.job_title && (
                <span className="chip" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                  {staffForm.job_title}
                </span>
              )}
              {!isEmployee && staffLoaded && staffForm.work_location && (
                <span className="chip">
                  <i className="ti ti-map-pin" style={{ fontSize: 11, marginRight: 3 }} />
                  {staffForm.work_location}
                </span>
              )}
              {isEmployee && profLoaded && profForm.work_location && (
                <span className="chip">
                  <i className="ti ti-map-pin" style={{ fontSize: 11, marginRight: 3 }} />
                  {profForm.work_location}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Display name */}
      <div className="section" style={{ marginBottom: 16 }}>
        <div className="section-header" style={{marginBottom: 16}}>
          <i className="ti ti-user" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Display Name</div>
        </div>
        <div style={{ padding: '0 24px 20px' }}>
          <form onSubmit={saveName}>
            <Msg msg={nameMsg} />
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label>Full Name</label>
              <input
                value={nameForm.full_name}
                onChange={e => setNameForm({ full_name: e.target.value })}
                placeholder="Your full name"
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={nameSaving}>
              {nameSaving ? 'Saving…' : 'Save Name'}
            </button>
          </form>
        </div>
      </div>

      {/* Employee profile fields (READ_ONLY only) */}
      {isEmployee && profLoaded && (
        <div className="section" style={{ marginBottom: 16 }}>
          <div className="section-header" style={{marginBottom: 16}}>
            <i className="ti ti-id-badge" style={{ color: 'var(--primary)', fontSize: 16 }} />
            <div className="section-title">My Profile</div>
          </div>
          <div style={{ padding: '0 24px 20px' }}>
            <form onSubmit={saveProfile}>
              <Msg msg={profMsg} />
              <div className="form-row">
                <div className="form-group">
                  <label>Preferred Name</label>
                  <input
                    value={profForm.preferred_name}
                    onChange={e => setProfForm(f => ({ ...f, preferred_name: e.target.value }))}
                    placeholder="e.g. Alex"
                  />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input
                    value={profForm.phone}
                    onChange={e => setProfForm(f => ({ ...f, phone: e.target.value }))}
                    placeholder="+44 7xxx xxxxxx"
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label>Work Location</label>
                  <select
                    value={profForm.work_location}
                    onChange={e => setProfForm(f => ({ ...f, work_location: e.target.value }))}
                  >
                    <option value="">— Not set —</option>
                    {LOCATIONS.map(l => <option key={l}>{l}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label>Role / Job title</label>
                  <input
                    value={profForm.job_title}
                    onChange={e => setProfForm(f => ({ ...f, job_title: e.target.value }))}
                    placeholder="e.g. Software Engineer"
                  />
                </div>
              </div>
              <button className="btn btn-primary" type="submit" disabled={profSaving}>
                {profSaving ? 'Saving…' : 'Save Profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* IT staff profile fields (non-READ_ONLY) */}
      {!isEmployee && staffLoaded && (
        <div className="section" style={{ marginBottom: 16 }}>
          <div className="section-header" style={{marginBottom: 16}}>
            <i className="ti ti-id-badge" style={{ color: 'var(--primary)', fontSize: 16 }} />
            <div className="section-title">My Details</div>
          </div>
          <div style={{ padding: '0 24px 20px' }}>
            <form onSubmit={saveStaffProfile}>
              <Msg msg={staffMsg} />
              <div className="form-row">
                <div className="form-group">
                  <label>Job Title</label>
                  <input
                    value={staffForm.job_title}
                    onChange={e => setStaffForm(f => ({ ...f, job_title: e.target.value }))}
                    placeholder="e.g. Systems Administrator"
                    list="it-titles-list"
                  />
                  <datalist id="it-titles-list">
                    {IT_TITLES.map(t => <option key={t} value={t} />)}
                  </datalist>
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input
                    value={staffForm.phone}
                    onChange={e => setStaffForm(f => ({ ...f, phone: e.target.value }))}
                    placeholder="+44 7xxx xxxxxx"
                  />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label>Work Location</label>
                <select
                  value={staffForm.work_location}
                  onChange={e => setStaffForm(f => ({ ...f, work_location: e.target.value }))}
                >
                  <option value="">— Not set —</option>
                  {LOCATIONS.map(l => <option key={l}>{l}</option>)}
                </select>
              </div>
              <button className="btn btn-primary" type="submit" disabled={staffSaving}>
                {staffSaving ? 'Saving…' : 'Save Details'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Change password */}
      <div className="section">
        <div className="section-header" style={{marginBottom: 16}}>
          <i className="ti ti-lock" style={{ color: 'var(--primary)', fontSize: 16 }} />
          <div className="section-title">Change Password</div>
        </div>
        <div style={{ padding: '0 24px 20px' }}>
          <form onSubmit={savePw}>
            <Msg msg={pwMsg} />
            <div className="form-group">
              <label>Current Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPw ? 'text' : 'password'}
                  placeholder="Your current password"
                  value={pwForm.current}
                  onChange={e => setPwForm(f => ({ ...f, current: e.target.value }))}
                  required
                  style={{ paddingRight: 40 }}
                />
                <button type="button" onClick={() => setShowPw(s => !s)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text2)', fontSize: 16 }}>
                  <i className={`ti ${showPw ? 'ti-eye-off' : 'ti-eye'}`} />
                </button>
              </div>
            </div>
            <div className="form-group">
              <label>New Password</label>
              <input
                type={showPw ? 'text' : 'password'}
                placeholder="Min 8 characters"
                value={pwForm.next}
                onChange={e => setPwForm(f => ({ ...f, next: e.target.value }))}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label>Confirm New Password</label>
              <input
                type={showPw ? 'text' : 'password'}
                placeholder="Re-enter new password"
                value={pwForm.confirm}
                onChange={e => setPwForm(f => ({ ...f, confirm: e.target.value }))}
                required
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={pwSaving}>
              {pwSaving ? 'Saving…' : <><i className="ti ti-lock" /> Update Password</>}
            </button>
          </form>
        </div>
      </div>

    </div>
  );
}
