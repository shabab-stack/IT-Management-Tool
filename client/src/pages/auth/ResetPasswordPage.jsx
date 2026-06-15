import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as auth from '../../api/auth.js';
import murzilliLogo from '../../assets/murzilli-logo.svg';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError]       = useState('');
  const [done, setDone]         = useState(false);
  const [loading, setLoading]   = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await auth.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err.message || 'Could not reset password. The link may have expired.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-root">
      <div className="login-card">
        <div className="login-logo">
          <img src={murzilliLogo} alt="Murzilli Consulting" className="login-logo-img" />
          <div>
            <div className="login-title">IT Manager</div>
            <div className="login-sub">Choose a new password</div>
          </div>
        </div>

        {!token ? (
          <div className="field-error">
            This link is missing its reset token. Please use the link from your reset email.
          </div>
        ) : done ? (
          <div style={{ textAlign: 'center', padding: '8px 0' }}>
            <i className="ti ti-circle-check" style={{ fontSize: 40, color: '#16a34a' }} />
            <p style={{ fontSize: 14, fontWeight: 700, margin: '12px 0 6px' }}>Password updated!</p>
            <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 18 }}>
              Your password has been changed. You can now sign in.
            </p>
            <button className="btn btn-primary" style={{ width: '100%', minHeight: 42 }} onClick={() => navigate('/login')}>
              <i className="ti ti-login" /> Go to Sign in
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {error && <div className="field-error" style={{ marginBottom: 16 }}>{error}</div>}
            <div className="form-group">
              <label>New Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder="Min 8 characters"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  autoFocus
                  style={{ paddingRight: 40 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(s => !s)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text2)', fontSize: 16 }}
                >
                  <i className={`ti ${showPass ? 'ti-eye-off' : 'ti-eye'}`} />
                </button>
              </div>
            </div>
            <div className="form-group">
              <label>Confirm Password</label>
              <input
                type={showPass ? 'text' : 'password'}
                placeholder="Re-enter password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                required
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', marginTop: 8, minHeight: 42, fontSize: 13 }}
            >
              {loading ? 'Saving…' : <><i className="ti ti-lock" /> Set New Password</>}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
