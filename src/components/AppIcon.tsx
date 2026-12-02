export function AppIcon({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} role="img" aria-label="Conferência de Aplicações Financeiras">

  <defs>
    <linearGradient id="ca-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1a3664"/><stop offset="1" stopColor="#0a1830"/></linearGradient>
    <linearGradient id="ca-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f1cf6a"/><stop offset="1" stopColor="#d4a72c"/></linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#ca-bg)"/>
  <rect x="4" y="4" width="504" height="504" rx="112" fill="none" stroke="#ffffff" strokeOpacity=".08" strokeWidth="3"/>
  
  <rect x="96" y="112" width="140" height="288" rx="24" fill="#e6edf8"/>
  <rect x="120" y="146" width="92" height="16" rx="8" fill="#9db4d8"/>
  <rect x="120" y="186" width="68" height="16" rx="8" fill="#9db4d8"/>
  <rect x="120" y="226" width="92" height="16" rx="8" fill="#9db4d8"/>
  
  <rect x="276" y="112" width="140" height="288" rx="24" fill="url(#ca-gold)"/>
  <rect x="300" y="146" width="92" height="16" rx="8" fill="#0e1f3b" fillOpacity=".45"/>
  <rect x="300" y="186" width="68" height="16" rx="8" fill="#0e1f3b" fillOpacity=".45"/>
  <rect x="300" y="226" width="92" height="16" rx="8" fill="#0e1f3b" fillOpacity=".45"/>
  
  <circle cx="256" cy="330" r="78" fill="#0a1830"/>
  <circle cx="256" cy="330" r="62" fill="#0e1f3b"/>
  <circle cx="256" cy="330" r="62" fill="none" stroke="#e2b52f" strokeWidth="6"/>
  <path d="M226 332l22 22 40-46" fill="none" stroke="#f1cf6a" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round"/>

    </svg>
  );
}
