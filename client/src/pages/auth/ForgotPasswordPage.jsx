import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as auth from '../../api/auth.js';
import murzilliLogo from '../../assets/murzilli-logo.svg';

export default function ForgotPasswordPage() {
  const [email, setEmail]   = useState('');
  const [sent, setSent]     = useState(false);
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await auth.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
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
            <div className="login-sub">Reset your password</div>
          </div>
        </div>

        {sent ? (
          <div style={{ textAlign: 'center', padding: '8px 0' }}>
            <i className="ti ti-mail-check" style={{ fontSize: 40, color: 'var(--primary)' }} />
            <p style={{ fontSize: 14, fontWeight: 700, margin: '12px 0 6px' }}>Check your inbox</p>
            <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 18, lineHeight: 1.6 }}>
              If <strong>{email}</strong> is registered, you'll receive a reset link shortly. It expires in 1 hour.
            </p>
            <Link to="/login" className="btn btn-primary" style={{ display: 'block', textAlign: 'center', minHeight: 42, lineHeight: '42px', padding: 0, textDecoration: 'none' }}>
              <i className="ti ti-arrow-left" /> Back to Sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {error && <div className="field-error" style={{ marginBottom: 16 }}>{error}</div>}
            <p style={{ fontSize: 12, color: 'var(--text2)', marginTop: 0, marginBottom: 18, lineHeight: 1.6 }}>
              Enter your work email and we'll send you a link to reset your password.
            </p>
            <div className="form-group">
              <label>Work Email</label>
              <input
                type="email"
                placeholder="admin@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', marginTop: 8, minHeight: 42, fontSize: 13 }}
            >
              {loading ? 'Sending…' : <><i className="ti ti-send" /> Send Reset Link</>}
            </button>
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <Link to="/login" style={{ fontSize: 12, color: 'var(--text2)', textDecoration: 'none' }}>
                <i className="ti ti-arrow-left" style={{ fontSize: 11 }} /> Back to Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
