import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Card, Label, Input, Button, Alert,
  InputGroupRoot, InputGroupInput, InputGroupSuffix,
} from '@heroui/react';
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
      <Card className="w-full max-w-[400px] p-10">
        <div className="login-logo">
          <img src={murzilliLogo} alt="Murzilli Consulting" className="login-logo-img" />
          <div><div className="login-sub">Choose a new password</div></div>
        </div>

        {!token ? (
          <Alert variant="danger">
            This link is missing its reset token. Please use the link from your reset email.
          </Alert>
        ) : done ? (
          <div className="text-center py-2">
            <i className="ti ti-circle-check text-[40px] text-[var(--success)]" />
            <p className="text-sm font-bold my-3">Password updated!</p>
            <p className="text-xs text-[var(--muted)] mb-4">Your password has been changed. You can now sign in.</p>
            <Button variant="primary" fullWidth onPress={() => navigate('/login')}>
              <i className="ti ti-login" /> Go to Sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error && <Alert variant="danger" className="mb-1">{error}</Alert>}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">New Password</Label>
              <InputGroupRoot fullWidth>
                <InputGroupInput id="password" type={showPass ? 'text' : 'password'} placeholder="Min 8 characters"
                  value={password} onChange={e => setPassword(e.target.value)} required autoFocus />
                <InputGroupSuffix>
                  <button type="button" onClick={() => setShowPass(s => !s)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="bg-transparent border-0 cursor-pointer text-[var(--muted)] text-base">
                    <i className={`ti ${showPass ? 'ti-eye-off' : 'ti-eye'}`} />
                  </button>
                </InputGroupSuffix>
              </InputGroupRoot>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirm">Confirm Password</Label>
              <Input id="confirm" type={showPass ? 'text' : 'password'} placeholder="Re-enter password"
                value={confirm} onChange={e => setConfirm(e.target.value)} required />
            </div>
            <Button type="submit" variant="primary" isDisabled={loading} fullWidth className="mt-2">
              {loading ? 'Saving…' : <><i className="ti ti-lock" /> Set New Password</>}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
