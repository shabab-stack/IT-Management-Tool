import murzilliLogo from '../../assets/murzilli-logo.svg';

const HIGHLIGHTS = [
  { icon: 'ti-devices', text: 'Track every device, license and tool in one place' },
  { icon: 'ti-route', text: 'Guided onboarding & offboarding workflows' },
  { icon: 'ti-shield-check', text: 'Immutable, audit-ready activity trail' },
];

/**
 * Shared split-screen auth layout: a branded panel on the left (desktop) and the
 * form on the right. Pages pass their form as children plus a title/subtitle.
 */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen w-full flex bg-white">
      {/* Brand panel */}
      <div className="hidden lg:flex flex-col justify-between w-[44%] max-w-[560px] p-12 text-white relative overflow-hidden
                      bg-[var(--accent)]
                      [background-image:radial-gradient(circle_at_top_right,rgba(255,255,255,0.16),transparent_55%),radial-gradient(circle_at_bottom_left,rgba(0,0,0,0.25),transparent_45%)]">
        <img src={murzilliLogo} alt="Murzilli Consulting" className="h-10 w-auto [filter:brightness(0)_invert(1)]" />

        <div>
          <h1 className="text-[2.6rem] leading-[1.1] font-extrabold tracking-tight">
            Run your entire<br />IT estate, calmly.
          </h1>
          <p className="mt-4 text-base text-white/75 max-w-md leading-relaxed">
            Assets, people, tickets, software and lifecycle — unified into one auditable command center.
          </p>
          <ul className="mt-9 flex flex-col gap-4">
            {HIGHLIGHTS.map(h => (
              <li key={h.text} className="flex items-center gap-3 text-sm text-white/90">
                <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/15 shrink-0">
                  <i className={`ti ${h.icon} text-lg`} />
                </span>
                {h.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-white/55 font-mono">© Murzilli Consulting · Internal IT platform</p>
      </div>

      {/* Form panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[400px]">
          {(title || subtitle) && (
            <div className="mb-7">
              {title && <h2 className="text-2xl font-bold text-[var(--foreground)]">{title}</h2>}
              {subtitle && <p className="mt-1 text-sm text-[var(--muted)]">{subtitle}</p>}
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
