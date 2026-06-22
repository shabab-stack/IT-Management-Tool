import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Card, Label, Input, Button, Alert,
  InputGroupRoot, InputGroupInput, InputGroupSuffix,
} from '@heroui/react';
import { useAuth } from '../../store/authStore.jsx';
import murzilliLogo from '../../assets/murzilli-logo.svg';

export default function SignUpPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    setLoading(true);
    try {
      await register({ full_name: fullName, email, password });
      navigate('/my'); // new accounts are READ_ONLY → personal workspace
    } catch (err) {
      setError(err.message || 'Could not create your account.');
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
          {error && <Alert variant="danger" className="mb-1">{error}</Alert>}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fullName">Full Name</Label>
            <Input id="fullName" type="text" placeholder="Jane Smith" value={fullName}
              onChange={e => setFullName(e.target.value)} required autoFocus />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Work Email</Label>
            <Input id="email" type="email" placeholder="jane@company.com" value={email}
              onChange={e => setEmail(e.target.value)} required />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Password</Label>
            <InputGroupRoot fullWidth>
              <InputGroupInput id="password" type={showPass ? 'text' : 'password'} placeholder="Min 8 characters"
                value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
              <InputGroupSuffix>
                <button type="button" onClick={() => setShowPass(s => !s)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="bg-transparent border-0 cursor-pointer text-[var(--muted)] text-base">
                  <i className={`ti ${showPass ? 'ti-eye-off' : 'ti-eye'}`} />
                </button>
              </InputGroupSuffix>
            </InputGroupRoot>
          </div>

          <Button type="submit" variant="primary" isDisabled={loading} fullWidth className="mt-2">
            {loading ? 'Creating account…' : <><i className="ti ti-user-plus" /> Create account</>}
          </Button>
        </form>

        <p className="text-center mt-5 text-xs text-[var(--muted)]">
          Already have an account?{' '}
          <Link to="/login" className="text-[var(--accent)] no-underline font-semibold">Sign in</Link>
        </p>
      </Card>
    </div>
  );
}
