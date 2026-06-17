import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../store/authStore.jsx';
import murzilliLogo from '../../assets/murzilli-logo.svg';

const FEATURES = [
  { icon: 'ti-devices',        title: 'Asset Tracking',     desc: 'Every laptop, phone and peripheral tracked from purchase to retirement.' },
  { icon: 'ti-ticket',         title: 'IT Ticketing',       desc: 'Capture, triage and resolve support requests with a full conversation history.' },
  { icon: 'ti-users-group',    title: 'People & Onboarding',desc: 'Provision new joiners and offboard leavers in a single guided flow.' },
  { icon: 'ti-license',        title: 'Software & M365',    desc: 'Manage SaaS subscriptions, licences and email accounts in one place.' },
  { icon: 'ti-refresh',        title: 'Lifecycle Automation',desc: 'Standardised joiner / mover / leaver packages, applied consistently.' },
  { icon: 'ti-shield-check',   title: 'Immutable Audit Log',desc: 'Every change recorded with before & after state for full accountability.' },
];

export default function LandingPage() {
  const { user } = useAuth();

  // Already signed in → send to their home.
  if (user) return <Navigate to={user.role === 'READ_ONLY' ? '/my' : '/dashboard'} replace />;

  return (
    <div className="landing-root">
      {/* Top nav */}
      <header className="landing-nav">
        <div className="landing-brand">
          <img src={murzilliLogo} alt="Murzilli Consulting" className="landing-brand-logo" />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to="/signup" className="landing-btn landing-btn-ghost">
            <i className="ti ti-user-plus" /> Sign up
          </Link>
          <Link to="/login" className="landing-btn landing-btn-light">
            <i className="ti ti-login" /> Sign in
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="landing-hero">
        <div className="landing-badge">
          <i className="ti ti-sparkles" /> Internal IT operations platform
        </div>
        <h1 className="landing-title">
          One place to run<br />your entire IT estate.
        </h1>
        <p className="landing-lead">
          Assets, people, tickets, software and lifecycle — unified into a single,
          auditable command center for your IT team.
        </p>
        <div className="landing-cta">
          <Link to="/signup" className="landing-btn landing-btn-primary">
            <i className="ti ti-user-plus" /> Create your account
          </Link>
          <Link to="/login" className="landing-btn landing-btn-ghost">
            <i className="ti ti-login" /> Sign in
          </Link>
        </div>
        <p className="landing-note">Create an account to access your devices, tools and support.</p>
      </section>

      {/* Features */}
      <section id="features" className="landing-features">
        {FEATURES.map(f => (
          <div key={f.title} className="landing-feature">
            <div className="landing-feature-icon"><i className={`ti ${f.icon}`} /></div>
            <div className="landing-feature-title">{f.title}</div>
            <div className="landing-feature-desc">{f.desc}</div>
          </div>
        ))}
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <span>v1.0</span>
        <span>© {new Date().getFullYear()} · Internal use only</span>
      </footer>
    </div>
  );
}
