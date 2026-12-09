import React from 'react';

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export const VexoraLogo: React.FC<LogoProps> = ({ size = 32, showWordmark = true, className = '' }) => {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="vxLogoGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
          <linearGradient id="vxPrismGrad" x1="12" y1="10" x2="28" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#C4B5FD" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="10" fill="url(#vxLogoGrad)" />
        <path
          d="M11 12L20 29L29 12H23.8L20 20.2L16.2 12H11Z"
          fill="url(#vxPrismGrad)"
        />
        <path
          d="M16.5 12L20 18.2L23.5 12H16.5Z"
          fill="#09090D"
          fillOpacity="0.28"
        />
      </svg>
      {showWordmark && (
        <span className="font-display font-extrabold tracking-tight text-lg whitespace-nowrap shrink-0">
          VEXORA
        </span>
      )}
    </div>
  );
};

export const VexoraSplashScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  React.useEffect(() => {
    const timer = setTimeout(onDone, 450);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      onClick={onDone}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#08080c] text-white cursor-pointer"
    >
      <div className="flex flex-col items-center gap-4">
        <VexoraLogo size={56} showWordmark={false} />
        <div className="text-2xl font-display font-extrabold tracking-widest">VEXORA</div>
        <div className="w-40 h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full w-full origin-left bg-gradient-to-r from-violet-500 to-blue-500 animate-[pulse_0.45s_ease-in-out]" />
        </div>
      </div>
    </div>
  );
};
