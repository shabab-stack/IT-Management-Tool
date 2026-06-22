import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Card, Label, Input, Button, Alert,
  InputGroupRoot, InputGroupInput, InputGroupSuffix,
} from '@heroui/react';
import { useAuth } from '../../store/authStore.jsx';
import murzilliLogo from '../../assets/murzilli-logo.svg';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-root">
      <Card className="w-full max-w-[400px] p-10">
        <div className="login-logo">
          <img src={murzilliLogo} alt="Murzilli Consulting" className="login-logo-img" />
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && (
            <Alert variant="danger" className="mb-1">{error}</Alert>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Work Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="admin@company.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link to="/forgot-password" className="text-[11px] text-[var(--accent)] no-underline">
                Forgot password?
              </Link>
            </div>
            <InputGroupRoot fullWidth>
              <InputGroupInput
                id="password"
                type={showPass ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
              <InputGroupSuffix>
                <button
                  type="button"
                  onClick={() => setShowPass(s => !s)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="bg-transparent border-0 cursor-pointer text-[var(--muted)] text-base"
                >
                  <i className={`ti ${showPass ? 'ti-eye-off' : 'ti-eye'}`} />
                </button>
              </InputGroupSuffix>
            </InputGroupRoot>
          </div>

          <Button type="submit" variant="primary" isDisabled={loading} fullWidth className="mt-2">
            {loading ? 'Signing in…' : <><i className="ti ti-login" /> Sign in</>}
          </Button>
        </form>

        <p className="text-center mt-5 text-xs text-[var(--muted)]">
          New here?{' '}
          <Link to="/signup" className="text-[var(--accent)] no-underline font-semibold">Create an account</Link>
        </p>
      </Card>
    </div>
  );
}
