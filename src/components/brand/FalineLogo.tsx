interface FalineLogoProps {
  variant?: 'symbol' | 'main' | 'horizontal';
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function FalineLogo({
  variant = 'horizontal',
  className = '',
  size = 'md',
}: FalineLogoProps) {
  const symbolSize =
    size === 'sm' ? 'h-6 w-11' : size === 'lg' ? 'h-12 w-22' : 'h-8 w-15';
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-3xl' : 'text-xl';

  const eyes = (
    <svg
      viewBox="0 0 120 64"
      fill="none"
      className={symbolSize}
      aria-hidden="true"
    >
      {/* Olho esquerdo */}
      <path
        d="M10 26C19 20 34 21 46 31C48 33 49 36 47 38C36 44 20 41 12 31C10 28.5 8 27 10 26Z"
        className="fill-faline-blue stroke-faline-coffee dark:stroke-faline-cream"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 26C8 24.5 6 23 4.5 21.5"
        className="stroke-faline-coffee dark:stroke-faline-cream"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <ellipse
        cx="30"
        cy="31.5"
        rx="2.4"
        ry="7.8"
        transform="rotate(-8 30 31.5)"
        className="fill-faline-coffee"
      />
      <circle cx="28.2" cy="28" r="1.3" className="fill-faline-cream" />

      {/* Olho direito */}
      <path
        d="M110 26C101 20 86 21 74 31C72 33 71 36 73 38C84 44 100 41 108 31C110 28.5 112 27 110 26Z"
        className="fill-faline-blue stroke-faline-coffee dark:stroke-faline-cream"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M110 26C112 24.5 114 23 115.5 21.5"
        className="stroke-faline-coffee dark:stroke-faline-cream"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <ellipse
        cx="90"
        cy="31.5"
        rx="2.4"
        ry="7.8"
        transform="rotate(8 90 31.5)"
        className="fill-faline-coffee"
      />
      <circle cx="88.2" cy="28" r="1.3" className="fill-faline-cream" />
    </svg>
  );

  if (variant === 'symbol') {
    return (
      <span className={`inline-flex items-center justify-center ${className}`} aria-label="Faline">
        {eyes}
      </span>
    );
  }

  if (variant === 'main') {
    return (
      <div className={`inline-flex flex-col items-center gap-1.5 ${className}`}>
        {eyes}
        <span
          className={`font-semibold tracking-wide text-faline-coffee dark:text-faline-cream ${textSize}`}
        >
          Faline
        </span>
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      {eyes}
      <span
        className={`font-semibold tracking-wide text-faline-coffee dark:text-faline-cream ${textSize}`}
      >
        Faline
      </span>
    </div>
  );
}
