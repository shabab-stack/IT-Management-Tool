import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Label, Input, Button, Alert } from '@heroui/react';
import { useAuth } from '../../store/authStore.jsx';
import murzilliLogo from '../../assets/murzilli-logo.svg';
import AuthShell from './AuthShell.jsx';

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
    <AuthShell title="Welcome back" subtitle="Sign in to your IT workspace">
      <img src={murzilliLogo} alt="Murzilli Consulting" className="h-9 mb-7 lg:hidden" />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && <Alert variant="danger">{error}</Alert>}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Work Email</Label>
          <Input id="email" type="email" placeholder="admin@company.com" value={email}
            onChange={e => setEmail(e.target.value)} required autoFocus />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to="/forgot-password" className="text-xs font-medium text-[var(--accent)] no-underline hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input id="password" type={showPass ? 'text' : 'password'} placeholder="••••••••"
              value={password} onChange={e => setPassword(e.target.value)} required className="pr-10" />
            <button type="button" onClick={() => setShowPass(s => !s)}
              aria-label={showPass ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-0 cursor-pointer text-[var(--muted)] hover:text-[var(--foreground)] text-base leading-none">
              <i className={`ti ${showPass ? 'ti-eye-off' : 'ti-eye'}`} />
            </button>
          </div>
        </div>

        <Button type="submit" variant="primary" isDisabled={loading} fullWidth size="lg" className="mt-2">
          {loading ? 'Signing in…' : <><i className="ti ti-login" /> Sign in</>}
        </Button>
      </form>

      <p className="text-center mt-6 text-sm text-[var(--muted)]">
        New here?{' '}
        <Link to="/signup" className="text-[var(--accent)] no-underline font-semibold hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}
