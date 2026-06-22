import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, Label, Input, Button, Alert } from '@heroui/react';
import * as auth from '../../api/auth.js';
import murzilliLogo from '../../assets/murzilli-logo.svg';

export default function ForgotPasswordPage() {
  const [email, setEmail]   = useState('');
  const [sent, setSent]     = useState(false);
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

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
      <Card className="w-full max-w-[400px] p-10">
        <div className="login-logo">
          <img src={murzilliLogo} alt="Murzilli Consulting" className="login-logo-img" />
          <div><div className="login-sub">Reset your password</div></div>
        </div>

        {sent ? (
          <div className="text-center py-2">
            <i className="ti ti-mail-check text-[40px] text-[var(--accent)]" />
            <p className="text-sm font-bold my-3">Check your inbox</p>
            <p className="text-xs text-[var(--muted)] mb-4 leading-relaxed">
              If <strong>{email}</strong> is registered, you'll receive a reset link shortly. It expires in 1 hour.
            </p>
            <Button variant="primary" fullWidth onPress={() => navigate('/login')}>
              <i className="ti ti-arrow-left" /> Back to Sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error && <Alert variant="danger" className="mb-1">{error}</Alert>}
            <p className="text-xs text-[var(--muted)] leading-relaxed m-0">
              Enter your work email and we'll send you a link to reset your password.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Work Email</Label>
              <Input id="email" type="email" placeholder="admin@company.com" value={email}
                onChange={e => setEmail(e.target.value)} required autoFocus />
            </div>
            <Button type="submit" variant="primary" isDisabled={loading} fullWidth className="mt-2">
              {loading ? 'Sending…' : <><i className="ti ti-send" /> Send Reset Link</>}
            </Button>
            <div className="text-center mt-2">
              <Link to="/login" className="text-xs text-[var(--muted)] no-underline">
                <i className="ti ti-arrow-left text-[11px]" /> Back to Sign in
              </Link>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
