export function BrandMark({ size = 34, className = 'brand-mark' }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#2F6F6A" />
      <path d="M19 37a13 13 0 0 1 26 0z" fill="#EE9B72" />
      <path d="M32 14v5M18.5 19.5l3.4 3.4M45.5 19.5l-3.4 3.4" stroke="#F6D2BE" strokeWidth="3" strokeLinecap="round" />
      <path d="M13 37.5h38" stroke="#F5F2EC" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M21 45.5h22" stroke="#F5F2EC" strokeWidth="3.5" strokeLinecap="round" opacity=".55" />
      <path d="M26 53h12" stroke="#F5F2EC" strokeWidth="3.5" strokeLinecap="round" opacity=".3" />
    </svg>
  );
}

export function Brand() {
  return (
    <span className="brand">
      <BrandMark />
      <span className="brand-name">
        mi d<em>í</em>a
      </span>
    </span>
  );
}

export const TAGLINE = 'Tu vida tiene muchas cosas importantes. Nosotros te ayudamos a organizarlas.';
